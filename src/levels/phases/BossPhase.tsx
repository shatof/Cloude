import { useEffect, useMemo, useRef, useState } from 'react';
import { useKeys } from '../../arcade/kit';
import { getLevel } from '../../content/levels';
import type { LevelDefinition, QuizChoice } from '../../content/types';
import { useGame } from '../../game/GameContext';
import { getPiece } from '../../game/harness';
import { seededShuffle } from '../../game/random';
import { BOSS_SPRITES } from '../../sprites/bosses';
import { BobSprite } from '../../sprites/BobSprite';
import { pieceIcon } from '../../sprites/icons';
import { PixelArt } from '../../sprites/PixelArt';
import { DialogueBox, Typewriter } from '../../ui/components';
import { focusInPlace } from '../../ui/focus';
import { Icon, SpriteIcon } from '../../ui/Icon';
import { T } from '../../ui/typography';
import { goToPhase, piecesBefore } from '../LevelPlayer';
import {
  POWERS,
  RECHARGE,
  accept,
  answerTo,
  bobHp,
  bobMaxHp,
  bossHp,
  canUse,
  choose,
  createFight,
  goodAnswers,
  isReady,
  nextQuestion,
  requiredFor,
  spendPower,
  type Fight,
  type PowerId,
} from './fight';

type Stage = 'intro' | 'fight' | 'end';
type Side = 'boss' | 'bob';

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

function HpBar({ side, name, value, max }: { side: Side; name: string; value: number; max: number }) {
  return (
    <div className={`hp hp--${side}`} role="img" aria-label={`Points de vie de ${name} : ${value} sur ${max}`}>
      <span className="hp__label">PV</span>
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className={`hp__cell ${i < value ? 'hp__cell--on' : ''}`} />
      ))}
    </div>
  );
}

/** Pouvoirs présentés avant le combat. */
function PowerIntro({ fight }: { fight: Fight }) {
  const owned = POWERS.filter((p) => fight.powers.includes(p.id));
  const next = POWERS.find((p) => !fight.powers.includes(p.id));
  const nextPiece = next ? getPiece(next.pieceId) : undefined;
  return (
    <div className="power-intro">
      {owned.length > 0 ? (
        <>
          <p>Ton harnais t’aide, une fois par combat et par pièce :</p>
          <ul>
            {owned.map((p) => (
              <li key={p.id}>
                <PowerIcon pieceId={p.pieceId} size={24} />
                <span>
                  <b>{p.name}.</b> <T>{p.effect}</T>
                </span>
              </li>
            ))}
          </ul>
          <p className="muted">{RECHARGE} bonnes réponses d’affilée rechargent un pouvoir.</p>
        </>
      ) : (
        <p className="muted">
          Ton harnais n’a pas encore de pouvoir de combat. Le premier viendra avec la pièce « {nextPiece?.name} », au niveau{' '}
          {getLevel(nextPiece?.levelId ?? 'l1')?.badge}.
        </p>
      )}
    </div>
  );
}

function PowerIcon({ pieceId, size }: { pieceId: string; size: number }) {
  const icon = pieceIcon(pieceId);
  return icon ? <SpriteIcon sprite={icon} size={size} /> : null;
}

