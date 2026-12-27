import { Suspense, useState } from 'react';
import { getCard, getLevel } from '../content/levels';
import { useGame } from '../game/GameContext';
import { ownedPieces } from '../game/state';
import { href, navigate } from '../router';
import { CABINETS_ON, CARPET } from '../sprites/arcade';
import { BobSprite } from '../sprites/BobSprite';
import { spriteDataUri } from '../sprites/pixel';
import { PixelArt } from '../sprites/PixelArt';
import { DialogueBox, InlineConfirm } from '../ui/components';
import { focusInPlace, focusOnArrival, focusZone } from '../ui/focus';
import { GlossaryCardView } from '../ui/GlossaryCardView';
import { Icon } from '../ui/Icon';
import { RichText, T } from '../ui/typography';
import { MedalLine } from './ArcadeHall';
import { getGame } from './games';
import { StepTitle, useFitStage } from './kit';
import { MedalSprite, Stars } from './Medal';
import { bestScore, cardsForMedal, dayKey, isStageOpen, medalFor, medalOf, stageStars } from './medals';
import { dailyChallenge, isGameUnlocked, scoreLabel } from './progress';
import { SCORE_COMPONENTS, STAGE_COMPONENTS } from './registry';
import { MEDAL_LABELS, MEDAL_PHRASES, type ArcadeResult, type Medal, type Pace, type ScoreGameSpec, type StageGameSpec } from './types';
import './arcade.css';

const CARPET_URI = `url("${spriteDataUri(CARPET)}")`;

export function GamePage({ gameId, daily }: { gameId: string; daily?: boolean }) {
  const { save } = useGame();
  const spec = getGame(gameId);

  if (!spec) {
    return (
      <div className="page-404">
        <h1>Borne introuvable</h1>
        <p className="muted">Il n’y a pas de jeu à cette adresse.</p>
        <a className="btn" href={href({ name: 'arcade' })}>
          <Icon name="joystick" size={12} /> Retour à la salle
        </a>
      </div>
    );
  }

  if (!isGameUnlocked(save, spec)) {
    const level = getLevel(spec.unlockedBy);
    return (
      <div className="page-404">
        <h1>
          <T>{spec.title}</T>
        </h1>
        <p className="muted">
          Cette borne est encore éteinte. Elle s’allume quand tu termines le niveau {level?.badge}, « <T>{level?.title ?? ''}</T> ».
        </p>
        <a className="btn" href={href({ name: 'level', levelId: spec.unlockedBy })}>
          <Icon name="play" size={12} /> Aller au niveau {level?.badge}
        </a>
      </div>
    );
  }

  return spec.kind === 'score' ? <ScoreGamePage key={`${spec.id}-${daily ? 'defi' : 'libre'}`} spec={spec} daily={daily} /> : <StageGamePage key={spec.id} spec={spec} />;
}

function PageHead({ spec, title, action }: { spec: ScoreGameSpec | StageGameSpec; title?: string; action?: React.ReactNode }) {
  const { save } = useGame();
  const medal = medalOf(save.arcade, spec);
  const best = bestScore(save.arcade, spec);
  return (
    <header className="game-head">
      <a className="game-head__back" href={href({ name: 'arcade' })}>
        <Icon name="arrow-left" size={12} /> Salle d’arcade
      </a>
      <h1>
        <T>{title ?? spec.title}</T>
      </h1>
      <p className="game-head__best">
        <MedalSprite medal={medal} decorative />
        {best > 0 ? (
          <span>
            {MEDAL_LABELS[medal]} · {scoreLabel(spec, best)}
          </span>
        ) : (
          <span className="muted">Jamais joué</span>
        )}
      </p>
      {action}
    </header>
  );
}

/**
 * Sur un petit écran, amène la partie juste sous la barre du haut.
 * Placé à côté du jeu dans `Suspense` : l'effet part quand le jeu est vraiment affiché.
 */
function FitView() {
  useFitStage(0);
  return null;
}

function GameLoading() {
  return (
    <p className="game-loading" role="status">
      <Icon name="joystick" size={24} /> La borne démarre…
    </p>
  );
}

/* ------------------------------------------------------------------ */
/* Jeux à score                                                        */
/* ------------------------------------------------------------------ */

type Stage = { kind: 'intro' } | { kind: 'play'; seed: string } | { kind: 'result'; result: ArcadeResult; medal: Medal; record: boolean; cards: string[] };

