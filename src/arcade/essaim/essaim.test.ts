import { describe, expect, it } from 'vitest';
import { createRng } from '../../game/random';
import { getGame } from '../games';
import { medalFor } from '../medals';
import {
  allDone,
  beginMission,
  blockers,
  busyDrones,
  createSwarm,
  deliver,
  dependents,
  freeDrones,
  isReady,
  launch,
  missionOf,
  nextMission,
  recall,
  startCheck,
  taskCost,
  tick,
  totalScore,
  uncheckedIds,
  writerOf,
  type Model,
  type SwarmState,
} from './logic';
import { MISSIONS, type MissionDef } from './missions';

const run = (s: SwarmState, seconds: number) => {
  let next = s;
  for (let t = 0; t < seconds; t += 0.05) next = tick(next, 0.05);
  return next;
};
/** Ouvre directement une mission, sans sous-agent capricieux. */
const at = (mission: number, seed = 'test'): SwarmState => {
  let s = createSwarm(seed);
  for (let i = 0; i < mission; i += 1) s = nextMission({ ...s, phase: 'rapport' });
  return { ...beginMission(s), willLoop: [] };
};
const withDone = (s: SwarmState, ids: string[], defect: string[] = []): SwarmState => ({
  ...s,
  tasks: Object.fromEntries(Object.entries(s.tasks).map(([id, t]) => [id, ids.includes(id) ? { ...t, status: 'faite' as const, attempts: 1, defect: defect.includes(id) } : t])),
});

describe('projets', () => {
  it('ont des dépendances valides, vers la gauche, et un plan sans chevauchement', () => {
    for (const m of MISSIONS) {
      const ids = new Set(m.tasks.map((t) => t.id));
      const cells = new Set(m.tasks.map((t) => `${t.col}:${t.row}`));
      expect(cells.size, m.id).toBe(m.tasks.length);
      for (const t of m.tasks) {
        for (const d of t.deps) {
          expect(ids.has(d), `${m.id} ${d}`).toBe(true);
          const from = m.tasks.find((x) => x.id === d)!;
          expect(from.col).toBeLessThan(t.col);
          // Un lien long traverse des cases vides.
          for (let c = from.col + 1; c < t.col; c += 1) expect(cells.has(`${c}:${from.row}`), `${m.id} ${d} vers ${t.id}`).toBe(false);
        }
      }
    }
  });

  it('demandent plus que le petit modèle, et moins que le grand partout', () => {
    for (const m of MISSIONS) {
      const cost = (pick: (hard: boolean) => Model) => m.tasks.reduce((n, t) => n + taskCost(t, pick(t.hard)), 0);
      expect(cost((hard) => (hard ? 'grand' : 'petit')), m.id).toBeLessThan(m.budget * 0.8);
      expect(cost(() => 'grand'), m.id).toBeGreaterThan(m.budget * 0.95);
    }
  });
});

