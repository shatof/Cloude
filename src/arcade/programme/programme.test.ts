import { describe, expect, it } from 'vitest';
import { checkProgram, deadRules, diagnose, programLength, runProgram, starsFor, type Move, type Observation, type Program } from './logic';
import { PUZZLES, getPuzzle } from './puzzles';

const boucle = (...rules: [Observation, Move][]): Program => ({ mode: 'boucle', steps: [], rules: rules.map(([when, then]) => ({ when, then })) });

/** Toutes les suites de `k` éléments (avec répétition si `repeat`). */
function* sequences<T>(items: readonly T[], k: number, repeat: boolean, current: T[] = []): Generator<T[]> {
  if (k === 0) {
    yield current;
    return;
  }
  for (const item of items) if (repeat || !current.includes(item)) yield* sequences(items, k - 1, repeat, [...current, item]);
}

function findLoop(id: string, size: number, allowed: (o: Observation) => boolean = () => true): Program | null {
  const puzzle = getPuzzle(id)!;
  for (const obs of sequences(puzzle.observations.filter(allowed), size, false)) {
    const always = obs.indexOf('toujours');
    if (always !== -1 && always !== size - 1) continue;
    for (const moves of sequences(puzzle.moves, size, true)) {
      const program = boucle(...obs.map((o, i) => [o, moves[i]!] as [Observation, Move]));
      if (puzzle.worlds.every((w) => runProgram(program, w).outcome === 'reussi')) return program;
    }
  }
  return null;
}

describe('énigmes de Bob programmable', () => {
  it.each(PUZZLES.map((p) => [p.id, p] as const))('%s : la solution de référence réussit partout et vaut 3 étoiles', (_, puzzle) => {
    expect(checkProgram(puzzle.solution, puzzle.worlds).solved).toBe(true);
    expect(programLength(puzzle.solution)).toBe(puzzle.par);
    expect(starsFor(programLength(puzzle.solution), puzzle.par)).toBe(3);
    expect(puzzle.par).toBeLessThanOrEqual(puzzle.slots);
    expect(puzzle.modes).toContain(puzzle.solution.mode);
    // La solution n'utilise que ce que l'énigme propose.
    for (const r of puzzle.solution.rules) {
      expect(puzzle.observations).toContain(r.when);
      expect(puzzle.moves).toContain(r.then);
    }
    for (const s of puzzle.solution.steps) expect(puzzle.moves).toContain(s);
  });

  it('p2 et p3 sont hors de portée d’un script', () => {
    for (const id of ['p2', 'p3']) {
      const puzzle = getPuzzle(id)!;
      const moves = puzzle.moves.filter((m) => m !== 'terminer');
      for (let k = 1; k <= Math.min(puzzle.slots, 6); k += 1) {
        for (const steps of sequences(moves, k, true)) {
          expect(checkProgram({ mode: 'script', steps, rules: [] }, puzzle.worlds).solved).toBe(false);
        }
      }
    }
  });

  it.each(['p2', 'p3', 'p4', 'p5', 'p7', 'p8'])('%s : aucun programme de moins de 4 règles ne bat la référence', (id) => {
    for (let k = 1; k < Math.min(getPuzzle(id)!.par, 4); k += 1) expect(findLoop(id, k)).toBeNull();
  });

  it('la mémoire et la vérification sont vraiment nécessaires', () => {
    for (let k = 1; k <= 3; k += 1) {
      expect(findLoop('p7', k, (o) => o !== 'vu-devant')).toBeNull();
      expect(findLoop('p8', k, (o) => o !== 'mission-prete')).toBeNull();
    }
  });
});

describe('moteur', () => {
  const p3 = getPuzzle('p3')!;

  it('repère une boucle infinie, une absence de règle et un arrêt trop tôt', () => {
    const world = p3.worlds[0]!;
    expect(runProgram(boucle(['toujours', 'droite']), world).outcome).toBe('boucle-infinie');
    expect(runProgram(boucle(['mur-devant', 'droite']), world).outcome).toBe('sans-regle');
    expect(runProgram(boucle(['toujours', 'terminer']), world).outcome).toBe('arret-ailleurs');
  });

  it('refuse de terminer sans le fichier', () => {
    const p8 = getPuzzle('p8')!;
    const run = runProgram(boucle(['sortie-ici', 'terminer'], ['toujours', 'avancer']), p8.worlds[0]!);
    expect(run.outcome).toBe('fichier-oublie');
  });

  it('signale les règles jamais atteintes', () => {
    expect(deadRules(boucle(['toujours', 'avancer'], ['sortie-ici', 'terminer']).rules)).toEqual([1]);
    expect(deadRules(boucle(['sortie-ici', 'terminer'], ['toujours', 'avancer']).rules)).toEqual([]);
  });

  it('explique chaque échec', () => {
    const world = p3.worlds[0]!;
    for (const program of [boucle(['toujours', 'droite']), boucle(['mur-devant', 'droite']), boucle(['toujours', 'terminer']), boucle()]) {
      expect(diagnose(runProgram(program, world), program).length).toBeGreaterThan(20);
    }
  });
});
