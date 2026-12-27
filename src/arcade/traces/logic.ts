import { seededShuffle } from '../../game/random';
import type { CaseDef, FixDef, SpanDef } from './cases';

/** « Détective de traces » : les règles de l'enquête, sans interface. */

export interface Inquiry {
  phase: 'enquete' | 'correctif' | 'classee';
  /** Étapes déjà examinées à la loupe. */
  seen: string[];
  /** Étapes accusées à tort. */
  cleared: string[];
  /** Correctifs refusés, par leur position affichée. */
  rejected: number[];
  /** Correctif retenu. */
  fix: number | null;
}

export const openInquiry = (): Inquiry => ({ phase: 'enquete', seen: [], cleared: [], rejected: [], fix: null });

export const lensesLeft = (c: CaseDef, s: Inquiry): number => c.lenses - s.seen.length;

/** Une étape accusée à tort montre son contenu : l'erreur apprend quelque chose. */
export const isOpen = (c: CaseDef, s: Inquiry, id: string): boolean => s.seen.includes(id) || s.cleared.includes(id) || (s.phase !== 'enquete' && id === c.culprit);

export function examine(c: CaseDef, s: Inquiry, id: string): Inquiry {
  if (s.phase !== 'enquete' || isOpen(c, s, id) || lensesLeft(c, s) <= 0) return s;
  return { ...s, seen: [...s.seen, id] };
}

export function accuse(c: CaseDef, s: Inquiry, id: string): Inquiry {
  if (s.phase !== 'enquete' || s.cleared.includes(id)) return s;
  return id === c.culprit ? { ...s, phase: 'correctif' } : { ...s, cleared: [...s.cleared, id] };
}

/** Correctifs dans l'ordre affiché : mélangés, mais toujours pareil pour une affaire. */
export const shownFixes = (c: CaseDef): FixDef[] => seededShuffle(c.fixes, `correctifs:${c.id}`);

export function chooseFix(c: CaseDef, s: Inquiry, index: number): Inquiry {
  const fix = shownFixes(c)[index];
  if (s.phase !== 'correctif' || !fix || s.rejected.includes(index)) return s;
  return fix.correct ? { ...s, phase: 'classee', fix: index } : { ...s, rejected: [...s.rejected, index] };
}

/** Trois étoiles sans erreur et avec une loupe en réserve ; chaque écart en coûte une. */
export function starsOf(c: CaseDef, s: Inquiry): number {
  const slips = s.cleared.length + s.rejected.length + (lensesLeft(c, s) <= 0 ? 1 : 0);
  return Math.max(1, 3 - slips);
}

/** Heure de départ de chaque étape, en secondes. Celles de `together` partent en même temps. */
function schedule(spans: SpanDef[], together: string[]): { starts: number[]; end: number } {
  let at = 0;
  let groupEnd = 0;
  const starts = spans.map((x, i) => {
    const start = at;
    if (!together.includes(x.id)) at += x.seconds;
    else {
      groupEnd = Math.max(groupEnd, start + x.seconds);
      const next = spans[i + 1];
      if (!next || !together.includes(next.id)) at = groupEnd;
    }
    return start;
  });
  return { starts, end: at };
}

export const totalSeconds = (spans: SpanDef[], together: string[] = []): number => schedule(spans, together).end;

/** Position de chaque étape sur la frise, toujours à l'échelle de la durée d'origine. */
export function timeline(spans: SpanDef[], together: string[] = []): { left: number; width: number }[] {
  const scale = totalSeconds(spans);
  const { starts } = schedule(spans, together);
  return spans.map((x, i) => ({ left: (starts[i] ?? 0) / scale, width: x.seconds / scale }));
}