describe('règles', () => {
  it('attend les dépendances et respecte le nombre de sous-agents', () => {
    let s = at(0);
    expect(isReady(s, 'budget')).toBe(false);
    expect(blockers(s, 'budget').map((t) => t.id)).toEqual(['hotels', 'trains']);
    expect(launch(s, 'budget', 'grand')).toBe(s);
    s = launch(launch(s, 'hotels', 'petit'), 'trains', 'petit');
    expect(freeDrones(s)).toBe(0);
    expect(launch(s, 'restos', 'petit')).toBe(s);
    expect(isReady(run(s, 6), 'budget')).toBe(true);
  });

  it('fait payer le grand modèle trois fois plus cher', () => {
    const small = run(launch(at(0), 'hotels', 'petit'), 12).credits;
    const large = run(launch(at(0), 'hotels', 'grand'), 12).credits;
    expect(large / small).toBeCloseTo(3, 1);
  });

  it('perd le travail du second quand deux écrivent dans le même fichier', () => {
    let s = withDone(at(1), ['textes', 'structure']);
    s = launch(s, 'menu', 'petit');
    expect(writerOf(s, 'agenda')?.id).toBe('menu');
    s = run(launch(s, 'agenda', 'petit'), 8);
    expect(s.tasks.menu?.status).toBe('faite');
    expect(s.tasks.agenda).toMatchObject({ status: 'attente', redo: true });
    expect(s.conflicts).toBe(1);
    // L'un après l'autre : aucun conflit.
    expect(run(launch(s, 'agenda', 'petit'), 8).tasks.agenda?.status).toBe('faite');
  });

  it('laisse un sous-agent tourner en rond jusqu’à son rappel', () => {
    let s: SwarmState = { ...at(1), willLoop: ['textes'] };
    s = run(launch(s, 'textes', 'petit'), 10);
    expect(s.tasks.textes).toMatchObject({ looping: true, status: 'encours' });
    const burnt = run(s, 5).credits;
    expect(burnt).toBeGreaterThan(s.credits + 4);
    s = recall(s, 'textes');
    expect(busyDrones(s)).toBe(0);
    expect(run(launch(s, 'textes', 'petit'), 8).tasks.textes?.status).toBe('faite');
  });

  it('trouve un défaut et refait ce qui s’appuyait dessus', () => {
    let s = withDone(at(2), ['export', 'nettoyage', 'tendances', 'graphiques'], ['nettoyage']);
    expect(dependents(MISSIONS[2] as MissionDef, 'nettoyage')).toEqual(expect.arrayContaining(['graphiques', 'tendances', 'conseils', 'diapos']));
    s = run(startCheck(s), 10);
    expect(s.found).toBe(1);
    expect(s.tasks.export?.status).toBe('verifiee');
    for (const id of ['nettoyage', 'tendances', 'graphiques']) expect(s.tasks[id], id).toMatchObject({ status: 'attente', redo: true });
  });

  it('livre seulement quand tout est fini, et compte les défauts cachés', () => {
    const s = at(0);
    expect(deliver(s)).toBe(s);
    const all = missionOf(s).tasks.map((t) => t.id);
    const clean = deliver(withDone(s, all)).reports[0]!;
    const dirty = deliver(withDone(s, all, ['budget', 'programme'])).reports[0]!;
    expect(clean.hidden).toBe(0);
    expect(dirty.hidden).toBe(2);
    expect(clean.points - dirty.points).toBeGreaterThanOrEqual(700);
  });

  it('ferme le projet quand le temps est écoulé, sans arrêter la partie', () => {
    const s = run(at(0), MISSIONS[0]!.limit + 1);
    expect(s.phase).toBe('rapport');
    expect(s.reports[0]?.delivered).toBe(false);
    expect(nextMission(s).phase).toBe('brief');
  });
});

interface Style {
  model: (hard: boolean) => Model;
  careful: boolean;
  drones: number;
  delay: number;
}

/** Joueur simulé : une décision toutes les `delay` secondes. */
function play(seed: string, { model, careful, drones, delay }: Style): number {
  const roll = createRng(seed);
  let s = createSwarm(seed);
  let wait = 0;
  for (let i = 0; i < 20_000 && s.phase !== 'fini'; i += 1) {
    if (s.phase === 'rapport') s = nextMission(s);
    if (s.phase === 'brief') s = beginMission(s);
    if (wait <= 0) {
      const { tasks } = missionOf(s);
      const looping = tasks.find((t) => s.tasks[t.id]?.looping);
      const before = s;
      if (looping) s = recall(s, looping.id);
      else if (allDone(s) && !s.check) s = careful && uncheckedIds(s).length > 0 ? startCheck(s) : deliver(s);
      else if (busyDrones(s) < drones) {
        const next = tasks.filter((t) => isReady(s, t.id) && !(careful && writerOf(s, t.id))).sort((a, b) => dependents(missionOf(s), b.id).length - dependents(missionOf(s), a.id).length)[0];
        if (next) s = launch(s, next.id, model(next.hard));
      }
      if (s !== before) wait = delay * (0.7 + roll() * 0.6);
    }
    s = tick(s, 0.05);
    wait -= 0.05;
  }
  return totalScore(s);
}

describe('équilibre', () => {
  const spec = getGame('essaim')!;
  const median = (style: Style) => Array.from({ length: 30 }, (_, i) => play(`e${i}`, style)).sort((a, b) => a - b)[15]!;
  const right = (hard: boolean): Model => (hard ? 'grand' : 'petit');
  it('récompense l’orchestration, pas la force brute', () => {
    const good = median({ model: right, careful: true, drones: 9, delay: 1.2 });
    const alone = median({ model: right, careful: true, drones: 1, delay: 1.2 });
    const large = median({ model: () => 'grand', careful: false, drones: 9, delay: 1.2 });
    const small = median({ model: () => 'petit', careful: false, drones: 9, delay: 1.2 });
    expect(medalFor(spec, good)).toBeGreaterThanOrEqual(2);
    expect(medalFor(spec, small)).toBe(0);
    expect(good).toBeGreaterThan(large + 300);
    expect(good).toBeGreaterThan(alone + 300);
  });
});
