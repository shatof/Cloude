import { useEffect, useMemo, useRef, useState } from 'react';
import { useGame } from '../../game/GameContext';
import { ownedPieces } from '../../game/state';
import { BobSprite } from '../../sprites/BobSprite';
import { OBSTACLE_SPRITES } from '../../sprites/obstacles';
import { PixelArt } from '../../sprites/PixelArt';
import type { Sprite } from '../../sprites/pixel';
import { focusInPlace } from '../../ui/focus';
import { Icon } from '../../ui/Icon';
import { RichText, T } from '../../ui/typography';
import { GameBar, Meter, StepTitle, digitIndex, useFitStage, useKeys, useSettled } from '../kit';
import type { ScoreGameProps } from '../types';
import { KIND_LABELS, cardDef, type CardDef, type PowerId } from './cards';
import {
  HEAVY,
  MAX_CONTEXT,
  MAX_TRUST,
  SATURATED,
  START_PICKS,
  canPlay,
  chooseReward,
  chooseStart,
  contextPenalty,
  createMission,
  currentIntent,
  endTurn,
  playCard,
  takePause,
  toResult,
  tokensOf,
  workOf,
  type Fight,
  type MissionState,
} from './logic';
import { OBSTACLES, PATH, type Intent, type ObstacleDef } from './obstacles';
import './mission.css';

const POWER_LABELS: Record<PowerId, string> = {
  boucle: 'Boucle : 4 de travail par tour',
  mcp: 'MCP : travail +2, −3k',
  consignes: 'Consignes : 4 de vérification par tour',
  architecture: 'Architecture : +1 énergie',
};

export default function Mission({ seed, onFinish }: ScoreGameProps) {
  const { save, sfx } = useGame();
  const pieces = useMemo(() => ownedPieces(save).map((p) => p.id), [save]);
  const [state, setState] = useState<MissionState>(() => createMission(seed, save.settings.unlockAll && save.pieces.length < 5 ? [] : save.pieces));
  const done = useRef(false);
  useFitStage(`${state.node}-${state.stage}`);
  const settled = useSettled(`${state.node}-${state.stage}`);

  useEffect(() => {
    if (state.stage !== 'fin' || done.current) return;
    done.current = true;
    const id = window.setTimeout(() => onFinish(toResult(state)), 700);
    return () => {
      window.clearTimeout(id);
      done.current = false;
    };
  }, [state, onFinish]);

  const play = (uid: number) => {
    if (!settled()) return;
    const next = playCard(state, uid);
    if (next === state) {
      sfx('bad');
      return;
    }
    sfx(next.events.some((e) => e.kind === 'debordement') ? 'alarm' : next.stage === 'recompense' || next.stage === 'fin' ? 'victory' : next.events.some((e) => e.kind === 'travail') ? 'hit' : 'place');
    setState(next);
  };

  const finishTurn = () => {
    if (!settled()) return;
    const next = endTurn(state);
    if (next === state) return;
    sfx(next.events.some((e) => e.kind === 'debordement') ? 'alarm' : next.events.some((e) => e.kind === 'doute') ? 'bad' : 'page');
    setState(next);
  };

  useKeys((key) => {
    if (state.stage !== 'obstacle' || !state.fight) return false;
    if (key === 'e') {
      finishTurn();
      return true;
    }
    const card = state.fight.hand[digitIndex(key)];
    if (!card) return false;
    play(card.uid);
    return true;
  });

  const penalty = contextPenalty(state.context);
  return (
    <div className="mis">
      <GameBar>
        <Meter label="Confiance du client" icon="heart" value={state.trust} max={MAX_TRUST} tone={state.trust > 15 ? 'lime' : state.trust > 7 ? 'gold' : 'coral'} />
        <div className="mis__context">
          <Meter label="Contexte" icon="gauge" value={state.context} max={MAX_CONTEXT} marks={[HEAVY / 100, SATURATED / 100]} tone={state.context >= SATURATED ? 'coral' : state.context >= HEAVY ? 'gold' : 'cyan'} text={`${state.context}k / ${MAX_CONTEXT}k`} />
          <p className={penalty > 0 ? 'mis__penalty' : 'muted'}>{penalty > 0 ? `${state.context >= SATURATED ? 'Saturé' : 'Chargé'} : −${penalty} par passe de travail` : 'Pleine efficacité jusqu’à 60k'}</p>
        </div>
        <Path state={state} />
      </GameBar>

      {state.stage === 'depart' ? <StartPicker state={state} onStart={(ids) => { sfx('unlock'); setState(chooseStart(state, ids)); }} /> : null}
      {state.stage === 'obstacle' && state.fight ? <Arena state={state} fight={state.fight} pieces={pieces} onPlay={play} onEndTurn={finishTurn} /> : null}
      {state.stage === 'recompense' ? <Reward state={state} onChoose={(id) => { if (!settled()) return; sfx(id ? 'pickup' : 'page'); setState(chooseReward(state, id)); }} /> : null}
      {state.stage === 'pause' ? <Pause state={state} onChoose={(c) => { if (!settled()) return; sfx('good'); setState(takePause(state, c)); }} /> : null}
      {state.stage === 'fin' ? (
        <div className="mis__end" role="status">
          <BobSprite pieces={pieces} mood={state.won ? 'proud' : 'sad'} scale={6} />
          <h2>{state.won ? 'Livré !' : 'Le client a perdu confiance'}</h2>
        </div>
      ) : null}
    </div>
  );
}

