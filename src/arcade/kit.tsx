import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useGame } from '../game/GameContext';
import { focusOnArrival } from '../ui/focus';
import { Icon } from '../ui/Icon';

/** Outils communs aux jeux d'arcade : boucle de temps, clavier, pause, jauges. */

/* ------------------------------------------------------------------ */
/* Temps et clavier                                                    */
/* ------------------------------------------------------------------ */

/** Une image en retard ne fait jamais sauter plus de 100 ms de jeu. */
const MAX_DT = 0.1;

/** Appelle `onTick` à chaque image, avec le temps écoulé en secondes. */
export function useGameLoop(onTick: (dt: number) => void, running: boolean): void {
  const tick = useRef(onTick);
  tick.current = onTick;
  useEffect(() => {
    if (!running) return;
    let frame = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(MAX_DT, Math.max(0, (now - last) / 1000));
      last = now;
      tick.current(dt);
      frame = window.requestAnimationFrame(loop);
    };
    frame = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(frame);
  }, [running]);
}

/** Met en pause quand l'onglet est masqué ou que la fenêtre perd le focus. */
export function useAutoPause(running: boolean, pause: () => void): void {
  const ref = useRef(pause);
  ref.current = pause;
  useEffect(() => {
    if (!running) return;
    const onHide = () => {
      if (document.hidden) ref.current();
    };
    const onBlur = () => ref.current();
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('blur', onBlur);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('blur', onBlur);
    };
  }, [running]);
}

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

/**
 * Raccourcis clavier du jeu. Le gestionnaire renvoie `true` s'il a utilisé la touche.
 * Rien n'est capté pendant une saisie, ni avec Ctrl, Alt ou Cmd. Entrée et Espace
 * restent aux boutons qui ont le focus, sauf si `ownSpace` est demandé.
 * Une touche maintenue ne compte qu'une fois, sauf les flèches (`repeat` vaut alors vrai).
 */
export function useKeys(handler: (key: string, repeat: boolean) => boolean | void, enabled = true, ownSpace = false): void {
  const ref = useRef(handler);
  ref.current = handler;
  const held = useRef('');
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || isTyping(e.target)) return;
      const onControl = e.target instanceof HTMLElement && e.target.closest('button, a, summary') !== null;
      if (onControl && (e.key === 'Enter' || (e.key === ' ' && !ownSpace))) return;
      if (e.repeat && !e.key.startsWith('Arrow')) {
        // Déjà traitée au premier appui : on évite seulement que la page défile.
        if (held.current === e.key) e.preventDefault();
        return;
      }
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const used = ref.current(key, e.repeat);
      held.current = used ? e.key : '';
      if (used) e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled, ownSpace]);
}

/** Montre la partie en entier : page en haut si tout tient, sinon partie calée sous la barre. */
export function fitStage(): void {
  const stage = document.querySelector('.game-stage');
  if (!stage) return;
  const bottom = stage.getBoundingClientRect().bottom + window.scrollY;
  if (bottom <= window.innerHeight) window.scrollTo({ top: 0 });
  else stage.scrollIntoView?.({ block: 'start' });
}

/** Recadre la partie au premier affichage, puis à chaque changement de `step` (nouvelle manche, bilan…). */
export function useFitStage(step: string | number | boolean): void {
  useEffect(() => fitStage(), [step]);
}

/**
 * Évite les choix involontaires. La fonction renvoyée répond « non » pendant un court instant
 * après un changement de `step` : un double-clic, ou une touche pressée pour l'écran d'avant,
 * ne valide rien sur celui qui vient d'apparaître.
 */
export function useSettled(step: string | number | boolean, delay = 300): () => boolean {
  const since = useRef({ step, at: performance.now() });
  if (since.current.step !== step) since.current = { step, at: performance.now() };
  return () => performance.now() - since.current.at >= delay;
}

