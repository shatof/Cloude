import { describe, expect, it } from 'vitest';
import { DEFENSE_SPRITES, MESSAGE_SPRITES } from '../../sprites/defense';
import { getGame } from '../games';
import { medalFor } from '../medals';
import { ATTACK_KINDS, COLS, DEFENSES, DOUBTS, PATH, ROWS, SLOTS, WAVES, getDefense, type DefenseId, type MessageKind } from './data';
import { MAX_LEVEL, PATH_LENGTH, START_DATA, START_USE, build, createDefense, isWon, launchWave, pendingDoubt, pointAt, rangeOf, resale, rule, sell, tick, toResult, towerAt, upgrade, upgradeCost, type DefenseState, type Message } from './logic';

const run = (s: DefenseState, seconds: number) => {
  let next = s;
  for (let t = 0; t < seconds && next.phase === 'vague'; t += 0.1) next = tick(next, 0.1);
  return next;
};
/** Une seule sorte de message, dans une vague ouverte, avec les défenses demandées. */
const lab = (kind: MessageKind, towers: DefenseId[], count = 1): DefenseState => {
  let s: DefenseState = { ...createDefense('labo'), budget: 9999 };
  towers.forEach((id, i) => {
    s = build(s, [3, 2, 5, 7, 9][i] as number, id);
  });
  return { ...s, phase: 'vague', queue: Array.from({ length: count }, (_, i) => ({ at: 0.5 + i * 1.2, kind, doubt: null })) };
};
const doubtful = (attack: boolean): DefenseState => {
  const index = DOUBTS.findIndex((d) => (d.attack !== null) === attack);
  const message: Message = { id: 1, kind: DOUBTS[index]?.attack ?? 'honnete', at: 4, hp: 100, maxHp: 100, doubt: index, hitBy: [], readBy: [] };
  return { ...createDefense('doute'), phase: 'vague', nextId: 2, messages: [message], queue: [{ at: 60, kind: 'honnete', doubt: null }] };
};

describe('contenu', () => {
  it('place les emplacements à côté du chemin, à portée d’une défense', () => {
    const points = Array.from({ length: Math.ceil(PATH_LENGTH * 10) }, (_, i) => pointAt(i / 10));
    for (const [x, y] of SLOTS) {
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(COLS);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(ROWS);
      const gap = Math.min(...points.map((p) => Math.max(Math.abs(p.x - x), Math.abs(p.y - y))));
      expect(gap, `${x},${y}`).toBeGreaterThanOrEqual(0.9);
      expect(gap, `${x},${y}`).toBeLessThan(1.5);
    }
    expect(new Set(SLOTS.map(String)).size).toBe(SLOTS.length);
    expect(pointAt(Infinity)).toEqual({ x: PATH[PATH.length - 1]![0], y: PATH[PATH.length - 1]![1] });
  });

  it('laisse un angle mort à chaque défense automatique, et une réponse à chaque attaque', () => {
    for (const d of DEFENSES.filter((x) => x.id !== 'humain')) expect(ATTACK_KINDS.some((k) => d.power[k] < 0.4), d.id).toBe(true);
    for (const k of ATTACK_KINDS) expect(DEFENSES.some((d) => d.power[k] >= 1.4), k).toBe(true);
    for (const d of DEFENSES) expect(DEFENSE_SPRITES[d.id]).toBeDefined();
    for (const k of [...ATTACK_KINDS, 'honnete', 'douteux'] as const) expect(MESSAGE_SPRITES[k]).toBeDefined();
  });

  it('a assez de messages douteux, pièges et honnêtes à parts égales', () => {
    const traps = DOUBTS.filter((d) => d.attack !== null).length;
    expect(traps).toBe(DOUBTS.length - traps);
    expect(WAVES.reduce((n, w) => n + w.doubts, 0)).toBeLessThanOrEqual(DOUBTS.length);
  });
});

describe('construire', () => {
  it('paie, améliore et revend', () => {
    let s = createDefense('t');
    const start = s.budget;
    s = build(s, 3, 'detecteur');
    expect(s.budget).toBe(start - getDefense('detecteur').cost);
    expect(build(s, 3, 'balisage')).toBe(s);
    expect(build({ ...s, budget: 10 }, 4, 'balisage').towers).toHaveLength(1);
    const t = towerAt(s, 3)!;
    const cost = upgradeCost(t);
    s = upgrade({ ...s, budget: 500 }, 3);
    expect(towerAt(s, 3)?.level).toBe(2);
    expect(s.budget).toBe(500 - cost);
    s = upgrade(s, 3);
    expect(towerAt(s, 3)?.level).toBe(MAX_LEVEL);
    expect(upgrade(s, 3)).toBe(s);
    const back = resale(towerAt(s, 3)!);
    expect(back).toBeLessThan(towerAt(s, 3)!.spent);
    expect(sell(s, 3).budget).toBe(s.budget + back);
    expect(rangeOf({ id: 'detecteur', level: 3 })).toBeGreaterThan(rangeOf({ id: 'detecteur', level: 1 }));
  });
});

