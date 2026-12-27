import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { ARCADE_GAMES } from '../arcade/games';
import { LEVELS, getLevel } from '../content/levels';
import type { LevelId } from '../content/types';
import { HARNESS_PIECES } from '../game/harness';
import { createInitialSave, type LevelProgress, type SaveData } from '../game/state';
import { SAVE_KEY } from '../game/storage';
import { frenchTypo } from './typography';

const DONE: LevelProgress = { reached: 4, conceptSeen: 3, minigameBest: 1, bossBest: 1, bossAttempts: 1, rewardClaimed: true };

/** Sauvegarde où les `count` premiers niveaux sont terminés. */
function progress(count: number, patch: Partial<SaveData> = {}): SaveData {
  const save = createInitialSave();
  const levels = Object.fromEntries(LEVELS.slice(0, count).map((l) => [l.id, DONE]));
  const pieces = HARNESS_PIECES.filter((p) => p.levelId in levels).map((p) => p.id);
  return { ...save, levels, pieces, flags: { introSeen: true }, settings: { ...save.settings, textSpeed: 'instant' }, ...patch };
}

function open(save: SaveData, hash: string) {
  localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  window.location.hash = hash;
  return render(<App />);
}

const saved = () => JSON.parse(localStorage.getItem(SAVE_KEY) ?? '{}') as SaveData;
const choiceNamed = (text: string) => {
  const wanted = frenchTypo(text).replace(/[`*]/g, '').replace(/\s+/g, ' ');
  return screen.getAllByRole('button').find((b) => (b.textContent ?? '').replace(/\s+/g, ' ').endsWith(wanted)) as HTMLElement;
};

beforeEach(() => {
  localStorage.clear();
  window.location.hash = '';
});

describe('Se déplacer', () => {
  it('« Aller au contenu » mène au contenu sans quitter la page', async () => {
    const user = userEvent.setup();
    open(progress(1), '#/reglages');
    await user.tab();
    expect(screen.getByRole('link', { name: 'Aller au contenu' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('main')).toHaveFocus();
    expect(screen.getByRole('heading', { level: 1, name: 'Réglages' })).toBeInTheDocument();
    expect(window.location.hash).toBe('#/reglages');
  });

  it('chaque étape d’un niveau s’ouvre en haut de page, clavier au début du contenu', async () => {
    const user = userEvent.setup();
    open(progress(3), '#/niveau/l2/problem');
    const next = await screen.findByRole('button', { name: /Découvrir le concept/ });
    const scroll = vi.spyOn(window, 'scrollTo');
    await user.click(next);
    expect(await screen.findByRole('heading', { level: 2, name: frenchTypo(getLevel('l2')!.content!.concept[0]!.title) })).toBeInTheDocument();
    expect(scroll).toHaveBeenCalledWith({ top: 0 });
    expect(screen.getByRole('main')).toHaveFocus();
    scroll.mockRestore();
  });
});

describe('Pronostic', () => {
  it('se joue avant le bilan, et explique la bonne piste après une erreur', async () => {
    const user = userEvent.setup();
    open(progress(1), '#/niveau/l1');
    const { problem } = getLevel('l1')!.content!;
    await user.click(await screen.findByRole('button', { name: 'Tout afficher' }));
    expect(screen.queryByText(/en un seul coup/)).not.toBeInTheDocument();
    const wrong = problem.guess.options.find((o) => !o.correct)!;
    await user.click(choiceNamed(wrong.text));
    expect(screen.getByText('Pas tout à fait.')).toBeInTheDocument();
    expect(screen.getByText(/La bonne piste/)).toBeInTheDocument();
    expect(screen.getByText(/en un seul coup/)).toBeInTheDocument();
    expect(saved().xpLedger['l1:problem']).toBeGreaterThan(0);
  });
});

describe('Combat de boss', () => {
  const start = async (levelId: LevelId, count: number) => {
    const save = progress(count);
    save.levels[levelId] = { ...DONE, rewardClaimed: false, bossBest: -1, bossAttempts: 0, reached: 3 };
    const user = userEvent.setup();
    open(save, `#/niveau/${levelId}/boss`);
    await user.click(await screen.findByRole('button', { name: /Combattre/ }));
    return { user, questions: getLevel(levelId)!.content!.boss.questions };
  };

  it('au niveau 0, se joue sans pouvoir et se gagne', async () => {
    const { user, questions } = await start('l0', 0);
    expect(screen.queryByRole('group', { name: 'Pouvoirs du harnais' })).not.toBeInTheDocument();
    for (const q of questions) {
      await user.click(choiceNamed(q.choices.find((c) => c.correct)!.text));
      await user.click(screen.getByRole('button', { name: /Question suivante|Voir le résultat/ }));
    }
    expect(screen.getByText(/^Sans-faute : 7 \/ 7/)).toBeInTheDocument();
    expect(saved().levels.l0?.bossBest).toBe(1);
  });

  it('au niveau 6, sablier, mémoire et boucle s’utilisent au clavier', async () => {
    const { user, questions } = await start('l6', 6);
    const powers = screen.getByRole('group', { name: 'Pouvoirs du harnais' });
    expect(within(powers).getAllByRole('button')).toHaveLength(3);
    await user.keyboard('m');
    expect(screen.getByRole('heading', { name: 'Tes notes' })).toBeInTheDocument();
    await user.keyboard('s');
    expect(screen.getAllByRole('img', { name: 'Écartée' })).toHaveLength(2);
    const q = questions[0]!;
    const wrong = q.choices.map((c) => ({ c, button: choiceNamed(c.text) })).find((x) => !x.c.correct && !x.button.hasAttribute('disabled'))!;
    await user.click(wrong.button);
    expect(screen.getByRole('button', { name: 'Retenter' })).toHaveFocus();
    expect(screen.getByRole('img', { name: 'Points de vie de Bob : 3 sur 3' })).toBeInTheDocument();
    await user.keyboard('b');
    await user.click(choiceNamed(q.choices.find((c) => c.correct)!.text));
    expect(screen.getByText(/au deuxième tour/)).toBeInTheDocument();
    expect(screen.getByText(/Premier essai/)).toBeInTheDocument();
  });
});

