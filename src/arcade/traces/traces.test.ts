import { describe, expect, it } from 'vitest';
import { ICONS } from '../../sprites/icons';
import { CASE_LIST } from './caseList';
import { CASES, SPAN_KINDS, getCase, type CaseDef } from './cases';
import { accuse, chooseFix, examine, isOpen, lensesLeft, openInquiry, shownFixes, starsOf, timeline, totalSeconds } from './logic';

const right = (c: CaseDef) => shownFixes(c).findIndex((f) => f.correct);
const wrong = (c: CaseDef) => shownFixes(c).findIndex((f) => !f.correct);

describe('affaires', () => {
  it('suivent le catalogue', () => {
    expect(CASES.map((c) => c.id)).toEqual(CASE_LIST.map((c) => c.id));
  });

  it.each(CASES.map((c) => [c.id, c] as const))('%s est complète', (_, c) => {
    const ids = c.spans.map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain(c.culprit);
    // Une seule coupable : toutes les autres étapes ont un alibi.
    expect(c.spans.filter((x) => !x.alibi).map((x) => x.id)).toEqual([c.culprit]);
    expect(c.fixes.filter((f) => f.correct)).toHaveLength(1);
    expect(c.fixes).toHaveLength(4);
    // Des mots en couleur sur un seul choix donneraient la réponse.
    for (const f of c.fixes) expect(f.text).not.toContain('**');
    // Ni une longueur à part.
    const good = c.fixes.find((f) => f.correct)!.text.length;
    expect(good).toBeLessThanOrEqual(Math.max(...c.fixes.filter((f) => !f.correct).map((f) => f.text.length)) + 5);
    // On ne peut pas tout ouvrir, et la coupable ne s'affiche pas en erreur.
    expect(c.lenses).toBeLessThan(c.spans.length);
    expect(c.spans.find((x) => x.id === c.culprit)?.failed).toBeFalsy();
    // La relecture change la coupable et la fin de l'histoire.
    expect(Object.keys(c.replay)).toContain(c.culprit);
    for (const id of Object.keys(c.replay)) expect(ids).toContain(id);
    expect(Object.keys(c.replay)).toContain(ids[ids.length - 1]);
    // Les étapes lancées ensemble se suivent, et la coupable n'en fait pas partie.
    if (c.together) {
      const from = ids.indexOf(c.together[0] ?? '');
      expect(ids.slice(from, from + c.together.length)).toEqual(c.together);
      expect(c.together).not.toContain(c.culprit);
    }
  });

  it('utilisent des icônes existantes', () => {
    for (const k of Object.values(SPAN_KINDS)) expect(ICONS[k.icon], k.icon).toBeDefined();
  });

  it('ne rangent pas toujours le bon correctif au même endroit', () => {
    expect(new Set(CASES.map(right)).size).toBeGreaterThan(1);
  });
});

describe('enquête', () => {
  const c = getCase('c1')!;

  it('donne trois étoiles sans erreur, avec une loupe en réserve', () => {
    let s = examine(c, openInquiry(), 'paiement1');
    s = examine(c, s, 'relance');
    expect(lensesLeft(c, s)).toBe(c.lenses - 2);
    s = chooseFix(c, accuse(c, s, 'relance'), right(c));
    expect(s.phase).toBe('classee');
    expect(starsOf(c, s)).toBe(3);
  });

  it('retire une étoile par erreur, sans descendre sous une', () => {
    let s = accuse(c, openInquiry(), 'paiement2');
    expect(s.phase).toBe('enquete');
    expect(isOpen(c, s, 'paiement2')).toBe(true);
    s = accuse(c, s, 'relance');
    expect(starsOf(c, s)).toBe(2);
    s = chooseFix(c, s, wrong(c));
    expect(s.phase).toBe('correctif');
    expect(starsOf(c, s)).toBe(1);
    s = accuse(c, accuse(c, openInquiry(), 'stock'), 'plan');
    s = chooseFix(c, chooseFix(c, accuse(c, s, 'relance'), wrong(c)), right(c));
    expect(starsOf(c, s)).toBe(1);
  });

  it('retire une étoile quand les loupes sont vides, et n’en donne pas de plus', () => {
    let s = openInquiry();
    for (const x of c.spans) s = examine(c, s, x.id);
    expect(s.seen).toHaveLength(c.lenses);
    expect(starsOf(c, chooseFix(c, accuse(c, s, c.culprit), right(c)))).toBe(2);
  });

  it('n’use pas deux loupes sur la même étape, et n’accuse pas deux fois', () => {
    const s = examine(c, openInquiry(), 'plan');
    expect(examine(c, s, 'plan')).toBe(s);
    const t = accuse(c, s, 'plan');
    expect(accuse(c, t, 'plan')).toBe(t);
  });

  it('range les étapes bout à bout sur la frise', () => {
    const bars = timeline(c.spans);
    expect(bars[0]?.left).toBe(0);
    const last = bars[bars.length - 1]!;
    expect(last.left + last.width).toBeCloseTo(1);
  });

  it('resserre la frise quand des étapes partent ensemble, avec les durées annoncées dans l’affaire', () => {
    const slow = getCase('c8')!;
    const asking = slow.spans[0]!.seconds;
    expect(slow.complaint).toContain(`${totalSeconds(slow.spans) - asking} secondes`);
    expect(slow.replay.reponse).toContain(`${totalSeconds(slow.spans, slow.together) - asking} s`);

    const bars = timeline(slow.spans, slow.together);
    const at = (id: string) => bars[slow.spans.findIndex((x) => x.id === id)]!;
    expect(new Set(slow.together!.map((id) => at(id).left)).size).toBe(1);
    // La réponse part dès que la plus longue des quatre a fini.
    expect(at('reponse').left).toBeCloseTo(at('acces').left + at('acces').width);
  });
});
