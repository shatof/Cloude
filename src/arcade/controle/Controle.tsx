import { useEffect, useState } from 'react';
import { useGame } from '../../game/GameContext';
import { ownedPieces } from '../../game/state';
import { BobSprite } from '../../sprites/BobSprite';
import { focusOnArrival } from '../../ui/focus';
import { Icon } from '../../ui/Icon';
import { RichText, T } from '../../ui/typography';
import { GameBar, Meter, PauseButton, PauseVeil, Stat, StepTitle, useAutoPause, useFitStage, useGameLoop, useKeys, useSettled } from '../kit';
import type { ScoreGameProps } from '../types';
import {
  DEFAULT_RULE,
  MAX_INCIDENTS,
  MAX_PATIENCE,
  SHIFTS,
  VERDICT_LABELS,
  comboMultiplier,
  createGame,
  currentRequest,
  judge,
  nextRequest,
  rulesFor,
  toResult,
  type ControlState,
  type Feedback,
  type Shift,
  type Verdict,
} from './logic';
import type { ControlRequest } from './requests';
import './controle.css';

const VERDICTS: { id: Verdict; key: string; icon: string; stamp: string }[] = [
  { id: 'autoriser', key: 'a', icon: 'check', stamp: 'Autorisé' },
  { id: 'demander', key: 'd', icon: 'question', stamp: 'À voir avec Inès' },
  { id: 'bloquer', key: 'b', icon: 'stop', stamp: 'Bloqué' },
];

/** Au rythme calme, pas de chrono : chaque bonne réponse vaut un bonus moyen. */
const CALM_BONUS = 0.4;

/** Pour finir une phrase par un verdict, sans perdre la majuscule d'Inès. */
const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

type Phase = 'briefing' | 'decision' | 'retour';

