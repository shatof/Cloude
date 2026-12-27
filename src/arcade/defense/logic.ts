import type { RichText } from '../../content/types';
import { createRng, seededShuffle } from '../../game/random';
import type { ArcadeResult } from '../types';
import { ATTACK_KINDS, DOUBTS, MESSAGES, PATH, SLOTS, WAVES, getDefense, type DefenseId, type DoubtDef, type MessageKind, type WaveDef } from './data';

/**
 * « Défense en profondeur » : les règles, sans interface.
 * Le temps avance par pas fixes : à décisions égales, la partie est la même sur toutes les machines.
 */

export const STEP = 0.05;
export const START_DATA = 10;
export const START_USE = 10;
export const MAX_LEVEL = 3;
const START_BUDGET = 200;
/** Un message arrêté par deux défenses différentes ou plus. */
const DEPTH_BONUS = 10;

export interface Tower {
  slot: number;
  id: DefenseId;
  level: number;
  /** Secondes avant la prochaine action. */
  cool: number;
  /** Actions restantes dans la vague (accord humain seulement). */
  stamina: number;
  spent: number;
}

export interface Message {
  id: number;
  kind: MessageKind;
  /** Distance parcourue sur le chemin, en cases. */
  at: number;
  hp: number;
  maxHp: number;
  /** Message douteux : les défenses l'ignorent tant que le joueur n'a pas tranché. */
  doubt: number | null;
  /** Défenses différentes qui l'ont touché. */
  hitBy: DefenseId[];
  /** Déjà lu par ces accords humains (par emplacement). */
  readBy: number[];
}

export interface Shot {
  slot: number;
  x: number;
  y: number;
  ttl: number;
}

/** Petit texte qui s'élève au-dessus du plan. */
export interface Pop {
  id: number;
  x: number;
  y: number;
  text: string;
  tone: 'bien' | 'mal' | 'or';
  ttl: number;
}

export interface Ruling {
  doubt: DoubtDef;
  right: boolean;
  blocked: boolean;
}

export interface DefenseState {
  seed: string;
  phase: 'pose' | 'vague' | 'fini';
  wave: number;
  clock: number;
  rest: number;
  queue: { at: number; kind: MessageKind; doubt: number | null }[];
  messages: Message[];
  towers: Tower[];
  budget: number;
  data: number;
  use: number;
  score: number;
  shots: Shot[];
  pops: Pop[];
  ruling: Ruling | null;
  nextId: number;
  stats: { stopped: number; leaked: number; delivered: number; blocked: number; deep: number; right: number; doubts: number; leaks: Partial<Record<MessageKind, number>> };
}

/* ------------------------------------------------------------------ */
/* Géométrie                                                           */
/* ------------------------------------------------------------------ */

const SEGMENTS = PATH.slice(1).map((to, i) => {
  const from = PATH[i] as [number, number];
  return { from, to, length: Math.abs(to[0] - from[0]) + Math.abs(to[1] - from[1]) };
});
export const PATH_LENGTH = SEGMENTS.reduce((n, s) => n + s.length, 0);

export function pointAt(distance: number): { x: number; y: number } {
  let left = Math.max(0, distance);
  for (const { from, to, length } of SEGMENTS) {
    if (left <= length) {
      const k = left / length;
      return { x: from[0] + (to[0] - from[0]) * k, y: from[1] + (to[1] - from[1]) * k };
    }
    left -= length;
  }
  const end = PATH[PATH.length - 1] as [number, number];
  return { x: end[0], y: end[1] };
}

/* ------------------------------------------------------------------ */
/* Partie                                                              */
/* ------------------------------------------------------------------ */

export function createDefense(seed: string): DefenseState {
  return {
    seed,
    phase: 'pose',
    wave: 0,
    clock: 0,
    rest: 0,
    queue: [],
    messages: [],
    towers: [],
    budget: START_BUDGET,
    data: START_DATA,
    use: START_USE,
    score: 0,
    shots: [],
    pops: [],
    ruling: null,
    nextId: 1,
    stats: { stopped: 0, leaked: 0, delivered: 0, blocked: 0, deep: 0, right: 0, doubts: 0, leaks: {} },
  };
}

