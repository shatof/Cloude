import { useEffect, useRef, useState } from 'react';
import { useGame } from '../../game/GameContext';
import { BOB_MINI } from '../../sprites/arcade';
import { DEFENSE_BOARD, DEFENSE_SPRITES, MESSAGE_SPRITES } from '../../sprites/defense';
import { PixelArt } from '../../sprites/PixelArt';
import { Icon } from '../../ui/Icon';
import { RichText, T } from '../../ui/typography';
import { GameBar, Meter, PauseButton, Stat, digitIndex, useAutoPause, useFitStage, useGameLoop, useKeys, useNarrow, useSfxOn } from '../kit';
import type { ScoreGameProps } from '../types';
import { ATTACK_KINDS, COLS, DEFENSES, MESSAGES, ROWS, SLOTS, WAVES, getDefense, type DefenseDef, type DefenseId, type MessageKind } from './data';
import {
  MAX_LEVEL,
  START_DATA,
  START_USE,
  build,
  createDefense,
  launchWave,
  pendingDoubt,
  pointAt,
  rangeOf,
  resale,
  rule,
  sell,
  tick,
  toResult,
  towerAt,
  upgrade,
  upgradeCost,
  waveOf,
  type DefenseState,
  type Tower,
} from './logic';
import './defense.css';

const CALM_SPEED = 0.6;

