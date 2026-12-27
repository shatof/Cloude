import { useEffect, useMemo, useState } from 'react';
import { useGame, useReducedMotion } from '../../game/GameContext';
import { ownedPieces } from '../../game/state';
import { BOB_MINI, TILE, TILE_DOOR, TILE_FILE, TILE_VISITED, boardSprite } from '../../sprites/arcade';
import { BobSprite } from '../../sprites/BobSprite';
import { PixelArt } from '../../sprites/PixelArt';
import { DialogueBox } from '../../ui/components';
import { focusOnArrival } from '../../ui/focus';
import { Icon } from '../../ui/Icon';
import { RichText, T } from '../../ui/typography';
import { useKeys } from '../kit';
import { Stars } from '../Medal';
import type { StageGameProps } from '../types';
import {
  MOVE_LABELS,
  OBSERVATION_LABELS,
  checkProgram,
  deadRules,
  diagnose,
  initialState,
  observe,
  programLength,
  starsFor,
  type Move,
  type Observation,
  type Program,
  type ProgramMode,
  type PuzzleCheck,
  type Rule,
  type WorldDef,
  type WorldState,
} from './logic';
import { getPuzzle, type Puzzle } from './puzzles';
import './programme.css';

const MOVE_ICONS: Record<Move, string> = {
  avancer: 'arrow-up',
  droite: 'turn-right',
  gauche: 'turn-left',
  'virer-droite': 'veer-right',
  'virer-gauche': 'veer-left',
  prendre: 'notebook',
  ouvrir: 'keycard',
  terminer: 'flag',
};

const MODE_LABELS: Record<ProgramMode, string> = { script: 'Script', boucle: 'Boucle d’agent' };

/** Programmes en cours d'écriture : on les retrouve en revenant sur l'énigme. */
const drafts = new Map<string, Program>();

function emptyProgram(puzzle: Puzzle): Program {
  return { mode: puzzle.modes[0] as ProgramMode, steps: [], rules: [] };
}

/** Avancement de l'exécution : quel monde, quel tour. `tick` = nombre de tours déjà joués. */
interface Playback {
  check: PuzzleCheck;
  world: number;
  tick: number;
  auto: boolean;
}

