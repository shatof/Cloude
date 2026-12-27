import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { getCard, getLevel } from '../content/levels';
import { useGame } from '../game/GameContext';
import type { SaveData } from '../game/state';
import { href, navigate } from '../router';
import { CABINETS_OFF, CABINETS_ON, CARPET } from '../sprites/arcade';
import { spriteDataUri } from '../sprites/pixel';
import { PixelArt } from '../sprites/PixelArt';
import { useRevealOnChange } from '../ui/focus';
import { Icon } from '../ui/Icon';
import { RichText, T } from '../ui/typography';
import { ARCADE_GAMES } from './games';
import { MedalSprite } from './Medal';
import { bestScore, dayKey, liveStreak, medalOf } from './medals';
import { TROPHIES, bestLabel, dailyChallenge, hasTrophy, isGameUnlocked, scoreLabel } from './progress';
import { MEDAL_LABELS, type ArcadeGameSpec, type Medal } from './types';
import './arcade.css';

const CARPET_URI = `url("${spriteDataUri(CARPET)}")`;

/** Borne choisie à l'arrivée : la première allumée sans médaille, sinon la dernière allumée. */
function suggested(save: SaveData): ArcadeGameSpec {
  const open = ARCADE_GAMES.filter((g) => isGameUnlocked(save, g));
  return open.find((g) => medalOf(save.arcade, g) === 0) ?? open[open.length - 1] ?? (ARCADE_GAMES[0] as ArcadeGameSpec);
}

