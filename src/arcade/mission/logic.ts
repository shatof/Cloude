import type { RichText } from '../../content/types';
import { seededShuffle } from '../../game/random';
import type { ArcadeResult } from '../types';
import { NEUTRAL_CARDS, STARTER_DECK, cardDef, harnessCardsFor, type CardDef, type PowerId } from './cards';
import { OBSTACLES, PATH, type Intent, type ObstacleDef } from './obstacles';

/**
 * « Mission longue » : les règles, sans interface.
 * Le contexte (0 à 100k tokens) persiste d'un obstacle à l'autre : c'est lui, le vrai adversaire.
 */

export const MAX_TRUST = 30;
export const MAX_CONTEXT = 100;
/** Au-delà, chaque carte de travail perd de l'efficacité. */
export const HEAVY = 60;
export const SATURATED = 85;
export const ENERGY = 3;
export const HAND = 5;
export const HAND_MAX = 8;
export const START_PICKS = 3;
/** Chaque obstacle réglé rassure un peu le client. */
export const RELIEF = 4;

/** Carte dans le paquet : un numéro unique, pour suivre deux exemplaires identiques. */
export interface CardInstance {
  uid: number;
  id: string;
}

export interface Fight {
  obstacle: string;
  work: number;
  maxWork: number;
  intent: number;
  /** Renfort des doutes, accumulé par « ampleur ». */
  strength: number;
  hand: CardInstance[];
  draw: CardInstance[];
  discard: CardInstance[];
  /** Cartes « une fois par obstacle » déjà jouées. */
  used: CardInstance[];
  energy: number;
  energyNext: number;
  block: number;
  boost: number;
  double: boolean;
  shield: boolean;
  powers: PowerId[];
  turn: number;
}

export type MissionStage = 'depart' | 'obstacle' | 'recompense' | 'pause' | 'fin';

/** Ce qui vient de se passer, pour l'affichage. */
export interface MissionEvent {
  id: number;
  kind: 'travail' | 'verif' | 'doute' | 'contexte' | 'info' | 'debordement';
  text: string;
}

export interface MissionState {
  seed: string;
  /** Compteur de tirages : rend chaque mélange unique et rejouable. */
  draws: number;
  stage: MissionStage;
  node: number;
  trust: number;
  context: number;
  deck: CardInstance[];
  nextUid: number;
  pieces: string[];
  offers: string[];
  fight: Fight | null;
  events: MissionEvent[];
  nextEvent: number;
  won: boolean;
  stats: { turns: number; overflows: number; cleaned: number; beaten: number; trustLost: number };
}

export function createMission(seed: string, pieces: readonly string[]): MissionState {
  return {
    seed,
    draws: 0,
    stage: 'depart',
    node: 0,
    trust: MAX_TRUST,
    context: 10,
    deck: STARTER_DECK.map((id, i) => ({ uid: i + 1, id })),
    nextUid: STARTER_DECK.length + 1,
    pieces: [...pieces],
    offers: harnessCardsFor(pieces).map((c) => c.id),
    fight: null,
    events: [],
    nextEvent: 1,
    won: false,
    stats: { turns: 0, overflows: 0, cleaned: 0, beaten: 0, trustLost: 0 },
  };
}

/* ------------------------------------------------------------------ */
/* Outils internes (travaillent sur une copie)                          */
/* ------------------------------------------------------------------ */

function clone(state: MissionState): MissionState {
  return {
    ...state,
    deck: [...state.deck],
    stats: { ...state.stats },
    events: [],
    fight: state.fight ? { ...state.fight, hand: [...state.fight.hand], draw: [...state.fight.draw], discard: [...state.fight.discard], used: [...state.fight.used], powers: [...state.fight.powers] } : null,
  };
}

function say(s: MissionState, kind: MissionEvent['kind'], text: string): void {
  s.events.push({ id: s.nextEvent, kind, text });
  s.nextEvent += 1;
}

function shuffle<T>(s: MissionState, items: readonly T[]): T[] {
  s.draws += 1;
  return seededShuffle(items, `${s.seed}:${s.draws}`);
}

