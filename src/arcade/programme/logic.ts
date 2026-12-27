/**
 * « Bob programmable » : le moteur.
 *
 * Deux façons de piloter Bob dans un même monde :
 *  - le SCRIPT exécute une liste de gestes, sans jamais regarder le monde ;
 *  - la BOUCLE D'AGENT observe à chaque tour, puis applique la première règle qui correspond.
 * Un programme n'est validé que s'il réussit dans tous les mondes de l'énigme.
 */

export type Observation =
  | 'toujours'
  | 'mur-devant'
  | 'libre-devant'
  | 'libre-droite'
  | 'libre-gauche'
  | 'porte-devant'
  | 'fichier-ici'
  | 'sortie-ici'
  | 'mission-prete'
  | 'vu-devant';

export type Move =
  | 'avancer'
  | 'droite'
  | 'gauche'
  | 'virer-droite'
  | 'virer-gauche'
  | 'prendre'
  | 'ouvrir'
  | 'terminer';

export interface Rule {
  when: Observation;
  then: Move;
}

export type ProgramMode = 'script' | 'boucle';

export interface Program {
  mode: ProgramMode;
  steps: Move[];
  rules: Rule[];
}

export interface WorldDef {
  name: string;
  /**
   * '#' mur, '.' sol, 'E' sortie, 'F' fichier, 'D' porte fermée,
   * '>' '<' '^' 'v' : case de départ et orientation de Bob.
   */
  rows: string[];
  /** Budget de tours : le garde-fou du harnais. */
  maxSteps: number;
}

export const OBSERVATION_LABELS: Record<Observation, string> = {
  toujours: 'dans tous les autres cas',
  'mur-devant': 'mur devant',
  'libre-devant': 'voie libre devant',
  'libre-droite': 'voie libre à droite',
  'libre-gauche': 'voie libre à gauche',
  'porte-devant': 'porte fermée devant',
  'fichier-ici': 'fichier sur cette case',
  'sortie-ici': 'sortie sur cette case',
  'mission-prete': 'sortie ici ET fichier en main',
  'vu-devant': 'case déjà visitée devant',
};

export const MOVE_LABELS: Record<Move, string> = {
  avancer: 'avancer',
  droite: 'tourner à droite',
  gauche: 'tourner à gauche',
  'virer-droite': 'tourner à droite et avancer',
  'virer-gauche': 'tourner à gauche et avancer',
  prendre: 'prendre le fichier',
  ouvrir: 'ouvrir la porte',
  terminer: 'terminer la mission',
};

export type Dir = 0 | 1 | 2 | 3; // haut, droite, bas, gauche
const DX = [0, 1, 0, -1] as const;
const DY = [-1, 0, 1, 0] as const;
const START_DIR: Record<string, Dir> = { '^': 0, '>': 1, v: 2, '<': 3 };

export interface WorldState {
  x: number;
  y: number;
  dir: Dir;
  /** Fichiers encore au sol et portes encore fermées, sous forme de clés « x,y ». */
  files: string[];
  doors: string[];
  /** Cases quittées au moins une fois. */
  visited: string[];
}

const key = (x: number, y: number) => `${x},${y}`;

export function cellAt(world: WorldDef, x: number, y: number): string {
  return world.rows[y]?.[x] ?? '#';
}

export function initialState(world: WorldDef): WorldState {
  const state: WorldState = { x: 0, y: 0, dir: 1, files: [], doors: [], visited: [] };
  world.rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x += 1) {
      const c = row[x] as string;
      if (c in START_DIR) {
        state.x = x;
        state.y = y;
        state.dir = START_DIR[c] as Dir;
      } else if (c === 'F') state.files.push(key(x, y));
      else if (c === 'D') state.doors.push(key(x, y));
    }
  });
  return state;
}

function isWall(world: WorldDef, x: number, y: number): boolean {
  return cellAt(world, x, y) === '#';
}

function isFree(world: WorldDef, state: WorldState, x: number, y: number): boolean {
  return !isWall(world, x, y) && !state.doors.includes(key(x, y));
}

const turn = (dir: Dir, by: number): Dir => (((dir + by) % 4) + 4) % 4 as Dir;