export function ArcadeHall() {
  const { save, sfx } = useGame();
  const [selectedId, setSelectedId] = useState(() => suggested(save).id);
  const refs = useRef(new Map<string, HTMLButtonElement>());
  const selected = ARCADE_GAMES.find((g) => g.id === selectedId) ?? (ARCADE_GAMES[0] as ArcadeGameSpec);
  const openCount = ARCADE_GAMES.filter((g) => isGameUnlocked(save, g)).length;

  const move = (e: KeyboardEvent, index: number) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (step === 0) return;
    e.preventDefault();
    const next = ARCADE_GAMES[(index + step + ARCADE_GAMES.length) % ARCADE_GAMES.length] as ArcadeGameSpec;
    setSelectedId(next.id);
    refs.current.get(next.id)?.focus();
  };

  return (
    <div className="arcade">
      <section className="hall" aria-label="Bornes">
        <div className="hall__sign">
          <h1>Salle d’arcade</h1>
        </div>
        <p className="hall__pitch">
          Des jeux où la mécanique <em>est</em> le concept. Chaque niveau terminé peut allumer une borne : {openCount} sur {ARCADE_GAMES.length} pour l’instant.
        </p>
        <div className="hall__floor" style={{ backgroundImage: CARPET_URI }}>
          <div className="hall__row" role="radiogroup" aria-label="Choisir une borne">
            {ARCADE_GAMES.map((g, i) => {
              const on = isGameUnlocked(save, g);
              const medal = medalOf(save.arcade, g);
              const current = g.id === selected.id;
              const state = on ? (medal > 0 ? MEDAL_LABELS[medal] : 'Pas encore de médaille') : `Éteinte, niveau ${getLevel(g.unlockedBy)?.badge} à terminer`;
              return (
                <button
                  key={g.id}
                  ref={(el) => {
                    if (el) refs.current.set(g.id, el);
                    else refs.current.delete(g.id);
                  }}
                  type="button"
                  role="radio"
                  aria-checked={current}
                  tabIndex={current ? 0 : -1}
                  className={['cab', on ? '' : 'cab--off', current ? 'cab--current' : ''].join(' ').trim()}
                  onClick={() => {
                    sfx('click');
                    // Borne déjà choisie : Entrée ou un second clic lance le jeu.
                    if (current && on) navigate({ name: 'arcade', gameId: g.id });
                    else setSelectedId(g.id);
                  }}
                  onKeyDown={(e) => move(e, i)}
                  aria-label={`${g.title}. ${state}.`}
                >
                  <PixelArt layers={[on ? CABINETS_ON[g.id] : CABINETS_OFF[g.id]]} scale={4} className="cab__sprite" />
                  <span className="cab__name">
                    <T>{g.title}</T>
                  </span>
                  <span className="cab__state">
                    {on ? <MedalSprite medal={medal} decorative /> : <Icon name="lock" size={12} />}
                    <span>{on ? (medal > 0 ? MEDAL_LABELS[medal] : 'À jouer') : `Niveau ${getLevel(g.unlockedBy)?.badge}`}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <div className="arcade__cols">
        <GameDetails spec={selected} />
        <DailyPanel />
      </div>

      <Trophies />
    </div>
  );
}

function GameDetails({ spec }: { spec: ArcadeGameSpec }) {
  const { save } = useGame();
  const on = isGameUnlocked(save, spec);
  const level = getLevel(spec.unlockedBy);
  const best = bestScore(save.arcade, spec);
  // Le bouton est dans l'en-tête : juste sous les bornes, visible sans défiler.
  const head = useRevealOnChange<HTMLElement>(spec.id);
  return (
    <section className="cab-info frame panel" aria-live="polite" aria-label={spec.title}>
      <header className="cab-info__head" ref={head}>
        <div>
          <h2>
            <T>{spec.title}</T>
          </h2>
          <p className="muted">
            {spec.genre} · {spec.duration}
          </p>
        </div>
        {on ? (
          <a className="btn" href={href({ name: 'arcade', gameId: spec.id })}>
            <Icon name="play" size={12} /> {best > 0 ? 'Rejouer' : 'Jouer'}
          </a>
        ) : (
          <a className="btn btn--secondary" href={href({ name: 'map', levelId: spec.unlockedBy })}>
            <Icon name="lock" size={12} /> Voir le niveau {level?.badge}
          </a>
        )}
      </header>
      {on ? null : (
        <p>
          Cette borne s’allume quand tu termines « <T>{level?.title ?? ''}</T> ».
        </p>
      )}
      <RichText text={spec.goal} className="cab-info__goal" />
      <p className="cab-info__concept">
        <Icon name="chip" size={16} /> <T>{spec.concept}</T>
      </p>
      <MedalLine spec={spec} score={best} />
      {best > 0 ? <p className="muted">Record : {bestLabel(save, spec)}</p> : null}
      <CardLine spec={spec} />
    </section>
  );
}

/** Seuils des trois médailles ; celles déjà gagnées sont cochées. */
export function MedalLine({ spec, score }: { spec: ArcadeGameSpec; score: number }) {
  return (
    <ul className="medal-line" aria-label="Médailles">
      {([1, 2, 3] as const).map((m) => {
        const target = spec.medals[m - 1] as number;
        const won = score >= target;
        return (
          <li key={m} className={won ? 'medal-line__won' : ''}>
            <MedalSprite medal={won ? m : 0} decorative />
            <span>
              <b>{MEDAL_LABELS[m as Medal]}</b> {scoreLabel(spec, target)}
              {won ? <span className="sr-only"> (gagnée)</span> : null}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function CardLine({ spec }: { spec: ArcadeGameSpec }) {
  const { save } = useGame();
  return (
    <p className="card-line">
      <Icon name="cards" size={16} />
      <span>
        Cartes bonus :{' '}
        {spec.cards.map((c, i) => {
          const card = getCard(c.cardId);
          const owned = save.cards.includes(c.cardId);
          return (
            <span key={c.cardId}>
              {i > 0 ? ', ' : ''}
              {owned ? <a href={href({ name: 'collection', cardId: c.cardId })}>{card?.term}</a> : <span>{card?.term}</span>}
              <span className="muted"> ({owned ? 'gagnée' : MEDAL_LABELS[c.medal].toLowerCase()})</span>
            </span>
          );
        })}
      </span>
    </p>
  );
}

export function DailyPanel({ compact }: { compact?: boolean }) {
  const { save } = useGame();
  const today = dayKey();
  const challenge = useMemo(() => dailyChallenge(save, today), [save, today]);
  const { daily } = save.arcade;
  const streak = liveStreak(daily, today);
  const done = daily.last === today;
  return (
    <section className={`daily frame panel ${done ? 'daily--done' : ''} ${compact ? 'daily--compact' : ''}`} aria-label="Défi du jour">
      <header className="daily__head">
        <h2>
          <Icon name="calendar" size={16} /> Défi du jour
        </h2>
        <p className={`daily__streak ${streak > 0 ? 'daily__streak--on' : ''}`}>
          <Icon name="flame" size={16} />
          {streak > 0 ? `Série : ${streak}` : 'Pas de série en cours'}
        </p>
      </header>
      {challenge ? (
        <div className="daily__body">
          <PixelArt layers={[CABINETS_ON[challenge.game.id]]} scale={2} />
          <div>
            <p>
              {done ? 'Fait pour aujourd’hui ! ' : ''}
              <b>
                <T>{challenge.game.title}</T>
              </b>
              , objectif {scoreLabel(challenge.game, challenge.target)}.
            </p>
            <p className="muted">{done ? 'Tu peux le rejouer pour t’améliorer. Prochain défi demain.' : 'Finir la partie suffit pour la série. Un jour de repos est permis.'}</p>
            <a className={`btn btn--small ${done ? 'btn--secondary' : 'btn--lime'}`} href={href({ name: 'arcade', gameId: challenge.game.id, daily: true })}>
              <Icon name="play" size={12} /> {done ? 'Rejouer le défi' : 'Relever le défi'}
            </a>
          </div>
        </div>
      ) : (
        <p className="muted">Termine le niveau 0 : la première borne s’allumera, et un défi t’attendra ici chaque jour.</p>
      )}
    </section>
  );
}

function Trophies() {
  const { save } = useGame();
  const won = TROPHIES.filter((t) => hasTrophy(save, t)).length;
  return (
    <section className="trophies" aria-labelledby="trophees">
      <header className="trophies__head">
        <h2 id="trophees">Trophées</h2>
        <p className="muted">
          {won} sur {TROPHIES.length}
        </p>
      </header>
      <ul className="trophies__list">
        {TROPHIES.map((t) => {
          const [current, goal] = t.progress(save);
          const done = current >= goal;
          return (
            <li key={t.id} className={done ? 'trophy trophy--won' : 'trophy'}>
              <span className="trophy__icon">
                <Icon name={done ? t.icon : 'lock'} size={24} />
              </span>
              <span className="trophy__text">
                <b>{t.title}</b>
                <span>{t.how}</span>
              </span>
              <span className="trophy__count">{done ? <Icon name="check" size={12} title="Obtenu" /> : `${Math.min(current, goal)} / ${goal}`}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