export function BossPhase({ level }: { level: LevelDefinition }) {
  const { save, dispatch, sfx } = useGame();
  const boss = level.content!.boss;
  const attempts = save.levels[level.id]?.bossAttempts ?? 0;
  const bobPieces = piecesBefore(level, save.pieces);
  const [attempt, setAttempt] = useState(attempts);
  const [stage, setStage] = useState<Stage>('intro');
  const [fight, setFight] = useState<Fight>(() => createFight(bobPieces));
  const [hit, setHit] = useState<{ side: Side; id: number } | null>(null);
  const promptRef = useRef<HTMLHeadingElement>(null);
  const arenaRef = useRef<HTMLDivElement>(null);
  const feedbackRef = useRef<HTMLDivElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);

  const total = boss.questions.length;
  const required = requiredFor(total, boss.passRatio);
  const good = goodAnswers(fight);
  const lives = { boss: bossHp(fight, required), bob: bobHp(fight, total, required) };
  const question = boss.questions[Math.min(fight.index, total - 1)]!;
  const current = answerTo(fight, question);
  const won = good >= required;
  const powers = POWERS.filter((p) => fight.powers.includes(p.id));

  // Ordre des choix mélangé de façon déterministe, différent à chaque tentative.
  const seed = `${level.id}:${question.id}:${attempt}`;
  const choices: QuizChoice[] = useMemo(() => seededShuffle(question.choices, seed), [question, seed]);

  // Le coup porté s'efface de lui-même.
  useEffect(() => {
    if (!hit) return;
    const id = window.setTimeout(() => setHit(null), 700);
    return () => window.clearTimeout(id);
  }, [hit]);

  // À chaque nouvelle question, l'arène revient en haut de l'écran et la lecture repart de l'énoncé.
  useEffect(() => {
    if (stage === 'intro') return;
    arenaRef.current?.scrollIntoView?.({ block: 'start' });
    (stage === 'fight' ? promptRef.current : actionsRef.current?.querySelector('button'))?.focus({ preventScroll: true });
  }, [stage, fight.index, fight.firstTry]);

  // Une explication s'affiche : on défile juste assez pour la lire, sans perdre l'arène de vue.
  useEffect(() => {
    if (!current && !fight.missed) return;
    feedbackRef.current?.scrollIntoView?.({ block: 'nearest' });
    feedbackRef.current?.querySelector('button')?.focus({ preventScroll: true });
  }, [current, fight.missed]);

  const strike = (side: Side) => setHit((h) => ({ side, id: (h?.id ?? 0) + 1 }));

  const pick = (choice: QuizChoice) => {
    const next = choose(fight, question, choice.id);
    if (next === fight) return;
    setFight(next);
    if (next.missed) {
      sfx('hit');
      return;
    }
    strike(choice.correct ? 'boss' : 'bob');
    sfx(next.recharged ? 'combo' : choice.correct ? 'good' : 'bad');
  };

  const giveUp = () => {
    setFight(accept(fight, question));
    strike('bob');
    sfx('bad');
  };

  const cast = (id: PowerId) => {
    const next = spendPower(fight, id, question, seed);
    if (next === fight) return;
    setFight(next);
    sfx('pickup');
  };

  const next = () => {
    if (fight.index + 1 < total) {
      setFight(nextQuestion(fight));
      return;
    }
    dispatch({ type: 'boss/done', levelId: level.id, ratio: good / total, won, xpMax: boss.xp });
    sfx(won ? 'victory' : 'defeat');
    setStage('end');
  };

  const restart = () => {
    setAttempt((a) => a + 1);
    setFight(createFight(bobPieces));
    setStage('fight');
  };

  useKeys((key) => {
    const n = Number.parseInt(key, 10);
    const choice = Number.isNaN(n) ? undefined : choices[n - 1];
    if (choice) {
      pick(choice);
      return true;
    }
    const power = powers.find((p) => p.key.toLowerCase() === key.toLowerCase());
    if (!power) return false;
    cast(power.id);
    return true;
  }, stage === 'fight');

  const sprite = BOSS_SPRITES[boss.sprite];
  const mood = stage === 'end' ? (won ? 'proud' : 'sad') : fight.missed ? 'confused' : current ? (current.correct ? 'happy' : 'surprised') : 'thinking';

  const arena = (
    <div className={`arena frame ${stage === 'fight' ? 'arena--fight' : ''}`} ref={arenaRef}>
      <div className={`arena__fighter ${hit?.side === 'bob' ? 'is-hit' : ''} ${stage === 'end' && !won ? 'is-ko' : ''}`}>
        {hit?.side === 'bob' ? <Blow key={hit.id} /> : null}
        <BobSprite pieces={bobPieces} mood={mood} scale={stage === 'fight' ? 4 : 5} />
        <span className="arena__name">Bob Morris</span>
        <HpBar side="bob" name="Bob" value={lives.bob} max={bobMaxHp(total, required)} />
      </div>
      {stage === 'fight' && powers.length > 0 ? (
        <div className="powers" role="group" aria-label="Pouvoirs du harnais">
          <Combo value={fight.combo} canRecharge={fight.spent.length > 0} />
          {powers.map((p) => {
            const ready = isReady(fight, p.id);
            const usable = canUse(fight, p.id, question);
            return (
              <button
                key={p.id}
                type="button"
                className={['power', ready ? '' : 'power--spent', usable ? 'power--usable' : ''].join(' ')}
                disabled={!usable}
                onClick={() => cast(p.id)}
                aria-keyshortcuts={p.key}
              >
                <PowerIcon pieceId={p.pieceId} size={32} />
                <span className="power__text">
                  <b>{p.name}</b>
                  <span>{ready ? p.effect : 'Déjà utilisé.'}</span>
                </span>
                <kbd>{p.key}</kbd>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="arena__middle">
          <span className="arena__vs" aria-hidden="true">
            VS
          </span>
          {stage === 'intro' ? (
            <button type="button" className="btn btn--danger" onClick={() => setStage('fight')} ref={focusInPlace} aria-describedby="boss-regles">
              <Icon name="sword" size={12} /> Combattre
            </button>
          ) : null}
        </div>
      )}
      <div className={`arena__fighter arena__fighter--boss ${hit?.side === 'boss' ? 'is-hit' : ''} ${stage === 'end' && won ? 'is-ko' : ''}`}>
        {hit?.side === 'boss' ? <Blow key={hit.id} /> : null}
        {sprite ? <PixelArt layers={[sprite]} scale={stage === 'fight' ? 5 : 6} title={boss.name} /> : null}
        <span className="arena__name">{boss.name}</span>
        <HpBar side="boss" name="son adversaire" value={lives.boss} max={required} />
      </div>
    </div>
  );

  if (stage === 'intro') {
    return (
      <div className="boss">
        {arena}
        <DialogueBox speaker={boss.name} tone="boss">
          <Typewriter text={boss.intro} />
          <p className="muted" id="boss-regles">
            {total} questions. Une bonne réponse retire 1 PV au boss, une erreur en retire 1 à Bob. Chaque réponse est expliquée, juste ou fausse.
          </p>
          <PowerIntro fight={fight} />
        </DialogueBox>
      </div>
    );
  }

  if (stage === 'end') {
    const ratio = good / total;
    return (
      <div className="boss">
        {arena}
        <DialogueBox speaker={boss.name} tone="boss">
          <p>
            <T>{won ? boss.victory : boss.defeat}</T>
          </p>
          <p className={won ? 'good-text' : 'bad-text'}>
            {won ? (ratio === 1 ? 'Sans-faute' : 'Victoire') : 'Défaite'} : {good} / {total} bonnes réponses
            {won ? ` · ${Math.round(boss.xp * ratio)} XP de combat (meilleur score retenu)` : ` · il en fallait ${required}`}.
          </p>
          {fight.bestCombo > 1 ? <p className="muted">Meilleure série : {fight.bestCombo} bonnes réponses d’affilée.</p> : null}
          <div className="dialogue__actions" ref={actionsRef}>
            {won ? (
              <button type="button" className="btn" onClick={() => goToPhase(level.id, 'reward')}>
                <Icon name="chest" size={12} /> Récupérer la récompense
              </button>
            ) : (
              <button type="button" className="btn" onClick={restart}>
                <Icon name="sword" size={12} /> Réessayer
              </button>
            )}
            <button type="button" className="btn btn--secondary" onClick={() => goToPhase(level.id, 'concept')}>
              <Icon name="book" size={12} /> Revoir le concept
            </button>
            {won && ratio < 1 ? (
              <button type="button" className="btn btn--ghost" onClick={restart}>
                Viser le sans-faute
              </button>
            ) : null}
          </div>
        </DialogueBox>
      </div>
    );
  }

  const correctChoice = question.choices.find((c) => c.correct)!;
  const chosen = current ? question.choices.find((c) => c.id === current.choiceId) : undefined;
  const firstTry = fight.firstTry ? question.choices.find((c) => c.id === fight.firstTry) : undefined;
  const recharged = POWERS.find((p) => p.id === fight.recharged);

  return (
    <div className="boss">
      {arena}
      <section className="battle frame" aria-labelledby="battle-q">
        <p className="battle__meta">
          Question {fight.index + 1} / {total}
        </p>
        <h2 id="battle-q" className="battle__prompt" ref={promptRef} tabIndex={-1}>
          <T>{question.prompt}</T>
        </h2>

        {fight.notes ? (
          <aside className="battle__notes" aria-label="Tes notes du niveau">
            <h3>Tes notes</h3>
            <ul>
              {level.content!.concept.map((screen) => (
                <li key={screen.id}>
                  <T>{screen.takeaway}</T>
                </li>
              ))}
            </ul>
          </aside>
        ) : null}

        <div className="battle__choices" role="group" aria-label="Réponses">
          {choices.map((choice, i) => {
            const gone = fight.removed.includes(choice.id) || choice.id === fight.missed;
            let state = gone ? 'battle__choice--gone' : '';
            if (current && !gone) {
              if (choice.correct) state = 'battle__choice--good';
              else if (choice.id === current.choiceId) state = 'battle__choice--bad';
              else state = 'battle__choice--dim';
            }
            return (
              <button
                key={choice.id}
                type="button"
                className={`battle__choice ${state}`}
                onClick={() => pick(choice)}
                disabled={Boolean(current) || Boolean(fight.missed) || gone}
              >
                <span className="battle__letter">{gone ? <Icon name="cross" size={12} title="Écartée" /> : LETTERS[i]}</span>
                <span>
                  <T>{choice.text}</T>
                </span>
              </button>
            );
          })}
        </div>

        {fight.missed ? (
          <div className="feedback feedback--retry" role="status" ref={feedbackRef}>
            <p className="feedback__verdict">
              <Icon name="loop-ui" size={14} /> Raté, mais ta boucle peut repartir.
            </p>
            <p>Tu as agi, tu as observé le résultat : ce n’était pas ça. Tu peux refaire un tour, une seule fois.</p>
            <div className="feedback__actions">
              <button type="button" className="btn" onClick={() => cast('boucle')}>
                Retenter
              </button>
              <button type="button" className="btn btn--secondary" onClick={giveUp}>
                Garder la boucle et voir la réponse
              </button>
            </div>
          </div>
        ) : null}

        {current && chosen ? (
          <div className={`feedback ${current.correct ? 'feedback--good' : 'feedback--bad'}`} role="status" ref={feedbackRef}>
            <p className="feedback__verdict">
              <Icon name={current.correct ? 'check' : 'cross'} size={14} />
              {current.correct ? (firstTry ? 'Touché, au deuxième tour !' : 'Touché !') : 'Aïe, le boss contre-attaque.'}
            </p>
            {firstTry ? (
              <p>
                <b>Premier essai :</b> <T>{firstTry.feedback}</T>
              </p>
            ) : null}
            <p>
              <b>Ta réponse :</b> <T>{chosen.feedback}</T>
            </p>
            {!current.correct ? (
              <p>
                <b>Bonne réponse :</b> <T>{correctChoice.text}</T> <T>{correctChoice.feedback}</T>
              </p>
            ) : null}
            <p className="feedback__takeaway">
              <b>À retenir :</b> <T>{question.explanation}</T>
            </p>
            {recharged ? (
              <p className="feedback__bonus">
                <Icon name="bolt" size={14} /> {RECHARGE} bonnes réponses d’affilée : le pouvoir « {recharged.name} » est rechargé.
              </p>
            ) : null}
            {lives.bob === 0 ? <p className="muted">Bob est à terre : ce combat est perdu. Termine quand même pour lire toutes les explications.</p> : null}
            <button type="button" className="btn" onClick={next}>
              {fight.index + 1 < total ? (
                <>
                  Question suivante <Icon name="arrow-right" size={12} />
                </>
              ) : (
                'Voir le résultat'
              )}
            </button>
          </div>
        ) : null}

        {!current && !fight.missed ? <p className="muted battle__hint">Clique sur une réponse ou tape 1 à {choices.length}.</p> : null}
      </section>
    </div>
  );
}

function Blow() {
  return (
    <span className="arena__blow" aria-hidden="true">
      −1 PV
    </span>
  );
}

/** Série de bonnes réponses : trois crans pour recharger un pouvoir. */
function Combo({ value, canRecharge }: { value: number; canRecharge: boolean }) {
  const step = value % RECHARGE;
  const filled = value > 0 && step === 0 ? RECHARGE : step;
  return (
    <p className="combo" role="img" aria-label={`Série de bonnes réponses : ${value}${canRecharge ? `, un pouvoir se recharge à ${RECHARGE}` : ''}`}>
      <span>Série</span>
      {Array.from({ length: RECHARGE }, (_, i) => (
        <span key={i} className={`combo__pip ${i < filled ? 'combo__pip--on' : ''}`} />
      ))}
      <Icon name="bolt" size={14} className={canRecharge ? 'combo__bolt combo__bolt--on' : 'combo__bolt'} />
    </p>
  );
}