function Path({ state }: { state: MissionState }) {
  return (
    <ol className="mis__path" aria-label="Trajet de la mission">
      {PATH.map((n, i) => {
        const last = i === PATH.length - 1;
        const label = n.kind === 'pause' ? 'Point d’étape' : last ? 'Livraison' : `Obstacle ${PATH.slice(0, i + 1).filter((p) => p.kind === 'obstacle').length}`;
        const status = i < state.node ? 'done' : i === state.node && state.stage !== 'depart' ? 'now' : 'todo';
        return (
          <li key={i} className={`mis__node mis__node--${status}`} aria-current={status === 'now' ? 'step' : undefined} title={label}>
            <Icon name={status === 'done' ? 'check' : n.kind === 'pause' ? 'home' : last ? 'flag' : 'sword'} size={12} title={`${label}${status === 'done' ? ', fait' : ''}`} />
          </li>
        );
      })}
    </ol>
  );
}

/* ------------------------------------------------------------------ */
/* Cartes                                                              */
/* ------------------------------------------------------------------ */

function CardFace({ card, fight, context, count }: { card: CardDef; fight?: Fight | null; context?: number; count?: number }) {
  const tokens = tokensOf(card, fight ?? null);
  const base = (card.effect.work ?? 0) * (card.effect.hits ?? 1);
  const real = fight && card.effect.work ? workOf(card, fight, context ?? 0) : base;
  return (
    <>
      <span className={`mcard__head mcard__head--${card.kind}`}>
        <span className="mcard__cost">
          <Icon name="bolt" size={12} />
          {card.cost}
        </span>
        <span className="mcard__tokens">{tokens > 0 ? `+${tokens}k` : card.effect.clean ? `−${card.effect.clean}k` : card.effect.halve ? '÷ 2' : '0k'}</span>
      </span>
      <span className="mcard__icon">
        <Icon name={card.icon} size={36} />
      </span>
      <span className="mcard__name">
        <T>{card.name}</T>
        {count && count > 1 ? <small> × {count}</small> : null}
      </span>
      <span className="mcard__text">
        <T>{card.text}</T>
        {real !== base ? <span className={real > base ? 'mcard__real mcard__real--up' : 'mcard__real'}>En ce moment : {real}</span> : null}
      </span>
      <span className="mcard__kind">
        {card.junk ? 'Encombrant' : KIND_LABELS[card.kind]}
        {card.once && !card.junk ? ' · 1 fois' : ''}
      </span>
    </>
  );
}

function cardLabel(card: CardDef): string {
  const tokens = card.tokens > 0 ? `, plus ${card.tokens}k tokens` : '';
  return `${card.name}, ${card.cost} énergie${tokens}. ${card.text.replace(/\*\*/g, '')}`;
}