export function observe(world: WorldDef, state: WorldState, what: Observation): boolean {
  const { x, y, dir } = state;
  const at = (d: Dir) => [x + DX[d], y + DY[d]] as const;
  switch (what) {
    case 'toujours':
      return true;
    case 'mur-devant':
      return isWall(world, ...at(dir));
    case 'libre-devant':
      return isFree(world, state, ...at(dir));
    case 'libre-droite':
      return isFree(world, state, ...at(turn(dir, 1)));
    case 'libre-gauche':
      return isFree(world, state, ...at(turn(dir, -1)));
    case 'porte-devant': {
      const [ax, ay] = at(dir);
      return state.doors.includes(key(ax, ay));
    }
    case 'fichier-ici':
      return state.files.includes(key(x, y));
    case 'sortie-ici':
      return cellAt(world, x, y) === 'E';
    case 'mission-prete':
      return cellAt(world, x, y) === 'E' && state.files.length === 0;
    case 'vu-devant':
      return state.visited.includes(key(...at(dir)));
  }
}

/** Applique un geste. `effect` vaut false quand le monde n'a pas bougé (mur, geste inutile). */
export function applyMove(world: WorldDef, state: WorldState, move: Move): { state: WorldState; effect: boolean } {
  const forward = (s: WorldState): { state: WorldState; effect: boolean } => {
    const nx = s.x + DX[s.dir];
    const ny = s.y + DY[s.dir];
    if (!isFree(world, s, nx, ny)) return { state: s, effect: false };
    const here = key(s.x, s.y);
    const visited = s.visited.includes(here) ? s.visited : [...s.visited, here];
    return { state: { ...s, x: nx, y: ny, visited }, effect: true };
  };
  switch (move) {
    case 'avancer':
      return forward(state);
    case 'droite':
      return { state: { ...state, dir: turn(state.dir, 1) }, effect: true };
    case 'gauche':
      return { state: { ...state, dir: turn(state.dir, -1) }, effect: true };
    case 'virer-droite':
      return { state: forward({ ...state, dir: turn(state.dir, 1) }).state, effect: true };
    case 'virer-gauche':
      return { state: forward({ ...state, dir: turn(state.dir, -1) }).state, effect: true };
    case 'prendre': {
      const here = key(state.x, state.y);
      if (!state.files.includes(here)) return { state, effect: false };
      return { state: { ...state, files: state.files.filter((f) => f !== here) }, effect: true };
    }
    case 'ouvrir': {
      const ahead = key(state.x + DX[state.dir], state.y + DY[state.dir]);
      if (!state.doors.includes(ahead)) return { state, effect: false };
      return { state: { ...state, doors: state.doors.filter((d) => d !== ahead) }, effect: true };
    }
    case 'terminer':
      return { state, effect: true };
  }
}

export type Outcome =
  | 'reussi'
  /** « terminer » ailleurs que sur la sortie. */
  | 'arret-ailleurs'
  /** Arrivé à la sortie sans tous les fichiers. */
  | 'fichier-oublie'
  /** Le script est fini, mais Bob n'est pas à la sortie. */
  | 'script-fini'
  /** Aucune règle ne correspond à ce que Bob observe. */
  | 'sans-regle'
  /** Même situation, même règle : Bob tournera en rond pour toujours. */
  | 'boucle-infinie'
  /** Budget de tours épuisé. */
  | 'budget';

export interface TraceStep {
  /** Indice de la règle appliquée (boucle) ou du geste (script). */
  index: number;
  when: Observation | null;
  move: Move;
  effect: boolean;
  /** État après le geste. */
  state: WorldState;
}

export interface RunResult {
  outcome: Outcome;
  steps: TraceStep[];
  start: WorldState;
  /** Bob est passé sur la sortie sans s'y arrêter. */
  crossedExit: boolean;
}

function fingerprint(s: WorldState): string {
  return `${s.x},${s.y},${s.dir}|${s.files.join(';')}|${s.doors.join(';')}|${s.visited.length}`;
}

function conclude(world: WorldDef, state: WorldState, fallback: Outcome): Outcome {
  if (cellAt(world, state.x, state.y) !== 'E') return fallback;
  return state.files.length > 0 ? 'fichier-oublie' : 'reussi';
}