const PACE_KEY = 'gitgudai.rythme';

function savedPace(): Pace {
  try {
    return window.localStorage.getItem(PACE_KEY) === 'calme' ? 'calme' : 'normal';
  } catch {
    return 'normal';
  }
}

function ScoreGamePage({ spec, daily }: { spec: ScoreGameSpec; daily?: boolean }) {
  const { save, dispatch, sfx } = useGame();
  const Game = SCORE_COMPONENTS[spec.id];
  const [stage, setStage] = useState<Stage>({ kind: 'intro' });
  const [pace, setPace] = useState<Pace>(savedPace);
  const today = dayKey();
  const challenge = daily ? dailyChallenge(save, today) : null;
  // Le défi du jour ne vaut que pour la borne tirée aujourd'hui.
  const isDaily = challenge?.game.id === spec.id;

  const changePace = (next: Pace) => {
    setPace(next);
    try {
      window.localStorage.setItem(PACE_KEY, next);
    } catch {
      /* préférence non enregistrée : sans gravité */
    }
  };

  const start = () => {
    sfx('unlock');
    const runs = save.arcade.records[spec.id]?.runs ?? 0;
    setStage({ kind: 'play', seed: isDaily && challenge ? challenge.seed : `libre:${spec.id}:${runs}` });
    window.scrollTo({ top: 0 });
  };

  const finish = (result: ArcadeResult) => {
    const before = bestScore(save.arcade, spec);
    const medal = medalFor(spec, result.score);
    const cards = cardsForMedal(spec, medal).filter((id) => !save.cards.includes(id));
    dispatch({ type: 'arcade/done', gameId: spec.id, score: result.score, day: isDaily ? today : undefined });
    sfx(result.outcome === 'lose' ? 'defeat' : 'victory');
    setStage({ kind: 'result', result, medal, record: before > 0 && result.score > before, cards });
    window.scrollTo({ top: 0 });
  };

  if (!Game) return <p className="notice">Ce jeu n’est pas encore branché.</p>;

  if (stage.kind === 'play') {
    return (
      <div className="game-page">
        <PageHead
          spec={spec}
          title={isDaily ? `${spec.title} : défi du jour` : undefined}
          action={
            <InlineConfirm
              label="Quitter"
              icon="close"
              confirmLabel="Quitter la partie"
              message="Le score de cette partie sera perdu."
              onConfirm={() => setStage({ kind: 'intro' })}
            />
          }
        />
        <div className="game-stage" role="group" aria-label="Partie en cours" tabIndex={-1} ref={focusZone}>
          <Suspense fallback={<GameLoading />}>
            <Game key={stage.seed} seed={stage.seed} pace={pace} onFinish={finish} />
            <FitView />
          </Suspense>
        </div>
      </div>
    );
  }

  if (stage.kind === 'result') {
    return (
      <div className="game-page">
        <PageHead spec={spec} />
        <ResultScreen spec={spec} stage={stage} daily={isDaily ? challenge?.target : undefined} onReplay={start} />
      </div>
    );
  }

  return (
    <div className="game-page">
      <PageHead spec={spec} />
      <div className="game-intro">
        <div className="game-intro__cab" style={{ backgroundImage: CARPET_URI }}>
          <PixelArt layers={[CABINETS_ON[spec.id]]} scale={6} />
        </div>
        <div className="game-intro__text">
          {isDaily && challenge ? (
            <p className="game-intro__daily">
              <Icon name="calendar" size={16} />
              <span>
                <b>Défi du jour</b> : une partie fixe jusqu’à minuit. Objectif : {scoreLabel(spec, challenge.target)}.
              </span>
            </p>
          ) : null}
          <RichText text={spec.goal} className="game-intro__goal" />
          <ul className="game-rules">
            {spec.rules.map((r) => (
              <li key={r}>
                <T>{r}</T>
              </li>
            ))}
          </ul>
          <div className="game-intro__actions">
            <button type="button" className="btn" onClick={start} ref={focusInPlace}>
              <Icon name="play" size={12} /> Commencer
            </button>
            <span className="muted">Environ {spec.duration}</span>
          </div>
          {spec.realtime ? (
            <fieldset className="pace">
              <legend>Rythme</legend>
              {(
                [
                  ['normal', 'Normal'],
                  ['calme', 'Calme : plus de temps, mêmes médailles'],
                ] as const
              ).map(([id, label]) => (
                <label key={id} className={pace === id ? 'pace__opt pace__opt--on' : 'pace__opt'}>
                  <input type="radio" name="rythme" value={id} checked={pace === id} onChange={() => changePace(id)} />
                  {label}
                </label>
              ))}
            </fieldset>
          ) : null}
          <MedalLine spec={spec} score={bestScore(save.arcade, spec)} />
        </div>
        <Controls spec={spec} />
      </div>
    </div>
  );
}