/* ------------------------------------------------------------------ */
/* Obstacle en cours                                                   */
/* ------------------------------------------------------------------ */

const INTENTS: Record<Intent['kind'], { icon: string; text: (n: number) => string }> = {
  doute: { icon: 'warning', text: (n) => `Fait douter le client : −${n} de confiance` },
  bruit: { icon: 'receipt', text: (n) => `Verse ${n}k de bruit dans le contexte` },
  logs: { icon: 'receipt', text: (n) => `Glisse ${n} « log${n > 1 ? 's' : ''} verbeux » dans ta pioche` },
  rechute: { icon: 'loop-ui', text: (n) => `Rechute : +${n} de travail` },
  ampleur: { icon: 'flame', text: (n) => `Prend de l’ampleur : ses doutes gagneront +${n}` },
};

function Arena({ state, fight, pieces, onPlay, onEndTurn }: { state: MissionState; fight: Fight; pieces: string[]; onPlay: (uid: number) => void; onEndTurn: () => void }) {
  const obstacle = OBSTACLES[fight.obstacle] as ObstacleDef;
  const intent = currentIntent(fight);
  const incoming = intent.kind === 'doute' ? Math.max(0, intent.amount - fight.block) : 0;
  const hurt = state.events.some((e) => e.kind === 'doute' || e.kind === 'debordement');
  const struck = state.events.some((e) => e.kind === 'travail');
  const stuck = fight.hand.length > 0 && !fight.hand.some((c) => canPlay(state, c.uid));
  const shakeKey = state.events[state.events.length - 1]?.id ?? 0;
  return (
    <>
      <section className="duel" aria-label={`Obstacle : ${obstacle.name}`}>
        <div className="duel__bob">
          <div key={hurt ? `h${shakeKey}` : 'ok'} className={hurt ? 'mis-shake' : ''}>
            <BobSprite pieces={pieces} mood={hurt ? 'surprised' : state.context >= SATURATED ? 'confused' : struck ? 'happy' : 'neutral'} scale={4} />
          </div>
          <dl className="duel__counters">
            <div className="duel__energy">
              <dt>Énergie</dt>
              <dd>
                <Icon name="bolt" size={24} /> {fight.energy}
              </dd>
            </div>
            <div className={fight.block > 0 ? 'duel__block duel__block--on' : 'duel__block'}>
              <dt>Vérification</dt>
              <dd>
                <Icon name="shield-ui" size={24} /> {fight.block}
              </dd>
            </div>
          </dl>
        </div>

        <div className="duel__mid">
          <ol className="duel__log" aria-live="polite" aria-label="Ce qui vient de se passer">
            {state.events.slice(-3).map((e) => (
              <li key={e.id} className={`duel__event duel__event--${e.kind}`}>
                {e.text}
              </li>
            ))}
          </ol>
          <ul className="duel__powers" aria-label="Effets actifs">
            {fight.powers.map((p) => (
              <li key={p}>{POWER_LABELS[p]}</li>
            ))}
            {fight.double ? <li>Prochain travail : double</li> : null}
            {fight.boost > 0 ? <li>Prochain travail : +{fight.boost}</li> : null}
            {fight.shield ? <li>Bouclier levé</li> : null}
            {fight.energyNext > 0 ? <li>Prochain tour : +{fight.energyNext} énergie</li> : null}
          </ul>
          <button type="button" className={`btn ${stuck || fight.hand.length === 0 ? 'btn--lime' : 'btn--secondary'}`} onClick={onEndTurn}>
            Finir le tour <kbd className="key">E</kbd>
          </button>
          <p className="duel__piles">
            Tour {fight.turn} · pioche {fight.draw.length} · défausse {fight.discard.length}
          </p>
        </div>

        <div className="duel__foe">
          <div className="duel__foe-info">
            <StepTitle>
              <T>{obstacle.name}</T>
            </StepTitle>
            <Meter label="Travail restant" value={fight.work} max={fight.maxWork} tone="coral" />
            <div className="duel__intent">
              <Icon name={INTENTS[intent.kind].icon} size={24} />
              <p>
                <span className="muted">En fin de tour</span>
                <b>{INTENTS[intent.kind].text(intent.amount)}</b>
                {intent.kind === 'doute' && fight.block > 0 ? <span className={incoming === 0 ? 'duel__safe' : ''}>{incoming === 0 ? 'Entièrement couvert' : `Il en restera ${incoming}`}</span> : null}
              </p>
            </div>
          </div>
          <div key={struck ? `s${shakeKey}` : 'calm'} className={struck ? 'mis-shake' : ''}>
            <PixelArt layers={[OBSTACLE_SPRITES[fight.obstacle] as Sprite]} scale={6} title={obstacle.name} />
          </div>
        </div>
      </section>

      <ol className="hand" aria-label="Ta main" style={{ '--n': Math.max(5, fight.hand.length) } as React.CSSProperties}>
        {fight.hand.map((c, i) => {
          const def = cardDef(c.id);
          const ok = canPlay(state, c.uid);
          return (
            <li key={c.uid}>
              <button type="button" className={`mcard ${def.junk ? 'mcard--junk' : ''}`} onClick={() => onPlay(c.uid)} disabled={!ok} aria-label={cardLabel(def)}>
                <CardFace card={def} fight={fight} context={state.context} />
                <kbd className="mcard__key">{i + 1}</kbd>
              </button>
            </li>
          );
        })}
      </ol>
      <RichText className="duel__real" text={obstacle.real} />
      <DeckList state={state} />
    </>
  );
}

