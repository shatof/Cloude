import type { RichText } from '../../content/types';
import { createRng, seededShuffle } from '../../game/random';
import type { ArcadeResult, Pace } from '../types';
import { ABSENT, GROUNDED, PAIRS, PROBABLE, pairRows, type RowDef, type TokenOption } from './rows';

/** « Pluie de tokens » : les règles, sans interface. Le temps avance avec `step`. */

export const LANES = 4;
export const MAX_COHERENCE = 5;
export const ROWS_PER_WAVE = 8;
/** Moment de la chute où deux tokens échangent leur place. */
export const SWAP_AT = 0.42;
const DROP_SECONDS = 0.14;
const SPEED_BONUS = 50;
/** Une belle série répare le texte. */
export const HEAL_EVERY = 5;

export const WAVES: { title: string; brief: RichText; hot: number }[] = [
  {
    title: 'Vague 1 : le plus probable',
    brief: 'Lis le début de la phrase et attrape la suite **la plus probable**. Un token « plausible » rapporte un peu, un token absurde abîme la cohérence.',
    hot: 2,
  },
  {
    title: 'Vague 2 : le contexte change tout',
    brief: 'Les phrases vont par deux : **mêmes mots, autre contexte**. Lis bien la ligne « Contexte » avant de choisir.',
    hot: 2,
  },
  {
    title: 'Vague 3 : vrai ou inventé ?',
    brief: 'Ici, le plus probable est parfois **inventé**. Si la réponse est dans le contexte, attrape-la. Sinon, prends le token **chercher** : il lance une vérification au lieu de répondre.',
    hot: 3,
  },
];

export interface Row extends RowDef {
  wave: number;
  /** Ordre des options, colonne par colonne. */
  lanes: number[];
  hot: boolean;
  /** Colonnes échangées pendant la chute (rangée chaude). */
  swap: [number, number];
}

export type Phase = 'vague' | 'lecture' | 'chute' | 'bilan' | 'fini';

export interface Catch {
  id: number;
  option: TokenOption;
  gained: number;
  speed: number;
  healed: boolean;
}

export interface PluieState {
  rows: Row[];
  index: number;
  phase: Phase;
  /** Temps passé dans la phase, en secondes. */
  t: number;
  lanes: number[];
  bob: number;
  /** Hauteur de chute, de 0 (en haut) à 1 (au sol). */
  y: number;
  /** Hauteur à laquelle le joueur a lâché la rangée. */
  dropped: number | null;
  swapped: boolean;
  score: number;
  combo: number;
  bestCombo: number;
  coherence: number;
  last: Catch | null;
  results: { wave: number; hot: boolean; kind: TokenOption['kind'] }[];
}

/* ------------------------------------------------------------------ */
/* Préparation                                                         */
/* ------------------------------------------------------------------ */

export function buildRows(seed: string): Row[] {
  const one = seededShuffle(PROBABLE, `${seed}:v1`).slice(0, ROWS_PER_WAVE);
  const two = seededShuffle(PAIRS, `${seed}:v2`)
    .slice(0, ROWS_PER_WAVE / 2)
    .flatMap((pair, i) => {
      const [a, b] = pairRows(pair);
      // Le basculement se voit mieux quand les deux phrases se suivent ; l'ordre, lui, varie.
      const flip = createRng(`${seed}:paire${i}`)() < 0.5;
      return flip ? [{ ...b, note: undefined }, { ...a, note: 'Même phrase, autre **contexte** : les probabilités ont basculé.' }] : [a, b];
    });
  const three = seededShuffle(
    [...seededShuffle(GROUNDED, `${seed}:v3a`).slice(0, ROWS_PER_WAVE / 2), ...seededShuffle(ABSENT, `${seed}:v3b`).slice(0, ROWS_PER_WAVE / 2)],
    `${seed}:v3`,
  );
  return [one, two, three].flatMap((defs, wave) => {
    const hotCount = (WAVES[wave] as (typeof WAVES)[number]).hot;
    // Jamais la première phrase d'une vague : on laisse le temps de comprendre.
    const hot = new Set(seededShuffle([2, 3, 4, 5, 6, 7], `${seed}:chaud${wave}`).slice(0, hotCount));
    return defs.map((def, i): Row => {
      const key = `${seed}:${def.id}`;
      const lanes = seededShuffle([0, 1, 2, 3], `${key}:colonnes`);
      const best = lanes.findIndex((n) => def.options[n]?.kind === 'best');
      const others = seededShuffle([0, 1, 2, 3].filter((l) => l !== best), `${key}:echange`) as [number, number, number];
      // Trois fois sur quatre, le bon token fait partie de l'échange.
      const swap: [number, number] = createRng(`${key}:piege`)() < 0.75 ? [best, others[0]] : [others[0], others[1]];
      return { ...def, wave, lanes, hot: hot.has(i), swap };
    });
  });
}

