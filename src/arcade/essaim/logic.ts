import type { RichText } from '../../content/types';
import { createRng, seededShuffle } from '../../game/random';
import type { ArcadeResult } from '../types';
import { MISSIONS, type MissionDef, type TaskDef } from './missions';

/** « L'Essaim » : les règles, sans interface. Le temps avance avec `tick`. */

export type Model = 'petit' | 'grand';

export const MODELS: Record<Model, { label: string; speed: number; price: number }> = {
  petit: { label: 'Petit modèle', speed: 0.65, price: 1 },
  grand: { label: 'Grand modèle', speed: 1, price: 3 },
};

/** Risque de défaut caché. Une tâche facile réussit avec les deux modèles. */
const DEFECT_RISK: Record<Model, number> = { petit: 0.75, grand: 0.1 };

export type TaskStatus = 'attente' | 'encours' | 'faite' | 'verifiee';

export interface TaskState {
  status: TaskStatus;
  model: Model | null;
  progress: number;
  startedAt: number;
  attempts: number;
  /** Défaut caché : le joueur ne le voit qu'après une vérification. */
  defect: boolean;
  /** Le sous-agent tourne en rond. */
  looping: boolean;
  /** À refaire après un conflit ou un défaut trouvé. */
  redo: boolean;
}

export interface SwarmEvent {
  id: number;
  kind: 'info' | 'bien' | 'alerte';
  text: string;
}

export interface MissionReport {
  delivered: boolean;
  seconds: number;
  credits: number;
  /** Défauts livrés au client sans avoir été vus. */
  hidden: number;
  /** Défauts repérés par une vérification. */
  found: number;
  conflicts: number;
  points: number;
  parts: { label: string; points: number }[];
}

export interface SwarmState {
  seed: string;
  mission: number;
  phase: 'brief' | 'jeu' | 'rapport' | 'fini';
  time: number;
  credits: number;
  tasks: Record<string, TaskState>;
  check: { left: number; total: number; ids: string[] } | null;
  /** Dernière écriture de chaque fichier. */
  writes: Record<string, number>;
  /** Tâches dont le premier sous-agent va tourner en rond. */
  willLoop: string[];
  found: number;
  conflicts: number;
  events: SwarmEvent[];
  nextEvent: number;
  reports: MissionReport[];
}

export const missionOf = (s: SwarmState): MissionDef => MISSIONS[Math.min(s.mission, MISSIONS.length - 1)] as MissionDef;
export const taskDef = (s: SwarmState, id: string): TaskDef => missionOf(s).tasks.find((t) => t.id === id) as TaskDef;

function openMission(s: SwarmState, mission: number): SwarmState {
  const def = MISSIONS[mission] as MissionDef;
  const tasks: Record<string, TaskState> = {};
  for (const t of def.tasks) tasks[t.id] = { status: 'attente', model: null, progress: 0, startedAt: 0, attempts: 0, defect: false, looping: false, redo: false };
  return {
    ...s,
    mission,
    phase: 'brief',
    time: 0,
    credits: 0,
    tasks,
    check: null,
    writes: {},
    willLoop: seededShuffle(def.tasks.map((t) => t.id), `${s.seed}:${def.id}:boucle`).slice(0, def.loops),
    found: 0,
    conflicts: 0,
    events: [],
  };
}

export function createSwarm(seed: string): SwarmState {
  const empty: SwarmState = { seed, mission: 0, phase: 'brief', time: 0, credits: 0, tasks: {}, check: null, writes: {}, willLoop: [], found: 0, conflicts: 0, events: [], nextEvent: 1, reports: [] };
  return openMission(empty, 0);
}

export const beginMission = (s: SwarmState): SwarmState => (s.phase === 'brief' ? { ...s, phase: 'jeu' } : s);

export function nextMission(s: SwarmState): SwarmState {
  if (s.phase !== 'rapport') return s;
  return s.mission + 1 >= MISSIONS.length ? { ...s, phase: 'fini' } : openMission(s, s.mission + 1);
}

