import { useEffect, useRef, useState } from 'react';
import { useGame } from '../../game/GameContext';
import { ownedPieces } from '../../game/state';
import { RAIN } from '../../sprites/arcade';
import { BobSprite } from '../../sprites/BobSprite';
import { spriteDataUri } from '../../sprites/pixel';
import { focusOnArrival } from '../../ui/focus';
import { Icon } from '../../ui/Icon';
import { RichText, T } from '../../ui/typography';
import { GameBar, Meter, PauseButton, PauseVeil, Stat, digitIndex, useAutoPause, useFitStage, useGameLoop, useKeys, useSettled } from '../kit';
import type { ScoreGameProps } from '../types';
import {
  LANES,
  MAX_COHERENCE,
  ROWS_PER_WAVE,
  WAVES,
  advance,
  createPluie,
  currentRow,
  drop,
  moveTo,
  multiplier,
  shownProbability,
  startWave,
  step,
  toResult,
  type Catch,
  type PluieState,
  type Row,
} from './logic';
import { SEARCH, type TokenKind, type TokenOption } from './rows';
import './pluie.css';

/** Trajet d'un token, du haut de l'écran au panier de Bob (en pixels). */
const TRAVEL = 156;
const RAIN_URI = `url("${spriteDataUri(RAIN)}")`;

export default function Pluie({ seed, pace, onFinish }: ScoreGameProps) {
  const { save, sfx } = useGame();
  const [state, setState] = useState<PluieState>(() => createPluie(seed));
  const [paused, setPaused] = useState(false);
  const done = useRef(false);

  useFitStage(state.phase === 'vague');
  const settled = useSettled(state.phase === 'vague');
  const running = !paused && (state.phase === 'lecture' || state.phase === 'chute' || state.phase === 'bilan');
  useGameLoop((dt) => setState((s) => step(s, dt, pace)), running);
  useAutoPause(running, () => setPaused(true));

  // Bruitages : un par événement, jamais à chaque image.
  const lastId = state.last?.id ?? 0;
  useEffect(() => {
    if (!state.last) return;
    const { option } = state.last;
    if (option.kind === 'best') sfx(state.combo > 1 && multiplier(state.combo) > multiplier(state.combo - 1) ? 'combo' : 'pickup');
    else if (option.kind === 'ok') sfx('place');
    else sfx(state.coherence <= 1 ? 'alarm' : 'bad');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastId]);
  useEffect(() => {
    if (state.swapped) sfx('hit');
  }, [state.swapped, sfx]);

  useEffect(() => {
    if (state.phase !== 'fini' || done.current) return;
    done.current = true;
    onFinish(toResult(state));
  }, [state, onFinish]);

  const move = (lane: number) => {
    const next = moveTo(state, lane);
    if (next !== state) sfx('tick');
    setState((s) => moveTo(s, lane));
  };
  const go = () => {
    // Espace, pressé pour finir une vague, ne doit pas faire sauter la consigne de la suivante.
    if (state.phase === 'vague' && !settled()) return;
    setState((s) => (s.phase === 'vague' ? startWave(s) : s.phase === 'bilan' ? advance(s) : drop(s)));
  };

  useKeys(
    (key, repeat) => {
      if (key === 'p' || key === 'Escape') {
        if (state.phase !== 'vague') setPaused((p) => !p);
        return true;
      }
      if (paused) return false;
      if (key === 'ArrowLeft') move(state.bob - 1);
      else if (key === 'ArrowRight') move(state.bob + 1);
      else if (key === 'ArrowDown' || key === ' ') {
        if (!repeat) go();
      }
      else if (key === 'Enter' && (state.phase === 'vague' || state.phase === 'bilan')) go();
      else if (digitIndex(key) >= 0 && digitIndex(key) < LANES) move(digitIndex(key));
      else return false;
      return true;
    },
    true,
    !paused,
  );

  const row = currentRow(state);
  const wave = WAVES[row.wave] as (typeof WAVES)[number];
  return (
    <div className="pluie">
      <GameBar actions={state.phase === 'vague' ? null : <PauseButton paused={paused} onToggle={() => setPaused((p) => !p)} />}>
        <Stat label="Score" value={state.score.toLocaleString('fr-FR')} tone="gold" />
        <Stat label="Série" value={`${state.combo} (× ${multiplier(state.combo)})`} tone={state.combo >= 4 ? 'lime' : 'steel'} />
        <Meter label="Cohérence du texte" icon="heart" value={state.coherence} max={MAX_COHERENCE} tone={state.coherence > 3 ? 'lime' : state.coherence > 1 ? 'gold' : 'coral'} />
        <Stat label={`Vague ${row.wave + 1} sur ${WAVES.length}`} value={`Phrase ${(state.index % ROWS_PER_WAVE) + 1} / ${ROWS_PER_WAVE}`} />
      </GameBar>

      {state.phase === 'vague' ? (
        <section className="pluie__wave">
          <h2>{wave.title}</h2>
          <RichText text={wave.brief} />
          {wave.hot > 0 && row.wave === 0 ? (
            <p className="pluie__legend">
              <Icon name="thermometer" size={24} />
              <span>
                Rangée chaude : à mi-chute, <b>deux tokens échangent leur place</b>. Suis le bon des yeux, ou fais-le tomber avant.
              </span>
            </p>
          ) : null}
          <button type="button" className="btn" onClick={go} ref={focusOnArrival}>
            <Icon name="play" size={12} /> Lancer la vague
          </button>
        </section>
      ) : (
        <>
          <Screen row={row} caught={state.last} />
          <Board state={state} row={row} pieces={ownedPieces(save).map((p) => p.id)} onLane={(lane) => (lane === state.bob || state.phase === 'bilan' ? go() : move(lane))} />
          <Verdict row={row} caught={state.last} coherence={state.coherence} />
        </>
      )}
      {paused ? (
        <PauseVeil onResume={() => setPaused(false)}>
          <p className="muted">La phrase t’attend. Rien ne tombe pendant la pause.</p>
        </PauseVeil>
      ) : null}
    </div>
  );
}