describe('Récompense', () => {
  it('allume une borne et annonce le trophée', async () => {
    const save = progress(0);
    save.levels.l0 = { ...DONE, rewardClaimed: false };
    const user = userEvent.setup();
    open(save, '#/niveau/l0/reward');
    await user.click(await screen.findByRole('button', { name: 'Ouvrir le coffre' }));
    expect(await screen.findByText(/^\d+ trophées gagnés$|^Trophée : /)).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: /Une borne s’allume/ }, { timeout: 3000 })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Jouer \(3 min\)/ })).toHaveAttribute('href', '#/arcade/pluie');
  });
});

describe('Atelier et collection', () => {
  it('ne montre le défi du jour qu’une fois une borne allumée', () => {
    const { unmount } = open({ ...progress(0), flags: { introSeen: false } }, '');
    expect(screen.queryByRole('region', { name: 'Défi du jour' })).not.toBeInTheDocument();
    unmount();
    open(progress(1), '');
    expect(screen.getByRole('region', { name: 'Défi du jour' })).toBeInTheDocument();
  });

  it('envoie vers l’arcade quand tous les niveaux sont finis', () => {
    open(progress(LEVELS.length), '');
    expect(screen.queryByText(/en construction/)).not.toBeInTheDocument();
    expect(screen.getAllByText(/Mon harnais est complet/).length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: 'Salle d’arcade' })).toHaveAttribute('href', '#/arcade');
  });

  it('range les cartes bonus et dit comment gagner les autres', async () => {
    open(progress(1, { cards: ['token', 'temperature'] }), '#/collection');
    const page = (await screen.findByRole('heading', { name: 'Cartes bonus de l’arcade' })).closest('section') as HTMLElement;
    expect(within(page).getByRole('button', { name: 'Carte Température' })).toHaveTextContent('Arcade');
    expect(within(page).getByRole('img', { name: 'Argent sur Pluie de tokens' })).toBeInTheDocument();
  });
});

describe('Bornes d’arcade', () => {
  it('se choisissent aux flèches et se lancent à la touche Entrée, sauf les bornes éteintes', async () => {
    const user = userEvent.setup();
    const lit = ARCADE_GAMES.filter((g) => LEVELS.findIndex((l) => l.id === g.unlockedBy) < 3);
    open(progress(3), '#/arcade');
    const cabinet = (title: string) => screen.getByRole('radio', { name: new RegExp(`^${frenchTypo(title)}`) });
    // La dernière borne est encore éteinte : Entrée n'y mène nulle part.
    const off = ARCADE_GAMES[ARCADE_GAMES.length - 1]!;
    await user.click(cabinet(off.title));
    await user.keyboard('{Enter}');
    expect(window.location.hash).toBe('#/arcade');
    await user.keyboard('{ArrowRight}');
    expect(cabinet(ARCADE_GAMES[0]!.title)).toHaveFocus();
    expect(lit.map((g) => g.id)).toContain(ARCADE_GAMES[0]!.id);
    await user.keyboard('{Enter}');
    await waitFor(() => expect(window.location.hash).toBe(`#/arcade/${ARCADE_GAMES[0]!.id}`));
    expect(await screen.findByRole('button', { name: /Commencer/ })).toHaveFocus();
  });

  it.each(ARCADE_GAMES.map((g) => [g.title, g] as const))('« %s » se lance', async (_title, game) => {
    const user = userEvent.setup();
    const save = progress(LEVELS.length);
    const { container } = open(save, `#/arcade/${game.id}`);
    expect(await screen.findByRole('heading', { level: 1, name: new RegExp(frenchTypo(game.title)) })).toBeInTheDocument();
    const go = game.kind === 'etapes' ? await screen.findByRole('button', { name: new RegExp(frenchTypo(game.stages[0]!.title)) }) : await screen.findByRole('button', { name: /Commencer/ });
    await user.click(go);
    // Le jeu est chargé à la demande : on attend ses commandes.
    await waitFor(() => expect(container.querySelectorAll('.game-stage button').length).toBeGreaterThan(0), { timeout: 5000 });
  });
});
