import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RoundZone, StepZone, ValidateButton } from './shared';

/** Une manche et son étape, comme dans un vrai mini-jeu. */
function Demo({ round, step }: { round: number; step: number }) {
  return (
    <RoundZone round={round} title="Essai">
      <StepZone step={step} label={`Question ${step + 1}`}>
        <button type="button">Choix</button>
      </StepZone>
    </RoundZone>
  );
}

describe('Enchaînement des manches', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
  });

  it('garde le clavier dans la manche, puis dans la nouvelle étape', () => {
    const { rerender } = render(<Demo round={0} step={0} />);
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Manche 1 : Essai' }));

    rerender(<Demo round={0} step={1} />);
    expect(document.activeElement).toBe(screen.getByRole('group', { name: 'Question 2' }));

    rerender(<Demo round={1} step={0} />);
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Manche 2 : Essai' }));
  });

  it('amène « Valider » à l’écran quand tout est rempli, une seule fois', () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    const { rerender } = render(<ValidateButton ready={false} onClick={() => {}} />);
    expect(scroll).not.toHaveBeenCalled();

    rerender(<ValidateButton ready onClick={() => {}} />);
    rerender(<ValidateButton ready onClick={() => {}} />);
    expect(scroll).toHaveBeenCalledTimes(1);
  });
});
