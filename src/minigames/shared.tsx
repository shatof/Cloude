import { useEffect, useRef, type ReactNode } from 'react';
import { focusOnStep, focusZone, reveal } from '../ui/focus';
import { Icon } from '../ui/Icon';

export interface MiniGameProps {
  /** À appeler une seule fois, avec un score entre 0 et 1. */
  onFinish: (score: number) => void;
}

/**
 * Une manche. Le bouton qui vient de la lancer a disparu : la manche prend le focus,
 * pour que la touche Tab mène à son premier choix et non à la fin de la page.
 */
export function RoundZone({ round, title, children }: { round: number; title: string; children: ReactNode }) {
  return (
    <section key={round} className="mg__stage" aria-label={`Manche ${round + 1} : ${title}`} tabIndex={-1} ref={focusZone}>
      {children}
    </section>
  );
}

/**
 * Une étape dans une manche : question, phrase, appel… L'étape 0 s'ouvre avec la manche ;
 * les suivantes prennent le focus et viennent à l'écran.
 */
export function StepZone({ step, label, children }: { step: number; label: string; children: ReactNode }) {
  return (
    <div key={step} className="mg-step" role="group" aria-label={label} tabIndex={-1} ref={step > 0 ? focusOnStep : undefined}>
      {children}
    </div>
  );
}

/** « Valider » : dès que tout est rempli, le bouton vient à l'écran, sans prendre le focus. */
export function ValidateButton({ ready, onClick, children = 'Valider' }: { ready: boolean; onClick: () => void; children?: ReactNode }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (ready) reveal(ref.current);
  }, [ready]);
  return (
    <button ref={ref} type="button" className="btn" disabled={!ready} onClick={onClick}>
      <Icon name="check" size={12} /> {children}
    </button>
  );
}

/** En-tête commun : titre + manches (avec le score des manches terminées). */
export function RoundHeader({
  title,
  rounds,
  current,
  scores,
}: {
  title: string;
  rounds: string[];
  current: number;
  scores: number[];
}) {
  return (
    <header className="mg__head">
      <h2>{title}</h2>
      <ol className="mg__rounds" aria-label="Manches">
        {rounds.map((r, i) => {
          const state = i < current ? 'done' : i === current ? 'current' : 'todo';
          return (
            <li key={r} className={`mg__round mg__round--${state}`} aria-current={i === current ? 'step' : undefined}>
              <span className="mg__round-num">{i < current ? <Icon name="check" size={10} /> : i + 1}</span>
              <span>
                {r}
                {i < current && scores[i] !== undefined ? <small> · {Math.round((scores[i] as number) * 100)} %</small> : null}
              </span>
            </li>
          );
        })}
      </ol>
    </header>
  );
}