function drawCards(s: MissionState, f: Fight, n: number): void {
  for (let i = 0; i < n; i += 1) {
    if (f.draw.length === 0) {
      if (f.discard.length === 0) return;
      f.draw = shuffle(s, f.discard);
      f.discard = [];
    }
    const card = f.draw.shift();
    if (card && f.hand.length < HAND_MAX) f.hand.push(card);
    else if (card) f.discard.push(card);
  }
}

function addContext(s: MissionState, amount: number): void {
  s.context = Math.max(0, s.context + amount);
  if (s.context < MAX_CONTEXT) return;
  // Débordement : le harnais tronque en urgence, et une consigne passe à la trappe.
  s.context = 70;
  s.trust = Math.max(0, s.trust - 6);
  s.stats.overflows += 1;
  s.stats.trustLost += 6;
  say(s, 'debordement', 'Contexte plein ! Bob oublie une consigne : −6 de confiance.');
}

function clean(s: MissionState, amount: number): void {
  const removed = Math.min(s.context, Math.max(0, Math.round(amount)));
  s.context -= removed;
  s.stats.cleaned += removed;
}

/** Malus de travail dû au contexte. */
export function contextPenalty(context: number): number {
  if (context >= SATURATED) return 4;
  return context >= HEAVY ? 2 : 0;
}

export function tokensOf(card: CardDef, fight: Fight | null): number {
  const discount = card.kind === 'travail' && fight?.powers.includes('mcp') ? 3 : 0;
  return Math.max(0, card.tokens - discount);
}

/** Travail qu'une carte ferait maintenant (toutes passes comprises). */
export function workOf(card: CardDef, fight: Fight, context: number): number {
  if (!card.effect.work) return 0;
  const penalty = card.isolated ? 0 : contextPenalty(context);
  const perHit = Math.max(1, card.effect.work + (fight.powers.includes('mcp') ? 2 : 0) - penalty);
  const total = perHit * (card.effect.hits ?? 1) + fight.boost;
  return fight.double ? total * 2 : total;
}

export function currentIntent(fight: Fight): Intent {
  const { intents } = OBSTACLES[fight.obstacle] as ObstacleDef;
  const intent = intents[fight.intent % intents.length] as Intent;
  return intent.kind === 'doute' ? { kind: 'doute', amount: intent.amount + fight.strength } : intent;
}

/* ------------------------------------------------------------------ */
/* Déroulé                                                             */
/* ------------------------------------------------------------------ */

function enterNode(s: MissionState): void {
  const node = PATH[s.node];
  if (!node) {
    s.stage = 'fin';
    s.won = true;
    return;
  }
  if (node.kind === 'pause') {
    s.stage = 'pause';
    return;
  }
  const obstacle = OBSTACLES[shuffle(s, node.choices)[0] as string] as ObstacleDef;
  const f: Fight = {
    obstacle: obstacle.id,
    work: obstacle.work,
    maxWork: obstacle.work,
    intent: 0,
    strength: 0,
    hand: [],
    draw: shuffle(s, s.deck),
    discard: [],
    used: [],
    energy: ENERGY,
    energyNext: 0,
    block: 0,
    boost: 0,
    double: false,
    shield: false,
    powers: [],
    turn: 1,
  };
  drawCards(s, f, HAND);
  s.fight = f;
  s.stage = 'obstacle';
}

/** Choix des cartes de départ (identifiants parmi `offers`). */
export function chooseStart(state: MissionState, ids: readonly string[]): MissionState {
  if (state.stage !== 'depart') return state;
  const s = clone(state);
  for (const id of ids.slice(0, START_PICKS)) {
    if (!s.offers.includes(id)) continue;
    s.deck.push({ uid: s.nextUid, id });
    s.nextUid += 1;
  }
  s.offers = [];
  enterNode(s);
  return s;
}

function hit(s: MissionState, f: Fight, amount: number, from?: string): void {
  f.work = Math.max(0, f.work - amount);
  say(s, 'travail', `${from ? `${from} : ` : ''}−${amount} de travail restant`);
}

export function canPlay(state: MissionState, uid: number): boolean {
  const card = state.fight?.hand.find((c) => c.uid === uid);
  return state.stage === 'obstacle' && card !== undefined && cardDef(card.id).cost <= (state.fight as Fight).energy;
}

