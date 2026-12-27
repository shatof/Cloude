import { useEffect, useRef, useState } from 'react';
import { useGame } from '../../game/GameContext';
import { ownedPieces } from '../../game/state';
import { BobSprite } from '../../sprites/BobSprite';
import { focusOnArrival } from '../../ui/focus';
import { Icon } from '../../ui/Icon';
import { RichText, T } from '../../ui/typography';
import { GameBar, Meter, PauseButton, Stat, digitIndex, useAutoPause, useFitStage, useGameLoop, useKeys, useNarrow, useSettled } from '../kit';
import type { ScoreGameProps } from '../types';
import {
  MODELS,
  allDone,
  beginMission,
  blockers,
  checkCost,
  checkSeconds,
  createSwarm,
  deliver,
  freeDrones,
  isReady,
  launch,
  missionOf,
  nextMission,
  recall,
  startCheck,
  taskCost,
  taskDef,
  taskSeconds,
  tick,
  toResult,
  totalScore,
  uncheckedIds,
  writerOf,
  type Model,
  type SwarmState,
} from './logic';
import { MISSIONS, type MissionDef, type TaskDef } from './missions';
import './essaim.css';

/** Au rythme calme, tout avance presque deux fois moins vite. */
const CALM_SPEED = 0.55;

export default function Essaim({ seed, pace, onFinish }: ScoreGameProps) {
  const { sfx } = useGame();
  const [state, setState] = useState<SwarmState>(() => createSwarm(seed));
  const [selected, setSelected] = useState<string>(() => missionOf(createSwarm(seed)).tasks[0]?.id ?? '');
  const [paused, setPaused] = useState(false);
  const done = useRef(false);
  const def = missionOf(state);

  useFitStage(`${state.mission}-${state.phase}`);
  const settled = useSettled(`${state.mission}-${state.phase}`);
  const running = state.phase === 'jeu' && !paused;
  useGameLoop((dt) => setState((s) => tick(s, pace === 'calme' ? dt * CALM_SPEED : dt)), running);
  useAutoPause(running, () => setPaused(true));

  const last = state.events[state.events.length - 1];
  const lastId = last?.id ?? 0;
  useEffect(() => {
    if (last) sfx(last.kind === 'alerte' ? 'alarm' : last.kind === 'bien' ? 'pickup' : 'place');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastId]);

  useEffect(() => {
    if (state.phase === 'rapport') sfx(state.reports[state.reports.length - 1]?.delivered ? 'victory' : 'defeat');
    if (state.phase !== 'fini' || done.current) return;
    done.current = true;
    onFinish(toResult(state));
  }, [state, onFinish, sfx]);

  const act = (next: SwarmState) => {
    if (next === state) {
      sfx('bad');
      return false;
    }
    setState(next);
    return true;
  };

  const send = (model: Model) => {
    const next = launch(state, selected, model);
    if (!act(next)) return;
    // On enchaîne : la prochaine tâche prête est déjà choisie.
    const ready = def.tasks.find((t) => isReady(next, t.id));
    if (ready) setSelected(ready.id);
  };
  const start = () => {
    if (!settled()) return;
    setState(beginMission(state));
    setPaused(false);
    sfx('unlock');
  };
  const proceed = () => {
    if (!settled()) return;
    const next = nextMission(state);
    setState(next);
    setSelected(missionOf(next).tasks[0]?.id ?? '');
  };
  /** Rappelle la tâche choisie, ou à défaut celle qui tourne en rond. */
  const recallOne = () => {
    const stuck = def.tasks.find((t) => state.tasks[t.id]?.looping);
    act(recall(state, state.tasks[selected]?.status === 'encours' ? selected : (stuck?.id ?? selected)));
  };

  useKeys(
    (key) => {
      if (state.phase !== 'jeu') return false;
      const pick = def.tasks[digitIndex(key)];
      if (pick) setSelected(pick.id);
      else if (key === 'p') send('petit');
      else if (key === 'g') send('grand');
      else if (key === 'r') recallOne();
      else if (key === 'v') act(startCheck(state));
      else if (key === 'l') act(deliver(state));
      else if (key === ' ' || key === 'Escape') setPaused((p) => !p);
      else return false;
      return true;
    },
    state.phase === 'jeu',
    true,
  );

  const free = freeDrones(state);
  const left = Math.max(0, def.limit - state.time);
  return (
    <div className="swarm">
      <GameBar actions={state.phase === 'jeu' ? <PauseButton paused={paused} onToggle={() => setPaused((p) => !p)} /> : null}>
        <Stat label="Score" value={totalScore(state).toLocaleString('fr-FR')} tone="gold" />
        <Meter label="Temps restant" icon="stopwatch" value={left} max={def.limit} tone={left > def.limit * 0.4 ? 'cyan' : left > def.limit * 0.15 ? 'gold' : 'coral'} text={`${Math.ceil(left)} s`} />
        <Meter label="Budget" icon="receipt" value={state.credits} max={def.budget} tone={state.credits < def.budget * 0.6 ? 'lime' : state.credits < def.budget ? 'gold' : 'coral'} text={`${Math.round(state.credits)} / ${def.budget} crédits`} />
        <div className="swarm__drones" role="img" aria-label={`${free} sous-agents libres sur ${def.drones}`}>
          {Array.from({ length: def.drones }, (_, i) => (
            <span key={i} className={i < free ? 'swarm__drone' : 'swarm__drone swarm__drone--busy'}>
              <Icon name="drone" size={24} />
            </span>
          ))}
          <span className="muted">
            {free} libre{free > 1 ? 's' : ''} sur {def.drones}
          </span>
        </div>
      </GameBar>

      {state.phase === 'rapport' ? (
        <Report state={state} onNext={proceed} />
      ) : (
        <>
          {state.phase === 'brief' ? <Brief def={def} index={state.mission} onStart={start} /> : <Log state={state} paused={paused} />}
          <Plan state={state} def={def} selected={selected} onSelect={setSelected} paused={paused} />
          {state.phase === 'jeu' ? (
            <Orders state={state} selected={selected} onSend={send} onRecall={recallOne} onCheck={() => act(startCheck(state))} onDeliver={() => act(deliver(state))} />
          ) : null}
        </>
      )}
    </div>
  );
}

