import { useEffect, useRef, useState } from 'react';
import { gameForCard } from '../arcade/games';
import { MEDAL_LABELS } from '../arcade/types';
import { ALL_CARDS, LEVELS, cardsForLevel, getCard } from '../content/levels';
import { useGame } from '../game/GameContext';
import { href } from '../router';
import { BobSprite } from '../sprites/BobSprite';
import { CardBack, GlossaryCardDetail, GlossaryCardView } from '../ui/GlossaryCardView';
import { Icon } from '../ui/Icon';
import { T } from '../ui/typography';
import './Collection.css';

export function Collection({ openCardId }: { openCardId?: string }) {
  const { save } = useGame();
  const owned = new Set(save.cards);
  const firstOwned = ALL_CARDS.find((c) => owned.has(c.id));
  const bonus = ALL_CARDS.filter((c) => c.bonus);
  const initial = openCardId && owned.has(openCardId) ? openCardId : firstOwned?.id;
  const [selectedId, setSelectedId] = useState<string | undefined>(initial);
  const selected = selectedId ? getCard(selectedId) : undefined;
  const detail = useRef<HTMLElement>(null);

  // Une nouvelle fiche se lit depuis son début, même si la précédente était défilée.
  useEffect(() => {
    if (detail.current) detail.current.scrollTop = 0;
  }, [selectedId]);

  return (
    <div className="collection">
      <div className="page-head">
        <div>
          <h1>Collection</h1>
          <p>
            Une carte par concept : les niveaux en donnent, les médailles d’arcade aussi. Clique sur une carte pour lire son verso.
          </p>
        </div>
        <p className="collection__count">
          <b>{save.cards.length}</b> / {ALL_CARDS.length} cartes
        </p>
      </div>

      <div className="collection__layout">
        <div className="binder">
          {LEVELS.map((level) => {
            const cards = cardsForLevel(level.id);
            return (
              <section key={level.id} className="binder__page" aria-labelledby={`binder-${level.id}`}>
                <h2 id={`binder-${level.id}`}>
                  <span className="binder__badge">{level.badge}</span>
                  <T>{level.title}</T>
                </h2>
                {cards.length === 0 ? (
                  <p className="binder__soon">
                    <Icon name="hammer" size={12} /> Cartes à venir avec le niveau.
                  </p>
                ) : (
                  <div className="binder__cards">
                    {cards.map((card) =>
                      owned.has(card.id) ? (
                        <GlossaryCardView
                          key={card.id}
                          card={card}
                          selected={card.id === selectedId}
                          onClick={() => setSelectedId(card.id)}
                        />
                      ) : (
                        <CardBack key={card.id} label={`Termine le niveau ${level.badge}`} />
                      ),
                    )}
                  </div>
                )}
              </section>
            );
          })}
          <section className="binder__page binder__page--arcade" aria-labelledby="binder-arcade">
            <h2 id="binder-arcade">
              <span className="binder__badge">
                <Icon name="joystick" size={16} />
              </span>
              Cartes bonus de l’arcade
            </h2>
            <div className="binder__cards">
              {bonus.map((card) => {
                if (owned.has(card.id)) {
                  return <GlossaryCardView key={card.id} card={card} selected={card.id === selectedId} onClick={() => setSelectedId(card.id)} />;
                }
                const game = gameForCard(card.id);
                const medal = game?.cards.find((c) => c.cardId === card.id)?.medal ?? 1;
                return <CardBack key={card.id} label={`${MEDAL_LABELS[medal]} sur ${game?.title ?? 'une borne'}`} />;
              })}
            </div>
            <a className="btn btn--small btn--secondary binder__link" href={href({ name: 'arcade' })}>
              <Icon name="joystick" size={12} /> Aller à la salle d’arcade
            </a>
          </section>
        </div>

        <aside className="collection__detail frame frame--raised" aria-label="Fiche de la carte" aria-live="polite" tabIndex={0} ref={detail}>
          {selected ? (
            <GlossaryCardDetail card={selected} />
          ) : (
            <div className="collection__empty">
              <BobSprite pieces={save.pieces} mood="thinking" scale={4} />
              <p>Ta collection est vide pour l’instant. Chaque niveau terminé t’offre de nouvelles cartes.</p>
              <a className="btn" href={href({ name: 'map' })}>
                <Icon name="map" size={12} /> Aller à la carte
              </a>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
