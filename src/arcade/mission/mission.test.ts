import { describe, expect, it } from 'vitest';
import { HARNESS_PIECES } from '../../game/harness';
import { createRng } from '../../game/random';
import { ICONS } from '../../sprites/icons';
import { OBSTACLE_SPRITES } from '../../sprites/obstacles';
import { getGame } from '../games';
import { medalFor } from '../medals';
import { CARDS, HARNESS_CARDS, NEUTRAL_CARDS, STARTER_DECK, cardDef, harnessCardsFor } from './cards';
import { MAX_CONTEXT, MAX_TRUST, canPlay, chooseReward, chooseStart, contextPenalty, createMission, endTurn, missionScore, playCard, takePause, workOf, type MissionState } from './logic';
import { OBSTACLES, PATH } from './obstacles';

const ALL = HARNESS_PIECES.map((p) => p.id);
const start = (pieces = ALL, seed = 'test') => {
  const s = createMission(seed, pieces);
  return chooseStart(s, s.offers.slice(0, 3));
};
/** Remplace la main par des cartes connues, avec beaucoup d'énergie. */
const withHand = (s: MissionState, ids: string[], context = s.context): MissionState => ({
  ...s,
  context,
  fight: { ...s.fight!, energy: 9, hand: ids.map((id, i) => ({ uid: 900 + i, id })) },
});

/** Joueur prudent : regarde un coup d'avance et choisit l'action qui laisse la meilleure situation. */
function value(s: MissionState): number {
  if (s.stage === 'fin') return s.won ? 10_000 : -10_000;
  const c = s.context;
  const base = s.trust * 1.6 - Math.max(0, c - 40) * 0.12 - Math.max(0, c - 60) * 0.35 - Math.max(0, c - 85) * 1.2;
  if (!s.fight) return base + 60;
  return base - s.fight.work * 0.9 + s.fight.powers.length * Math.min(10, s.fight.work / 6) + s.fight.energyNext * 3;
}
function careful(state: MissionState): MissionState {
  let s = state;
  for (let guard = 0; guard < 15 && s.stage === 'obstacle'; guard += 1) {
    let best: MissionState | null = null;
    let top = value(endTurn(s));
    for (const c of s.fight!.hand) {
      if (!canPlay(s, c.uid)) continue;
      const next = playCard(s, c.uid);
      const { draw = 0, double, boost } = cardDef(c.id).effect;
      const left = next.fight?.energy ?? 0;
      const followUp = next.fight?.hand.some((h) => cardDef(h.id).effect.work && cardDef(h.id).cost <= left) ?? false;
      const bonus = draw * 1.5 * left + (followUp && double ? 6 : 0) + (followUp && boost ? 4 : 0);
      const v = (next.stage === 'obstacle' ? value(endTurn(next)) : value(next)) + bonus;
      if (v > top + 0.01) {
        top = v;
        best = next;
      }
    }
    if (!best) return endTurn(s);
    s = best;
  }
  return s;
}
/** Joueur pressé : ne joue que du travail. */
function rushing(state: MissionState): MissionState {
  let s = state;
  while (s.stage === 'obstacle') {
    const card = s.fight!.hand.find((c) => canPlay(s, c.uid) && cardDef(c.id).effect.work);
    if (!card) return endTurn(s);
    s = playCard(s, card.uid);
  }
  return s;
}
const FAVOURITES = ['drone', 'compaction', 'boucle', 'outil', 'memoire', 'diviser', 'skill', 'suite', 'consignes', 'mcp', 'jauge'];
const rank = (id: string) => (FAVOURITES.includes(id) ? FAVOURITES.indexOf(id) : FAVOURITES.length);
const favourites = (ids: string[]) => [...ids].sort((a, b) => rank(a) - rank(b));

function runMission(seed: string, pieces: string[], turn: (s: MissionState) => MissionState): MissionState {
  let s = createMission(seed, pieces);
  s = chooseStart(s, favourites(s.offers).slice(0, 3));
  for (let i = 0; i < 300 && s.stage !== 'fin'; i += 1) {
    if (s.stage === 'obstacle') s = turn(s);
    else if (s.stage === 'recompense') s = chooseReward(s, s.context > 70 ? null : favourites(s.offers)[0]!);
    else s = takePause(s, s.trust < 16 || s.context <= 45 ? { kind: 'demo' } : { kind: 'compacter' });
  }
  return s;
}

describe('cartes', () => {
  it('donne une carte à chaque pièce du harnais', () => {
    expect(HARNESS_CARDS.map((c) => c.pieceId).sort()).toEqual([...ALL].sort());
  });

  it('a des icônes et des obstacles dessinés', () => {
    for (const c of CARDS.values()) expect(ICONS[c.icon], c.icon).toBeDefined();
    for (const id of Object.keys(OBSTACLES)) expect(OBSTACLE_SPRITES[id], id).toBeDefined();
    for (const n of PATH) if (n.kind === 'obstacle') for (const id of n.choices) expect(OBSTACLES[id]).toBeDefined();
    for (const id of STARTER_DECK) expect(CARDS.has(id)).toBe(true);
    expect(NEUTRAL_CARDS.length).toBeGreaterThanOrEqual(6);
  });

  it('annonce sur la carte les nombres réellement appliqués', () => {
    for (const c of CARDS.values()) {
      const { work, block, clean } = c.effect;
      for (const n of [work, block, clean]) if (n) expect(c.text, c.id).toContain(String(n));
    }
  });

  it('prête cinq cartes de harnais à qui n’en a pas assez', () => {
    expect(harnessCardsFor([])).toHaveLength(5);
    expect(harnessCardsFor(ALL)).toHaveLength(ALL.length);
  });
});