export default function Programme({ stageId, onSolved, onNext, onExit }: StageGameProps) {
  const puzzle = getPuzzle(stageId) as Puzzle;
  const { save, sfx } = useGame();
  const [program, setProgram] = useState<Program>(() => drafts.get(stageId) ?? emptyProgram(puzzle));
  const [playback, setPlayback] = useState<Playback | null>(null);
  const [preview, setPreview] = useState(0);
  const [failures, setFailures] = useState(0);
  const [hintOpen, setHintOpen] = useState(false);
  const [fast, setFast] = useState(false);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    drafts.set(stageId, program);
  }, [stageId, program]);

  const run = playback ? playback.check.runs[playback.world] : undefined;
  const finishedWorld = playback !== null && run !== undefined && playback.tick >= run.steps.length;
  const over = playback !== null && finishedWorld && (run?.outcome !== 'reussi' || playback.world === puzzle.worlds.length - 1);
  const solved = over && playback.check.solved;
  const running = playback !== null && !over;
  const length = programLength(program);
  const stars = starsFor(length, puzzle.par);

  /* Avance d'un tour, ou passe au monde suivant. */
  const advance = () => {
    setPlayback((p) => {
      if (!p) return p;
      const current = p.check.runs[p.world];
      if (!current) return p;
      if (p.tick < current.steps.length) return { ...p, tick: p.tick + 1 };
      if (current.outcome === 'reussi' && p.world < puzzle.worlds.length - 1) return { ...p, world: p.world + 1, tick: 0 };
      return p;
    });
  };

  useEffect(() => {
    if (!playback?.auto || over) return;
    const delay = finishedWorld ? 520 : fast ? 70 : 240;
    const id = window.setTimeout(advance, delay);
    return () => window.clearTimeout(id);
  });

  // Fin d'exécution : une seule fois par essai.
  useEffect(() => {
    if (!over) return;
    if (solved) {
      sfx('victory');
      onSolved(stars);
    } else {
      sfx('bad');
      setFailures((n) => n + 1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over]);

  useEffect(() => {
    if (playback && playback.world === puzzle.hiddenWorld) setRevealed(true);
  }, [playback, puzzle.hiddenWorld]);

  const launch = (auto: boolean) => {
    if (length === 0) return;
    setHintOpen(false);
    setPlayback({ check: checkProgram(program, puzzle.worlds), world: 0, tick: auto ? 0 : 1, auto });
    sfx('click');
  };

  const stepOnce = () => {
    if (!playback || over) launch(false);
    else {
      setPlayback({ ...playback, auto: false });
      advance();
      sfx('tick');
    }
  };

  const edit = (next: Program) => {
    setProgram(next);
    setPlayback(null);
    sfx('place');
  };

  useKeys((key) => {
    if (key === 'r') {
      if (playback && !over) setPlayback(null);
      else launch(true);
      return true;
    }
    if (key === 's') {
      stepOnce();
      return true;
    }
    return false;
  });

  const shownWorld = playback ? playback.world : preview;
  const world = puzzle.worlds[shownWorld] as WorldDef;
  const state: WorldState = playback && run ? (playback.tick === 0 ? run.start : (run.steps[playback.tick - 1]?.state ?? run.start)) : initialState(world);
  const lastStep = playback && run && playback.tick > 0 ? run.steps[playback.tick - 1] : undefined;
  const hidden = shownWorld === puzzle.hiddenWorld && !revealed;

  return (
    <div className="prog">
      <section className="prog__world" aria-label="Monde">
        <RichText text={puzzle.brief} className="prog__brief" />
        <Board world={world} state={state} memory={puzzle.observations.includes('vu-devant')} hidden={hidden} mood={over ? (solved ? 'win' : 'lose') : 'run'} />
        <ul className="prog__thumbs" aria-label="Mondes à réussir">
          {puzzle.worlds.map((w, i) => {
            const status = !playback ? 'todo' : i < playback.world || (i === playback.world && finishedWorld && run?.outcome === 'reussi') ? 'ok' : i === playback.world ? (over ? 'ko' : 'now') : 'todo';
            const secret = i === puzzle.hiddenWorld && !revealed;
            return (
              <li key={w.name}>
                <button
                  type="button"
                  className={`thumb thumb--${status} ${i === shownWorld ? 'thumb--shown' : ''}`}
                  onClick={() => setPreview(i)}
                  disabled={running}
                  aria-pressed={i === shownWorld}
                >
                  <span className="thumb__map">{secret ? <Icon name="question" size={24} /> : <PixelArt layers={[boardSprite(w.rows)]} width={w.rows[0]!.length * 8} />}</span>
                  <span className="thumb__name">
                    <T>{secret ? 'Monde caché' : w.name}</T>
                  </span>
                  <span className="thumb__status">
                    {status === 'ok' ? <Icon name="check" size={12} title="Réussi" /> : status === 'ko' ? <Icon name="cross" size={12} title="Raté" /> : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="prog__editor" aria-label="Programme">
        {puzzle.modes.length > 1 ? (
          <div className="prog__modes" role="radiogroup" aria-label="Type de programme">
            {puzzle.modes.map((m) => (
              <button key={m} type="button" role="radio" aria-checked={program.mode === m} className={`mode-btn ${program.mode === m ? 'mode-btn--on' : ''}`} onClick={() => edit({ ...program, mode: m })} disabled={running}>
                <Icon name={m === 'script' ? 'conveyor' : 'loop-ui'} size={12} /> {MODE_LABELS[m]}
              </button>
            ))}
          </div>
        ) : (
          <h2 className="prog__title">
            <Icon name={program.mode === 'script' ? 'conveyor' : 'loop-ui'} size={12} /> {MODE_LABELS[program.mode]}
          </h2>
        )}

        {program.mode === 'script' ? (
          <ScriptEditor puzzle={puzzle} program={program} onChange={edit} active={lastStep?.index ?? -1} locked={running} />
        ) : (
          <RulesEditor puzzle={puzzle} program={program} onChange={edit} active={lastStep?.index ?? -1} locked={running} world={world} state={state} live={playback !== null} />
        )}

        <p className="prog__count muted">
          {length} / {puzzle.slots} lignes. Trois étoiles à {puzzle.par} lignes ou moins.
        </p>

        <div className="prog__actions">
          {running ? (
            <button type="button" className="btn btn--danger" onClick={() => setPlayback(null)}>
              <Icon name="stop" size={12} /> Arrêter
            </button>
          ) : (
            <button type="button" className="btn btn--lime" onClick={() => launch(true)} disabled={length === 0}>
              <Icon name="play" size={12} /> Tester
            </button>
          )}
          <button type="button" className="btn btn--secondary" onClick={stepOnce} disabled={length === 0 || solved}>
            <Icon name="step" size={12} /> Un tour
          </button>
          <button type="button" className="btn btn--small btn--ghost" onClick={() => setFast((f) => !f)} aria-pressed={fast}>
            Vitesse {fast ? 'rapide' : 'normale'}
          </button>
          <button type="button" className="btn btn--small btn--ghost" onClick={() => edit({ ...program, steps: [], rules: [] })} disabled={running || length === 0}>
            <Icon name="trash" size={12} /> Effacer
          </button>
        </div>
      </section>

      <section className="prog__verdict" aria-live="polite">
        {solved ? (
          <div className="prog__win" data-reveal>
            <BobSprite pieces={ownedPieces(save).map((p) => p.id)} mood="proud" scale={3} />
            <div>
              <h2>
                Énigme résolue <Stars value={stars} size={24} />
              </h2>
              {stars < 3 ? <p className="muted">Une version en {puzzle.par} lignes existe. À toi de la trouver.</p> : null}
              <RichText text={puzzle.lesson} />
              <div className="game-intro__actions">
                {onNext ? (
                  <button type="button" className="btn" onClick={onNext} ref={focusOnArrival}>
                    <Icon name="arrow-right" size={12} /> Énigme suivante
                  </button>
                ) : null}
                <button type="button" className={`btn ${onNext ? 'btn--secondary' : ''}`} onClick={onExit} ref={onNext ? undefined : focusOnArrival}>
                  Toutes les énigmes
                </button>
              </div>
            </div>
          </div>
        ) : over && run ? (
          <div className="prog__win">
            <BobSprite pieces={ownedPieces(save).map((p) => p.id)} mood="confused" scale={3} />
            <DialogueBox speaker="Bob Morris">
              <RichText text={diagnose(run, program)} />
              {failures >= 2 && !hintOpen ? (
                <div className="dialogue__actions">
                  <button type="button" className="btn btn--small btn--cyan" onClick={() => setHintOpen(true)}>
                    <Icon name="question" size={12} /> Une piste
                  </button>
                </div>
              ) : null}
              {hintOpen ? <RichText text={puzzle.hint} className="prog__hint" /> : null}
            </DialogueBox>
          </div>
        ) : null}
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Plateau                                                             */
/* ------------------------------------------------------------------ */

const SCALE = 4;

function Board({ world, state, memory, hidden, mood }: { world: WorldDef; state: WorldState; memory: boolean; hidden: boolean; mood: 'run' | 'win' | 'lose' }) {
  const reduced = useReducedMotion();
  const sprite = useMemo(() => boardSprite(world.rows), [world.rows]);
  const size = TILE * SCALE;
  const at = (key: string) => {
    const [x, y] = key.split(',').map(Number) as [number, number];
    return { left: x * size, top: y * size };
  };
  if (hidden) {
    return (
      <div className="board board--hidden" style={{ width: sprite.w * SCALE, height: sprite.h * SCALE }}>
        <Icon name="question" size={48} />
        <p>Ce monde se dévoilera pendant le test.</p>
      </div>
    );
  }
  const facing = ['haut', 'droite', 'bas', 'gauche'][state.dir];
  return (
    <div className="board-wrap">
      <div className={`board board--${mood}`} style={{ width: sprite.w * SCALE, height: sprite.h * SCALE }} role="img" aria-label={`${world.name}. Bob est ligne ${state.y}, colonne ${state.x}, tourné vers ${facing === 'haut' || facing === 'bas' ? `le ${facing}` : `la ${facing}`}.`}>
        <PixelArt layers={[sprite]} scale={SCALE} />
        {memory ? state.visited.map((k) => <Tile key={`v${k}`} sprite={TILE_VISITED} style={at(k)} />) : null}
        {state.files.map((k) => (
          <Tile key={`f${k}`} sprite={TILE_FILE} style={at(k)} />
        ))}
        {state.doors.map((k) => (
          <Tile key={`d${k}`} sprite={TILE_DOOR} style={at(k)} />
        ))}
        <span className={`board__bob ${reduced ? '' : 'board__bob--glide'}`} style={{ transform: `translate(${state.x * size}px, ${state.y * size}px)`, width: size, height: size }}>
          <span className="board__dir" style={{ transform: `rotate(${state.dir * 90}deg)` }}>
            <i />
          </span>
          <PixelArt layers={[BOB_MINI]} scale={SCALE} />
        </span>
      </div>
    </div>
  );
}

function Tile({ sprite, style }: { sprite: typeof TILE_FILE; style: { left: number; top: number } }) {
  return (
    <span className="board__tile" style={style}>
      <PixelArt layers={[sprite]} scale={SCALE} />
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Éditeurs                                                            */
/* ------------------------------------------------------------------ */

interface EditorProps {
  puzzle: Puzzle;
  program: Program;
  onChange: (p: Program) => void;
  /** Ligne appliquée au dernier tour, ou -1. */
  active: number;
  locked: boolean;
}

function ScriptEditor({ puzzle, program, onChange, active, locked }: EditorProps) {
  const { steps } = program;
  const moves = puzzle.moves.filter((m) => m !== 'terminer');
  const full = steps.length >= puzzle.slots;
  return (
    <>
      <ol className="script" aria-label="Gestes du script">
        {steps.map((m, i) => (
          <li key={i}>
            <button type="button" className={`script__step ${i === active ? 'script__step--on' : ''}`} onClick={() => onChange({ ...program, steps: steps.filter((_, j) => j !== i) })} disabled={locked} aria-label={`Geste ${i + 1} : ${MOVE_LABELS[m]}. Retirer.`}>
              <Icon name={MOVE_ICONS[m]} size={12} />
              {MOVE_LABELS[m]}
              <Icon name="close" size={12} className="script__x" />
            </button>
          </li>
        ))}
        {steps.length === 0 ? <li className="script__empty muted">Ajoute un premier geste.</li> : null}
      </ol>
      <div className="palette">
        <h3>Ajouter un geste</h3>
        <div className="palette__row">
          {moves.map((m) => (
            <button key={m} type="button" className="brick brick--move" onClick={() => onChange({ ...program, steps: [...steps, m] })} disabled={locked || full}>
              <Icon name={MOVE_ICONS[m]} size={12} /> {MOVE_LABELS[m]}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}

function RulesEditor({ puzzle, program, onChange, active, locked, world, state, live }: EditorProps & { world: WorldDef; state: WorldState; live: boolean }) {
  const { rules } = program;
  const [when, setWhen] = useState<Observation | null>(null);
  const dead = deadRules(rules);
  const full = rules.length >= puzzle.slots;
  const setRules = (next: Rule[]) => onChange({ ...program, rules: next });

  const add = (then: Move) => {
    if (!when) return;
    const rule: Rule = { when, then };
    // « Dans tous les autres cas » reste en dernier : une nouvelle règle se glisse juste avant.
    const last = rules[rules.length - 1];
    if (last?.when === 'toujours' && when !== 'toujours') setRules([...rules.slice(0, -1), rule, last]);
    else setRules([...rules, rule]);
    setWhen(null);
  };

  const swap = (i: number, j: number) => {
    const next = rules.slice();
    const a = next[i];
    const b = next[j];
    if (!a || !b) return;
    next[i] = b;
    next[j] = a;
    setRules(next);
  };

  return (
    <>
      <ol className="rules" aria-label="Règles, de la plus prioritaire à la moins prioritaire">
        {rules.map((r, i) => (
          <li key={i} className={['rule', i === active ? 'rule--on' : '', dead.includes(i) ? 'rule--dead' : ''].join(' ').trim()}>
            <span className="rule__num">{i + 1}</span>
            <span className="rule__body">
              <label>
                <span className="sr-only">Règle {i + 1}, quand Bob observe</span>
                <select value={r.when} disabled={locked} onChange={(e) => setRules(rules.map((x, j) => (j === i ? { ...x, when: e.target.value as Observation } : x)))}>
                  {puzzle.observations.map((o) => (
                    <option key={o} value={o}>
                      {OBSERVATION_LABELS[o]}
                    </option>
                  ))}
                </select>
              </label>
              <Icon name="arrow-right" size={12} />
              <label>
                <span className="sr-only">Règle {i + 1}, alors il doit</span>
                <select value={r.then} disabled={locked} onChange={(e) => setRules(rules.map((x, j) => (j === i ? { ...x, then: e.target.value as Move } : x)))}>
                  {puzzle.moves.map((m) => (
                    <option key={m} value={m}>
                      {MOVE_LABELS[m]}
                    </option>
                  ))}
                </select>
              </label>
              {dead.includes(i) ? <span className="rule__warn">Jamais atteinte : une règle plus haute la masque.</span> : null}
            </span>
            <span className="rule__tools">
              <button type="button" className="icon-btn" onClick={() => swap(i, i - 1)} disabled={locked || i === 0} aria-label={`Monter la règle ${i + 1}`}>
                <Icon name="arrow-up" size={12} />
              </button>
              <button type="button" className="icon-btn" onClick={() => swap(i, i + 1)} disabled={locked || i === rules.length - 1} aria-label={`Descendre la règle ${i + 1}`}>
                <Icon name="arrow-down" size={12} />
              </button>
              <button type="button" className="icon-btn" onClick={() => setRules(rules.filter((_, j) => j !== i))} disabled={locked} aria-label={`Supprimer la règle ${i + 1}`}>
                <Icon name="close" size={12} />
              </button>
            </span>
          </li>
        ))}
        {rules.length === 0 ? <li className="script__empty muted">Aucune règle : Bob ne saura pas quoi faire. Choisis ce qu’il observe, puis ce qu’il fait.</li> : null}
      </ol>

      <div className="palette">
        <h3>1. Quand Bob observe…</h3>
        <div className="palette__row">
          {puzzle.observations.map((o) => {
            const seen = live && o !== 'toujours' && observe(world, state, o);
            return (
              <button key={o} type="button" className={['brick', when === o ? 'brick--picked' : '', seen ? 'brick--seen' : ''].join(' ').trim()} aria-pressed={when === o} onClick={() => setWhen(when === o ? null : o)} disabled={locked || full}>
                {OBSERVATION_LABELS[o]}
                {seen ? <Icon name="check" size={12} title="vrai en ce moment" /> : null}
              </button>
            );
          })}
        </div>
        <h3>2. …alors il doit</h3>
        <div className="palette__row">
          {puzzle.moves.map((m) => (
            <button key={m} type="button" className="brick brick--move" onClick={() => add(m)} disabled={locked || full || !when}>
              <Icon name={MOVE_ICONS[m]} size={12} /> {MOVE_LABELS[m]}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