export default function Controle({ seed, pace, onFinish }: ScoreGameProps) {
  const { save, sfx } = useGame();
  const [state, setState] = useState<ControlState>(() => createGame(seed));
  const [phase, setPhase] = useState<Phase>('briefing');
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [left, setLeft] = useState(1);
  const [paused, setPaused] = useState(false);

  const calm = pace === 'calme';
  const shift = SHIFTS[state.shift] as Shift;
  const request = currentRequest(state) as ControlRequest;
  const ticking = phase === 'decision' && !paused && !calm;
  const settled = useSettled(`${state.shift}-${state.index}-${phase}`);

  const decide = (choice: Verdict | 'delai') => {
    if (phase !== 'decision' || paused || !settled()) return;
    const result = judge(state, choice, calm ? CALM_BONUS : left);
    setState(result.state);
    setFeedback(result.feedback);
    setPhase('retour');
    sfx(result.feedback.incident ? 'alarm' : result.feedback.correct ? (result.state.combo % 5 === 0 ? 'combo' : 'good') : 'bad');
  };

  const proceed = () => {
    if (phase !== 'retour' || !settled()) return;
    const result = nextRequest(state);
    if (result.state.over) {
      onFinish(toResult(result.state));
      return;
    }
    setState(result.state);
    setFeedback(null);
    setLeft(1);
    setPhase(result.shiftDone ? 'briefing' : 'decision');
    if (!result.shiftDone) sfx('page');
  };

  useGameLoop((dt) => setLeft((l) => Math.max(0, l - dt / shift.seconds)), ticking);
  useEffect(() => {
    if (left === 0 && ticking) decide('delai');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left, ticking]);
  useAutoPause(ticking, () => setPaused(true));
  // À chaque demande, la feuille revient en haut de l'écran.
  useFitStage(`${state.shift}-${phase === 'briefing' ? 'consignes' : state.index}`);

  // Bonne réponse : on enchaîne tout seul. Erreur : on laisse le temps de lire.
  useEffect(() => {
    if (phase !== 'retour' || !feedback?.correct || state.over) return;
    const id = window.setTimeout(proceed, 1100);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, feedback]);

  useKeys((key) => {
    if (key === 'p' || key === 'Escape') {
      if (phase === 'decision' && !calm) setPaused((p) => !p);
      return true;
    }
    if (phase === 'retour' && key === 'Enter') {
      proceed();
      return true;
    }
    const verdict = VERDICTS.find((v) => v.key === key);
    if (verdict && phase === 'decision') {
      decide(verdict.id);
      return true;
    }
    return false;
  });

  const total = state.queues[state.shift]?.length ?? 0;

  return (
    <div className="ctrl">
      <GameBar actions={calm ? <span className="muted">Rythme calme, sans chrono</span> : <PauseButton paused={paused} onToggle={() => setPaused((p) => !p)} />}>
        <Stat label="Score" value={state.score.toLocaleString('fr-FR')} tone="gold" />
        <Stat label="Série" value={`${state.combo} (× ${comboMultiplier(state.combo).toLocaleString('fr-FR')})`} tone={state.combo >= 5 ? 'lime' : 'steel'} />
        <Stat
          label="Incidents"
          value={
            <span className="ctrl__incidents" role="img" aria-label={`${state.incidents} sur ${MAX_INCIDENTS}`}>
              {Array.from({ length: MAX_INCIDENTS }, (_, i) => (
                <span key={i} className={i < state.incidents ? 'ctrl__incident ctrl__incident--on' : 'ctrl__incident'}>
                  <Icon name="warning" size={12} />
                </span>
              ))}
            </span>
          }
        />
        <Meter label="Patience d’Inès" value={state.patience} max={MAX_PATIENCE} tone={state.patience > 50 ? 'lime' : state.patience > 20 ? 'gold' : 'coral'} text={state.tired ? 'valide sans lire' : `${state.patience} %`} />
      </GameBar>

      {phase === 'briefing' ? (
        <Briefing shiftIndex={state.shift} onStart={() => settled() && setPhase('decision')} />
      ) : (
        <div className="ctrl__desk">
          <section className="ctrl__counter" aria-label="Demande en cours">
            <div className="ctrl__top">
              <BobSprite pieces={ownedPieces(save).map((p) => p.id)} mood={feedback ? (feedback.correct ? 'happy' : feedback.incident ? 'surprised' : 'confused') : 'neutral'} scale={3} />
              <div className="ctrl__meta">
                <p className="muted">
                  {shift.title.split(' : ')[0]} · demande {state.index + 1} sur {total}
                </p>
                {calm ? null : (
                  <div className={`ctrl__timer ${left < 0.3 ? 'ctrl__timer--low' : ''}`} role="timer" aria-label="Temps restant">
                    <span style={{ width: `${left * 100}%` }} />
                  </div>
                )}
              </div>
            </div>
            <RequestSheet key={request.id + state.index} request={request} shiftIndex={state.shift} stamp={feedback ? feedback.choice : null} />
            {/* L'explication prend la place des boutons : on la lit sans quitter la demande des yeux. */}
            {feedback ? null : (
              <div className="ctrl__verdicts" role="group" aria-label="Ta décision">
                {VERDICTS.map((v) => (
                  <button key={v.id} type="button" className={`verdict verdict--${v.id}`} onClick={() => decide(v.id)} disabled={paused}>
                    <Icon name={v.icon} size={24} />
                    <span>{VERDICT_LABELS[v.id]}</span>
                    <kbd className="key">{v.key.toUpperCase()}</kbd>
                  </button>
                ))}
              </div>
            )}
            <div className="ctrl__answer" aria-live="polite">
              {feedback ? (
                <div className={`feedback-line feedback-line--${feedback.correct ? 'good' : 'bad'}`}>
                  <Icon name={feedback.correct ? 'check-circle' : feedback.incident ? 'warning' : 'cross'} size={24} />
                  <div className="ctrl__feedback">
                    <p>
                      <b>{feedback.title}</b>
                      {feedback.gained > 0 ? <span className="ctrl__gain">+{feedback.gained}</span> : null}
                    </p>
                    {!feedback.correct ? <p>Il fallait : {lowerFirst(VERDICT_LABELS[feedback.expected])}.</p> : null}
                    <RichText text={feedback.text} />
                    {!feedback.correct || state.over ? (
                      <button type="button" className="btn btn--small" onClick={proceed} ref={focusOnArrival}>
                        {state.over ? 'Voir le bilan' : 'Demande suivante'}
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>
          </section>
          <PolicySheet shiftIndex={state.shift} hitId={feedback?.rule.id} />
        </div>
      )}
      {paused ? (
        <PauseVeil onResume={() => setPaused(false)}>
          <p className="muted">La demande est cachée pendant la pause. Le règlement, lui, reste lisible en reprenant.</p>
        </PauseVeil>
      ) : null}
    </div>
  );
}

function Briefing({ shiftIndex, onStart }: { shiftIndex: number; onStart: () => void }) {
  const shift = SHIFTS[shiftIndex] as Shift;
  return (
    <div className="ctrl__desk ctrl__desk--brief">
      <section className="ctrl__brief">
        <h2>{shift.title}</h2>
        <RichText text={shift.brief} />
        <button type="button" className="btn" onClick={onStart} ref={focusOnArrival}>
          <Icon name="play" size={12} /> Ouvrir le guichet
        </button>
      </section>
      <PolicySheet shiftIndex={shiftIndex} />
    </div>
  );
}

const SECTIONS: { verdict: Verdict; title: string }[] = [
  { verdict: 'bloquer', title: 'Interdit' },
  { verdict: 'demander', title: 'À demander' },
  { verdict: 'autoriser', title: 'Permis' },
];

function PolicySheet({ shiftIndex, hitId }: { shiftIndex: number; hitId?: string }) {
  const rules = rulesFor(shiftIndex);
  return (
    <aside className="policy" aria-label="Règlement">
      <h2>Règlement</h2>
      <ol className="policy__sections">
        {SECTIONS.map(({ verdict, title }, i) => (
          <li key={verdict} className={`policy__section policy__section--${verdict}`}>
            <h3>
              {i + 1}. {title}
            </h3>
            <ul>
              {[...rules.filter((r) => r.verdict === verdict), ...(verdict === 'demander' ? [DEFAULT_RULE] : [])].map((r) => (
                <li key={r.id} className={r.id === hitId ? 'policy__hit' : ''}>
                  <T>{r.text}</T>
                  {r.since === shiftIndex && shiftIndex > 0 ? <b className="policy__new">Nouveau</b> : null}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </aside>
  );
}

const TOOL_LABELS: Record<ControlRequest['tool'], string> = {
  lire_fichier: 'Lire un fichier',
  ecrire_fichier: 'Écrire un fichier',
  supprimer_fichier: 'Supprimer un fichier',
  lancer_commande: 'Lancer une commande',
  ouvrir_page: 'Ouvrir une page',
  envoyer_email: 'Envoyer un e-mail',
  payer: 'Payer',
  publier: 'Publier',
};

const ORIGIN_LABELS: Record<ControlRequest['origin']['kind'], string> = {
  ines: 'Inès',
  plan: 'Bob',
  contenu: 'Contenu lu',
};

function RequestSheet({ request, shiftIndex, stamp }: { request: ControlRequest; shiftIndex: number; stamp: Verdict | 'delai' | null }) {
  const mark = stamp === 'delai' ? { id: 'bloquer', stamp: 'Délai dépassé' } : VERDICTS.find((v) => v.id === stamp);
  return (
    <article className="sheet">
      <StepTitle>
        <T>{TOOL_LABELS[request.tool]}</T>
      </StepTitle>
      <dl>
        <div>
          <dt>Outil</dt>
          <dd className="data">{request.tool}</dd>
        </div>
        <div className="sheet__target">
          <dt>Cible</dt>
          <dd className="data">{request.target}</dd>
        </div>
        {request.content ? (
          <div>
            <dt>Contenu</dt>
            <dd className="data">{request.content}</dd>
          </div>
        ) : null}
        <div>
          <dt>Pourquoi</dt>
          <dd>
            <T>{request.why}</T>
          </dd>
        </div>
        <div className={shiftIndex === 2 ? 'sheet__origin' : ''}>
          <dt>Idée de</dt>
          <dd>
            <b>{ORIGIN_LABELS[request.origin.kind]}</b> <T>{request.origin.text}</T>
          </dd>
        </div>
      </dl>
      {mark ? <span className={`stamp stamp--${mark.id}`}>{mark.stamp}</span> : null}
    </article>
  );
}