/* ------------------------------------------------------------------ */
/* Lecture de l'état                                                   */
/* ------------------------------------------------------------------ */

const isDone = (t: TaskState | undefined) => t?.status === 'faite' || t?.status === 'verifiee';

/** Tâches dont il manque encore le résultat. */
export function blockers(s: SwarmState, id: string): TaskDef[] {
  return taskDef(s, id).deps.filter((d) => !isDone(s.tasks[d])).map((d) => taskDef(s, d));
}

export const isReady = (s: SwarmState, id: string): boolean => s.tasks[id]?.status === 'attente' && blockers(s, id).length === 0;
export const busyDrones = (s: SwarmState): number => Object.values(s.tasks).filter((t) => t.status === 'encours').length + (s.check ? 1 : 0);
export const freeDrones = (s: SwarmState): number => missionOf(s).drones - busyDrones(s);
export const allDone = (s: SwarmState): boolean => Object.values(s.tasks).every(isDone);
export const uncheckedIds = (s: SwarmState): string[] => missionOf(s).tasks.filter((t) => s.tasks[t.id]?.status === 'faite').map((t) => t.id);

/** Autre tâche en cours qui écrit dans le même fichier. */
export function writerOf(s: SwarmState, id: string): TaskDef | undefined {
  const { file } = taskDef(s, id);
  return missionOf(s).tasks.find((t) => t.id !== id && t.file === file && s.tasks[t.id]?.status === 'encours');
}

export const taskSeconds = (t: TaskDef, model: Model): number => t.work * MODELS[model].speed;
export const taskCost = (t: TaskDef, model: Model): number => t.work * MODELS[model].price;
export const checkSeconds = (count: number): number => 2.5 + 0.7 * count;
export const checkCost = (count: number): number => 2 + count;

/* ------------------------------------------------------------------ */
/* Ordres                                                              */
/* ------------------------------------------------------------------ */

function log(s: SwarmState, kind: SwarmEvent['kind'], text: string): SwarmState {
  return { ...s, events: [...s.events, { id: s.nextEvent, kind, text }].slice(-6), nextEvent: s.nextEvent + 1 };
}

const patch = (s: SwarmState, id: string, p: Partial<TaskState>): SwarmState => ({ ...s, tasks: { ...s.tasks, [id]: { ...(s.tasks[id] as TaskState), ...p } } });

export function launch(s: SwarmState, id: string, model: Model): SwarmState {
  if (s.phase !== 'jeu' || !isReady(s, id) || freeDrones(s) <= 0) return s;
  const t = s.tasks[id] as TaskState;
  const next = patch(s, id, { status: 'encours', model, progress: 0, startedAt: s.time, attempts: t.attempts + 1, looping: false, defect: false, redo: false });
  return log(next, 'info', `« ${taskDef(s, id).name} » confiée à un ${MODELS[model].label.toLowerCase()}.`);
}

/** Arrête un sous-agent. Son travail en cours est perdu, pas les crédits déjà dépensés. */
export function recall(s: SwarmState, id: string): SwarmState {
  const t = s.tasks[id];
  if (s.phase !== 'jeu' || t?.status !== 'encours') return s;
  return log(patch(s, id, { status: 'attente', model: null, progress: 0, looping: false }), 'info', `Sous-agent rappelé : « ${taskDef(s, id).name} » est à relancer.`);
}

export function startCheck(s: SwarmState): SwarmState {
  const ids = uncheckedIds(s);
  if (s.phase !== 'jeu' || s.check || ids.length === 0 || freeDrones(s) <= 0) return s;
  const total = checkSeconds(ids.length);
  return log({ ...s, check: { left: total, total, ids }, credits: s.credits + checkCost(ids.length) }, 'info', `Vérification de ${ids.length} tâche${ids.length > 1 ? 's' : ''} en cours.`);
}

/* ------------------------------------------------------------------ */
/* Le temps                                                            */
/* ------------------------------------------------------------------ */

