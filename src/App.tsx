import { useEffect, useRef, useState } from 'react';
import { ArcadeHall } from './arcade/ArcadeHall';
import { GamePage } from './arcade/GamePage';
import { getLevel } from './content/levels';
import { GameProvider, useGame } from './game/GameContext';
import { useRoute, href, type Route } from './router';
import { Collection } from './screens/Collection';
import { Home } from './screens/Home';
import { LevelMap } from './screens/LevelMap';
import { LevelPlayer } from './levels/LevelPlayer';
import { Review } from './screens/Review';
import { Settings } from './screens/Settings';
import { SpriteGallery } from './screens/SpriteGallery';
import { TutorDrawer } from './ai/TutorDrawer';
import { CrashGuard } from './ui/CrashGuard';
import { Hud } from './ui/Hud';
import { Toasts } from './ui/components';
import { Icon } from './ui/Icon';

function Screen({ route }: { route: Route }) {
  switch (route.name) {
    case 'home':
      return <Home />;
    case 'map':
      return <LevelMap selectedId={route.levelId} />;
    case 'level':
      return getLevel(route.levelId) ? (
        <LevelPlayer key={route.levelId} levelId={route.levelId} phase={route.phase} />
      ) : (
        <NotFound />
      );
    case 'arcade':
      return route.gameId ? <GamePage gameId={route.gameId} daily={route.daily} /> : <ArcadeHall />;
    case 'collection':
      return <Collection openCardId={route.cardId} />;
    case 'review':
      return <Review />;
    case 'settings':
      return <Settings />;
    case 'gallery':
      return <SpriteGallery />;
    default:
      return <NotFound />;
  }
}

function NotFound() {
  return (
    <div className="page-404">
      <h1>Page introuvable</h1>
      <p className="muted">Même avec un harnais complet, Bob ne trouve pas cette page.</p>
      <a className="btn" href={href({ name: 'home' })}>
        <Icon name="home" size={12} /> Retour à l’atelier
      </a>
    </div>
  );
}

function Shell() {
  const route = useRoute();
  const { loadNotice } = useGame();
  const [tutorOpen, setTutorOpen] = useState(false);
  const levelId = route.name === 'level' ? route.levelId : undefined;
  const main = useRef<HTMLElement>(null);
  // Changer d'étape ou de jeu, c'est changer de page ; choisir une carte ou un niveau sur la carte, non.
  const place = route.name === 'level' || route.name === 'arcade' ? href(route) : route.name;
  const lastPlace = useRef(place);

  // Nouvelle page : on repart du haut. Si le bouton activé a disparu avec l'ancienne page,
  // le clavier reprend au début du contenu.
  useEffect(() => {
    window.scrollTo({ top: 0 });
    if (lastPlace.current === place) return;
    lastPlace.current = place;
    if (document.activeElement === document.body) main.current?.focus({ preventScroll: true });
  }, [place]);

  return (
    <div className="app">
      <a
        className="skip-link"
        href="#contenu"
        onClick={(e) => {
          // Le fragment d'adresse sert déjà aux pages : on déplace le focus sans y toucher.
          e.preventDefault();
          main.current?.focus({ preventScroll: true });
        }}
      >
        Aller au contenu
      </a>
      <Hud route={route} tutorOpen={tutorOpen} onOpenTutor={() => setTutorOpen((open) => !open)} />
      <main id="contenu" className="main" tabIndex={-1} ref={main}>
        {loadNotice ? (
          <p className="notice" role="status">
            <Icon name="warning" size={16} /> {loadNotice}
          </p>
        ) : null}
        <CrashGuard place={place}>
          <Screen route={route} />
        </CrashGuard>
      </main>
      {tutorOpen ? <TutorDrawer levelId={levelId} onClose={() => setTutorOpen(false)} /> : null}
      <Toasts />
    </div>
  );
}

export function App() {
  return (
    <GameProvider>
      <Shell />
    </GameProvider>
  );
}