export function playCard(state: MissionState, uid: number): MissionState {
  if (!canPlay(state, uid)) return state;
  const s = clone(state);
  const f = s.fight as Fight;
  const index = f.hand.findIndex((c) => c.uid === uid);
  const [card] = f.hand.splice(index, 1) as [CardInstance];
  const def = cardDef(card.id);
  const { effect } = def;
  f.energy -= def.cost;

  // Le malus se calcule avant d'ajouter les tokens de la carte jouée.
  if (effect.work) {
    const amount = workOf(def, f, s.context);
    f.double = false;
    f.boost = 0;
    hit(s, f, amount);
  }
  if (effect.block) {
    f.block += effect.block;
    say(s, 'verif', `+${effect.block} de vérification`);
  }
  if (effect.clean) clean(s, effect.clean);
  if (effect.halve) clean(s, s.context / 2);
  if (effect.clean || effect.halve) say(s, 'contexte', `Contexte ramené à ${s.context}k`);
  if (effect.double) f.double = true;
  if (effect.boost) f.boost += effect.boost;
  if (effect.energyNext) f.energyNext += effect.energyNext;
  if (effect.power && !f.powers.includes(effect.power)) f.powers.push(effect.power);
  if (effect.shield) f.shield = true;

  if (!def.junk) (def.once ? f.used : f.discard).push(card);
  addContext(s, tokensOf(def, f));
  if (effect.draw) drawCards(s, f, effect.draw);

  if (s.trust <= 0) return lose(s);
  if (f.work <= 0) return beat(s);
  return effect.endTurn ? endTurn(s, s.events) : s;
}

function lose(s: MissionState): MissionState {
  s.stage = 'fin';
  s.won = false;
  return s;
}

function beat(s: MissionState): MissionState {
  const f = s.fight as Fight;
  s.stats.beaten += 1;
  s.stats.turns += f.turn;
  s.trust = Math.min(MAX_TRUST, s.trust + RELIEF);
  s.node += 1;
  if (s.node >= PATH.length) {
    s.fight = null;
    s.stage = 'fin';
    s.won = true;
    return s;
  }
  s.fight = null;
  s.stage = 'recompense';
  s.offers = makeOffers(s);
  return s;
}

/** Trois cartes au choix : au moins une du harnais, jamais plus de deux exemplaires. */
function makeOffers(s: MissionState): string[] {
  const count = (id: string) => s.deck.filter((c) => c.id === id).length;
  const ok = (c: CardDef) => count(c.id) < (c.effect.power ? 1 : 2);
  const harness = shuffle(s, harnessCardsFor(s.pieces).filter(ok));
  const neutral = shuffle(s, NEUTRAL_CARDS.filter(ok));
  return shuffle(s, [...harness.slice(0, 1), ...shuffle(s, [...harness.slice(1), ...neutral]).slice(0, 2)]).map((c) => c.id);
}

export function endTurn(state: MissionState, before: MissionEvent[] = []): MissionState {
  if (state.stage !== 'obstacle' || !state.fight) return state;
  const s = clone(state);
  s.events = [...before];
  const f = s.fight as Fight;

  // 1. Fin du tour du joueur.
  if (f.powers.includes('boucle')) hit(s, f, 4, 'Moteur de boucle');
  const kept = f.hand.filter((c) => cardDef(c.id).junk).length;
  if (kept > 0) {
    say(s, 'contexte', `Logs gardés en main : +${kept * 7}k`);
    addContext(s, kept * 7);
  }
  f.discard.push(...f.hand);
  f.hand = [];
  if (s.trust <= 0) return lose(s);
  if (f.work <= 0) return beat(s);

  // 2. L'obstacle agit.
  const intent = currentIntent(f);
  if (intent.kind === 'doute') {
    const loss = Math.max(0, intent.amount - f.block);
    s.trust = Math.max(0, s.trust - loss);
    s.stats.trustLost += loss;
    say(s, loss > 0 ? 'doute' : 'verif', loss > 0 ? `−${loss} de confiance` : 'Tout était vérifié : aucun doute');
  } else if (f.shield) {
    f.shield = false;
    say(s, 'verif', 'Bouclier : effet spécial annulé');
  } else if (intent.kind === 'bruit') {
    say(s, 'contexte', `+${intent.amount}k de bruit`);
    addContext(s, intent.amount);
  } else if (intent.kind === 'logs') {
    const junk = Array.from({ length: intent.amount }, () => {
      s.nextUid += 1;
      return { uid: s.nextUid - 1, id: 'log' };
    });
    f.draw = shuffle(s, [...f.draw, ...junk]);
    say(s, 'info', `${intent.amount} « log verbeux » dans ta pioche`);
  } else if (intent.kind === 'rechute') {
    f.work += intent.amount;
    f.maxWork = Math.max(f.maxWork, f.work);
    say(s, 'info', `+${intent.amount} de travail`);
  } else {
    f.strength += intent.amount;
    say(s, 'info', `Ses doutes gagnent +${intent.amount}`);
  }
  if (s.trust <= 0) return lose(s);

  // 3. Nouveau tour.
  f.intent += 1;
  f.turn += 1;
  f.block = f.powers.includes('consignes') ? 4 : 0;
  f.energy = ENERGY + f.energyNext + (f.powers.includes('architecture') ? 1 : 0);
  f.energyNext = 0;
  drawCards(s, f, HAND);
  return s;
}