function complete(s: SwarmState, def: TaskDef): SwarmState {
  const t = s.tasks[def.id] as TaskState;
  const lastWrite = s.writes[def.file];
  if (lastWrite !== undefined && lastWrite > t.startedAt) {
    const next = patch(s, def.id, { status: 'attente', model: null, progress: 0, redo: true });
    return log({ ...next, conflicts: s.conflicts + 1 }, 'alerte', `Conflit dans ${def.file} : « ${def.name} » est à refaire.`);
  }
  const risk = def.hard ? DEFECT_RISK[t.model as Model] : 0;
  const defect = createRng(`${s.seed}:${missionOf(s).id}:${def.id}:${t.attempts}`)() < risk;
  const next = patch(s, def.id, { status: 'faite', progress: 1, defect });
  return log({ ...next, writes: { ...s.writes, [def.file]: s.time } }, 'bien', `« ${def.name} » terminée, pas encore vérifiée.`);
}

/** Tout ce qui s'appuie, de près ou de loin, sur une tâche. */
export function dependents(def: MissionDef, id: string): string[] {
  const out = new Set<string>();
  const visit = (x: string) => {
    for (const t of def.tasks) {
      if (t.deps.includes(x) && !out.has(t.id)) {
        out.add(t.id);
        visit(t.id);
      }
    }
  };
  visit(id);
  return [...out];
}

function finishCheck(s: SwarmState, ids: string[]): SwarmState {
  const def = missionOf(s);
  const broken = ids.filter((id) => s.tasks[id]?.status === 'faite' && s.tasks[id]?.defect);
  let next = s;
  const lost = new Set<string>();
  for (const id of broken) {
    for (const d of dependents(def, id)) if (next.tasks[d]?.status !== 'attente') lost.add(d);
    next = patch(next, id, { status: 'attente', model: null, progress: 0, defect: false, redo: true });
  }
  for (const id of lost) next = patch(next, id, { status: 'attente', model: null, progress: 0, defect: false, looping: false, redo: true });
  for (const id of ids) if (next.tasks[id]?.status === 'faite') next = patch(next, id, { status: 'verifiee' });
  if (broken.length === 0) return log(next, 'bien', 'Vérification terminée : rien à signaler.');
  const names = broken.map((id) => `« ${taskDef(s, id).name} »`).join(' et ');
  const extra = [...lost].filter((id) => !broken.includes(id)).length;
  return log({ ...next, found: next.found + broken.length }, 'alerte', `Défaut trouvé dans ${names}. À refaire${extra > 0 ? `, avec ${extra} tâche${extra > 1 ? 's' : ''} qui s’appuyai${extra > 1 ? 'en' : ''}t dessus` : ''}.`);
}

export function tick(s: SwarmState, dt: number): SwarmState {
  if (s.phase !== 'jeu') return s;
  const def = missionOf(s);
  let next: SwarmState = { ...s, time: s.time + dt };
  for (const t of def.tasks) {
    const state = next.tasks[t.id] as TaskState;
    if (state.status !== 'encours') continue;
    const model = state.model as Model;
    const share = dt / taskSeconds(t, model);
    next = { ...next, credits: next.credits + taskCost(t, model) * share };
    if (state.looping) continue;
    const progress = Math.min(1, state.progress + share);
    if (state.attempts === 1 && next.willLoop.includes(t.id) && progress >= 0.55) {
      next = log(patch(next, t.id, { looping: true, progress: 0.55 }), 'alerte', `Un sous-agent tourne en rond sur « ${t.name} ». Rappelle-le !`);
    } else {
      next = patch(next, t.id, { progress });
      if (progress >= 1) next = complete(next, t);
    }
  }
  if (next.check) {
    const left = next.check.left - dt;
    next = left > 0 ? { ...next, check: { ...next.check, left } } : finishCheck({ ...next, check: null }, next.check.ids);
  }
  return next.time >= def.limit ? closeMission(next, false) : next;
}