export function createPluie(seed: string): PluieState {
  const rows = buildRows(seed);
  return {
    rows,
    index: 0,
    phase: 'vague',
    t: 0,
    lanes: (rows[0] as Row).lanes,
    bob: 1,
    y: 0,
    dropped: null,
    swapped: false,
    score: 0,
    combo: 0,
    bestCombo: 0,
    coherence: MAX_COHERENCE,
    last: null,
    results: [],
  };
}

export const currentRow = (s: PluieState): Row => s.rows[Math.min(s.index, s.rows.length - 1)] as Row;

export function multiplier(combo: number): number {
  if (combo >= 12) return 4;
  if (combo >= 8) return 3;
  return combo >= 4 ? 2 : 1;
}

/* ------------------------------------------------------------------ */
/* Durées                                                              */
/* ------------------------------------------------------------------ */

const words = (text: string) => text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

/** Temps de lecture avant la chute, selon la longueur du texte. */
export function readSeconds(row: Row, pace: Pace): number {
  const base = row.context ? 0.9 + words(`${row.context} ${row.prompt}`) / 5 : 1.1;
  return pace === 'calme' ? base * 1.8 : base;
}

/** La chute accélère au fil de la partie. */
export function fallSeconds(index: number, pace: Pace): number {
  const progress = index / (WAVES.length * ROWS_PER_WAVE - 1);
  return pace === 'calme' ? 9 - 2 * progress : 5 - 2 * progress;
}

export function revealSeconds(s: PluieState, pace: Pace): number {
  const good = s.last?.option.kind === 'best';
  const base = good ? 1.2 : 2.8;
  const reading = currentRow(s).note && (!good || s.results.length % ROWS_PER_WAVE === 1) ? 1 : 0;
  return (base + reading) * (pace === 'calme' ? 1.7 : 1);
}

/* ------------------------------------------------------------------ */
/* Déroulé                                                             */
/* ------------------------------------------------------------------ */

function openRow(s: PluieState): PluieState {
  return { ...s, phase: 'lecture', t: 0, y: 0, dropped: null, swapped: false, lanes: currentRow(s).lanes, last: null };
}

/** Lance la vague annoncée. */
export function startWave(s: PluieState): PluieState {
  return s.phase === 'vague' ? openRow(s) : s;
}

export function moveTo(s: PluieState, lane: number): PluieState {
  if ((s.phase !== 'lecture' && s.phase !== 'chute') || s.dropped !== null) return s;
  const bob = Math.min(LANES - 1, Math.max(0, lane));
  return bob === s.bob ? s : { ...s, bob };
}

/** Fait tomber la rangée d'un coup. Plus c'est tôt, plus le bonus est grand. */
export function drop(s: PluieState): PluieState {
  if (s.phase === 'lecture') return { ...s, phase: 'chute', t: 0, dropped: 0 };
  return s.phase === 'chute' && s.dropped === null ? { ...s, dropped: s.y } : s;
}

function land(s: PluieState, pace: Pace): PluieState {
  const row = currentRow(s);
  const option = row.options[s.lanes[s.bob] as number] as TokenOption;
  const speed = pace === 'calme' ? SPEED_BONUS / 2 : s.dropped === null ? 0 : Math.round(SPEED_BONUS * (1 - s.dropped));
  let { combo, coherence } = s;
  let gained = 0;
  let healed = false;
  if (option.kind === 'best') {
    combo += 1;
    healed = combo % HEAL_EVERY === 0 && coherence < MAX_COHERENCE;
    if (healed) coherence += 1;
    gained = (100 + speed) * multiplier(combo);
  } else if (option.kind === 'ok') {
    gained = 40;
  } else {
    combo = 0;
    coherence -= 1;
  }
  return {
    ...s,
    phase: 'bilan',
    t: 0,
    y: 1,
    combo,
    coherence,
    bestCombo: Math.max(s.bestCombo, combo),
    score: s.score + gained,
    last: { id: s.index + 1, option, gained, speed: option.kind === 'best' ? speed : 0, healed },
    results: [...s.results, { wave: row.wave, hot: row.hot, kind: option.kind }],
  };
}

