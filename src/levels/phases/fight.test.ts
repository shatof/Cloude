import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../content/levels';
import type { QuizQuestion } from '../../content/types';
import { getPiece } from '../../game/harness';
import {
  POWERS,
  accept,
  answerTo,
  bobHp,
  bobMaxHp,
  bossHp,
  canUse,
  choose,
  createFight,
  goodAnswers,
  isReady,
  nextQuestion,
  requiredFor,
  spendPower,
  type Fight,
} from './fight';

const ALL = POWERS.map((p) => p.pieceId);
const question = (id: string, size = 4): QuizQuestion => ({
  id,
  prompt: '?',
  explanation: '!',
  choices: Array.from({ length: size }, (_, i) => ({ id: `c${i}`, text: `${i}`, feedback: '-', correct: i === 0 })),
});
const q = question('q');
const good = (f: Fight, id: string) => nextQuestion(choose(f, question(id), 'c0'));

describe('Combat de boss', () => {
  it('les pouvoirs viennent de vraies pièces, avec une touche chacun', () => {
    for (const p of POWERS) expect(getPiece(p.pieceId), p.id).toBeDefined();
    expect(new Set(POWERS.map((p) => p.key)).size).toBe(POWERS.length);
    expect(createFight([]).powers).toEqual([]);
    expect(createFight(['loop-engine']).powers).toEqual(['boucle']);
  });

  it('chaque coup retire un PV, et Bob tombe pile quand le boss devient imbattable', () => {
    for (const level of LEVELS) {
      const { questions, passRatio } = level.content!.boss;
      const total = questions.length;
      const required = requiredFor(total, passRatio);
      expect(bobMaxHp(total, required)).toBeGreaterThanOrEqual(2);
      let f = createFight([]);
      questions.forEach((item, i) => {
        const wrong = item.choices.find((c) => !c.correct)!;
        f = choose(f, item, wrong.id);
        const canStillWin = goodAnswers(f) + (total - i - 1) >= required;
        expect(bobHp(f, total, required) > 0, `${level.id} ${i}`).toBe(canStillWin);
        f = nextQuestion(f);
      });
      expect(bossHp(f, required)).toBe(required);
    }
  });

  it('une réponse donnée ne change plus', () => {
    const f = choose(createFight([]), q, 'c1');
    expect(answerTo(f, q)?.correct).toBe(false);
    expect(choose(f, q, 'c0')).toBe(f);
    expect(choose(f, q, 'inconnu')).toBe(f);
  });

  it('la boucle offre un deuxième essai, une seule fois', () => {
    let f = choose(createFight(ALL), q, 'c1');
    expect(f.missed).toBe('c1');
    expect(answerTo(f, q)).toBeUndefined();
    expect(choose(f, q, 'c0')).toBe(f);
    f = spendPower(f, 'boucle', q, 's');
    expect(f.removed).toContain('c1');
    expect(f.firstTry).toBe('c1');
    f = choose(f, q, 'c0');
    expect(answerTo(f, q)?.correct).toBe(true);
    f = choose(nextQuestion(f), question('q2'), 'c1');
    expect(f.missed).toBeNull();
    expect(goodAnswers(f)).toBe(1);
  });

  it('on peut garder la boucle et accepter l’erreur', () => {
    const f = accept(choose(createFight(ALL), q, 'c2'), q);
    expect(answerTo(f, q)?.correct).toBe(false);
    expect(isReady(f, 'boucle')).toBe(true);
    expect(f.combo).toBe(0);
  });

  it('le sablier écarte des erreurs, jamais la bonne réponse ni toutes les erreurs', () => {
    for (const size of [2, 3, 4, 5]) {
      const item = question('s', size);
      const f = spendPower(createFight(ALL), 'sablier', item, 'graine');
      expect(f.removed).not.toContain('c0');
      expect(f.removed).toHaveLength(Math.min(2, size - 2));
      expect(isReady(f, 'sablier')).toBe(size === 2);
      expect(spendPower(createFight(ALL), 'sablier', item, 'graine').removed).toEqual(f.removed);
    }
  });

  it('la mémoire ouvre les notes, pour cette question seulement', () => {
    const f = spendPower(createFight(ALL), 'memoire', q, 's');
    expect(f.notes).toBe(true);
    expect(canUse(f, 'memoire', q)).toBe(false);
    expect(nextQuestion(f).notes).toBe(false);
    expect(spendPower(createFight([]), 'memoire', q, 's').notes).toBe(false);
  });

  it('trois bonnes réponses d’affilée rechargent le plus ancien pouvoir utilisé', () => {
    let f = spendPower(createFight(ALL), 'sablier', q, 's');
    f = spendPower(f, 'memoire', q, 's');
    f = good(f, 'a');
    f = good(f, 'b');
    expect(isReady(f, 'sablier')).toBe(false);
    f = choose(f, question('c'), 'c0');
    expect(f.recharged).toBe('sablier');
    expect(isReady(f, 'sablier')).toBe(true);
    expect(isReady(f, 'memoire')).toBe(false);
    expect(nextQuestion(f).recharged).toBeNull();
  });

  it('une erreur casse la série, même rattrapée', () => {
    let f = good(good(createFight(ALL), 'a'), 'b');
    f = choose(spendPower(choose(f, q, 'c1'), 'boucle', q, 's'), q, 'c0');
    expect(f.combo).toBe(1);
    expect(f.bestCombo).toBe(2);
  });
});