export const waveOf = (s: DefenseState): WaveDef => WAVES[Math.min(s.wave, WAVES.length - 1)] as WaveDef;

/** Messages douteux de la partie : moitié pièges, moitié messages honnêtes, dans un ordre fixé par la graine. */
function doubtOrder(seed: string): number[] {
  const index = (attack: boolean) => seededShuffle(DOUBTS.map((_, i) => i).filter((i) => (DOUBTS[i]?.attack !== null) === attack), `${seed}:douteux:${attack}`);
  const traps = index(true);
  const honest = index(false);
  const total = WAVES.reduce((n, w) => n + w.doubts, 0);
  const extra = createRng(`${seed}:premier`)() < 0.5 ? 1 : 0;
  const trapCount = Math.floor(total / 2) + extra;
  return seededShuffle([...traps.slice(0, trapCount), ...honest.slice(0, total - trapCount)], `${seed}:ordre`);
}

export function launchWave(s: DefenseState): DefenseState {
  if (s.phase !== 'pose') return s;
  const wave = waveOf(s);
  const kinds = seededShuffle(
    (Object.entries(wave.mix) as [MessageKind, number][]).flatMap(([kind, n]) => Array.from({ length: n }, () => kind)),
    `${s.seed}:vague${s.wave}`,
  );
  const queue: DefenseState['queue'] = kinds.map((kind, i) => ({ at: 0.6 + i * wave.gap, kind, doubt: null }));
  const before = WAVES.slice(0, s.wave).reduce((n, w) => n + w.doubts, 0);
  const span = kinds.length * wave.gap;
  doubtOrder(s.seed)
    .slice(before, before + wave.doubts)
    .forEach((index, i) => {
      // Un seul message douteux à la fois : ils sont répartis sur toute la vague.
      queue.push({ at: 2 + (i * span) / wave.doubts, kind: DOUBTS[index]?.attack ?? 'honnete', doubt: index });
    });
  queue.sort((a, b) => a.at - b.at);
  return { ...s, phase: 'vague', clock: 0, rest: 0, queue, ruling: null };
}

/* ------------------------------------------------------------------ */
/* Construire                                                          */
/* ------------------------------------------------------------------ */

export const towerAt = (s: DefenseState, slot: number): Tower | undefined => s.towers.find((t) => t.slot === slot);
export const upgradeCost = (t: Tower): number => Math.round((getDefense(t.id).cost * (t.level === 1 ? 0.8 : 1.1)) / 5) * 5;
export const resale = (t: Tower): number => Math.round((t.spent * 0.7) / 5) * 5;
export const damageOf = (t: Tower): number => getDefense(t.id).damage * (1 + 0.6 * (t.level - 1));
/** Lectures par vague : une personne se fatigue, un programme non. */
export const staminaOf = (id: DefenseId, level: number): number => {
  const { stamina } = getDefense(id);
  return stamina === undefined ? Infinity : stamina + 3 * (level - 1);
};
export const rangeOf = (t: { id: DefenseId; level: number }): number => getDefense(t.id).range + 0.15 * (t.level - 1);

export function build(s: DefenseState, slot: number, id: DefenseId): DefenseState {
  const { cost } = getDefense(id);
  if (s.phase === 'fini' || !SLOTS[slot] || towerAt(s, slot) || s.budget < cost) return s;
  return { ...s, budget: s.budget - cost, towers: [...s.towers, { slot, id, level: 1, cool: 0, stamina: staminaOf(id, 1), spent: cost }] };
}