/** Prend une carte offerte, ou passe (`null`) pour alléger le contexte de 12k. */
export function chooseReward(state: MissionState, id: string | null): MissionState {
  if (state.stage !== 'recompense') return state;
  const s = clone(state);
  if (id && s.offers.includes(id)) {
    s.deck.push({ uid: s.nextUid, id });
    s.nextUid += 1;
  } else {
    clean(s, 12);
  }
  s.offers = [];
  enterNode(s);
  return s;
}

export type PauseChoice = { kind: 'compacter' } | { kind: 'demo' } | { kind: 'retirer'; uid: number };

export function takePause(state: MissionState, choice: PauseChoice): MissionState {
  if (state.stage !== 'pause') return state;
  const s = clone(state);
  if (choice.kind === 'compacter') clean(s, s.context - 15);
  else if (choice.kind === 'demo') s.trust = Math.min(MAX_TRUST, s.trust + 10);
  else {
    if (!s.deck.some((c) => c.uid === choice.uid) || s.deck.length <= 6) return state;
    s.deck = s.deck.filter((c) => c.uid !== choice.uid);
  }
  s.node += 1;
  enterNode(s);
  return s;
}

/* ------------------------------------------------------------------ */
/* Bilan                                                               */
/* ------------------------------------------------------------------ */

const PAR_TURNS = 26;

export function missionScore(s: MissionState): number {
  const progress = s.stats.beaten * 100;
  if (!s.won) return progress;
  return progress + 500 + s.trust * 15 + (MAX_CONTEXT - s.context) * 2 + Math.max(0, PAR_TURNS - s.stats.turns) * 15;
}

export function toResult(s: MissionState): ArcadeResult {
  let advice: RichText;
  if (s.stats.overflows >= 2) advice = 'Le contexte a débordé plusieurs fois. **Résume avant 60k**, pas à 95k : au-dessous de ce seuil, tes cartes gardent toute leur force.';
  else if (!s.won && s.stats.trustLost >= MAX_TRUST) advice = 'La confiance a fondu. Regarde ce que l’obstacle **annonce** : s’il prépare un gros doute, vérifie ; sinon, travaille.';
  else if (s.stats.turns > PAR_TURNS) advice = 'Mission réussie, mais longue. Un **sous-agent** ou un **moteur** posé tôt fait gagner plusieurs tours.';
  else advice = 'Beau rythme. Tu as alterné travail, vérification et nettoyage : c’est exactement ce que fait un bon harnais sur une longue mission.';
  return {
    score: missionScore(s),
    outcome: s.won ? 'win' : 'lose',
    headline: s.won ? 'Livré ! Le client est ravi' : `Mission interrompue après ${s.stats.beaten} obstacle${s.stats.beaten > 1 ? 's' : ''}`,
    stats: [
      { label: 'Obstacles réglés', value: `${s.stats.beaten} / 5` },
      { label: 'Confiance', value: `${s.trust} / ${MAX_TRUST}` },
      { label: 'Contexte nettoyé', value: `${s.stats.cleaned}k` },
      { label: 'Débordements', value: `${s.stats.overflows}` },
      { label: 'Tours', value: `${s.stats.turns + (s.fight?.turn ?? 0)}` },
    ],
    advice,
  };
}