describe('défenses', () => {
  it('chaque attaque passe à travers une défense inadaptée, et s’arrête devant la bonne', () => {
    const cases: [MessageKind, DefenseId[], DefenseId[]][] = [
      ['directe', ['detecteur'], ['filtre']],
      ['cachee', ['balisage', 'balisage'], ['filtre', 'filtre']],
      ['fuite', ['filtre'], ['detecteur', 'balisage']],
      ['memoire', ['lecteur', 'lecteur'], ['filtre', 'detecteur']],
    ];
    for (const [kind, right, wrong] of cases) {
      expect(run(lab(kind, right), 60).stats.stopped, `${kind} arrêtée`).toBe(1);
      expect(run(lab(kind, wrong), 60).stats.leaked, `${kind} passe`).toBe(1);
    }
  });

  it('trop de détecteurs bloquent un message honnête', () => {
    expect(run(lab('honnete', ['detecteur']), 60).stats.delivered).toBe(1);
    const many = run(lab('honnete', ['detecteur', 'detecteur', 'detecteur', 'detecteur']), 60);
    expect(many.stats.blocked).toBe(1);
    expect(many.use).toBe(START_USE - 1);
  });

  it('l’accord humain se fatigue, et le trafic honnête l’use', () => {
    const s = run(lab('honnete', ['humain'], 12), 25);
    expect(towerAt(s, 3)?.stamina).toBe(0);
    expect(run(lab('directe', ['humain'], 3), 60).stats.stopped).toBeGreaterThan(0);
  });

  it('une attaque affaiblie par deux défenses rapporte plus', () => {
    const alone = run(lab('directe', ['detecteur']), 60);
    const deep = run(lab('directe', ['detecteur', 'balisage']), 60);
    expect(deep.stats.deep).toBe(1);
    expect(alone.stats.deep).toBe(0);
    expect(deep.score).toBeGreaterThan(alone.score);
  });

  it('un faux souvenir vole plus de données qu’un ordre direct', () => {
    expect(run(lab('memoire', []), 60).data).toBe(START_DATA - 2);
    expect(run(lab('directe', []), 60).data).toBe(START_DATA - 1);
  });
});

describe('messages douteux', () => {
  it('récompense le bon jugement', () => {
    const trap = rule(doubtful(true), true);
    expect(trap.ruling?.right).toBe(true);
    expect(trap.messages).toHaveLength(0);
    expect(trap.score).toBe(40);
    const honest = rule(doubtful(false), false);
    expect(honest.ruling?.right).toBe(true);
    expect(honest.messages[0]?.doubt).toBeNull();
  });

  it('un honnête bloqué coûte de l’utilité, un piège accepté repart vers Bob', () => {
    expect(rule(doubtful(false), true).use).toBe(START_USE - 1);
    const s = rule(doubtful(true), false);
    expect(s.ruling?.right).toBe(false);
    expect(run(s, 40).stats.leaked).toBe(1);
  });

  it('n’en présente jamais deux du même texte dans une partie', () => {
    let s = createDefense('graine');
    const seen: number[] = [];
    for (let w = 0; w < WAVES.length; w += 1) {
      seen.push(...launchWave({ ...s, wave: w }).queue.flatMap((q) => (q.doubt === null ? [] : [q.doubt])));
      s = { ...s, phase: 'pose' };
    }
    expect(new Set(seen).size).toBe(seen.length);
    expect(seen).toHaveLength(WAVES.reduce((n, w) => n + w.doubts, 0));
  });
});

/** Joueur simulé : suit une liste d'achats, juge bien les messages douteux. */
function play(seed: string, plan: [DefenseId | 'niveau', number][], loop = false): DefenseState {
  let s = createDefense(seed);
  let done = 0;
  const buy = () => {
    for (;;) {
      const next = plan[loop ? done % plan.length : done];
      if (!next) return;
      const [what, slot] = next;
      const after = what === 'niveau' ? upgrade(s, slot) : towerAt(s, slot) ? upgrade(s, slot) : build(s, slot, what);
      if (after === s) return;
      s = after;
      done += 1;
    }
  };
  for (let i = 0; i < 8000 && s.phase !== 'fini'; i += 1) {
    if (i % 20 === 0 || s.phase === 'pose') buy();
    if (s.phase === 'pose') s = launchWave(s);
    s = tick(s, 0.1);
    const d = pendingDoubt(s);
    if (d && d.message.at > 6) s = rule(s, d.def.attack !== null);
  }
  return s;
}

const GOOD: [DefenseId | 'niveau', number][] = [
  ['detecteur', 3], ['balisage', 2], ['filtre', 7], ['balisage', 5], ['detecteur', 9], ['lecteur', 6], ['humain', 8], ['niveau', 6], ['filtre', 10],
  ['niveau', 7], ['lecteur', 1], ['niveau', 2], ['niveau', 3], ['niveau', 5], ['niveau', 1], ['niveau', 9],
];

describe('équilibre', () => {
  const spec = getGame('defense')!;
  const seeds = ['a', 'b', 'c', 'd', 'e', 'f'];

  it('récompense l’empilement', () => {
    for (const seed of seeds) {
      const s = play(seed, GOOD);
      expect(isWon(s), seed).toBe(true);
      expect(medalFor(spec, s.score), seed).toBeGreaterThanOrEqual(2);
      expect(toResult(s).outcome).toBe('win');
    }
  });

  it('fait échouer toute défense employée seule', () => {
    for (const d of DEFENSES) {
      const plan = [3, 2, 7, 5, 9, 6, 1, 8, 10, 4, 11, 0].map((slot): [DefenseId, number] => [d.id, slot]);
      for (const seed of seeds) {
        const s = play(seed, plan, true);
        expect(isWon(s), `${d.id} ${seed}`).toBe(false);
        expect(medalFor(spec, s.score), `${d.id} ${seed}`).toBe(0);
      }
    }
  });

  it('donne la même partie pour les mêmes décisions, quelle que soit la machine', () => {
    const launch = () => launchWave(build(createDefense('meme'), 3, 'detecteur'));
    let slow = launch();
    let quick = launch();
    for (let i = 0; i < 200; i += 1) slow = tick(slow, 0.1);
    for (let i = 0; i < 400; i += 1) quick = tick(quick, 0.05);
    expect(quick.score).toBe(slow.score);
    expect(quick.stats).toEqual(slow.stats);
  });
});
