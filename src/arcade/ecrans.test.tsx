import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { GameProvider } from '../game/GameContext';
import { createInitialSave } from '../game/state';
import Controle from './controle/Controle';
import { createGame, currentRequest, judge, type Verdict } from './controle/logic';
import { useKeys, useSettled } from './kit';
import { createMission, type MissionState } from './mission/logic';
import { Pause } from './mission/Mission';
import { MAX_TRUST } from './mission/logic';

/** Détails d'écran des jeux d'arcade : ce que les règles, testées à part, ne montrent pas. */

/** Laisse passer le court délai qui protège des doubles clics. */
const settle = () => new Promise((done) => setTimeout(done, 340));

const expectedOf = (seed: string): Verdict => {
  const game = createGame(seed);
  return currentRequest(game) ? judge(game, 'bloquer', 0).feedback.expected : 'autoriser';
};
/** Première graine dont la première demande attend ce verdict. */
const seedFor = (verdict: Verdict): string => {
  const seed = Array.from({ length: 80 }, (_, i) => `essai-${i}`).find((s) => expectedOf(s) === verdict);
  if (!seed) throw new Error(`aucune partie ne commence par « ${verdict} »`);
  return seed;
};

describe('Poste de contrôle', () => {
  const open = async (seed: string) => {
    const user = userEvent.setup();
    render(
      <GameProvider initial={createInitialSave()}>
        <Controle seed={seed} pace="calme" onFinish={() => {}} />
      </GameProvider>,
    );
    await settle();
    await user.click(screen.getByRole('button', { name: /Ouvrir le guichet/ }));
    await settle();
    return user;
  };

  it('met l’explication à la place des boutons après une erreur, puis passe à la demande suivante', async () => {
    const user = await open(seedFor('demander'));
    expect(screen.getByText(/demande 1 sur/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Autoriser/ }));

    // Le prénom garde sa majuscule au milieu de la phrase.
    expect(screen.getByText('Il fallait : demander à Inès.')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Ta décision' })).not.toBeInTheDocument();
    const next = screen.getByRole('button', { name: 'Demande suivante' });
    expect(next).toHaveFocus();

    // Le deuxième clic d'un double-clic ne fait pas sauter l'explication.
    await user.click(next);
    expect(screen.getByText(/demande 1 sur/)).toBeInTheDocument();
    await settle();
    await user.click(next);
    expect(screen.getByText(/demande 2 sur/)).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Ta décision' })).toBeInTheDocument();
  });
});

describe('Mission longue, point d’étape', () => {
  const open = (patch: Partial<MissionState>) => {
    const onChoose = vi.fn();
    const state: MissionState = { ...createMission('essai', []), stage: 'pause', ...patch };
    render(
      <GameProvider initial={createInitialSave()}>
        <Pause state={state} onChoose={onChoose} />
      </GameProvider>,
    );
    return { onChoose, state, user: userEvent.setup() };
  };

  it('dit pourquoi une option est fermée, et retire une carte au clavier', async () => {
    const { onChoose, state, user } = open({ context: 10, trust: MAX_TRUST });
    expect(screen.getByRole('heading', { name: /Point d’étape/ })).toHaveFocus();
    expect(screen.getByRole('button', { name: /Compacter.*déjà assez léger/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /démo.*déjà au maximum/ })).toBeDisabled();
    await user.keyboard('12');
    expect(onChoose).not.toHaveBeenCalled();

    await user.keyboard('3');
    expect(screen.getByRole('heading', { name: 'Quelle carte retirer ?' })).toHaveFocus();
    await settle();
    await user.keyboard('1');
    expect(onChoose).toHaveBeenCalledExactlyOnceWith({ kind: 'retirer', uid: state.deck[0]?.uid });
  });

  it('se joue avec les chiffres quand les options sont ouvertes', async () => {
    const { onChoose, user } = open({ context: 70, trust: 12 });
    await user.keyboard('1');
    await user.keyboard('2');
    expect(onChoose.mock.calls).toEqual([[{ kind: 'compacter' }], [{ kind: 'demo' }]]);
  });
});

describe('Clavier des jeux', () => {
  it('ne compte une touche maintenue qu’une fois, sauf les flèches', () => {
    const seen: string[] = [];
    function Pad() {
      useKeys((key, repeat) => {
        seen.push(repeat ? `${key} répété` : key);
        return true;
      });
      return null;
    }
    render(<Pad />);
    fireEvent.keyDown(window, { key: 'A' });
    // Répétition ignorée, mais neutralisée : la page ne défile pas.
    expect(fireEvent.keyDown(window, { key: 'A', repeat: true })).toBe(false);
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    fireEvent.keyDown(window, { key: 'ArrowLeft', repeat: true });
    fireEvent.keyDown(window, { key: 'a', ctrlKey: true });
    expect(seen).toEqual(['a', 'ArrowLeft', 'ArrowLeft répété']);
  });

  it('refuse un choix juste après un changement d’écran', async () => {
    let ready = () => false;
    function Probe({ step }: { step: number }) {
      ready = useSettled(step, 60);
      return null;
    }
    const { rerender } = render(<Probe step={1} />);
    expect(ready()).toBe(false);
    await new Promise((done) => setTimeout(done, 80));
    expect(ready()).toBe(true);
    rerender(<Probe step={1} />);
    expect(ready()).toBe(true);
    rerender(<Probe step={2} />);
    expect(ready()).toBe(false);
  });
});