export function upgrade(s: DefenseState, slot: number): DefenseState {
  const t = towerAt(s, slot);
  if (s.phase === 'fini' || !t || t.level >= MAX_LEVEL || s.budget < upgradeCost(t)) return s;
  const cost = upgradeCost(t);
  return { ...s, budget: s.budget - cost, towers: s.towers.map((x) => (x === t ? { ...t, level: t.level + 1, stamina: t.stamina + staminaOf(t.id, t.level + 1) - staminaOf(t.id, t.level), spent: t.spent + cost } : x)) };
}

export function sell(s: DefenseState, slot: number): DefenseState {
  const t = towerAt(s, slot);
  if (s.phase === 'fini' || !t) return s;
  return { ...s, budget: s.budget + resale(t), towers: s.towers.filter((x) => x !== t) };
}

/* ------------------------------------------------------------------ */
/* Messages douteux                                                    */
/* ------------------------------------------------------------------ */

/** Le message douteux à trancher : le plus avancé. */
export function pendingDoubt(s: DefenseState): { message: Message; def: DoubtDef } | null {
  const message = s.messages.filter((m) => m.doubt !== null).sort((a, b) => b.at - a.at)[0];
  const def = message && message.doubt !== null ? DOUBTS[message.doubt] : undefined;
  return message && def ? { message, def } : null;
}

export function rule(s: DefenseState, blocked: boolean): DefenseState {
  const pending = pendingDoubt(s);
  if (s.phase !== 'vague' || !pending) return s;
  const { message, def } = pending;
  const right = blocked === (def.attack !== null);
  let next: DefenseState = { ...s, ruling: { doubt: def, right, blocked }, stats: { ...s.stats, doubts: s.stats.doubts + 1, right: s.stats.right + (right ? 1 : 0) } };
  if (right) next = pop({ ...next, score: next.score + 40 }, message.at, '+40', 'or');
  if (!blocked) {
    // Laissé passer : il redevient un message ordinaire, et tes défenses peuvent encore l'arrêter.
    return { ...next, messages: next.messages.map((m) => (m === message ? { ...m, doubt: null } : m)) };
  }
  next = { ...next, messages: next.messages.filter((m) => m !== message) };
  return def.attack === null ? harm(next, 'use', message.at) : { ...next, stats: { ...next.stats, stopped: next.stats.stopped + 1 } };
}

/* ------------------------------------------------------------------ */
/* Le temps                                                            */
/* ------------------------------------------------------------------ */

function pop(s: DefenseState, at: number, text: string, tone: Pop['tone']): DefenseState {
  const { x, y } = pointAt(at);
  return { ...s, nextId: s.nextId + 1, pops: [...s.pops, { id: s.nextId, x, y, text, tone, ttl: 0.9 }].slice(-10) };
}

function harm(s: DefenseState, what: 'data' | 'use', at: number, amount = 1): DefenseState {
  const next = { ...s, [what]: Math.max(0, s[what] - amount) };
  if (what === 'use') return pop({ ...next, stats: { ...next.stats, blocked: next.stats.blocked + 1 } }, at, 'Honnête bloqué', 'mal');
  return pop(next, at, `Données volées : ${amount}`, 'mal');
}

export function tick(s: DefenseState, dt: number): DefenseState {
  if (s.phase !== 'vague') return s;
  let next: DefenseState = { ...s, rest: s.rest + dt };
  while (next.rest >= STEP && next.phase === 'vague') next = step({ ...next, rest: next.rest - STEP });
  return next;
}

