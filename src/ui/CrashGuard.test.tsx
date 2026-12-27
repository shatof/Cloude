import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CrashGuard } from './CrashGuard';

function Broken(): never {
  throw new Error('fichier du jeu introuvable');
}

afterEach(() => vi.restoreAllMocks());

describe('Écran de secours', () => {
  it('remplace l’écran planté, puis disparaît quand on change de page', () => {
    // React signale l'erreur attrapée dans la console : attendu ici.
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { rerender } = render(
      <CrashGuard place="#/arcade/pluie">
        <Broken />
      </CrashGuard>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent(/Ta progression est sauvegardée/);
    expect(screen.getByRole('button', { name: 'Recharger la page' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Retour à l’atelier' })).toHaveAttribute('href', '#/');

    rerender(
      <CrashGuard place="home">
        <p>L’atelier</p>
      </CrashGuard>,
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText('L’atelier')).toBeInTheDocument();
  });
});