function DeckList({ state }: { state: MissionState }) {
  const counts = new Map<string, number>();
  for (const c of state.deck) counts.set(c.id, (counts.get(c.id) ?? 0) + 1);
  return (
    <details className="deck">
      <summary>Voir ton paquet ({state.deck.length} cartes)</summary>
      <ul>
        {[...counts].map(([id, n]) => (
          <li key={id}>
            <Icon name={cardDef(id).icon} size={12} /> {n} × <T>{cardDef(id).name}</T>
          </li>
        ))}
      </ul>
    </details>
  );
}

/* ------------------------------------------------------------------ */
/* Choix entre les obstacles                                           */
/* ------------------------------------------------------------------ */

function StartPicker({ state, onStart }: { state: MissionState; onStart: (ids: string[]) => void }) {
  const [picked, setPicked] = useState<string[]>([]);
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length < START_PICKS ? [...p, id] : p));
  useKeys((key) => {
    const id = state.offers[digitIndex(key)];
    if (!id) return false;
    toggle(id);
    return true;
  });
  const missing = START_PICKS - picked.length;
  const settled = useSettled(picked.length);
  return (
    <section className="mis-choice">
      <div className="mis-choice__head">
        <StepTitle>Équipe Bob : choisis {START_PICKS} cartes de ton harnais</StepTitle>
        {/* La clé remonte le bouton quand l'équipe est complète : il prend alors le focus. */}
        <button
          key={missing > 0 ? 'attente' : 'depart'}
          ref={missing > 0 ? undefined : focusInPlace}
          type="button"
          className="btn"
          disabled={missing > 0}
          onClick={() => {
            if (settled()) onStart(picked);
          }}
        >
          <Icon name="play" size={12} /> {missing > 0 ? `Encore ${missing}` : 'Partir en mission'}
        </button>
      </div>
      <p className="muted">Chaque pièce gagnée dans le parcours donne la sienne. Elles s’ajoutent à dix cartes de base : Coder, Relire, Tester, Chercher, Résumer.</p>
      <div className="mis-choice__grid">
        {state.offers.map((id, i) => {
          const def = cardDef(id);
          const on = picked.includes(id);
          return (
            <button key={id} type="button" className={`mcard ${on ? 'mcard--picked' : ''}`} aria-pressed={on} onClick={() => toggle(id)} disabled={!on && picked.length >= START_PICKS} aria-label={cardLabel(def)}>
              <CardFace card={def} />
              {i < 9 ? <kbd className="mcard__key">{i + 1}</kbd> : null}
            </button>
          );
        })}
      </div>
    </section>
  );
}

