import type { QuizQuestion } from '../../content/types';
import { seededShuffle } from '../../game/random';

/**
 * Règles du combat de boss, sans interface.
 * Les pièces du harnais donnent des pouvoirs. Le résultat reste la part de bonnes réponses.
 */

export type PowerId = 'boucle' | 'sablier' | 'memoire';

export interface Power {
  id: PowerId;
  /** Pièce de harnais qui donne ce pouvoir. */
  pieceId: string;
  name: string;
  effect: string;
  key: string;
}

export const POWERS: Power[] = [
  { id: 'boucle', pieceId: 'loop-engine', name: 'Boucle', effect: 'Après une erreur, retente une fois.', key: 'B' },
  { id: 'sablier', pieceId: 'thinking-hourglass', name: 'Sablier', effect: 'Écarte deux mauvaises réponses.', key: 'S' },
  { id: 'memoire', pieceId: 'memory-pack', name: 'Mémoire', effect: 'Relis tes notes du niveau.', key: 'M' },
];

/** Bonnes réponses d'affilée nécessaires pour recharger un pouvoir. */
export const RECHARGE = 3;

export interface FightAnswer {
  questionId: string;
  choiceId: string;
  correct: boolean;
}

export interface Fight {
  index: number;
  answers: FightAnswer[];
  /** Pouvoirs apportés au combat. */
  powers: PowerId[];
  /** Pouvoirs déjà utilisés, du plus ancien au plus récent. */
  spent: PowerId[];
  /** Question en cours : réponses écartées. */
  removed: string[];
  /** Question en cours : erreur que la boucle peut encore rattraper. */
  missed: string | null;
  /** Question en cours : premier essai, quand la boucle a servi. */
  firstTry: string | null;
  /** Question en cours : notes ouvertes. */
  notes: boolean;
  combo: number;
  bestCombo: number;
  /** Pouvoir rechargé par la dernière réponse. */
  recharged: PowerId | null;
}

export function createFight(pieces: readonly string[]): Fight {
  return {
    index: 0,
    answers: [],
    powers: POWERS.filter((p) => pieces.includes(p.pieceId)).map((p) => p.id),
    spent: [],
    removed: [],
    missed: null,
    firstTry: null,
    notes: false,
    combo: 0,
    bestCombo: 0,
    recharged: null,
  };
}

export const requiredFor = (total: number, passRatio: number) => Math.ceil(passRatio * total - 1e-9);
export const goodAnswers = (f: Fight) => f.answers.filter((a) => a.correct).length;
export const bossHp = (f: Fight, required: number) => Math.max(0, required - goodAnswers(f));
/** Bob tombe quand le boss ne peut plus être battu. */
export const bobMaxHp = (total: number, required: number) => total - required + 1;
export const bobHp = (f: Fight, total: number, required: number) =>
  Math.max(0, bobMaxHp(total, required) - f.answers.filter((a) => !a.correct).length);

export const answerTo = (f: Fight, question: QuizQuestion) => f.answers.find((a) => a.questionId === question.id);
export const isReady = (f: Fight, id: PowerId) => f.powers.includes(id) && !f.spent.includes(id);

function close(f: Fight, question: QuizQuestion, choiceId: string, correct: boolean): Fight {
  const combo = correct ? f.combo + 1 : 0;
  const recharged = combo > 0 && combo % RECHARGE === 0 ? (f.spent[0] ?? null) : null;
  return {
    ...f,
    answers: [...f.answers, { questionId: question.id, choiceId, correct }],
    missed: null,
    combo,
    bestCombo: Math.max(f.bestCombo, combo),
    spent: recharged ? f.spent.slice(1) : f.spent,
    recharged,
  };
}

/** Répondre. Une erreur reste en suspens si la boucle peut encore servir. */
export function choose(f: Fight, question: QuizQuestion, choiceId: string): Fight {
  const choice = question.choices.find((c) => c.id === choiceId);
  if (!choice || answerTo(f, question) || f.missed || f.removed.includes(choiceId)) return f;
  if (choice.correct) return close(f, question, choiceId, true);
  if (isReady(f, 'boucle')) return { ...f, missed: choiceId, combo: 0 };
  return close(f, question, choiceId, false);
}

/** Renoncer au deuxième essai et lire la réponse. */
export function accept(f: Fight, question: QuizQuestion): Fight {
  return f.missed ? close(f, question, f.missed, false) : f;
}

const wrongLeft = (f: Fight, question: QuizQuestion) =>
  question.choices.filter((c) => !c.correct && !f.removed.includes(c.id)).map((c) => c.id);

export function canUse(f: Fight, id: PowerId, question: QuizQuestion): boolean {
  if (!isReady(f, id) || answerTo(f, question)) return false;
  if (id === 'boucle') return f.missed !== null;
  if (f.missed) return false;
  // Le sablier laisse toujours au moins une mauvaise réponse.
  return id === 'memoire' ? !f.notes : wrongLeft(f, question).length > 1;
}

export function spendPower(f: Fight, id: PowerId, question: QuizQuestion, seed: string): Fight {
  if (!canUse(f, id, question)) return f;
  const spent = [...f.spent, id];
  if (id === 'memoire') return { ...f, spent, notes: true };
  if (id === 'boucle') return { ...f, spent, removed: [...f.removed, f.missed as string], firstTry: f.missed, missed: null };
  const wrong = wrongLeft(f, question);
  const out = seededShuffle(wrong, `${seed}:sablier`).slice(0, Math.min(2, wrong.length - 1));
  return { ...f, spent, removed: [...f.removed, ...out] };
}

export function nextQuestion(f: Fight): Fight {
  return { ...f, index: f.index + 1, removed: [], missed: null, firstTry: null, notes: false, recharged: null };
}