function Controls({ spec }: { spec: ScoreGameSpec | StageGameSpec }) {
  return (
    <dl className="controls" aria-label="Commandes au clavier">
      {spec.controls.map((c) => (
        <div key={c.keys}>
          <dt>
            <Keys text={c.keys} />
          </dt>
          <dd>{c.action}</dd>
        </div>
      ))}
    </dl>
  );
}

const ARROWS: Record<string, [icon: string, label: string]> = {
  '←': ['arrow-left', 'flèche gauche'],
  '→': ['arrow-right', 'flèche droite'],
  '↑': ['arrow-up', 'flèche haut'],
  '↓': ['arrow-down', 'flèche bas'],
};

/** Touches : les flèches sont dessinées, les polices pixel ne les ont pas. */
export function Keys({ text }: { text: string }) {
  return (
    <>
      {text.split(' ').map((part, i) => {
        const arrow = ARROWS[part];
        if (arrow) {
          return (
            <kbd key={i} className="key">
              <Icon name={arrow[0]} size={12} title={arrow[1]} />
            </kbd>
          );
        }
        if (/^(ou|à|\+|\/)$/.test(part)) return <span key={i} className="key-sep">{part}</span>;
        return (
          <kbd key={i} className="key">
            {part}
          </kbd>
        );
      })}
    </>
  );
}

function ResultScreen({
  spec,
  stage,
  daily,
  onReplay,
}: {
  spec: ScoreGameSpec;
  stage: Extract<Stage, { kind: 'result' }>;
  daily?: number;
  onReplay: () => void;
}) {
  const { save } = useGame();
  const { result, medal, record, cards } = stage;
  const next = spec.medals.find((m) => m > result.score);
  const nextMedal = next === undefined ? null : ((spec.medals.indexOf(next) + 1) as Exclude<Medal, 0>);
  return (
    <div className={`result result--${result.outcome}`}>
      <div className="result__medal">
        <MedalSprite medal={medal} scale={10} />
        <b className={medal === 0 ? 'muted' : undefined}>{MEDAL_LABELS[medal]}</b>
      </div>
      <div className="result__main">
        <StepTitle>
          <T>{result.headline}</T>
        </StepTitle>
        <p className="result__score">
          {scoreLabel(spec, result.score)}
          {record ? <span className="result__record">Nouveau record</span> : null}
        </p>
        <p className="muted">
          {next !== undefined && nextMedal ? `Encore ${scoreLabel(spec, next - result.score)} pour ${MEDAL_PHRASES[nextMedal]}.` : 'Tu as la meilleure médaille de cette borne.'}
          {daily !== undefined ? (result.score >= daily ? ' Défi du jour réussi !' : ' Défi du jour joué : ta série continue.') : ''}
        </p>
        <dl className="result__stats">
          {result.stats.map((s) => (
            <div key={s.label}>
              <dt>{s.label}</dt>
              <dd>
                <T>{s.value}</T>
              </dd>
            </div>
          ))}
        </dl>
        {result.advice ? (
          <DialogueBox speaker="Bob Morris">
            <RichText text={result.advice} />
          </DialogueBox>
        ) : null}
        <div className="result__lesson">
          <Icon name="chip" size={16} />
          <RichText text={spec.lesson} />
        </div>
        {cards.length > 0 ? <CardsWon ids={cards} /> : null}
        <div className="game-intro__actions">
          <button type="button" className="btn" onClick={onReplay}>
            <Icon name="play" size={12} /> Rejouer
          </button>
          <a className="btn btn--secondary" href={href({ name: 'arcade' })}>
            <Icon name="joystick" size={12} /> Autre borne
          </a>
          <a className="btn btn--ghost" href={href({ name: 'level', levelId: spec.relatedLevel, phase: 'concept' })}>
            Revoir le concept
          </a>
        </div>
      </div>
      <BobSprite pieces={ownedPieces(save).map((p) => p.id)} mood={result.outcome === 'lose' ? 'confused' : medal > 0 ? 'proud' : 'happy'} scale={5} className="result__bob" />
    </div>
  );
}

