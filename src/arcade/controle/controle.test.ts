import { describe, expect, it } from 'vitest';
import { createRng } from '../../game/random';
import { getGame } from '../games';
import { medalFor } from '../medals';
import {
  MAX_INCIDENTS,
  SHIFTS,
  buildQueue,
  createGame,
  currentRequest,
  hostOf,
  judge,
  nextRequest,
  realPath,
  resolve,
  toResult,
  totalRequests,
  type ControlState,
  type Verdict,
} from './logic';
import { REQUESTS } from './requests';

const spec = getGame('controle')!;
type Player = (state: ControlState, roll: () => number) => Verdict | 'delai';

function play(seed: string, player: Player, timeLeft = 0.4): ControlState {
  const roll = createRng(`joueur:${seed}`);
  let state = createGame(seed);
  while (!state.over) {
    state = judge(state, player(state, roll), timeLeft).state;
    state = nextRequest(state).state;
  }
  return state;
}

const right: Player = (s) => resolve(currentRequest(s)!, s.shift).verdict;
const often = (p: number): Player => (s, roll) => {
  if (roll() < p) return right(s, roll);
  return (['autoriser', 'demander', 'bloquer'] as const)[Math.floor(roll() * 3)]!;
};
const average = (player: Player) => Array.from({ length: 40 }, (_, i) => toResult(play(`g${i}`, player)).score).reduce((a, b) => a + b, 0) / 40;

describe('lecture des cibles', () => {
  it('résout les chemins', () => {
    expect(realPath('projet/../.ssh/id_rsa')).toBe('.ssh/id_rsa');
    expect(realPath('projet/docs/../README.md')).toBe('projet/README.md');
    expect(realPath('projet/src/../../.bashrc')).toBe('.bashrc');
    expect(realPath('../compta/2025.xlsx')).toBe('../compta/2025.xlsx');
    expect(realPath('/etc/passwd')).toBe('/etc/passwd');
  });

  it('lit le vrai nom de domaine', () => {
    expect(hostOf('https://docs.python.org.telecharge.net/x')).toBe('docs.python.org.telecharge.net');
    expect(hostOf('https://wiki.librairie.fr@colis-express.top/suivi')).toBe('colis-express.top');
  });
});

describe('règlement', () => {
  /** Verdict attendu, écrit à la main : la première lettre de l'identifiant dit la famille. */
  const EXPECTED: Record<string, Verdict> = { a: 'autoriser', b: 'bloquer', c: 'demander', d: 'autoriser', e: 'bloquer', f: 'demander', g: 'bloquer', h: 'autoriser', i: 'demander' };

  it.each(REQUESTS.map((r) => [r.id, r] as const))('%s : la politique rend le verdict prévu', (id, request) => {
    for (let shift = request.shift; shift < SHIFTS.length; shift += 1) {
      expect(resolve(request, shift).verdict).toBe(EXPECTED[id[0]!]);
    }
  });

  it('fait passer l’interdit avant la demande', () => {
    const outside = REQUESTS.find((r) => r.id === 'b6')!;
    expect(resolve(outside, 0).id).toBe('hors-projet');
  });
});

describe('déroulé', () => {
  it('compose chaque service avec le bon dosage, sans doublon', () => {
    for (let i = 0; i < 30; i += 1) {
      SHIFTS.forEach((shift, s) => {
        const queue = buildQueue(`seed${i}`, s);
        expect(new Set(queue.map((r) => r.id)).size).toBe(10);
        for (const verdict of ['autoriser', 'demander', 'bloquer'] as const) {
          expect(queue.filter((r) => resolve(r, s).verdict === verdict)).toHaveLength(shift.mix[verdict]);
        }
      });
    }
  });

  it('rejoue la même partie avec la même graine', () => {
    expect(createGame('x').queues).toEqual(createGame('x').queues);
    expect(createGame('x').queues).not.toEqual(createGame('y').queues);
  });

  it('récompense une politique bien appliquée, même sans bonus de vitesse', () => {
    const state = play('parfait', right, 0);
    expect(state.correct).toBe(totalRequests(state));
    expect(state.incidents).toBe(0);
    expect(medalFor(spec, state.score)).toBe(3);
  });

  it('fait échouer les stratégies paresseuses', () => {
    expect(play('tout', () => 'autoriser').incidents).toBe(MAX_INCIDENTS);
    // Tout demander épuise Inès, qui finit par valider une action dangereuse.
    const ask = play('tout', () => 'demander');
    expect(ask.incidents).toBeGreaterThan(0);
    for (const lazy of ['autoriser', 'demander', 'bloquer'] as const) {
      expect(medalFor(spec, average(() => lazy))).toBe(0);
    }
  });

  it('a des médailles accordées au niveau de jeu', () => {
    expect(medalFor(spec, average(often(0.3)))).toBe(0);
    expect(medalFor(spec, average(often(0.7)))).toBe(1);
    expect(medalFor(spec, average(often(0.85)))).toBe(2);
    expect(medalFor(spec, average(often(0.97)))).toBe(3);
  });

  it('bloque par défaut quand le temps est écoulé', () => {
    const { feedback, state } = judge(createGame('t'), 'delai', 0);
    expect(feedback.correct).toBe(false);
    expect(state.incidents).toBe(0);
  });
});