function Reward({ state, onChoose }: { state: MissionState; onChoose: (id: string | null) => void }) {
  useKeys((key) => {
    const id = state.offers[digitIndex(key)];
    if (id) onChoose(id);
    return id !== undefined;
  });
  return (
    <section className="mis-choice">
      <StepTitle>Obstacle réglé ! Ajoute une carte à ton paquet</StepTitle>
      <p className="muted">Un petit paquet revient plus vite dans ta main. Tu peux aussi passer, pour faire de la place dans le contexte.</p>
      <div className="mis-choice__grid">
        {state.offers.map((id, i) => (
          <button key={id} type="button" className="mcard" onClick={() => onChoose(id)} aria-label={cardLabel(cardDef(id))}>
            <CardFace card={cardDef(id)} />
            <kbd className="mcard__key">{i + 1}</kbd>
          </button>
        ))}
      </div>
      <button type="button" className="btn btn--secondary" onClick={() => onChoose(null)}>
        Passer et retirer 12k du contexte
      </button>
    </section>
  );
}

/** Exporté pour les tests. */
export function Pause({ state, onChoose }: { state: MissionState; onChoose: (c: Parameters<typeof takePause>[1]) => void }) {
  const [removing, setRemoving] = useState(false);
  const settled = useSettled(removing);
  const unique = state.deck.filter((c, i) => state.deck.findIndex((d) => d.id === c.id) === i);
  const remove = (uid: number) => {
    if (settled()) onChoose({ kind: 'retirer', uid });
  };
  const options: { icon: string; title: string; text: string; blocked: string | null; act: () => void }[] = [
    { icon: 'compress', title: 'Compacter', text: 'Le contexte redescend à 15k.', blocked: state.context <= 15 ? 'Il est déjà assez léger.' : null, act: () => onChoose({ kind: 'compacter' }) },
    { icon: 'heart', title: 'Montrer une démo', text: '+10 de confiance.', blocked: state.trust >= MAX_TRUST ? 'Elle est déjà au maximum.' : null, act: () => onChoose({ kind: 'demo' }) },
    { icon: 'trash', title: 'Simplifier', text: 'Retire une carte du paquet, pour de bon.', blocked: null, act: () => setRemoving(true) },
  ];

  useKeys((key) => {
    const i = digitIndex(key);
    if (removing) {
      const card = unique[i];
      if (card) remove(card.uid);
      return card !== undefined;
    }
    const option = options[i];
    if (option && !option.blocked) option.act();
    return option !== undefined;
  });

  if (removing) {
    return (
      <section key="retrait" className="mis-choice">
        <StepTitle>Quelle carte retirer ?</StepTitle>
        <div className="mis-choice__grid">
          {unique.map((c, i) => (
            <button key={c.uid} type="button" className="mcard" onClick={() => remove(c.uid)} aria-label={`Retirer ${cardLabel(cardDef(c.id))}`}>
              <CardFace card={cardDef(c.id)} count={state.deck.filter((d) => d.id === c.id).length} />
              {i < 9 ? <kbd className="mcard__key">{i + 1}</kbd> : null}
            </button>
          ))}
        </div>
        <button type="button" className="btn btn--ghost" onClick={() => setRemoving(false)}>
          <Icon name="arrow-left" size={12} /> Revenir aux trois options
        </button>
      </section>
    );
  }
  return (
    <section key="options" className="mis-choice">
      <StepTitle>Point d’étape : une seule chose à la fois</StepTitle>
      <RichText className="muted" text={`Confiance ${state.trust} / ${MAX_TRUST}, contexte ${state.context}k. Deux obstacles restent, dont la livraison.`} />
      <ul className="pause-options">
        {options.map((o, i) => (
          <li key={o.title}>
            <button type="button" className="pause-option" onClick={o.act} disabled={o.blocked !== null}>
              <kbd className="key">{i + 1}</kbd>
              <Icon name={o.icon} size={36} />
              <b>{o.title}</b>
              <span>{o.text}</span>
              {o.blocked ? <span className="pause-option__why">{o.blocked}</span> : null}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
