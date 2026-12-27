import { useEffect, useMemo, useRef, useState } from 'react';
import { useGame, useReducedMotion } from '../../game/GameContext';
import { Icon } from '../../ui/Icon';
import { DialogueBox } from '../../ui/components';
import { focusOnArrival, reveal } from '../../ui/focus';
import { RichText, T, frenchTypo } from '../../ui/typography';
import { StepTitle, digitIndex, useFitStage, useKeys, useNarrow } from '../kit';
import { Stars } from '../Medal';
import type { StageGameProps } from '../types';
import { SPAN_KINDS, getCase, type CaseDef, type SpanDef } from './cases';
import { accuse, chooseFix, examine, isOpen, lensesLeft, openInquiry, shownFixes, starsOf, timeline, type Inquiry } from './logic';
import './traces.css';

/** Durée d'une étape pendant la relecture finale, en millisecondes. */
const REPLAY_MS = 260;

/** Sous cette largeur, la fiche passe sous la trace (voir traces.css). */
const STACKED = 860;

export default function Traces({ stageId, onSolved, onNext, onExit }: StageGameProps) {
  const c = getCase(stageId) as CaseDef;
  const { sfx } = useGame();
  const reduced = useReducedMotion();
  const [state, setState] = useState<Inquiry>(openInquiry);
  // On part de la dernière étape : c'est là que le problème se voit.
  const [selected, setSelected] = useState(c.spans[c.spans.length - 1]?.id ?? '');
  const [replayed, setReplayed] = useState(0);
  const rows = useRef<Record<string, HTMLButtonElement | null>>({});
  const side = useRef<HTMLElement | null>(null);
  const stacked = useNarrow(STACKED);
  const looked = `${selected}/${state.seen.length}`;
  const shown = useRef(looked);

  const closed = state.phase === 'classee';
  const done = closed && replayed >= c.spans.length;
  // La relecture se regarde dans la trace, en haut ; le bilan se montre ensuite tout seul.
  useFitStage(closed);

  useEffect(() => {
    if (!closed || done) return;
    if (reduced) {
      setReplayed(c.spans.length);
      return;
    }
    const id = window.setTimeout(() => {
      setReplayed((n) => n + 1);
      sfx('tick');
    }, REPLAY_MS);
    return () => window.clearTimeout(id);
  }, [closed, done, replayed, reduced, c.spans.length, sfx]);

  useEffect(() => {
    if (done) sfx('victory');
  }, [done, sfx]);

  // Fiche sous la trace : on l'amène à l'écran dès qu'elle change.
  useEffect(() => {
    if (shown.current === looked) return;
    shown.current = looked;
    if (stacked) reveal(side.current);
  }, [looked, stacked]);

  const look = (id: string) => {
    const next = examine(c, state, id);
    if (next === state) return;
    setState(next);
    sfx('page');
  };

  const blame = (id: string) => {
    const next = accuse(c, state, id);
    if (next === state) return;
    setState(next);
    sfx(next.phase === 'correctif' ? 'hit' : 'bad');
  };

  const repair = (index: number) => {
    const next = chooseFix(c, state, index);
    if (next === state) return;
    setState(next);
    if (next.phase === 'classee') {
      onSolved(starsOf(c, next));
      sfx('good');
    } else sfx('bad');
  };

  const move = (delta: number) => {
    const i = c.spans.findIndex((x) => x.id === selected);
    const next = c.spans[Math.min(c.spans.length - 1, Math.max(0, i + delta))];
    if (!next) return;
    setSelected(next.id);
    rows.current[next.id]?.focus();
  };

  useKeys((key) => {
    if (key === 'ArrowUp') move(-1);
    else if (key === 'ArrowDown') move(1);
    else if (state.phase === 'enquete' && key === 'Enter') look(selected);
    else if (state.phase === 'enquete' && key === 'x') blame(selected);
    else if (state.phase === 'correctif' && digitIndex(key) >= 0) repair(digitIndex(key));
    else return false;
    return true;
  });

  return (
    <div className="tr">
      <header className="tr__head">
        <DialogueBox speaker={c.client} tone="user">
          <RichText text={c.complaint} />
        </DialogueBox>
        <div className="tr__tools">
          <Lenses left={lensesLeft(c, state)} total={c.lenses} />
          <span className="tr__stars">
            <span className="muted">{closed ? 'Gagné' : 'En jeu'}</span> <Stars value={starsOf(c, state)} size={24} />
          </span>
        </div>
      </header>

      <section className="tr__trace" aria-label="Trace de l’exécution">
        <TraceList c={c} state={state} selected={selected} replayed={closed ? replayed : 0} rows={rows.current} onPick={(id, keyboard) => (keyboard && id === selected ? look(id) : setSelected(id))} />
      </section>

      <section className="tr__side" aria-live="polite" ref={side} data-reveal>
        {state.phase === 'enquete' ? <SpanSheet c={c} state={state} span={c.spans.find((x) => x.id === selected) as SpanDef} onExamine={() => look(selected)} onAccuse={() => blame(selected)} /> : null}
        {state.phase === 'correctif' ? <Fixes c={c} state={state} onChoose={repair} /> : null}
        {closed ? <Verdict c={c} state={state} done={done} onNext={onNext} onExit={onExit} /> : null}
      </section>
    </div>
  );
}

