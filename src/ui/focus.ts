import { useEffect, useRef, type RefObject } from 'react';

/**
 * Donner le focus sans secouer la page.
 *
 * Avec `autoFocus`, le navigateur recentre l'écran sur l'élément s'il dépasse : en pleine
 * partie, la question disparaît au moment où on lit la réponse. Ces fonctions se passent
 * en `ref`, à la place d'`autoFocus` : l'élément prend le focus en apparaissant.
 */

/** Ce qu'on veut voir en entier quand un bouton apparaît à l'intérieur. */
const PANEL = '[data-reveal], .mg-feedback, .feedback-line';

/** Montre un élément en déplaçant la page le moins possible. */
export function reveal(el: Element | null): void {
  el?.scrollIntoView?.({ block: 'nearest' });
}

/** Cale le début d'un résultat sous la barre du haut : il se lit depuis son premier chiffre. */
export function revealStart(el: Element | null): void {
  el?.scrollIntoView?.({ block: 'start' });
}

/**
 * Panneau qui décrit le choix en cours : il vient à l'écran quand le choix change,
 * sinon un clic peut ne rien montrer. Rien ne bouge à l'ouverture de l'écran.
 */
export function useRevealOnChange<E extends HTMLElement>(choice: string): RefObject<E | null> {
  const panel = useRef<E>(null);
  const last = useRef(choice);
  useEffect(() => {
    if (last.current === choice) return;
    last.current = choice;
    reveal(panel.current);
  }, [choice]);
  return panel;
}

/** Prend le focus, et amène à l'écran le panneau qui contient l'élément. */
export function focusOnArrival(el: HTMLElement | null): void {
  if (!el) return;
  el.focus({ preventScroll: true });
  reveal(el.closest(PANEL) ?? el);
}

/** Prend le focus sans bouger la page : utile quand le texte au-dessus se lit d'abord. */
export function focusInPlace(el: HTMLElement | null): void {
  el?.focus({ preventScroll: true });
}

/** Nouvelle étape à la place de l'ancienne : elle prend le focus et montre son début. */
export function focusOnStep(el: HTMLElement | null): void {
  if (!el) return;
  el.focus({ preventScroll: true });
  reveal(el);
  // Plus haute que l'écran, elle peut rester calée sur sa fin : on remonte à son début.
  if (el.getBoundingClientRect().top < 0) revealStart(el);
}

/** Zone qui prend le focus en s'ouvrant, sauf si un de ses éléments l'a déjà pris. */
export function focusZone(el: HTMLElement | null): void {
  if (el && !el.contains(document.activeElement)) focusInPlace(el);
}