function Brief({ def, index, onStart }: { def: MissionDef; index: number; onStart: () => void }) {
  return (
    <section className="swarm__brief">
      <div>
        <h2>
          Projet {index + 1} sur {MISSIONS.length} : <T>{def.title}</T>
        </h2>
        <p className="muted">
          <T>{def.client}</T>
        </p>
        <RichText text={def.brief} />
      </div>
      <button type="button" className="btn" onClick={onStart} ref={focusOnArrival}>
        <Icon name="play" size={12} /> Lancer le projet
      </button>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Le plan : tâches et dépendances                                     */
/* ------------------------------------------------------------------ */

const GAP = 10;
const LINK = 36;

function Plan({ state, def, selected, onSelect, paused }: { state: SwarmState; def: MissionDef; selected: string; onSelect: (id: string) => void; paused: boolean }) {
  // Cartes étroites : les noms passent sur deux lignes.
  const ROW = useNarrow(1180) ? 108 : 86;
  const middle = (row: number) => row * (ROW + GAP) + ROW / 2;
  const cols = Math.max(...def.tasks.map((t) => t.col)) + 1;
  const rows = Math.max(...def.tasks.map((t) => t.row)) + 1;
  const edges = def.tasks.flatMap((to) => to.deps.map((d) => ({ from: def.tasks.find((t) => t.id === d) as TaskDef, to })));
  const tone = (from: TaskDef, to: TaskDef) => {
    const status = state.tasks[from.id]?.status;
    if (status === 'faite' || status === 'verifiee') return 'done';
    return to.id === selected ? 'need' : 'todo';
  };
  return (
    <div className={`plan ${paused ? 'plan--paused' : ''}`} style={{ gridTemplateColumns: Array.from({ length: cols }, () => 'minmax(0, 1fr)').join(` ${LINK}px `), gridTemplateRows: `repeat(${rows}, ${ROW}px)`, rowGap: GAP }}>
      {Array.from({ length: cols - 1 }, (_, c) => (
        <svg key={c} className="plan__links" style={{ gridColumn: c * 2 + 2, gridRow: '1 / -1' }} width={LINK} height={rows * ROW + (rows - 1) * GAP} aria-hidden="true" shapeRendering="crispEdges">
          {edges
            .filter(({ from, to }) => from.col <= c && to.col > c)
            // Les liens encore à faire passent sous les autres.
            .sort((a, b) => ['todo', 'done', 'need'].indexOf(tone(a.from, a.to)) - ['todo', 'done', 'need'].indexOf(tone(b.from, b.to)))
            .map(({ from, to }) => {
              const y1 = middle(from.row);
              const y2 = to.col === c + 1 ? middle(to.row) : y1;
              return <polyline key={`${from.id}-${to.id}`} className={`plan__link plan__link--${tone(from, to)}`} points={`0,${y1} ${LINK / 2},${y1} ${LINK / 2},${y2} ${LINK},${y2}`} />;
            })}
        </svg>
      ))}
      {edges.flatMap(({ from, to }) =>
        Array.from({ length: Math.max(0, to.col - from.col - 1) }, (_, i) => (
          <span key={`${from.id}-${to.id}-${i}`} className={`plan__pass plan__pass--${tone(from, to)}`} style={{ gridColumn: (from.col + 1 + i) * 2 + 1, gridRow: from.row + 1 }} aria-hidden="true" />
        )),
      )}
      {def.tasks.map((t, i) => (
        <TaskCard key={t.id} state={state} def={t} index={i} selected={t.id === selected} onSelect={() => onSelect(t.id)} />
      ))}
    </div>
  );
}

function TaskCard({ state, def, index, selected, onSelect }: { state: SwarmState; def: TaskDef; index: number; selected: boolean; onSelect: () => void }) {
  const t = state.tasks[def.id];
  if (!t) return null;
  const ready = isReady(state, def.id);
  const checking = state.check?.ids.includes(def.id) && t.status === 'faite';
  const look = t.looping ? 'loop' : t.status === 'encours' ? 'run' : t.status === 'verifiee' ? 'ok' : t.status === 'faite' ? 'done' : ready ? 'ready' : 'wait';
  const waiting = blockers(state, def.id).length;
  const label = t.looping
    ? 'Tourne en rond !'
    : t.status === 'encours'
      ? MODELS[t.model as Model].label
      : checking
        ? 'Vérification…'
        : t.status === 'verifiee'
          ? 'Vérifiée'
          : t.status === 'faite'
            ? 'Finie, à vérifier'
            : t.redo
              ? 'À refaire'
              : ready
                ? 'Prête'
                : `Attend ${waiting} tâche${waiting > 1 ? 's' : ''}`;
  return (
    <button
      type="button"
      className={`task task--${look} ${selected ? 'task--selected' : ''} ${t.redo && t.status === 'attente' ? 'task--redo' : ''}`}
      style={{ gridColumn: def.col * 2 + 1, gridRow: def.row + 1 }}
      onClick={onSelect}
      aria-pressed={selected}
      aria-label={`${def.name}. ${def.hard ? 'Difficile' : 'Facile'}. Écrit ${def.file}. ${label}.`}
    >
      <span className="task__name">
        <kbd>{index + 1}</kbd>
        <span>
          <T>{def.name}</T>
        </span>
      </span>
      <span className="task__meta">
        <span className={def.hard ? 'task__hard' : ''}>{def.hard ? 'Difficile' : 'Facile'}</span>
        <span className="data">{def.file}</span>
      </span>
      <span className="task__state">
        {t.status === 'verifiee' ? <Icon name="check" size={12} /> : t.status === 'attente' && !ready ? <Icon name="lock" size={12} /> : null}
        {label}
      </span>
      {t.status === 'encours' ? (
        <span className="task__bar" aria-hidden="true">
          <span style={{ width: `${t.progress * 100}%` }} />
          <span className="task__drone" style={{ left: `calc(${t.progress * 100}% - ${t.progress * 24}px)` }}>
            <Icon name="drone" size={24} />
          </span>
        </span>
      ) : null}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Les ordres                                                          */
/* ------------------------------------------------------------------ */

const seconds = (n: number) => `${n.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} s`;

function Orders({ state, selected, onSend, onRecall, onCheck, onDeliver }: { state: SwarmState; selected: string; onSend: (m: Model) => void; onRecall: () => void; onCheck: () => void; onDeliver: () => void }) {
  const task = taskDef(state, selected);
  const t = state.tasks[selected];
  const free = freeDrones(state);
  const missing = blockers(state, selected);
  const clash = writerOf(state, selected);
  const unchecked = uncheckedIds(state).length;
  const ready = isReady(state, selected);
  const canDeliver = allDone(state) && !state.check;

  let note: string;
  let warn = false;
  if (t?.looping) {
    note = 'Il répète la même action et dépense pour rien. **Rappelle-le**, puis relance la tâche.';
    warn = true;
  } else if (t?.status === 'encours') note = 'En cours. Pendant ce temps, lance ce qui est indépendant.';
  else if (t?.status === 'verifiee') note = 'Terminée et vérifiée.';
  else if (t?.status === 'faite') note = task.hard ? 'Terminée. Un défaut peut s’y cacher : seule une **vérification** le dira.' : 'Terminée.';
  else if (missing.length > 0) note = `Il manque : ${missing.map((m) => `« ${m.name} »`).join(', ')}.`;
  else if (free <= 0) note = 'Tous tes sous-agents sont occupés.';
  else if (clash) {
    note = `« ${clash.name} » écrit déjà dans **${task.file}**. Si tu lances maintenant, l’un des deux perdra son travail.`;
    warn = true;
  } else note = task.hard ? 'Tâche **difficile** : le petit modèle la rate trois fois sur quatre.' : 'Tâche **facile** : le petit modèle suffit.';

  return (
    <section className="orders" aria-label="Tes ordres">
      <div className="orders__task">
        <h2>
          <T>{task.name}</T>
        </h2>
        <p className={warn ? 'orders__warn' : 'muted'}>
          {warn ? <Icon name="warning" size={12} /> : null}
          <span>
            <T>{note}</T>
          </span>
        </p>
      </div>
      <div className="orders__buttons">
        {t?.status === 'encours' ? (
          <OrderButton keyName="R" title="Rappeler" detail="travail en cours perdu" tone={t.looping ? 'danger' : 'secondary'} onClick={onRecall} />
        ) : (
          (['petit', 'grand'] as const).map((m) => (
            <OrderButton key={m} keyName={m === 'petit' ? 'P' : 'G'} title={MODELS[m].label} detail={`${seconds(taskSeconds(task, m))} · ${taskCost(task, m)} crédits`} tone={ready && (m === 'grand') === task.hard ? 'gold' : 'secondary'} disabled={!ready || free <= 0} onClick={() => onSend(m)} />
          ))
        )}
        <span className="orders__sep" aria-hidden="true" />
        <OrderButton
          keyName="V"
          title={state.check ? 'Vérification…' : unchecked > 0 ? `Vérifier (${unchecked})` : 'Vérifier'}
          detail={state.check ? `encore ${seconds(Math.ceil(state.check.left))}` : unchecked > 0 ? `${seconds(checkSeconds(unchecked))} · ${checkCost(unchecked)} crédits` : 'rien à vérifier'}
          tone={canDeliver && unchecked > 0 ? 'cyan' : 'secondary'}
          disabled={state.check !== null || unchecked === 0 || free <= 0}
          onClick={onCheck}
        />
        <OrderButton keyName="L" title="Livrer" detail={canDeliver ? (unchecked > 0 ? 'sans tout vérifier' : 'tout est vérifié') : allDone(state) ? 'après la vérification' : 'il reste du travail'} tone={canDeliver ? 'lime' : 'secondary'} disabled={!canDeliver} onClick={onDeliver} />
      </div>
    </section>
  );
}

/** Dernière nouvelle du chantier, toujours au même endroit. */
function Log({ state, paused }: { state: SwarmState; paused: boolean }) {
  const last = state.events[state.events.length - 1];
  return (
    <p className={`swarm__log swarm__log--${paused ? 'pause' : (last?.kind ?? 'info')}`} role="status">
      <Icon name={paused ? 'pause' : last?.kind === 'alerte' ? 'warning' : last?.kind === 'bien' ? 'check' : 'chat'} size={12} />
      <span>{paused ? 'Pause : le temps est arrêté, mais tu peux donner des ordres.' : (last?.text ?? 'À toi de jouer : choisis une tâche prête, puis un modèle.')}</span>
    </p>
  );
}

function OrderButton({ keyName, title, detail, tone, disabled, onClick }: { keyName: string; title: string; detail: string; tone: 'gold' | 'secondary' | 'cyan' | 'lime' | 'danger'; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`order order--${tone}`} disabled={disabled} onClick={onClick}>
      <kbd className="key">{keyName}</kbd>
      <span className="order__title">{title}</span>
      <span className="order__detail">{detail}</span>
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Compte rendu d'un projet                                            */
/* ------------------------------------------------------------------ */

function Report({ state, onNext }: { state: SwarmState; onNext: () => void }) {
  const { save } = useGame();
  const report = state.reports[state.reports.length - 1];
  const def = missionOf(state);
  if (!report) return null;
  const lastOne = state.mission + 1 >= MISSIONS.length;
  return (
    <section className="swarm__report">
      <BobSprite pieces={ownedPieces(save).map((p) => p.id)} mood={!report.delivered ? 'sad' : report.hidden > 0 ? 'confused' : 'proud'} scale={5} />
      <div>
        <h2>
          <T>{def.title}</T> : {report.delivered ? 'livré' : 'pas livré à temps'}
        </h2>
        <ul className="swarm__parts">
          {report.parts.map((p) => (
            <li key={p.label} className={p.points < 0 ? 'swarm__part--bad' : ''}>
              <span>{p.label}</span>
              <b>{p.points > 0 ? `+${p.points}` : p.points}</b>
            </li>
          ))}
          <li className="swarm__total">
            <span>Total du projet</span>
            <b>{report.points}</b>
          </li>
        </ul>
        <p className="muted">
          {report.seconds} s · {report.credits} crédits · {report.found} défaut{report.found > 1 ? 's' : ''} repéré{report.found > 1 ? 's' : ''} · {report.conflicts} conflit{report.conflicts > 1 ? 's' : ''}
        </p>
        <button type="button" className="btn" onClick={onNext} ref={focusOnArrival}>
          <Icon name={lastOne ? 'flag' : 'play'} size={12} /> {lastOne ? 'Voir le bilan' : 'Projet suivant'}
        </button>
      </div>
    </section>
  );
}
