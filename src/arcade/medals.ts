import type { ArcadeGameSpec, ArcadeSave, DailyState, Medal } from './types';

/** Médailles, étoiles et défi du jour : fonctions pures, utilisées par la sauvegarde et par l'interface. */

/** XP totale rapportée par une médaille (seule l'amélioration compte, voir awardXp). */
export const MEDAL_XP: Record<Medal, number> = { 0: 0, 1: 15, 2: 35, 3: 60 };

export function medalFor(spec: ArcadeGameSpec, score: number): Medal {
  const [bronze, silver, gold] = spec.medals;
  if (score >= gold) return 3;
  if (score >= silver) return 2;
  if (score >= bronze) return 1;
  return 0;
}

export function stageKey(gameId: string, stageId: string): string {
  return `${gameId}:${stageId}`;
}

export function stageStars(arcade: ArcadeSave, gameId: string, stageId: string): number {
  return arcade.stages[stageKey(gameId, stageId)] ?? 0;
}

/** Meilleur score d'un jeu à score, ou total d'étoiles d'un jeu par étapes. */
export function bestScore(arcade: ArcadeSave, spec: ArcadeGameSpec): number {
  if (spec.kind === 'etapes') return spec.stages.reduce((sum, s) => sum + stageStars(arcade, spec.id, s.id), 0);
  return arcade.records[spec.id]?.best ?? 0;
}

export function medalOf(arcade: ArcadeSave, spec: ArcadeGameSpec): Medal {
  return medalFor(spec, bestScore(arcade, spec));
}

/** Cartes bonus acquises avec cette médaille. */
export function cardsForMedal(spec: ArcadeGameSpec, medal: Medal): string[] {
  return spec.cards.filter((c) => c.medal <= medal).map((c) => c.cardId);
}

/** Une étape est ouverte si la précédente a au moins une étoile. */
export function isStageOpen(arcade: ArcadeSave, spec: ArcadeGameSpec, index: number, openAll: boolean): boolean {
  if (spec.kind !== 'etapes') return false;
  if (index === 0 || openAll) return true;
  const previous = spec.stages[index - 1];
  const current = spec.stages[index];
  if (!previous || !current) return false;
  return stageStars(arcade, spec.id, previous.id) > 0 || stageStars(arcade, spec.id, current.id) > 0;
}

/* ------------------------------------------------------------------ */
/* Enregistrement des parties                                          */
/* ------------------------------------------------------------------ */

export function recordScore(arcade: ArcadeSave, spec: ArcadeGameSpec, score: number): ArcadeSave {
  const safe = Number.isFinite(score) ? Math.max(0, Math.round(score)) : 0;
  const previous = arcade.records[spec.id];
  const best = Math.max(previous?.best ?? 0, safe);
  return {
    ...arcade,
    records: { ...arcade.records, [spec.id]: { best, medal: medalFor(spec, best), runs: (previous?.runs ?? 0) + 1 } },
  };
}

export function recordStage(arcade: ArcadeSave, spec: ArcadeGameSpec, stageId: string, stars: number): ArcadeSave {
  const key = stageKey(spec.id, stageId);
  const safe = Math.min(3, Math.max(0, Math.round(stars)));
  if (safe <= (arcade.stages[key] ?? 0)) return arcade;
  return { ...arcade, stages: { ...arcade.stages, [key]: safe } };
}

/* ------------------------------------------------------------------ */
/* Défi du jour                                                        */
/* ------------------------------------------------------------------ */

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Date locale au format AAAA-MM-JJ. */
export function dayKey(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function isDayKey(value: unknown): value is string {
  return typeof value === 'string' && DAY_PATTERN.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
}

/** Nombre de jours entre deux dates (positif si `to` est après `from`). */
export function dayGap(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** Un jour de repos est permis : la série continue si l'écart est d'un ou deux jours. */
const MAX_GAP = 2;

export function applyDaily(daily: DailyState, day: string): DailyState {
  if (!isDayKey(day)) return daily;
  const gap = daily.last ? dayGap(daily.last, day) : Infinity;
  if (gap <= 0) return daily;
  const streak = gap <= MAX_GAP ? daily.streak + 1 : 1;
  return { last: day, streak, bestStreak: Math.max(daily.bestStreak, streak), total: daily.total + 1 };
}

/** Série encore vivante aujourd'hui (0 si elle est interrompue). */
export function liveStreak(daily: DailyState, today: string): number {
  if (!daily.last) return 0;
  const gap = dayGap(daily.last, today);
  return gap >= 0 && gap <= MAX_GAP ? daily.streak : 0;
}
