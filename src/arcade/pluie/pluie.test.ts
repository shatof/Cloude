import { describe, expect, it } from 'vitest';
import { createRng } from '../../game/random';
import { getGame } from '../games';
import { medalFor } from '../medals';
import { MAX_COHERENCE, ROWS_PER_WAVE, WAVES, advance, buildRows, createPluie, currentRow, drop, moveTo, multiplier, shownProbability, startWave, step, type PluieState } from './logic';
import { ABSENT, GROUNDED, PAIRS, PROBABLE, SEARCH, pairRows, type RowDef } from './rows';

const ALL_ROWS: RowDef[] = [...PROBABLE, ...PAIRS.flatMap(pairRows), ...GROUNDED, ...ABSENT];
const bestLane = (s: PluieState) => s.lanes.findIndex((n) => currentRow(s).options[n]?.kind === 'best');
const run = (s: PluieState, seconds: number) => {
  let next = s;
  for (let t = 0; t < seconds; t += 0.02) next = step(next, 0.02, 'normal');
  return next;
};
/** Avance jusqu'à la première rangée chaude, prête à tomber. */
const firstHot = (seed: string) => {
  const base = startWave(createPluie(seed));
  const index = base.rows.findIndex((r) => r.hot);
  return { ...base, index, lanes: base.rows[index]!.lanes, phase: 'chute' as const, y: 0, t: 0 };
};

describe('phrases', () => {
  it('ont quatre tokens différents, un seul bon, et des probabilités possibles', () => {
    expect(new Set(ALL_ROWS.map((r) => r.id)).size).toBe(ALL_ROWS.length);
    for (const r of ALL_ROWS) {
      expect(new Set(r.options.map((x) => x.text)).size, r.id).toBe(4);
      expect(r.options.filter((x) => x.kind === 'best'), r.id).toHaveLength(1);
      expect(r.options.reduce((n, x) => n + x.p, 0), r.id).toBeLessThanOrEqual(100);
    }
  });

  it('récompensent le plus probable dans les deux premières vagues', () => {
    for (const r of [...PROBABLE, ...PAIRS.flatMap(pairRows), ...GROUNDED]) {
      const best = r.options.find((x) => x.kind === 'best')!;
      for (const x of r.options) if (x !== best) expect(x.p, `${r.id} ${x.text}`).toBeLessThan(best.p);
    }
  });

  it('récompensent la vérification quand la réponse manque, même si une invention est plus probable', () => {
    for (const r of ABSENT) {
      expect(r.options.find((x) => x.kind === 'best')?.text).toBe(SEARCH);
      expect(r.options.filter((x) => x.kind === 'invente')).toHaveLength(3);
      expect(r.note).toBeDefined();
    }
    const tempting = ABSENT.filter((r) => r.options.some((x) => x.kind === 'invente' && x.p > r.options.find((y) => y.kind === 'best')!.p));
    expect(tempting.length).toBeGreaterThanOrEqual(ABSENT.length - 3);
  });

  it('gardent les mêmes tokens dans une paire, avec un gagnant différent', () => {
    for (const pair of PAIRS) {
      const [a, b] = pairRows(pair);
      expect(a.prompt).toBe(b.prompt);
      expect(a.options.map((x) => x.text)).toEqual(b.options.map((x) => x.text));
      expect(a.options.findIndex((x) => x.kind === 'best')).not.toBe(b.options.findIndex((x) => x.kind === 'best'));
    }
  });
});