function CardsWon({ ids }: { ids: string[] }) {
  return (
    <section className="cards-won" aria-label="Cartes gagnées">
      <h3>{ids.length > 1 ? 'Cartes bonus gagnées' : 'Carte bonus gagnée'}</h3>
      <div className="cards-won__row">
        {ids.map((id) => {
          const card = getCard(id);
          return card ? <GlossaryCardView key={id} card={card} onClick={() => navigate({ name: 'collection', cardId: id })} /> : null;
        })}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Jeux par étapes                                                     */
/* ------------------------------------------------------------------ */

function StageGamePage({ spec }: { spec: StageGameSpec }) {
  const { save, dispatch, sfx } = useGame();
  const Game = STAGE_COMPONENTS[spec.id];
  const [stageId, setStageId] = useState<string | null>(null);
  const [won, setWon] = useState<string[]>([]);
  const index = spec.stages.findIndex((s) => s.id === stageId);
  const next = index >= 0 ? spec.stages[index + 1] : undefined;
  const total = bestScore(save.arcade, spec);

  const open = (id: string | null) => {
    setStageId(id);
    setWon([]);
    sfx('page');
    window.scrollTo({ top: 0 });
  };

  if (!Game) return <p className="notice">Ce jeu n’est pas encore branché.</p>;

  if (stageId) {
    const stage = spec.stages[index];
    return (
      <div className="game-page">
        <PageHead
          spec={spec}
          title={`${index + 1}. ${stage?.title ?? ''}`}
          action={
            <button type="button" className="btn btn--small btn--secondary" onClick={() => open(null)}>
              <Icon name="close" size={12} /> Toutes les étapes
            </button>
          }
        />
        <div key={stageId} className="game-stage" role="group" aria-label={`Étape ${index + 1}`} tabIndex={-1} ref={focusZone}>
          <Suspense fallback={<GameLoading />}>
            <Game
              stageId={stageId}
              onSolved={(stars) => {
                const before = medalOf(save.arcade, spec);
                const gain = Math.max(0, stars - stageStars(save.arcade, spec.id, stageId));
                const after = medalFor(spec, total + gain);
                if (after > before) setWon(cardsForMedal(spec, after).filter((id) => !save.cards.includes(id)));
                dispatch({ type: 'arcade/stage', gameId: spec.id, stageId, stars });
              }}
              onNext={next ? () => open(next.id) : undefined}
              onExit={() => open(null)}
            />
            <FitView />
          </Suspense>
        </div>
        {won.length > 0 ? <CardsWon ids={won} /> : null}
      </div>
    );
  }

  return (
    <div className="game-page">
      <PageHead spec={spec} />
      <div className="game-intro">
        <div className="game-intro__cab" style={{ backgroundImage: CARPET_URI }}>
          <PixelArt layers={[CABINETS_ON[spec.id]]} scale={6} />
        </div>
        <div className="game-intro__text">
          <RichText text={spec.goal} className="game-intro__goal" />
          <ol className="stage-list" aria-label="Étapes">
            {spec.stages.map((s, i) => {
              const isOpen = isStageOpen(save.arcade, spec, i, save.settings.unlockAll);
              const stars = stageStars(save.arcade, spec.id, s.id);
              const upNext = isOpen && stars === 0 && (i === 0 || stageStars(save.arcade, spec.id, spec.stages[i - 1]?.id ?? '') > 0);
              return (
                <li key={s.id}>
                  <button type="button" className="stage-btn" disabled={!isOpen} onClick={() => open(s.id)} ref={upNext ? focusOnArrival : undefined}>
                    <span className="stage-btn__num">{isOpen ? i + 1 : <Icon name="lock" size={12} />}</span>
                    <span className="stage-btn__title">
                      <T>{s.title}</T>
                    </span>
                    <Stars value={stars} />
                  </button>
                </li>
              );
            })}
          </ol>
          <MedalLine spec={spec} score={total} />
          <ul className="game-rules">
            {spec.rules.map((r) => (
              <li key={r}>
                <T>{r}</T>
              </li>
            ))}
          </ul>
        </div>
        <Controls spec={spec} />
      </div>
    </div>
  );
}
