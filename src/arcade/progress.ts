import { ALL_CARDS } from '../content/levels';
import { HARNESS_PIECES } from '../game/harness';
import { seededShuffle } from '../game/random';
import { completedCount, isLevelCompleted, type SaveData } from '../game/state';
import { ARCADE_GAMES, SCORE_GAMES, getGame } from './games';
import { bestScore, medalOf } from './medals';
import type { ArcadeGameSpec, ScoreGameSpec } from './types';

/** Ce que la sauvegarde permet de déduire : bornes allumées, défi du jour, trophées. */

export function isGameUnlocked(save: SaveData, spec: ArcadeGameSpec): boolean {
  return save.settings.unlockAll || isLevelCompleted(save, spec.unlockedBy);
}

export function unlockedGames(save: SaveData): ArcadeGameSpec[] {
  return ARCADE_GAMES.filter((g) => isGameUnlocked(save, g));
}

export interface DailyChallenge {
  day: string;
  game: ScoreGameSpec;
  seed: string;
  /** Score à atteindre pour « défi réussi » (le seuil du bronze). */
  target: number;
}

/** Même jour, mêmes bornes allumées → même défi. */
export function dailyChallenge(save: SaveData, day: string): DailyChallenge | null {
  const game = seededShuffle(SCORE_GAMES, `defi:${day}`).find((g) => isGameUnlocked(save, g));
  if (!game) return null;
  return { day, game, seed: `defi:${day}:${game.id}`, target: game.medals[0] };
}

/* ------------------------------------------------------------------ */
/* Trophées                                                            */
/* ------------------------------------------------------------------ */

export interface Trophy {
  id: string;
  title: string;
  /** Comment l'obtenir. */
  how: string;
  icon: string;
  /** Avancement : [actuel, objectif]. Obtenu quand actuel ≥ objectif. */
  progress: (save: SaveData) => [current: number, goal: number];
}

const flawlessBosses = (save: SaveData) => Object.values(save.levels).filter((l) => l && l.bossBest >= 1).length;
const medalCount = (save: SaveData, min: number) => ARCADE_GAMES.filter((g) => medalOf(save.arcade, g) >= min).length;

function solvedStages(save: SaveData, gameId: string): [number, number] {
  const spec = getGame(gameId);
  if (!spec || spec.kind !== 'etapes') return [0, 1];
  return [spec.stages.filter((s) => (save.arcade.stages[`${gameId}:${s.id}`] ?? 0) > 0).length, spec.stages.length];
}

export const TROPHIES: Trophy[] = [
  { id: 'premier-pas', title: 'Premier démarrage', how: 'Terminer un niveau.', icon: 'play', progress: (s) => [completedCount(s), 1] },
  { id: 'mi-parcours', title: 'Moitié de harnais', how: 'Équiper 7 pièces.', icon: 'wrench', progress: (s) => [s.pieces.length, 7] },
  { id: 'harnais-complet', title: 'Harnais complet', how: 'Équiper toutes les pièces.', icon: 'chip', progress: (s) => [s.pieces.length, HARNESS_PIECES.length] },
  { id: 'sans-faute', title: 'Sans-faute', how: 'Battre un boss sans une erreur.', icon: 'sword', progress: (s) => [flawlessBosses(s), 1] },
  { id: 'cinq-sans-faute', title: 'Imparable', how: 'Battre 5 boss sans une erreur.', icon: 'heart', progress: (s) => [flawlessBosses(s), 5] },
  { id: 'premiere-medaille', title: 'Première pièce', how: 'Gagner une médaille dans l’arcade.', icon: 'joystick', progress: (s) => [medalCount(s, 1), 1] },
  { id: 'toutes-bornes', title: 'Tour de salle', how: 'Une médaille sur chaque borne.', icon: 'medal', progress: (s) => [medalCount(s, 1), ARCADE_GAMES.length] },
  { id: 'trois-ors', title: 'Mains d’or', how: 'Trois médailles d’or.', icon: 'star', progress: (s) => [medalCount(s, 3), 3] },
  { id: 'tout-or', title: 'Légende de la salle', how: 'L’or sur chaque borne.', icon: 'trophy', progress: (s) => [medalCount(s, 3), ARCADE_GAMES.length] },
  { id: 'serie-3', title: 'Bonne habitude', how: 'Trois défis du jour d’affilée.', icon: 'flame', progress: (s) => [s.arcade.daily.bestStreak, 3] },
  { id: 'serie-7', title: 'Rendez-vous pris', how: 'Sept défis du jour d’affilée.', icon: 'calendar', progress: (s) => [s.arcade.daily.bestStreak, 7] },
  { id: 'cartes-20', title: 'Belle main', how: 'Collectionner 20 cartes.', icon: 'cards', progress: (s) => [s.cards.length, 20] },
  { id: 'cartes-toutes', title: 'Glossaire complet', how: 'Collectionner toutes les cartes.', icon: 'book', progress: (s) => [s.cards.length, ALL_CARDS.length] },
  { id: 'memoire', title: 'Mémoire longue', how: 'Maîtriser 10 cartes en révision.', icon: 'review', progress: (s) => [s.review.mastered.length, 10] },
  { id: 'enigmes', title: 'Boucle bouclée', how: 'Résoudre toutes les énigmes de Bob programmable.', icon: 'bolt', progress: (s) => solvedStages(s, 'programme') },
  { id: 'enquetes', title: 'Affaires classées', how: 'Élucider toutes les affaires de Détective de traces.', icon: 'magnifier', progress: (s) => solvedStages(s, 'traces') },
];

export function hasTrophy(save: SaveData, trophy: Trophy): boolean {
  const [current, goal] = trophy.progress(save);
  return current >= goal;
}

export function earnedTrophies(save: SaveData): string[] {
  return TROPHIES.filter((t) => hasTrophy(save, t)).map((t) => t.id);
}

/** Affichage d'un score : « 3 200 points » ou « 12 étoiles ». */
export function scoreLabel(spec: ArcadeGameSpec, score: number): string {
  const n = score.toLocaleString('fr-FR').replace(/ | /g, ' ');
  if (spec.kind === 'etapes') return `${n} étoile${score > 1 ? 's' : ''}`;
  return `${n} point${score > 1 ? 's' : ''}`;
}

export function bestLabel(save: SaveData, spec: ArcadeGameSpec): string {
  return scoreLabel(spec, bestScore(save.arcade, spec));
}
