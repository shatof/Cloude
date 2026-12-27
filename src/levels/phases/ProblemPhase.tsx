import { useEffect, useRef, useState } from 'react';
import { useKeys } from '../../arcade/kit';
import type { BobMood, LevelDefinition, ProblemGuess, ProblemStep } from '../../content/types';
import { useGame } from '../../game/GameContext';
import { BobSprite } from '../../sprites/BobSprite';
import { Typewriter } from '../../ui/components';
import { focusInPlace, focusOnArrival, reveal } from '../../ui/focus';
import { Icon } from '../../ui/Icon';
import { RichText, T } from '../../ui/typography';
import { goToPhase, piecesBefore } from '../LevelPlayer';

function moodAt(steps: ProblemStep[], shown: number): BobMood {
  let mood: BobMood = 'neutral';
  for (const step of steps.slice(0, shown)) {
    if (step.kind === 'say' && step.speaker === 'bob') mood = step.mood ?? 'neutral';
    if (step.kind === 'fail') mood = 'surprised';
  }
  return mood;
}

function Step({ step, latest }: { step: ProblemStep; latest: boolean }) {
  if (step.kind === 'fail') {
    return (
      <li className="chat__fail" role="alert">
        <span className="chat__stamp">{step.label}</span>
        <span>
          <T>{step.detail}</T>
        </span>
      </li>
    );
  }
  if (step.kind === 'gap') {
    return (
      <li className="chat__gap">
        <T>{step.text}</T>
      </li>
    );
  }
  if (step.speaker === 'narrator') {
    return (
      <li className="chat__narrator">
        <T>{step.text}</T>
      </li>
    );
  }
  const name = step.speaker === 'bob' ? 'Bob' : step.who ?? 'Utilisatrice';
  return (
    <li className={`chat__bubble chat__bubble--${step.speaker}`}>
      <span className="chat__name">{name}</span>
      {latest ? <Typewriter text={step.text} /> : <p><T>{step.text}</T></p>}
    </li>
  );
}

interface GuessProps {
  guess: ProblemGuess;
  picked: string | null;
  onPick: (id: string) => void;
  /** Amène la question à l'écran quand elle apparaît à la fin de la scène. */
  reveal: boolean;
}

/** Deviner avant d'apprendre : la leçon se retient mieux, même quand on se trompe. */
function Guess({ guess, picked, onPick, reveal }: GuessProps) {
  const ref = useRef<HTMLElement>(null);
  const promptRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (!reveal) return;
    ref.current?.scrollIntoView?.({ block: 'nearest' });
    // L'énoncé, pas la première réponse : une touche Entrée de trop ne doit pas répondre.
    promptRef.current?.focus({ preventScroll: true });
  }, [reveal]);

  const chosen = guess.options.find((o) => o.id === picked);
  const right = guess.options.find((o) => o.correct);
  useKeys((key) => {
    const option = guess.options[Number.parseInt(key, 10) - 1];
    if (!option) return false;
    onPick(option.id);
    return true;
  }, !chosen);

  return (
    <section className="guess" aria-labelledby="guess-title" ref={ref}>
      <h2 id="guess-title">Ton pronostic</h2>
      <p className="guess__prompt" ref={promptRef} tabIndex={-1}>
        <T>{guess.prompt}</T>
      </p>
      <div className="guess__options" role="group" aria-label="Hypothèses">
        {guess.options.map((option, i) => {
          const state = !chosen ? '' : option.correct ? 'battle__choice--good' : option.id === picked ? 'battle__choice--bad' : 'battle__choice--dim';
          return (
            <button key={option.id} type="button" className={`battle__choice ${state}`} disabled={Boolean(chosen)} onClick={() => onPick(option.id)}>
              <span className="battle__letter">{chosen && option.correct ? <Icon name="check" size={12} title="Bonne hypothèse" /> : i + 1}</span>
              <span>
                <T>{option.text}</T>
              </span>
            </button>
          );
        })}
      </div>
      {chosen ? (
        <div className="guess__answer" role="status">
          <p>
            <b className={chosen.correct ? 'good-text' : 'bad-text'}>{chosen.correct ? 'Bien vu !' : 'Pas tout à fait.'}</b> <T>{chosen.feedback}</T>
          </p>
          {!chosen.correct && right ? (
            <p>
              <b>La bonne piste :</b> <T>{right.text}</T> <T>{right.feedback}</T>
            </p>
          ) : null}
        </div>
      ) : (
        <p className="muted">Rien à gagner ni à perdre : devine avant de lire la leçon.</p>
      )}
    </section>
  );
}