describe('contexte', () => {
  it('affaiblit le travail quand il se charge, sauf pour le sous-agent', () => {
    expect([10, 60, 85].map(contextPenalty)).toEqual([0, 2, 4]);
    const s = start();
    expect(workOf(cardDef('coder'), s.fight!, 20)).toBe(6);
    expect(workOf(cardDef('coder'), s.fight!, 70)).toBe(4);
    expect(workOf(cardDef('drone'), s.fight!, 90)).toBe(15);
  });

  it('déborde : le harnais tronque et la confiance baisse', () => {
    const s = playCard(withHand(start(), ['outil'], 95), 900);
    expect(s.context).toBe(70);
    expect(s.trust).toBe(MAX_TRUST - 6);
    expect(s.stats.overflows).toBe(1);
  });

  it('se conserve d’un obstacle au suivant', () => {
    let s = withHand(start(), ['coder'], 50);
    s = playCard({ ...s, fight: { ...s.fight!, work: 1 } }, 900);
    expect(s.stage).toBe('recompense');
    expect(chooseReward(s, s.offers[0]!).context).toBe(55);
    expect(chooseReward(s, null).context).toBe(43);
  });

  it('se divise par deux avec la compaction, une seule fois par obstacle', () => {
    const s = playCard(withHand(start(), ['compaction'], 80), 900);
    expect(s.context).toBe(40);
    expect(s.fight!.used.map((c) => c.id)).toEqual(['compaction']);
  });
});

describe('déroulé', () => {
  it('protège la confiance avec la vérification', () => {
    const s = withHand(start(), ['suite'], 10);
    const exposed = { ...s, fight: { ...s.fight!, obstacle: 'bug', intent: 0, strength: 0 } };
    expect(endTurn(exposed).trust).toBe(MAX_TRUST - 6);
    expect(endTurn(playCard(exposed, 900)).trust).toBe(MAX_TRUST);
  });

  it('double le prochain travail, puis l’oublie', () => {
    let s = withHand(start(), ['reflechir', 'coder', 'coder'], 10);
    s = { ...s, fight: { ...s.fight!, work: 100, maxWork: 100 } };
    s = playCard(playCard(playCard(s, 900), 901), 902);
    expect(s.fight!.work).toBe(100 - 12 - 6);
  });

  it('refuse une carte trop chère et ne modifie jamais l’état reçu', () => {
    const s = start();
    const broke = { ...s, fight: { ...s.fight!, energy: 0 } };
    const pricey = broke.fight.hand.find((c) => cardDef(c.id).cost > 0)!;
    expect(playCard(broke, pricey.uid)).toBe(broke);
    const copy = JSON.stringify(s);
    endTurn(s);
    for (const c of s.fight!.hand) playCard(s, c.uid);
    expect(JSON.stringify(s)).toBe(copy);
  });

  it('rejoue la même mission avec la même graine', () => {
    expect(runMission('g', ALL, careful)).toEqual(runMission('g', ALL, careful));
  });

  it('ne perd ni ne duplique de carte', () => {
    let s = start();
    for (let i = 0; i < 6 && s.stage === 'obstacle'; i += 1) {
      const f = s.fight!;
      const uids = [...f.hand, ...f.draw, ...f.discard, ...f.used].filter((c) => c.id !== 'log').map((c) => c.uid);
      expect(new Set(uids).size).toBe(uids.length);
      expect(uids).toHaveLength(s.deck.length);
      s = endTurn(s);
    }
  });
});

describe('équilibre', () => {
  const spec = getGame('mission')!;
  const games = (turn: (s: MissionState) => MissionState, pieces: string[]) => Array.from({ length: 30 }, (_, i) => runMission(`eq${i}`, pieces, turn));

  it('se gagne en alternant travail, vérification et nettoyage', () => {
    const won = games(careful, ALL.slice(0, 5)).filter((s) => s.won);
    expect(won.length).toBeGreaterThanOrEqual(15);
    for (const s of won) expect(medalFor(spec, missionScore(s))).toBeGreaterThanOrEqual(1);
  });

  it('se perd en fonçant sans vérifier, même avec tout le harnais', () => {
    const rush = games(rushing, ALL);
    expect(rush.filter((s) => s.won).length).toBeLessThanOrEqual(1);
    for (const s of rush.filter((r) => !r.won)) expect(medalFor(spec, missionScore(s))).toBe(0);
  });

  it('reste dans les bornes', () => {
    const roll = createRng('hasard');
    for (const s of games((x) => {
      let y = x;
      while (y.stage === 'obstacle') {
        const options = y.fight!.hand.filter((c) => canPlay(y, c.uid));
        if (options.length === 0 || roll() < 0.15) return endTurn(y);
        y = playCard(y, options[Math.floor(roll() * options.length)]!.uid);
        expect(y.context).toBeGreaterThanOrEqual(0);
        expect(y.context).toBeLessThan(MAX_CONTEXT);
        expect(y.trust).toBeGreaterThanOrEqual(0);
      }
      return y;
    }, ALL)) expect(['fin']).toContain(s.stage);
  });
});