/** Vrai quand la fenêtre fait au plus `maxWidth` pixels de large. */
export function useNarrow(maxWidth: number): boolean {
  const query = `(max-width: ${maxWidth}px)`;
  const [narrow, setNarrow] = useState(() => window.matchMedia?.(query).matches ?? false);
  useEffect(() => {
    const media = window.matchMedia?.(query);
    if (!media) return;
    const update = () => setNarrow(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [query]);
  return narrow;
}

/** Chiffre du clavier (1 → 0, 2 → 1…), ou -1. */
export function digitIndex(key: string): number {
  return /^[1-9]$/.test(key) ? Number(key) - 1 : -1;
}

/* ------------------------------------------------------------------ */
/* Affichage                                                           */
/* ------------------------------------------------------------------ */

export type Tone = 'gold' | 'lime' | 'cyan' | 'coral' | 'steel';

/** Titre d'une étape : il prend le focus en apparaissant, pour que le clavier et le lecteur d'écran suivent. */
export function StepTitle({ children }: { children: ReactNode }) {
  return (
    <h2 ref={focusOnArrival} tabIndex={-1}>
      {children}
    </h2>
  );
}

/** Bandeau de partie : statistiques à gauche, actions à droite. */
export function GameBar({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="game-bar">
      <div className="game-bar__stats">{children}</div>
      {actions ? <div className="game-bar__actions">{actions}</div> : null}
    </div>
  );
}

export function Stat({ label, value, tone = 'steel', icon }: { label: string; value: ReactNode; tone?: Tone; icon?: string }) {
  return (
    <div className={`stat stat--${tone}`}>
      {icon ? <Icon name={icon} size={24} /> : null}
      <span className="stat__label">{label}</span>
      <span className="stat__value">{value}</span>
    </div>
  );
}

/** Jauge segmentée, avec sa valeur écrite (jamais la couleur seule). */
export function Meter({
  label,
  value,
  max,
  tone = 'lime',
  text,
  marks,
  icon,
}: {
  label: string;
  value: number;
  max: number;
  tone?: Tone;
  text?: string;
  /** Repères verticaux, en proportion (0 à 1). */
  marks?: number[];
  icon?: string;
}) {
  const ratio = Math.min(1, Math.max(0, max > 0 ? value / max : 0));
  return (
    <div className={`meter meter--${tone}`}>
      <span className="meter__head">
        {icon ? <Icon name={icon} size={12} /> : null}
        <span>{label}</span>
        <b>{text ?? `${Math.round(value)} / ${max}`}</b>
      </span>
      <span
        className="meter__track"
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={Math.round(value)}
        aria-valuetext={text}
      >
        <span className="meter__fill" style={{ width: `${ratio * 100}%` }} />
        {marks?.map((m) => <span key={m} className="meter__mark" style={{ left: `${m * 100}%` }} />)}
      </span>
    </div>
  );
}

/** Voile de pause : le jeu reste visible derrière, rien ne bouge. */
export function PauseVeil({ onResume, title = 'Pause', children }: { onResume: () => void; title?: string; children?: ReactNode }) {
  return (
    <div className="pause-veil" role="dialog" aria-label={title}>
      <div className="pause-veil__box frame">
        <h2>{title}</h2>
        {children}
        <button type="button" className="btn" onClick={onResume} ref={focusOnArrival}>
          <Icon name="play" size={12} /> Reprendre
        </button>
      </div>
    </div>
  );
}

export function PauseButton({ paused, onToggle }: { paused: boolean; onToggle: () => void }) {
  return (
    <button type="button" className="btn btn--small btn--secondary" onClick={onToggle} aria-pressed={paused}>
      <Icon name={paused ? 'play' : 'pause'} size={12} /> {paused ? 'Reprendre' : 'Pause'}
    </button>
  );
}

/** Joue un bruitage quand la valeur change (hors premier affichage). */
export function useSfxOn(value: number, up: Parameters<ReturnType<typeof useGame>['sfx']>[0], down?: Parameters<ReturnType<typeof useGame>['sfx']>[0]): void {
  const { sfx } = useGame();
  const before = useRef(value);
  useEffect(() => {
    if (value > before.current) sfx(up);
    else if (value < before.current && down) sfx(down);
    before.current = value;
  }, [value, up, down, sfx]);
}