export function runProgram(program: Program, world: WorldDef): RunResult {
  const start = initialState(world);
  const steps: TraceStep[] = [];
  let state = start;
  let crossedExit = false;
  const finish = (outcome: Outcome): RunResult => ({ outcome, steps, start, crossedExit });
  const record = (index: number, when: Observation | null, move: Move) => {
    if (cellAt(world, state.x, state.y) === 'E') crossedExit = true;
    const result = applyMove(world, state, move);
    state = result.state;
    steps.push({ index, when, move, effect: result.effect, state });
  };

  if (program.mode === 'script') {
    for (let i = 0; i < program.steps.length; i += 1) {
      if (steps.length >= world.maxSteps) return finish('budget');
      record(i, null, program.steps[i] as Move);
    }
    return finish(conclude(world, state, 'script-fini'));
  }

  const seen = new Set<string>();
  while (steps.length < world.maxSteps) {
    const index = program.rules.findIndex((r) => observe(world, state, r.when));
    const rule = program.rules[index];
    if (!rule) return finish('sans-regle');
    if (rule.then === 'terminer') {
      record(index, rule.when, 'terminer');
      return finish(conclude(world, state, 'arret-ailleurs'));
    }
    // Programme sans mémoire cachée : si la situation complète se répète, la suite aussi.
    const print = fingerprint(state);
    if (seen.has(print)) return finish('boucle-infinie');
    seen.add(print);
    record(index, rule.when, rule.then);
  }
  return finish('budget');
}

/* ------------------------------------------------------------------ */
/* Aides au joueur                                                     */
/* ------------------------------------------------------------------ */

/** Règles qui ne serviront jamais, car une règle plus haute les masque toujours. */
export function deadRules(rules: readonly Rule[]): number[] {
  const dead: number[] = [];
  rules.forEach((rule, i) => {
    const before = rules.slice(0, i);
    if (before.some((r) => r.when === 'toujours' || r.when === rule.when)) dead.push(i);
  });
  return dead;
}

export function programLength(program: Program): number {
  return program.mode === 'script' ? program.steps.length : program.rules.length;
}

/** 3 étoiles au pair ou mieux, 2 étoiles à une ligne près, 1 étoile sinon. */
export function starsFor(length: number, par: number): number {
  if (length <= par) return 3;
  return length === par + 1 ? 2 : 1;
}

export interface PuzzleCheck {
  solved: boolean;
  /** Indice du premier monde raté (-1 si tout est réussi). */
  failedWorld: number;
  runs: RunResult[];
}

export function checkProgram(program: Program, worlds: readonly WorldDef[]): PuzzleCheck {
  const runs = worlds.map((w) => runProgram(program, w));
  const failedWorld = runs.findIndex((r) => r.outcome !== 'reussi');
  return { solved: failedWorld === -1 && programLength(program) > 0, failedWorld, runs };
}

/** Explique un échec en termes d'agent, avec une piste concrète. */
export function diagnose(run: RunResult, program: Program): string {
  const last = run.steps[run.steps.length - 1];
  switch (run.outcome) {
    case 'reussi':
      return 'Mission accomplie dans ce monde.';
    case 'script-fini':
      return run.crossedExit
        ? 'Le script a continué après la sortie. **Un script ne regarde pas où il est** : il récite ses gestes.'
        : 'Le script est terminé et Bob n’est pas à la sortie. Ce monde n’a pas la longueur prévue.';
    case 'fichier-oublie':
      return 'Bob est à la sortie, mais sans le fichier. Il l’a croisé sans le prendre.';
    case 'arret-ailleurs':
      return 'Bob s’est arrêté trop tôt. La règle qui dit « terminer » ne doit se déclencher **que sur la sortie**.';
    case 'sans-regle':
      return 'Aucune règle ne correspond à ce que Bob observe. Termine ta liste par **« dans tous les autres cas »** : c’est le comportement par défaut.';
    case 'boucle-infinie':
    case 'budget': {
      const tail =
        run.outcome === 'boucle-infinie'
          ? 'Même situation, même règle, même geste : il tournera en rond pour toujours.'
          : 'Le **budget de tours** du harnais l’a coupé avant qu’il ne tourne sans fin.';
      if (run.crossedExit && !program.rules.some((r) => r.then === 'terminer')) {
        return `Bob est passé sur la sortie sans s’arrêter : il lui manque une **condition d’arrêt**. ${tail}`;
      }
      if (run.crossedExit) {
        return `Bob est passé sur la sortie, mais une règle placée plus haut a pris la main. **L’ordre des règles compte.** ${tail}`;
      }
      if (last && !last.effect) {
        return `Bob répète « ${MOVE_LABELS[last.move]} » sans effet. Un agent doit **réagir à ce qu’il observe**, pas insister. ${tail}`;
      }
      return `Bob n’atteint jamais la sortie. ${tail}`;
    }
  }
}