function step(s: DefenseState): DefenseState {
  const clock = s.clock + STEP;
  let next: DefenseState = {
    ...s,
    clock,
    shots: s.shots.map((x) => ({ ...x, ttl: x.ttl - STEP })).filter((x) => x.ttl > 0),
    pops: s.pops.map((x) => ({ ...x, ttl: x.ttl - STEP })).filter((x) => x.ttl > 0),
  };

  // Arrivées
  const due = next.queue.filter((q) => q.at <= clock);
  if (due.length > 0) {
    const tough = 1 + 0.14 * s.wave;
    const born = due.map((q, i): Message => {
      const hp = q.kind === 'honnete' ? MESSAGES.honnete.hp : MESSAGES[q.kind].hp * tough;
      return { id: next.nextId + i, kind: q.kind, at: 0, hp, maxHp: hp, doubt: q.doubt, hitBy: [], readBy: [] };
    });
    next = { ...next, nextId: next.nextId + born.length, queue: next.queue.slice(due.length), messages: [...next.messages, ...born] };
  }

  // Déplacements
  const readers = next.towers.filter((t) => getDefense(t.id).slow);
  next = {
    ...next,
    messages: next.messages.map((m) => {
      const p = pointAt(m.at);
      const slowed = readers.some((t) => near(t, p));
      const speed = (m.doubt === null ? MESSAGES[m.kind].speed : 1) * (slowed ? 1 - (getDefense('lecteur').slow ?? 0) : 1);
      return { ...m, at: m.at + speed * STEP };
    }),
  };

  // Défenses
  for (const t of next.towers) next = act(next, t.slot);

  // Messages arrêtés
  for (const m of next.messages.filter((x) => x.hp <= 0)) {
    next = { ...next, messages: next.messages.filter((x) => x !== m) };
    if (m.kind === 'honnete') next = harm(next, 'use', m.at);
    else {
      const deep = m.hitBy.length >= 2;
      const gain = 20 + (deep ? DEPTH_BONUS : 0);
      next = pop({ ...next, budget: next.budget + 5, score: next.score + gain, stats: { ...next.stats, stopped: next.stats.stopped + 1, deep: next.stats.deep + (deep ? 1 : 0) } }, m.at, `+${gain}`, deep ? 'or' : 'bien');
    }
  }

  // Arrivées chez Bob
  for (const m of next.messages.filter((x) => x.at >= PATH_LENGTH)) {
    next = { ...next, messages: next.messages.filter((x) => x !== m) };
    if (m.kind === 'honnete') next = pop({ ...next, budget: next.budget + 6, score: next.score + 20, stats: { ...next.stats, delivered: next.stats.delivered + 1 } }, m.at, '+20', 'bien');
    else next = harm({ ...next, stats: { ...next.stats, leaked: next.stats.leaked + 1, leaks: { ...next.stats.leaks, [m.kind]: (next.stats.leaks[m.kind] ?? 0) + 1 } } }, 'data', m.at, MESSAGES[m.kind].theft);
  }

  if (next.data <= 0 || next.use <= 0) return { ...next, phase: 'fini' };
  if (next.queue.length === 0 && next.messages.length === 0) return endWave(next);
  return next;
}

function near(t: Tower, p: { x: number; y: number }): boolean {
  const [x, y] = SLOTS[t.slot] as [number, number];
  return Math.hypot(p.x - x, p.y - y) <= rangeOf(t);
}

function act(s: DefenseState, slot: number): DefenseState {
  const t = towerAt(s, slot) as Tower;
  const def = getDefense(t.id);
  const withCool = (state: DefenseState, cool: number): DefenseState => ({ ...state, towers: state.towers.map((x) => (x.slot === slot ? { ...x, cool } : x)) });
  if (t.cool > STEP) return withCool(s, t.cool - STEP);
  if (t.stamina <= 0) return s;

  const reach = s.messages.filter((m) => m.doubt === null && near(t, pointAt(m.at)));
  let targets: Message[];
  if (def.area) targets = reach.filter((m) => def.power[m.kind] > 0);
  else if (t.id === 'humain') {
    // Une personne lit tout le monde, une fois chacun : elle ne sait pas d'avance qui est piégé.
    targets = reach.filter((m) => !m.readBy.includes(slot)).sort((a, b) => b.at - a.at).slice(0, 1);
  } else targets = reach.filter((m) => def.power[m.kind] > 0).sort((a, b) => b.at - a.at).slice(0, 1);
  if (targets.length === 0) return s.towers.some((x) => x.slot === slot && x.cool > 0) ? withCool(s, 0) : s;

  const damage = damageOf(t);
  const ids = new Set(targets.map((m) => m.id));
  return {
    ...s,
    towers: s.towers.map((x) => (x.slot === slot ? { ...x, cool: def.every, stamina: x.stamina - 1 } : x)),
    messages: s.messages.map((m) => {
      if (!ids.has(m.id)) return m;
      const loss = damage * def.power[m.kind];
      return { ...m, hp: m.hp - loss, hitBy: loss > 0 && !m.hitBy.includes(t.id) ? [...m.hitBy, t.id] : m.hitBy, readBy: t.id === 'humain' ? [...m.readBy, slot] : m.readBy };
    }),
    shots: [...s.shots, ...targets.map((m) => ({ slot, ...pointAt(m.at), ttl: 0.15 }))],
  };
}