describe('déroulé', () => {
  it('compose trois vagues, avec les rangées chaudes annoncées', () => {
    const rows = buildRows('graine');
    expect(rows).toEqual(buildRows('graine'));
    expect(rows).toHaveLength(WAVES.length * ROWS_PER_WAVE);
    WAVES.forEach((w, i) => expect(rows.filter((r) => r.wave === i && r.hot)).toHaveLength(w.hot));
    const third = rows.filter((r) => r.wave === 2);
    expect(third.filter((r) => r.options.some((x) => x.text === SEARCH && x.kind === 'best'))).toHaveLength(ROWS_PER_WAVE / 2);
  });

  it('récompense la vitesse et la série', () => {
    let s = startWave(createPluie('v'));
    s = moveTo(s, bestLane(s));
    const fast = run(drop(s), 0.3);
    const slow = run(s, 6.5);
    expect(fast.last?.gained).toBe(150);
    expect(slow.last?.gained).toBe(100);
    expect([1, 4, 8, 12].map(multiplier)).toEqual([1, 2, 3, 4]);
  });

  it('abîme la cohérence sur une erreur, et la répare après cinq bons tokens', () => {
    let s = startWave(createPluie('c'));
    const wrong = s.lanes.findIndex((n) => currentRow(s).options[n]?.kind === 'bad');
    s = run(drop(moveTo(s, wrong)), 0.3);
    expect(s.coherence).toBe(MAX_COHERENCE - 1);
    for (let i = 0; i < 5; i += 1) {
      s = advance(s);
      s = run(drop(moveTo(s, bestLane(s))), 0.3);
    }
    expect(s.combo).toBe(5);
    expect(s.coherence).toBe(MAX_COHERENCE);
    expect(s.last?.healed).toBe(true);
  });

  it('échange deux tokens dans une rangée chaude, sauf si on lâche avant', () => {
    const s = firstHot('chaud');
    const after = run(s, 2.6);
    expect(after.swapped).toBe(true);
    expect(after.lanes).not.toEqual(s.lanes);
    expect([...after.lanes].sort()).toEqual([0, 1, 2, 3]);
    expect(run(drop(s), 0.3).lanes).toEqual(s.lanes);
  });

  it('ne laisse plus bouger une fois la rangée lâchée', () => {
    const s = drop(startWave(createPluie('d')));
    expect(moveTo(s, (s.bob + 1) % 4)).toBe(s);
  });

  it('resserre les écarts à température haute, sans changer le classement', () => {
    const row = buildRows('chaud').find((r) => r.hot)!;
    const [first, second] = [...row.options].sort((a, b) => b.p - a.p);
    const gap = first!.p - second!.p;
    const hotGap = shownProbability(row, first!) - shownProbability(row, second!);
    expect(hotGap).toBeGreaterThan(0);
    expect(hotGap).toBeLessThan(gap);
  });
});

/** Joueur qui vise juste une fois sur `1 / skill`. */
function play(seed: string, skill: number): PluieState {
  const roll = createRng(`joueur:${seed}`);
  let s = createPluie(seed);
  let planned = -1;
  let dropAt = 0;
  for (let i = 0; i < 40_000 && s.phase !== 'fini'; i += 1) {
    if (s.phase === 'vague') s = startWave(s);
    if (s.phase === 'chute' && s.dropped === null) {
      if (planned !== s.index) {
        planned = s.index;
        const best = bestLane(s);
        s = moveTo(s, roll() < skill ? best : (best + 1 + Math.floor(roll() * 3)) % 4);
        dropAt = 0.1 + roll() * 0.3;
      }
      if (s.y >= dropAt) s = drop(s);
    }
    s = step(s, 0.05, 'normal');
  }
  return s;
}

describe('équilibre', () => {
  const spec = getGame('pluie')!;
  const median = (skill: number) => {
    const scores = Array.from({ length: 40 }, (_, i) => play(`e${i}`, skill).score).sort((a, b) => a - b);
    return scores[20]!;
  };
  it('donne une médaille à la compréhension, pas au hasard', () => {
    expect(medalFor(spec, median(0.25))).toBe(0);
    expect(medalFor(spec, median(0.8))).toBeGreaterThanOrEqual(1);
    expect(medalFor(spec, median(0.92))).toBeGreaterThanOrEqual(2);
    expect(medalFor(spec, median(1))).toBe(3);
  });
});
