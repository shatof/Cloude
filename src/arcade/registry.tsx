import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import type { ArcadeGameId, ScoreGameProps, StageGameProps } from './types';

/** Chaque jeu est chargé à la demande : la page d'accueil n'embarque pas la salle entière. */
export const SCORE_COMPONENTS: Partial<Record<ArcadeGameId, LazyExoticComponent<ComponentType<ScoreGameProps>>>> = {
  pluie: lazy(() => import('./pluie/Pluie')),
  mission: lazy(() => import('./mission/Mission')),
  controle: lazy(() => import('./controle/Controle')),
  essaim: lazy(() => import('./essaim/Essaim')),
  defense: lazy(() => import('./defense/Defense')),
};

export const STAGE_COMPONENTS: Partial<Record<ArcadeGameId, LazyExoticComponent<ComponentType<StageGameProps>>>> = {
  programme: lazy(() => import('./programme/Programme')),
  traces: lazy(() => import('./traces/Traces')),
};
