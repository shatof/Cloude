import type { LevelId, RichText } from '../content/types';

/**
 * Types de la salle d'arcade.
 *
 * Une borne = un vrai jeu (réflexe, puzzle, cartes…) dont la mécanique EST le concept.
 * Règles communes : déterministe à graine égale, jouable au clavier, score indépendant de l'IA réelle.
 * Pour ajouter une borne : voir docs/AJOUTER-UN-JEU.md.
 */

export const ARCADE_GAME_IDS = ['pluie', 'programme', 'mission', 'controle', 'essaim', 'traces', 'defense'] as const;
export type ArcadeGameId = (typeof ARCADE_GAME_IDS)[number];

/** 0 : aucune, 1 : bronze, 2 : argent, 3 : or. */
export type Medal = 0 | 1 | 2 | 3;

export const MEDAL_LABELS: Record<Medal, string> = {
  0: 'Pas de médaille',
  1: 'Bronze',
  2: 'Argent',
  3: 'Or',
};

/** La médaille dans une phrase : « Encore 200 points pour la médaille d'argent. » */
export const MEDAL_PHRASES: Record<Exclude<Medal, 0>, string> = {
  1: 'la médaille de bronze',
  2: 'la médaille d’argent',
  3: 'la médaille d’or',
};

/** Rythme des jeux en temps réel. « calme » ralentit le chrono sans pénaliser le score. */
export type Pace = 'normal' | 'calme';

export interface StageSpec {
  id: string;
  title: string;
}

interface BaseSpec {
  id: ArcadeGameId;
  title: string;
  /** Genre du jeu, en deux ou trois mots. */
  genre: string;
  /** Ce que la partie fait manipuler, en une phrase. */
  concept: string;
  /** Niveau à terminer pour allumer la borne. */
  unlockedBy: LevelId;
  /** Durée typique : « 3 min », « 2 min par énigme »… */
  duration: string;
  /** Le but, en une ou deux phrases courtes. */
  goal: RichText;
  /** Règles essentielles (4 au maximum). */
  rules: RichText[];
  controls: { keys: string; action: string }[];
  /** Seuils pour le bronze, l'argent et l'or (en points, ou en étoiles pour un jeu par étapes). */
  medals: [bronze: number, silver: number, gold: number];
  /** Cartes de glossaire bonus, gagnées avec une médaille au moins égale. */
  cards: { medal: Exclude<Medal, 0>; cardId: string }[];
  /** Ce que la partie vient de faire pratiquer (affiché avec le score). */
  lesson: RichText;
  /** Niveau du parcours où revoir la notion. */
  relatedLevel: LevelId;
}

/** Jeu à score : une partie = une graine, donc rejouable et utilisable en défi du jour. */
export interface ScoreGameSpec extends BaseSpec {
  kind: 'score';
  /** Jeu en temps réel : propose le rythme « calme ». */
  realtime: boolean;
}

/** Jeu par étapes : des énigmes fixes, 1 à 3 étoiles chacune. */
export interface StageGameSpec extends BaseSpec {
  kind: 'etapes';
  stages: StageSpec[];
}

export type ArcadeGameSpec = ScoreGameSpec | StageGameSpec;

export interface ArcadeStat {
  label: string;
  value: string;
}

export interface ArcadeResult {
  /** Entier positif ou nul. */
  score: number;
  outcome: 'win' | 'lose' | 'done';
  /** Titre du bilan : « Mission livrée », « Trois incidents »… */
  headline: string;
  stats: ArcadeStat[];
  /** Un conseil concret tiré de cette partie. */
  advice?: RichText;
}

export interface ScoreGameProps {
  /** Graine de la partie : même graine, même partie. */
  seed: string;
  pace: Pace;
  onFinish: (result: ArcadeResult) => void;
}

export interface StageGameProps {
  stageId: string;
  /** Appelé à chaque réussite, avec 1 à 3 étoiles. */
  onSolved: (stars: number) => void;
  /** Étape suivante, si elle existe. */
  onNext?: () => void;
  onExit: () => void;
}

/* ------------------------------------------------------------------ */
/* Sauvegarde                                                          */
/* ------------------------------------------------------------------ */

export interface ArcadeRecord {
  best: number;
  medal: Medal;
  runs: number;
}

export interface DailyState {
  /** Dernier jour où le défi a été joué (AAAA-MM-JJ), ou null. */
  last: string | null;
  streak: number;
  bestStreak: number;
  total: number;
}

export interface ArcadeSave {
  records: Partial<Record<ArcadeGameId, ArcadeRecord>>;
  /** Meilleur résultat par étape d'un jeu (« programme:p3 » → 3 étoiles). */
  stages: Record<string, number>;
  daily: DailyState;
}

export function emptyArcadeSave(): ArcadeSave {
  return { records: {}, stages: {}, daily: { last: null, streak: 0, bestStreak: 0, total: 0 } };
}