export function ProblemPhase({ level }: { level: LevelDefinition }) {
  const { save, dispatch, sfx } = useGame();
  const problem = level.content!.problem;
  // Figé à l'arrivée : la fin de la scène valide l'étape, ce qui ne doit pas révéler le bilan.
  const [alreadyDone] = useState(() => (save.levels[level.id]?.reached ?? 0) > 0);
  const [shown, setShown] = useState(alreadyDone ? problem.steps.length : 1);
  const [picked, setPicked] = useState<string | null>(null);
  const done = shown >= problem.steps.length;
  const controlsRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (done) dispatch({ type: 'problem/done', levelId: level.id });
  }, [done, dispatch, level.id]);

  // « Suite » est juste sous la dernière réplique : l'amener à l'écran montre les deux.
  useEffect(() => reveal(controlsRef.current), [shown]);
  useEffect(() => focusInPlace(nextRef.current), []);

  const advance = () => {
    if (done) return;
    const next = problem.steps[shown];
    sfx(next?.kind === 'fail' ? 'bad' : 'click');
    setShown((s) => s + 1);
    focusInPlace(nextRef.current);
  };

  return (
    <div className="problem">
      <aside className="problem__mission frame frame--gold">
        <h2>
          Mission : <T>{problem.mission.title}</T>
        </h2>
        <p>
          <T>{problem.mission.brief}</T>
        </p>
        <div className="problem__bob">
          <BobSprite pieces={piecesBefore(level, save.pieces)} mood={done ? 'sad' : moodAt(problem.steps, shown)} scale={6} />
        </div>
      </aside>

      <section className="problem__scene frame" aria-label="Scène">
        <ol className="chat" aria-live="polite">
          {problem.steps.slice(0, shown).map((step, i) => (
            <Step key={i} step={step} latest={!alreadyDone && i === shown - 1} />
          ))}
        </ol>

        {done ? (
          <>
            <Guess
              guess={problem.guess}
              picked={picked}
              reveal={!alreadyDone}
              onPick={(id) => {
                setPicked(id);
                sfx(problem.guess.options.find((o) => o.id === id)?.correct ? 'good' : 'click');
              }}
            />
            {picked || alreadyDone ? (
              <div className="problem__summary">
                <RichText text={problem.summary} />
                <p className="problem__question">
                  <T>{problem.question}</T>
                </p>
                <button type="button" className="btn" onClick={() => goToPhase(level.id, 'concept')} ref={picked !== null ? focusOnArrival : undefined}>
                  <Icon name="book" size={12} /> Découvrir le concept
                </button>
              </div>
            ) : (
              <button type="button" className="btn btn--ghost btn--small problem__skip" onClick={() => goToPhase(level.id, 'concept')}>
                Découvrir le concept sans deviner
              </button>
            )}
          </>
        ) : (
          <div className="problem__controls" ref={controlsRef} data-reveal>
            <button ref={nextRef} type="button" className="btn btn--secondary" onClick={advance}>
              Suite <Icon name="arrow-right" size={12} />
            </button>
            <button type="button" className="btn btn--ghost btn--small" onClick={() => setShown(problem.steps.length)}>
              Tout afficher
            </button>
            <span className="muted problem__count">
              {shown} / {problem.steps.length}
            </span>
          </div>
        )}
      </section>
    </div>
  );
}