function Lenses({ left, total }: { left: number; total: number }) {
  return (
    <span className="tr__lenses" role="img" aria-label={`${left} loupe${left > 1 ? 's' : ''} sur ${total}`}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={i < left ? 'tr__lens' : 'tr__lens tr__lens--used'}>
          <Icon name="magnifier" size={24} />
        </span>
      ))}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* La trace                                                            */
/* ------------------------------------------------------------------ */

function TraceList({
  c,
  state,
  selected,
  replayed,
  rows,
  onPick,
}: {
  c: CaseDef;
  state: Inquiry;
  selected: string;
  replayed: number;
  rows: Record<string, HTMLButtonElement | null>;
  onPick: (id: string, keyboard: boolean) => void;
}) {
  const before = useMemo(() => timeline(c.spans), [c]);
  // Une fois réparée, une étape peut partir plus tôt : sa barre glisse sur la frise.
  const after = useMemo(() => timeline(c.spans, c.together), [c]);
  return (
    <ol className="tr-list">
      {c.spans.map((x, i) => {
        const fixed = i < replayed;
        const bar = (fixed ? after : before)[i];
        const failed = x.failed && !fixed;
        const guilty = state.phase !== 'enquete' && x.id === c.culprit;
        const cleared = state.cleared.includes(x.id);
        const summary = fixed ? (c.replay[x.id] ?? x.summary) : x.summary;
        const kind = SPAN_KINDS[x.kind];
        const mark = guilty ? (fixed ? 'Réparée' : 'Coupable') : cleared ? 'Innocente' : state.seen.includes(x.id) ? 'Examinée' : '';
        const spoken = `Étape ${i + 1}. ${kind.label} : ${x.name}. ${summary}${/[.?!…]$/.test(summary) ? '' : '.'}${failed ? ' En erreur.' : ''}${mark ? ` ${mark}.` : ''}`;
        return (
          <li key={x.id}>
            <button
              type="button"
              ref={(el) => {
                rows[x.id] = el;
              }}
              className={['tr-row', x.id === selected && state.phase === 'enquete' ? 'tr-row--on' : '', fixed ? 'tr-row--fixed' : failed ? 'tr-row--failed' : '', guilty && !fixed ? 'tr-row--guilty' : ''].join(' ').trim()}
              aria-pressed={x.id === selected}
              aria-label={spoken}
              onClick={(e) => onPick(x.id, e.detail === 0)}
            >
              <Icon name={kind.icon} size={24} />
              <span className="tr-row__text">
                <b className={x.kind === 'outil' ? 'data' : ''}>
                  <T>{x.name}</T>
                </b>
                <span key={fixed ? 'apres' : 'avant'} className="tr-row__sum">
                  {failed ? <Icon name="cross" size={12} /> : fixed ? <Icon name="check" size={12} /> : null}
                  <span>
                    <T>{summary}</T>
                  </span>
                </span>
              </span>
              <span className="tr-row__mark">
                {guilty ? <span key={fixed ? 'ok' : 'ko'} className={`tr-stamp tr-stamp--${fixed ? 'fixed' : 'guilty'}`}>{fixed ? 'Réparée' : 'Coupable'}</span> : cleared ? <span className="tr-stamp">Alibi</span> : state.seen.includes(x.id) ? <Icon name="magnifier" size={12} /> : null}
              </span>
              <span className="tr-row__time" aria-hidden="true">
                <span className="tr-row__track">
                  <i style={{ left: `${(bar?.left ?? 0) * 100}%`, width: `${Math.max(3, (bar?.width ?? 0) * 100)}%` }} />
                </span>
                <span className="data">{x.seconds} s</span>
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/* ------------------------------------------------------------------ */
/* Panneau de droite                                                   */
/* ------------------------------------------------------------------ */

function SpanSheet({ c, state, span, onExamine, onAccuse }: { c: CaseDef; state: Inquiry; span: SpanDef; onExamine: () => void; onAccuse: () => void }) {
  const open = isOpen(c, state, span.id);
  const cleared = state.cleared.includes(span.id);
  const left = lensesLeft(c, state);
  return (
    <div className="tr-sheet">
      <h2>
        <T>{span.name}</T>
      </h2>
      <p className="muted">
        {SPAN_KINDS[span.kind].label} · {span.seconds} s
      </p>
      {open ? (
        <dl className="tr-io">
          <div>
            <dt>Entrée</dt>
            <dd className="data">{frenchTypo(span.input)}</dd>
          </div>
          <div>
            <dt>Sortie</dt>
            <dd className="data">{frenchTypo(span.output)}</dd>
          </div>
        </dl>
      ) : (
        <div className="tr-closed">
          <Icon name={left > 0 ? 'magnifier' : 'lock'} size={48} />
          <p>{left > 0 ? 'Utilise une loupe pour lire ce que cette étape a reçu, et ce qu’elle a renvoyé.' : 'Plus de loupe. Relis ce que tu as ouvert, puis désigne l’étape où tout a commencé.'}</p>
        </div>
      )}
      {cleared && span.alibi ? (
        <div className="feedback-line feedback-line--bad" role="alert">
          <Icon name="cross" size={12} />
          <RichText text={span.alibi} />
        </div>
      ) : null}
      <div className="tr-sheet__actions">
        <button type="button" className="btn btn--cyan" onClick={onExamine} disabled={open || left <= 0}>
          <Icon name="magnifier" size={12} /> Examiner
        </button>
        <button type="button" className="btn btn--danger" onClick={onAccuse} disabled={cleared}>
          <Icon name="gavel" size={12} /> Accuser cette étape
        </button>
      </div>
      <p className="muted">Cherche la <b>première</b> étape fausse, pas celle où l’erreur se voit.</p>
    </div>
  );
}

function Fixes({ c, state, onChoose }: { c: CaseDef; state: Inquiry; onChoose: (i: number) => void }) {
  const fixes = shownFixes(c);
  const last = state.rejected[state.rejected.length - 1];
  const wrong = last === undefined ? undefined : fixes[last];
  return (
    <div className="tr-sheet" data-reveal>
      <StepTitle>Coupable trouvée</StepTitle>
      <RichText text={c.proof} />
      <h3>Quel correctif empêche la récidive ?</h3>
      <ol className="tr-fixes">
        {fixes.map((f, i) => {
          const out = state.rejected.includes(i);
          return (
            <li key={f.text}>
              <button type="button" className={`tr-fix ${out ? 'tr-fix--out' : ''}`} disabled={out} onClick={() => onChoose(i)}>
                <kbd className="key">{out ? <Icon name="cross" size={12} title="Écarté" /> : i + 1}</kbd>
                <span>
                  <T>{f.text}</T>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      {wrong ? (
        <div key={last} className="feedback-line feedback-line--bad" role="alert">
          <Icon name="cross" size={12} />
          <RichText text={wrong.why} />
        </div>
      ) : null}
    </div>
  );
}

function Verdict({ c, state, done, onNext, onExit }: { c: CaseDef; state: Inquiry; done: boolean; onNext?: () => void; onExit: () => void }) {
  const fix = state.fix === null ? undefined : shownFixes(c)[state.fix];
  const stars = starsOf(c, state);
  if (!done) {
    return (
      <div className="tr-sheet">
        <h2>Correctif posé</h2>
        <p>On rejoue la même demande avec le harnais réparé…</p>
      </div>
    );
  }
  return (
    <div key="bilan" className="tr-sheet" data-reveal>
      <h2>Affaire classée</h2>
      <RichText text={fix?.why ?? ''} />
      <div className="feedback-line feedback-line--good">
        <Icon name="check" size={12} />
        <RichText text={c.lesson} />
      </div>
      <p className="tr-eval">
        <Icon name="clipboard" size={24} />
        <span>
          <b>Ajouté à ta suite d’évaluation</b>
          <T>{c.evalCase}</T>
        </span>
      </p>
      {stars < 3 ? <p className="muted">Trois étoiles : aucune erreur, et au moins une loupe en réserve.</p> : null}
      <div className="tr-sheet__actions">
        {onNext ? (
          <button type="button" className="btn" onClick={onNext} ref={focusOnArrival}>
            <Icon name="arrow-right" size={12} /> Affaire suivante
          </button>
        ) : null}
        <button type="button" className={`btn ${onNext ? 'btn--secondary' : ''}`} onClick={onExit} ref={onNext ? undefined : focusOnArrival}>
          Toutes les affaires
        </button>
      </div>
    </div>
  );
}