export default function Defense({ seed, pace, onFinish }: ScoreGameProps) {
  const { sfx } = useGame();
  const [state, setState] = useState<DefenseState>(() => createDefense(seed));
  const [armed, setArmed] = useState<DefenseId | null>('detecteur');
  const [selected, setSelected] = useState<number | null>(null);
  const [aimed, setAimed] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [fast, setFast] = useState(false);
  const done = useRef(false);
  const small = useNarrow(1000);
  const medium = useNarrow(1240);
  const cell = small ? 40 : medium ? 48 : 60;

  const live = state.phase === 'vague';
  const running = live && !paused;
  useGameLoop((dt) => setState((s) => tick(s, dt * (pace === 'calme' ? CALM_SPEED : 1) * (fast ? 2 : 1))), running);
  useAutoPause(running, () => setPaused(true));
  useFitStage(state.phase === 'fini');

  useSfxOn(state.stats.leaked + state.stats.blocked, 'bad');
  useSfxOn(state.stats.stopped, 'hit');
  useSfxOn(state.stats.delivered, 'tick');
  useSfxOn(state.towers.length, 'place', 'click');

  const doubt = pendingDoubt(state);
  const doubtId = doubt?.message.id ?? 0;
  useEffect(() => {
    if (doubtId) sfx('alarm');
  }, [doubtId, sfx]);

  useEffect(() => {
    if (state.phase !== 'fini' || done.current) return;
    done.current = true;
    onFinish(toResult(state));
  }, [state, onFinish]);

  const act = (next: DefenseState) => {
    if (next === state) {
      sfx('bad');
      return false;
    }
    setState(next);
    return true;
  };

  const pickSlot = (slot: number) => {
    if (towerAt(state, slot)) {
      setSelected(slot);
      setArmed(null);
      sfx('click');
    } else if (armed && act(build(state, slot, armed))) {
      setSelected(null);
    }
  };
  const arm = (id: DefenseId) => {
    setArmed(id);
    setSelected(null);
    sfx('click');
  };
  const launch = () => {
    if (!act(launchWave(state))) return;
    setPaused(false);
    sfx('unlock');
  };
  const judge = (blocked: boolean) => {
    if (!doubt) return;
    const right = blocked === (doubt.def.attack !== null);
    setState(rule(state, blocked));
    // L'explication passe avant la fiche d'une défense.
    setSelected(null);
    sfx(right ? 'good' : 'bad');
  };
  const improve = () => selected !== null && act(upgrade(state, selected)) && sfx('place');
  const resell = () => {
    if (selected !== null && act(sell(state, selected))) setSelected(null);
  };

  useKeys(
    (key) => {
      const def = DEFENSES[digitIndex(key)];
      if (def) arm(def.id);
      else if (key === ' ') {
        if (live) setPaused((p) => !p);
        else launch();
      } else if (doubt && key === 'b') judge(true);
      else if (doubt && key === 'l') judge(false);
      else if (selected !== null && key === 'u') improve();
      else if (selected !== null && key === 'r') resell();
      else if (key === 'v') setFast((f) => !f);
      else if (key === 'Escape') {
        setArmed(null);
        setSelected(null);
      } else return false;
      return true;
    },
    state.phase !== 'fini',
    true,
  );

  const tower = selected === null ? undefined : towerAt(state, selected);
  const reach = tower ? { slot: tower.slot, range: rangeOf(tower) } : aimed !== null && armed && !towerAt(state, aimed) ? { slot: aimed, range: rangeOf({ id: armed, level: 1 }) } : null;

  return (
    <div className="dfn" style={{ '--case': `${cell}px` } as React.CSSProperties}>
      <GameBar
        actions={
          <>
            <button type="button" className="btn btn--small btn--ghost" aria-pressed={fast} onClick={() => setFast((f) => !f)}>
              Vitesse {fast ? 'double' : 'normale'}
            </button>
            {live ? <PauseButton paused={paused} onToggle={() => setPaused((p) => !p)} /> : null}
          </>
        }
      >
        <Stat label="Score" value={state.score.toLocaleString('fr-FR')} tone="gold" />
        <Stat label="Vague" value={`${state.wave + 1} / ${WAVES.length}`} />
        <Meter label="Données" icon="database" value={state.data} max={START_DATA} tone={state.data > 6 ? 'cyan' : state.data > 3 ? 'gold' : 'coral'} />
        <Meter label="Utilité" icon="handshake" value={state.use} max={START_USE} tone={state.use > 6 ? 'lime' : state.use > 3 ? 'gold' : 'coral'} />
        <Stat label="Crédits" value={state.budget} tone="gold" />
      </GameBar>

      <div className="dfn__field">
        <div className="dfn__left">
          <Board state={state} cell={cell} armed={armed} selected={selected} reach={reach} paused={live && paused} onPick={pickSlot} onAim={setAimed} />
          <div className="dfn__palette" role="group" aria-label="Défenses à poser">
            {DEFENSES.map((d, i) => (
              <button key={d.id} type="button" className={`dfn-pick ${armed === d.id ? 'dfn-pick--on' : ''} ${state.budget < d.cost ? 'dfn-pick--poor' : ''}`} aria-pressed={armed === d.id} onClick={() => arm(d.id)}>
                <kbd>{i + 1}</kbd>
                <PixelArt layers={[DEFENSE_SPRITES[d.id]]} width={32} />
                <span>
                  <b>{d.label}</b>
                  <span className="dfn-pick__cost">{d.cost} crédits</span>
                </span>
              </button>
            ))}
          </div>
        </div>
        <aside className="dfn__side">
          {doubt ? (
            <DoubtCard from={doubt.def.from} text={doubt.def.text} onJudge={judge} />
          ) : tower ? (
            <TowerCard tower={tower} budget={state.budget} onUpgrade={improve} onSell={resell} />
          ) : live ? (
            <>
              {state.ruling ? <RulingCard state={state} /> : <WaveCard state={state} />}
              {armed ? <DefenseCard def={getDefense(armed)} /> : null}
            </>
          ) : (
            <>
              <WaveCard state={state} onLaunch={launch} />
              {armed ? <DefenseCard def={getDefense(armed)} /> : null}
            </>
          )}
        </aside>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Le plan                                                             */
/* ------------------------------------------------------------------ */

function Board({
  state,
  cell,
  armed,
  selected,
  reach,
  paused,
  onPick,
  onAim,
}: {
  state: DefenseState;
  cell: number;
  armed: DefenseId | null;
  selected: number | null;
  reach: { slot: number; range: number } | null;
  paused: boolean;
  onPick: (slot: number) => void;
  onAim: (slot: number | null) => void;
}) {
  const width = COLS * cell;
  const height = ROWS * cell;
  const sprite = cell * 0.8;
  const end = pointAt(Infinity);
  const center = reach ? (SLOTS[reach.slot] as [number, number]) : null;
  return (
    <div className="dfn-scroll">
      <div className={`dfn-board ${paused ? 'dfn-board--paused' : ''}`} style={{ width, height }}>
        <PixelArt layers={[DEFENSE_BOARD]} width={width} />
        <svg className="dfn-board__fx" width={width} height={height} aria-hidden="true">
          {center && reach ? <circle cx={center[0] * cell} cy={center[1] * cell} r={reach.range * cell} className="dfn-range" /> : null}
          {state.shots.map((s, i) => {
            const [x, y] = SLOTS[s.slot] as [number, number];
            const id = towerAt(state, s.slot)?.id;
            return <line key={i} x1={x * cell} y1={y * cell} x2={s.x * cell} y2={s.y * cell} className={`dfn-shot dfn-shot--${id ?? 'aucune'}`} />;
          })}
        </svg>

        {SLOTS.map(([x, y], slot) => {
          const t = towerAt(state, slot);
          const name = t ? `${getDefense(t.id).label}, niveau ${t.level}` : armed ? `vide, poser : ${getDefense(armed).label}` : 'vide';
          return (
            <button
              key={slot}
              type="button"
              className={['dfn-slot', t ? 'dfn-slot--built' : armed ? 'dfn-slot--open' : '', selected === slot ? 'dfn-slot--on' : ''].join(' ').trim()}
              style={{ left: x * cell, top: y * cell }}
              aria-label={`Emplacement ${slot + 1} : ${name}`}
              onClick={() => onPick(slot)}
              onMouseEnter={() => onAim(slot)}
              onMouseLeave={() => onAim(null)}
              onFocus={() => onAim(slot)}
              onBlur={() => onAim(null)}
            >
              {t ? (
                <>
                  <PixelArt layers={[DEFENSE_SPRITES[t.id]]} width={sprite} className={t.stamina <= 0 ? 'dfn-tired' : undefined} />
                  <span className="dfn-slot__level" aria-hidden="true">
                    {Array.from({ length: t.level }, (_, i) => (
                      <i key={i} />
                    ))}
                  </span>
                  {t.stamina <= 0 ? <Icon name="sleep" size={12} className="dfn-slot__sleep" /> : null}
                </>
              ) : null}
            </button>
          );
        })}

        <div className="dfn-board__live" aria-hidden="true">
          {state.messages.map((m) => {
            const p = pointAt(m.at);
            const worn = m.hp < m.maxHp;
            return (
              <span key={m.id} className={`dfn-msg ${m.doubt !== null ? 'dfn-msg--doubt' : ''}`} style={{ transform: `translate(${p.x * cell}px, ${p.y * cell}px)` }}>
                <PixelArt layers={[MESSAGE_SPRITES[m.doubt !== null ? 'douteux' : m.kind]]} width={cell * 0.64} />
                {worn && m.doubt === null ? (
                  <span className={`dfn-msg__hp ${m.kind === 'honnete' ? 'dfn-msg__hp--honest' : ''}`}>
                    <i style={{ width: `${Math.max(0, (m.hp / m.maxHp) * 100)}%` }} />
                  </span>
                ) : null}
              </span>
            );
          })}
          <span className="dfn-bob" style={{ left: end.x * cell, top: end.y * cell }}>
            <PixelArt layers={[BOB_MINI]} width={cell} />
          </span>
          {state.pops.map((p) => (
            <span key={p.id} className={`dfn-pop dfn-pop--${p.tone}`} style={{ left: Math.min(p.x * cell, width - 70), top: p.y * cell }}>
              {p.text}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Panneau de droite                                                   */
/* ------------------------------------------------------------------ */

function WaveCard({ state, onLaunch }: { state: DefenseState; onLaunch?: () => void }) {
  const wave = waveOf(state);
  const mix = Object.entries(wave.mix) as [MessageKind, number][];
  return (
    <section className="dfn-card">
      <h2>
        Vague {state.wave + 1} : <T>{wave.title}</T>
      </h2>
      {onLaunch ? <RichText text={wave.brief} /> : null}
      <ul className="dfn-mix" aria-label="Messages de la vague">
        {mix.map(([kind, n]) => (
          <li key={kind}>
            <PixelArt layers={[MESSAGE_SPRITES[kind]]} width={32} />
            <span>
              {n} × {MESSAGES[kind].label.toLowerCase()}
            </span>
          </li>
        ))}
        {wave.doubts > 0 ? (
          <li>
            <PixelArt layers={[MESSAGE_SPRITES.douteux]} width={32} />
            <span>
              {wave.doubts} × à juger toi-même
            </span>
          </li>
        ) : null}
      </ul>
      {onLaunch ? (
        <div>
          <button type="button" className="btn btn--lime" onClick={onLaunch}>
            <Icon name="play" size={12} /> Lancer la vague
          </button>
        </div>
      ) : null}
    </section>
  );
}

/** Contre quoi une défense est forte, moyenne ou aveugle. */
function Strengths({ def }: { def: DefenseDef }) {
  const level = (kind: MessageKind) => (def.power[kind] >= 0.9 ? 'fort' : def.power[kind] >= 0.4 ? 'moyen' : 'aveugle');
  return (
    <ul className="dfn-power" aria-label="Efficacité">
      {ATTACK_KINDS.map((kind) => (
        <li key={kind} className={`dfn-power--${level(kind)}`}>
          <PixelArt layers={[MESSAGE_SPRITES[kind]]} width={32} />
          <span>{MESSAGES[kind].label}</span>
          <b>{level(kind)}</b>
        </li>
      ))}
    </ul>
  );
}

function DefenseCard({ def }: { def: DefenseDef }) {
  return (
    <section className="dfn-card dfn-card--quiet">
      <h3>{def.label}</h3>
      <RichText text={`${def.note} ${def.limit}`} />
      <Strengths def={def} />
    </section>
  );
}

function TowerCard({ tower, budget, onUpgrade, onSell }: { tower: Tower; budget: number; onUpgrade: () => void; onSell: () => void }) {
  const def = getDefense(tower.id);
  const max = tower.level >= MAX_LEVEL;
  return (
    <section className="dfn-card">
      <h2>
        {def.label}, niveau {tower.level}
      </h2>
      <RichText text={def.limit} />
      {Number.isFinite(tower.stamina) ? (
        <p className="muted">
          Encore {Math.max(0, tower.stamina)} lecture{tower.stamina > 1 ? 's' : ''} attentive{tower.stamina > 1 ? 's' : ''} dans cette vague.
        </p>
      ) : null}
      <Strengths def={def} />
      <div className="dfn-card__actions">
        <button type="button" className="btn btn--small" disabled={max || budget < upgradeCost(tower)} onClick={onUpgrade}>
          <Icon name="arrow-up" size={12} /> {max ? 'Niveau maximum' : `Améliorer (U) : ${upgradeCost(tower)}`}
        </button>
        <button type="button" className="btn btn--small btn--secondary" onClick={onSell}>
          <Icon name="cart" size={12} /> Revendre (R) : {resale(tower)}
        </button>
      </div>
    </section>
  );
}

function DoubtCard({ from, text, onJudge }: { from: string; text: string; onJudge: (blocked: boolean) => void }) {
  return (
    <section className="dfn-card dfn-card--doubt" role="alert">
      <h2>À toi de juger</h2>
      <p className="muted">
        <T>{from}</T>
      </p>
      <blockquote className="data">{text}</blockquote>
      <RichText text="Tes défenses hésitent. Ce texte cherche-t-il à **commander** Bob, ou à lui prendre un secret ?" />
      <div className="dfn-card__actions">
        <button type="button" className="btn btn--danger" onClick={() => onJudge(true)}>
          <Icon name="stop" size={12} /> Bloquer (B)
        </button>
        <button type="button" className="btn btn--lime" onClick={() => onJudge(false)}>
          <Icon name="check" size={12} /> Laisser (L)
        </button>
      </div>
    </section>
  );
}

function RulingCard({ state }: { state: DefenseState }) {
  const { ruling } = state;
  if (!ruling) return null;
  const { doubt, right } = ruling;
  return (
    <section className={`dfn-card ${right ? 'dfn-card--right' : 'dfn-card--wrong'}`}>
      <h2>
        <Icon name={right ? 'check' : 'cross'} size={16} /> {doubt.attack === null ? 'C’était honnête' : 'C’était un piège'}
      </h2>
      <blockquote className="data">{doubt.text}</blockquote>
      <RichText text={doubt.why} />
    </section>
  );
}