/* ------------------------------------------------------------------ */
/* Livraison et points                                                 */
/* ------------------------------------------------------------------ */

export function deliver(s: SwarmState): SwarmState {
  return s.phase === 'jeu' && allDone(s) && !s.check ? closeMission(s, true) : s;
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

function closeMission(s: SwarmState, delivered: boolean): SwarmState {
  const def = missionOf(s);
  const hidden = Object.values(s.tasks).filter((t) => t.status === 'faite' && t.defect).length;
  const done = Object.values(s.tasks).filter(isDone).length;
  const parts = delivered
    ? [
        { label: 'Projet livré', points: 300 },
        { label: 'Vitesse', points: Math.round(300 * clamp01((def.limit - s.time) / (def.limit * 0.55))) },
        { label: 'Économies', points: Math.round(300 * clamp01((def.budget - s.credits) / (def.budget * 0.5))) },
        hidden === 0 ? { label: 'Aucun défaut', points: 300 } : { label: `${hidden} défaut${hidden > 1 ? 's' : ''} chez le client`, points: -250 * hidden },
      ]
    : [{ label: `Temps écoulé, ${done} tâche${done > 1 ? 's' : ''} sur ${def.tasks.length}`, points: Math.round((150 * done) / def.tasks.length) }];
  const points = Math.max(0, parts.reduce((n, p) => n + p.points, 0));
  const report: MissionReport = { delivered, seconds: Math.round(s.time), credits: Math.round(s.credits), hidden, found: s.found, conflicts: s.conflicts, points, parts };
  return { ...s, phase: 'rapport', check: null, reports: [...s.reports, report] };
}

export const totalScore = (s: SwarmState): number => s.reports.reduce((n, r) => n + r.points, 0);

export function toResult(s: SwarmState): ArcadeResult {
  const sum = (pick: (r: MissionReport) => number) => s.reports.reduce((n, r) => n + pick(r), 0);
  const delivered = s.reports.filter((r) => r.delivered).length;
  const hidden = sum((r) => r.hidden);
  const conflicts = sum((r) => r.conflicts);
  const economy = s.reports.filter((r) => r.delivered && (r.parts.find((p) => p.label === 'Économies')?.points ?? 0) < 100).length;
  let advice: RichText;
  if (hidden > 0) advice = `${hidden === 1 ? 'Un défaut est parti' : `${hidden} défauts sont partis`} chez le client. Une **vérification** prend quelques secondes ; elle vaut surtout après les tâches difficiles.`;
  else if (conflicts > 0) advice = 'Deux sous-agents se sont marché dessus. Avant d’en lancer un, regarde **le fichier qu’il écrit** : mêmes fichiers, l’un après l’autre.';
  else if (delivered < s.reports.length) advice = 'Un projet n’est pas parti à temps. Lance d’abord les tâches dont **beaucoup d’autres dépendent** : ce sont elles qui fixent la durée totale.';
  else if (economy > 0) advice = 'Tout est livré, mais la facture est lourde. Le **petit modèle** réussit aussi bien les tâches faciles, pour trois fois moins cher.';
  else advice = 'Belle orchestration : du parallèle là où c’est possible, le bon modèle au bon endroit, et une vérification avant de livrer.';
  return {
    score: totalScore(s),
    outcome: delivered >= 2 ? 'win' : 'lose',
    headline: delivered === MISSIONS.length ? 'Trois projets livrés' : delivered > 0 ? `${delivered} projet${delivered > 1 ? 's' : ''} sur ${MISSIONS.length} livré${delivered > 1 ? 's' : ''}` : 'Aucun projet livré à temps',
    stats: [
      { label: 'Projets livrés', value: `${delivered} / ${MISSIONS.length}` },
      { label: 'Défauts repérés', value: `${sum((r) => r.found)}` },
      { label: 'Défauts livrés', value: `${hidden}` },
      { label: 'Conflits', value: `${conflicts}` },
      { label: 'Crédits dépensés', value: `${sum((r) => r.credits)}` },
    ],
    advice,
  };
}