/** Le texte en train de s'écrire. */
function Screen({ row, caught }: { row: Row; caught: Catch | null }) {
  const glued = /[’']$/.test(row.prompt);
  return (
    <section className="pluie__screen" aria-label="Phrase à compléter">
      {row.context ? (
        <p className="pluie__context">
          <span className="pluie__tag">Contexte</span>
          <span>
            <T>{row.context}</T>
          </span>
        </p>
      ) : null}
      <p className="pluie__prompt">
        <T>{row.prompt}</T>
        {glued ? '' : ' '}
        {caught ? <TokenText option={caught.option} className={`pluie__written pluie__written--${caught.option.kind}`} /> : <span className="pluie__caret" aria-hidden="true" />}
      </p>
    </section>
  );
}

function TokenText({ option, className }: { option: TokenOption; className?: string }) {
  return (
    <span className={className}>
      {option.text === SEARCH ? <Icon name="magnifier" size={12} /> : null}
      {option.text}
    </span>
  );
}

function percent(p: number): string {
  return p < 1 ? '< 1 %' : `${Math.round(p)} %`;
}

function Board({ state, row, pieces, onLane }: { state: PluieState; row: Row; pieces: string[]; onLane: (lane: number) => void }) {
  const over = state.phase === 'bilan';
  const top = Math.max(...row.options.map((x) => shownProbability(row, x)));
  const mood = !over ? 'neutral' : state.last?.option.kind === 'best' ? 'happy' : state.last?.option.kind === 'ok' ? 'thinking' : 'confused';
  return (
    <div className={`pluie__board ${row.hot ? 'pluie__board--hot' : ''}`} style={{ backgroundImage: RAIN_URI }}>
      {row.hot ? (
        <p className="pluie__hot">
          <Icon name="thermometer" size={16} /> Température haute
        </p>
      ) : null}
      {state.lanes.map((n, lane) => {
        const option = row.options[n] as TokenOption;
        const p = shownProbability(row, option);
        const best = option.kind === 'best';
        const mine = lane === state.bob;
        return (
          <button key={lane} type="button" className={`pluie__lane ${mine ? 'pluie__lane--mine' : ''}`} onClick={() => onLane(lane)} aria-label={`Colonne ${lane + 1} : ${option.text}${over ? `, ${percent(p)}` : ''}`} aria-pressed={mine}>
            <kbd className="pluie__num">{lane + 1}</kbd>
            {over ? (
              <span className={`pluie__proba ${best ? 'pluie__proba--best' : mine ? `pluie__proba--${option.kind}` : ''}`}>
                <span className="pluie__name">{option.text}</span>
                <b>{percent(p)}</b>
                <span className="pluie__bar" style={{ height: `${Math.max(3, (p / top) * 76)}px` }} />
                <span className="pluie__why">{best ? 'à attraper' : option.kind === 'invente' ? 'inventé' : option.kind === 'ok' ? 'plausible' : ''}</span>
              </span>
            ) : null}
          </button>
        );
      })}
      <div className="pluie__tokens" aria-hidden="true">
        {row.options.map((option, n) => {
          const lane = state.lanes.indexOf(n);
          const caught = over && lane === state.bob;
          return (
            <span
              key={option.text}
              className={`pluie__token ${option.text === SEARCH ? 'pluie__token--search' : ''} ${caught ? 'pluie__token--caught' : over ? 'pluie__token--missed' : ''}`}
              style={{ left: `${lane * 25}%`, transform: `translateY(${over && !caught ? TRAVEL + 110 : Math.round(state.y * TRAVEL)}px)` }}
            >
              <TokenText option={option} />
            </span>
          );
        })}
      </div>
      <div className="pluie__bob" style={{ left: `${state.bob * 25}%` }} aria-hidden="true">
        <span className="pluie__basket" />
        <BobSprite pieces={pieces} mood={mood} scale={2} />
      </div>
    </div>
  );
}

const TITLES: Record<TokenKind, string> = { best: 'Bien vu', ok: 'Plausible, sans plus', bad: 'Improbable', invente: 'Réponse inventée' };

function explain(row: Row, kind: TokenKind): string {
  if (row.note && (row.wave > 0 || kind === 'best')) return row.note;
  if (kind === 'best') return row.hot ? 'Le plus probable. À température haute, les écarts se resserrent : le tirage devient plus aventureux.' : 'C’est la suite la plus probable après ces mots.';
  if (kind === 'ok') return row.wave === 2 ? 'Prudent, mais la réponse était écrite dans le contexte.' : 'Possible, mais un autre token avait plus de chances.';
  if (kind === 'invente') return 'Ça sonne juste, mais rien dans le contexte ne le dit.';
  return row.context ? 'Avec ce contexte, ce token n’a presque aucune chance.' : 'Ce token n’arrive presque jamais après ces mots.';
}

function Verdict({ row, caught, coherence }: { row: Row; caught: Catch | null; coherence: number }) {
  return (
    <div className="pluie__verdict" aria-live="polite">
      {caught ? (
        <div className={`feedback-line feedback-line--${caught.option.kind === 'best' ? 'good' : caught.option.kind === 'ok' ? 'mid' : 'bad'}`}>
          <Icon name={caught.option.kind === 'best' ? 'check-circle' : caught.option.kind === 'ok' ? 'thought' : 'cross'} size={24} />
          <div>
            <p>
              <b>{TITLES[caught.option.kind]}</b>
              {caught.gained > 0 ? <span className="pluie__gain">+{caught.gained}</span> : null}
              {caught.healed ? <span className="pluie__gain">+1 cohérence</span> : null}
            </p>
            <RichText text={coherence <= 0 ? 'Le texte n’a plus ni queue ni tête : la partie s’arrête.' : explain(row, caught.option.kind)} />
          </div>
        </div>
      ) : (
        <p className="muted pluie__help">Flèches pour déplacer Bob, bas ou Espace pour faire tomber. Probabilités simulées pour le jeu.</p>
      )}
    </div>
  );
}