/** Passe à la phrase suivante (ou à la vague suivante, ou à la fin). */
export function advance(s: PluieState): PluieState {
  if (s.phase !== 'bilan') return s;
  const index = s.index + 1;
  if (s.coherence <= 0) return { ...s, phase: 'fini' };
  if (index >= s.rows.length) return { ...s, phase: 'fini', score: s.score + s.coherence * 150 };
  const next = { ...s, index };
  if (currentRow(next).wave !== currentRow(s).wave) return { ...next, phase: 'vague', t: 0, y: 0, last: null, dropped: null, lanes: currentRow(next).lanes };
  return openRow(next);
}

export function step(s: PluieState, dt: number, pace: Pace): PluieState {
  const t = s.t + dt;
  if (s.phase === 'lecture') return t >= readSeconds(currentRow(s), pace) ? { ...s, phase: 'chute', t: 0 } : { ...s, t };
  if (s.phase === 'bilan') return t >= revealSeconds(s, pace) ? advance(s) : { ...s, t };
  if (s.phase !== 'chute') return s;
  const y = Math.min(1, s.y + dt / (s.dropped === null ? fallSeconds(s.index, pace) : DROP_SECONDS));
  const row = currentRow(s);
  let next: PluieState = { ...s, t, y };
  // Lâcher la rangée assez tôt évite l'échange.
  if (row.hot && !s.swapped && s.dropped === null && y >= SWAP_AT) {
    const lanes = [...s.lanes];
    const [a, b] = row.swap;
    [lanes[a], lanes[b]] = [lanes[b] as number, lanes[a] as number];
    next = { ...next, lanes, swapped: true };
  }
  return y >= 1 ? land(next, pace) : next;
}

/* ------------------------------------------------------------------ */
/* Affichage des probabilités et bilan                                 */
/* ------------------------------------------------------------------ */

/** Température haute : les écarts se resserrent (racine des probabilités, à total égal). */
export function shownProbability(row: Row, option: TokenOption): number {
  if (!row.hot) return option.p;
  const soft = (p: number) => Math.max(p, 0.3) ** (1 / 1.8);
  const total = row.options.reduce((n, x) => n + x.p, 0);
  const softTotal = row.options.reduce((n, x) => n + soft(x.p), 0);
  return (soft(option.p) / softTotal) * total;
}

export function toResult(s: PluieState): ArcadeResult {
  const caught = s.results.filter((r) => r.kind === 'best').length;
  const invented = s.results.filter((r) => r.kind === 'invente').length;
  const missed = (wave: number) => s.results.filter((r) => r.wave === wave && r.kind !== 'best').length;
  const won = s.coherence > 0;
  let advice: RichText;
  if (invented >= 2) advice = 'Tu as attrapé plusieurs réponses **inventées**. Avant de choisir, demande-toi : « où est-ce écrit ? » Si c’est nulle part, prends *chercher*.';
  else if (missed(1) >= 3) advice = 'Le **contexte** t’a échappé quelques fois. Dans la vague 2, commence toujours par lire la ligne du dessus.';
  else if (s.results.filter((r) => r.hot && r.kind !== 'best').length >= 3) advice = 'Les rangées chaudes t’ont piégé : fais tomber les tokens **avant** l’échange, tant que le bon est en place.';
  else if (caught >= 20) advice = 'Quel flair ! Pour grimper encore, fais tomber plus tôt : le bonus de vitesse est multiplié par ta série.';
  else advice = 'Regarde les barres après chaque phrase : plus l’écart est grand, plus le modèle est « sûr » de lui, à tort ou à raison.';
  return {
    score: s.score,
    outcome: won ? 'win' : 'lose',
    headline: won ? 'Texte terminé, et il tient debout' : 'Le texte part dans tous les sens',
    stats: [
      { label: 'Bons tokens', value: `${caught} / ${s.rows.length}` },
      { label: 'Meilleure série', value: `${s.bestCombo}` },
      { label: 'Cohérence', value: `${s.coherence} / ${MAX_COHERENCE}` },
      { label: 'Réponses inventées', value: `${invented}` },
    ],
    advice,
  };
}
