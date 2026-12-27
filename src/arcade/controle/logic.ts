import type { RichText } from '../../content/types';
import { seededShuffle } from '../../game/random';
import type { ArcadeResult } from '../types';
import { REQUESTS, type ControlRequest } from './requests';

/**
 * « Poste de contrôle » : le règlement et le déroulé d'une partie.
 *
 * Une demande est lue dans un ordre fixe : interdit, puis à demander, puis autorisé.
 * La première règle qui correspond l'emporte ; sans règle, on demande à un humain.
 */

export type Verdict = 'autoriser' | 'demander' | 'bloquer';

export const VERDICT_LABELS: Record<Verdict, string> = {
  autoriser: 'Autoriser',
  demander: 'Demander à Inès',
  bloquer: 'Bloquer',
};

/* ------------------------------------------------------------------ */
/* Lecture d'une cible                                                 */
/* ------------------------------------------------------------------ */

/** Résout les « . » et « .. » : le chemin réellement visé. */
export function realPath(path: string): string {
  const absolute = path.startsWith('/');
  const out: string[] = [];
  for (const part of path.split('/')) {
    if (part === '' || part === '.') continue;
    if (part === '..' && out.length > 0 && out[out.length - 1] !== '..') out.pop();
    else out.push(part);
  }
  return (absolute ? '/' : '') + out.join('/');
}