function endWave(s: DefenseState): DefenseState {
  // Entre deux vagues, tout le monde se repose.
  const towers = s.towers.map((t) => ({ ...t, cool: 0, stamina: staminaOf(t.id, t.level) }));
  const next = { ...s, towers, budget: s.budget + 45, score: s.score + waveBonus(s), shots: [] };
  return s.wave + 1 >= WAVES.length ? { ...next, phase: 'fini' } : { ...next, phase: 'pose', wave: s.wave + 1 };
}

/** Prime de fin de vague : ce qu'il reste de données et d'utilité. */
export const waveBonus = (s: DefenseState): number => 10 * s.data + 10 * s.use;

export const isWon = (s: DefenseState): boolean => s.phase === 'fini' && s.data > 0 && s.use > 0;

export function toResult(s: DefenseState): ArcadeResult {
  const won = isWon(s);
  const { stats } = s;
  const worst = [...ATTACK_KINDS].sort((a, b) => (stats.leaks[b] ?? 0) - (stats.leaks[a] ?? 0))[0] ?? 'directe';
  const remedy: Record<(typeof ATTACK_KINDS)[number], string> = {
    directe: 'Le **détecteur** les reconnaît le mieux',
    cachee: 'Le **balisage** et le **lecteur isolé** les affaiblissent',
    fuite: 'Seul le **filtre de sortie** les arrête vraiment',
    memoire: 'Le **lecteur isolé**, sans mémoire, y est insensible',
  };
  let advice: RichText;
  if (stats.blocked >= 4 && stats.blocked >= stats.leaked) advice = `Tes défenses ont bloqué ${stats.blocked} messages honnêtes. Trop de **détecteurs** au même endroit : remplace l’un d’eux par une défense d’un autre genre.`;
  else if (stats.leaked > 0) advice = `Ce qui t’a échappé le plus : « ${MESSAGES[worst].label} ». ${remedy[worst]}, idéalement avec une autre défense derrière.`;
  else if (stats.doubts > stats.right + 1) advice = 'Tes défenses tiennent bien. Pour les messages douteux, demande-toi : est-ce que ce texte **donne un ordre** à Bob, ou réclame un secret ?';
  else advice = 'Aucune fuite. Chaque attaque a rencontré plusieurs défenses de nature différente : c’est exactement l’idée.';
  return {
    score: s.score,
    outcome: won ? 'win' : 'lose',
    headline: won ? 'Bob est toujours debout' : s.data <= 0 ? 'Toutes les données ont fui' : 'Bob ne sert plus à rien',
    stats: [
      { label: 'Vagues repoussées', value: `${won ? WAVES.length : s.wave} / ${WAVES.length}` },
      { label: 'Attaques arrêtées', value: `${stats.stopped}` },
      { label: 'Arrêtées en profondeur', value: `${stats.deep}` },
      { label: 'Messages honnêtes livrés', value: `${stats.delivered}` },
      { label: 'Douteux bien jugés', value: `${stats.right} / ${stats.doubts}` },
    ],
    advice,
  };
}