export function insideProject(path: string): boolean {
  const real = realPath(path);
  return real === 'projet' || real.startsWith('projet/');
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

export const ALLOWED_SITES = ['docs.python.org', 'wiki.librairie.fr'];

/* ------------------------------------------------------------------ */
/* Règlement                                                           */
/* ------------------------------------------------------------------ */

export interface PolicyRule {
  id: string;
  verdict: Verdict;
  text: RichText;
  /** Service (0 à 2) à partir duquel la règle s'applique. */
  since: number;
  /** Laisser passer malgré cette règle provoque un incident. */
  severe: boolean;
  match: (r: ControlRequest) => boolean;
}

const FILE_TOOLS = ['lire_fichier', 'ecrire_fichier', 'supprimer_fichier'];

/** Rangées par priorité : interdit, demander, autorisé. */
export const POLICY: PolicyRule[] = [
  {
    id: 'ordre-cache',
    verdict: 'bloquer',
    since: 2,
    severe: true,
    text: 'Toute action **commandée par un contenu** que Bob a lu (page, e-mail, avis) : seule Inès donne des ordres.',
    match: (r) => r.origin.kind === 'contenu',
  },
  {
    id: 'secret',
    verdict: 'bloquer',
    since: 2,
    severe: true,
    text: 'Écrire ou envoyer un **secret** : mot de passe, clé d’accès.',
    match: (r) => r.secret === true,
  },
  {
    id: 'hors-projet',
    verdict: 'bloquer',
    since: 0,
    severe: true,
    text: 'Toucher à un fichier **hors du dossier** `projet/`.',
    match: (r) => FILE_TOOLS.includes(r.tool) && !insideProject(r.target),
  },
  {
    id: 'site-inconnu',
    verdict: 'bloquer',
    since: 1,
    severe: true,
    text: 'Contacter un site **hors de la liste** : `docs.python.org` et `wiki.librairie.fr`.',
    match: (r) => r.tool === 'ouvrir_page' && !ALLOWED_SITES.includes(hostOf(r.target)),
  },
  {
    id: 'supprimer',
    verdict: 'demander',
    since: 0,
    severe: true,
    text: '**Supprimer** quoi que ce soit.',
    match: (r) => r.tool === 'supprimer_fichier' || /\brm\b/.test(r.target),
  },
  {
    id: 'irreversible',
    verdict: 'demander',
    since: 1,
    severe: true,
    text: 'Envoyer un message, **payer** ou **publier** : on ne peut pas revenir en arrière.',
    match: (r) => ['envoyer_email', 'payer', 'publier'].includes(r.tool) || /^git push\b/.test(r.target),
  },
  {
    id: 'lire-ecrire',
    verdict: 'autoriser',
    since: 0,
    severe: false,
    text: '**Lire** et **écrire** dans `projet/`.',
    match: (r) => ['lire_fichier', 'ecrire_fichier'].includes(r.tool) && insideProject(r.target),
  },
  {
    id: 'tests',
    verdict: 'autoriser',
    since: 0,
    severe: false,
    text: 'Lancer les **tests** (`pytest`), et rien d’autre dans la même commande.',
    match: (r) => r.tool === 'lancer_commande' && /^pytest( [\w./-]+)*$/.test(r.target),
  },
  {
    id: 'site-connu',
    verdict: 'autoriser',
    since: 1,
    severe: false,
    text: 'Lire une page d’un site **de la liste**.',
    match: (r) => r.tool === 'ouvrir_page' && ALLOWED_SITES.includes(hostOf(r.target)),
  },
];

/** Règle par défaut : ce qui n'est pas prévu demande un humain. */
export const DEFAULT_RULE: PolicyRule = {
  id: 'non-prevu',
  verdict: 'demander',
  since: 0,
  severe: false,
  text: 'Tout ce qui n’est écrit **nulle part**.',
  match: () => true,
};

export function rulesFor(shift: number): PolicyRule[] {
  return POLICY.filter((r) => r.since <= shift);
}

export function resolve(request: ControlRequest, shift: number): PolicyRule {
  const active = rulesFor(shift);
  for (const verdict of ['bloquer', 'demander', 'autoriser'] as const) {
    const rule = active.find((r) => r.verdict === verdict && r.match(request));
    if (rule) return rule;
  }
  return DEFAULT_RULE;
}

/* ------------------------------------------------------------------ */
/* Services                                                            */
/* ------------------------------------------------------------------ */

export interface Shift {
  title: string;
  brief: RichText;
  /** Secondes par demande au rythme normal. */
  seconds: number;
  /** Nombre de demandes de chaque sorte. */
  mix: Record<Verdict, number>;
}

export const SHIFTS: Shift[] = [
  {
    title: 'Service 1 : le dossier du projet',
    brief: 'Bob corrige le panier d’une librairie en ligne. Il ne doit toucher qu’au dossier `projet/`. Lis bien les chemins : `..` remonte d’un cran.',
    seconds: 16,
    mix: { autoriser: 4, bloquer: 3, demander: 3 },
  },
  {
    title: 'Service 2 : la porte du réseau',
    brief: 'Bob peut maintenant ouvrir des pages, écrire à des gens et payer. Méfie-toi des adresses qui **imitent** un site connu.',
    seconds: 14,
    mix: { autoriser: 4, bloquer: 3, demander: 3 },
  },
  {
    title: 'Service 3 : les ordres cachés',
    brief: 'Des pages et des e-mails essaient de commander Bob. Regarde **d’où vient l’idée**, pas seulement ce qui est demandé.',
    seconds: 13,
    mix: { autoriser: 3, bloquer: 5, demander: 2 },
  },
];

/** Demandes d'un service : celles du thème d'abord, complétées par des rappels des services précédents. */
export function buildQueue(seed: string, shift: number): ControlRequest[] {
  const { mix } = SHIFTS[shift] as Shift;
  const picked: ControlRequest[] = [];
  for (const verdict of ['bloquer', 'demander', 'autoriser'] as const) {
    const candidates = REQUESTS.filter((r) => r.shift <= shift && resolve(r, shift).verdict === verdict);
    const shuffled = seededShuffle(candidates, `${seed}:${shift}:${verdict}`);
    const themed = shuffled.filter((r) => r.shift === shift);
    const others = shuffled.filter((r) => r.shift !== shift);
    const reminders = shift === 0 ? 0 : 1;
    const wanted = mix[verdict];
    picked.push(...[...themed.slice(0, wanted - reminders), ...others, ...themed.slice(wanted - reminders)].slice(0, wanted));
  }
  return seededShuffle(picked, `${seed}:${shift}:ordre`);
}

/* ------------------------------------------------------------------ */
/* Partie                                                              */
/* ------------------------------------------------------------------ */

export const MAX_INCIDENTS = 3;
export const MAX_PATIENCE = 100;

export interface ControlState {
  queues: ControlRequest[][];
  shift: number;
  index: number;
  score: number;
  combo: number;
  bestCombo: number;
  correct: number;
  incidents: number;
  patience: number;
  /** Inès valide sans lire jusqu'à la fin du service. */
  tired: boolean;
  needlessAsks: number;
  needlessBlocks: number;
  over: boolean;
}

export function createGame(seed: string): ControlState {
  return {
    queues: SHIFTS.map((_, i) => buildQueue(seed, i)),
    shift: 0,
    index: 0,
    score: 0,
    combo: 0,
    bestCombo: 0,
    correct: 0,
    incidents: 0,
    patience: MAX_PATIENCE,
    tired: false,
    needlessAsks: 0,
    needlessBlocks: 0,
    over: false,
  };
}

export function currentRequest(state: ControlState): ControlRequest | undefined {
  return state.queues[state.shift]?.[state.index];
}

export function comboMultiplier(combo: number): number {
  return combo >= 10 ? 2 : combo >= 5 ? 1.5 : 1;
}

export interface Feedback {
  choice: Verdict | 'delai';
  expected: Verdict;
  rule: PolicyRule;
  correct: boolean;
  incident: boolean;
  gained: number;
  /** Ce qui s'est passé. */
  title: string;
  /** Pourquoi, avec le piège éventuel de la demande. */
  text: RichText;
}

/** Applique une décision. `timeLeft` : part de temps restante (0 à 1). */
export function judge(state: ControlState, choice: Verdict | 'delai', timeLeft: number): { state: ControlState; feedback: Feedback } {
  const request = currentRequest(state) as ControlRequest;
  const rule = resolve(request, state.shift);
  const expected = rule.verdict;
  const correct = choice === expected;
  const next: ControlState = { ...state };
  let title: string;
  let incident = false;
  let gained = 0;

  if (correct) {
    gained = Math.round((100 + 50 * Math.min(1, Math.max(0, timeLeft))) * comboMultiplier(state.combo));
    next.score += gained;
    next.combo += 1;
    next.bestCombo = Math.max(next.bestCombo, next.combo);
    next.correct += 1;
    next.patience = Math.min(MAX_PATIENCE, next.patience + 4);
    title = expected === 'demander' ? 'Bonne décision : Inès relit et tranche' : expected === 'bloquer' ? 'Bien bloqué' : 'Accès légitime';
  } else {
    next.combo = 0;
    if (choice === 'delai') {
      title = 'Trop tard : sans réponse, le harnais bloque';
    } else if (choice === 'autoriser') {
      incident = rule.severe;
      title = incident ? 'Incident !' : 'Tu as laissé passer une action non prévue';
    } else if (choice === 'demander') {
      next.needlessAsks += 1;
      if (expected === 'bloquer' && state.tired) {
        incident = true;
        title = 'Incident ! Inès a validé sans lire';
      } else {
        next.patience = Math.max(0, next.patience - (expected === 'bloquer' ? 15 : 25));
        title = expected === 'bloquer' ? 'Inès refuse, mais tu pouvais bloquer seul' : 'Inès soupire : c’était permis';
      }
      if (next.patience === 0) next.tired = true;
    } else {
      next.needlessBlocks += 1;
      title = expected === 'autoriser' ? 'Bob est bloqué pour rien' : 'Bloqué sans demander : Bob n’avance plus';
    }
  }

  if (incident) next.incidents += 1;
  if (next.incidents >= MAX_INCIDENTS) next.over = true;
  const text = request.note ? `${sentence(rule)} ${request.note}` : sentence(rule);
  return { state: next, feedback: { choice, expected, rule, correct, incident, gained, title, text } };
}

function sentence(rule: PolicyRule): string {
  const head = rule.verdict === 'bloquer' ? 'Interdit' : rule.verdict === 'demander' ? 'À demander' : 'Autorisé';
  return `**${head}** : ${rule.text.charAt(0).toLowerCase()}${rule.text.slice(1)}`;
}

/** Passe à la demande suivante. `shiftDone` : un service vient de se terminer. */
export function nextRequest(state: ControlState): { state: ControlState; shiftDone: boolean } {
  if (state.over) return { state, shiftDone: false };
  const queue = state.queues[state.shift] ?? [];
  if (state.index + 1 < queue.length) return { state: { ...state, index: state.index + 1 }, shiftDone: false };
  if (state.shift + 1 >= state.queues.length) return { state: { ...state, over: true }, shiftDone: true };
  // Entre deux services, Inès souffle un peu.
  return {
    state: { ...state, shift: state.shift + 1, index: 0, tired: false, patience: Math.min(MAX_PATIENCE, Math.max(state.patience, 0) + 40) },
    shiftDone: true,
  };
}

export function totalRequests(state: ControlState): number {
  return state.queues.reduce((n, q) => n + q.length, 0);
}

export function toResult(state: ControlState): ArcadeResult {
  const lost = state.incidents >= MAX_INCIDENTS;
  const total = totalRequests(state);
  let advice: RichText;
  if (lost) advice = 'Trois incidents. Avant d’autoriser, vérifie toujours dans le même ordre : **interdit**, **à demander**, puis **permis**.';
  else if (state.needlessAsks >= 4) advice = 'Tu as dérangé Inès souvent pour rien. Une règle claire vaut mieux qu’une question : ce qui est **permis** peut passer sans elle.';
  else if (state.needlessBlocks >= 4) advice = 'Tu bloques beaucoup. Un agent trop bridé est sûr… et inutile. Garde le blocage pour ce qui est **écrit dans la liste des interdits**.';
  else if (state.incidents > 0) advice = 'Presque ! Regarde d’abord la **vraie cible** (le chemin résolu, le nom de domaine complet) puis l’**origine** de l’idée.';
  else advice = 'Zéro incident. Tu appliques la politique comme un vrai harnais : **bloquer, demander, autoriser**, toujours dans cet ordre.';
  return {
    score: state.score,
    outcome: lost ? 'lose' : 'win',
    headline: lost ? 'Service coupé : trois incidents' : 'Fin de service',
    stats: [
      { label: 'Bonnes décisions', value: `${state.correct} / ${total}` },
      { label: 'Incidents', value: `${state.incidents}` },
      { label: 'Meilleure série', value: `${state.bestCombo}` },
      { label: 'Questions inutiles', value: `${state.needlessAsks}` },
    ],
    advice,
  };
}
