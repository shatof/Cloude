import { render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { focusOnStep, useRevealOnChange } from './focus';

function Panel({ choice }: { choice: string }) {
  const ref = useRevealOnChange<HTMLDivElement>(choice);
  return <div ref={ref}>{choice}</div>;
}

describe('Montrer ce qui vient de changer', () => {
  const scroll = vi.fn();

  beforeEach(() => {
    scroll.mockClear();
    Element.prototype.scrollIntoView = scroll;
  });
  afterEach(() => {
    Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
  });

  it('ne bouge pas à l’ouverture, puis montre le panneau à chaque nouveau choix', () => {
    const { rerender } = render(<Panel choice="a" />, { wrapper: StrictMode });
    expect(scroll).not.toHaveBeenCalled();
    rerender(<Panel choice="b" />);
    expect(scroll).toHaveBeenCalledTimes(1);
    rerender(<Panel choice="b" />);
    expect(scroll).toHaveBeenCalledTimes(1);
  });

  it('montre le début d’une étape plus haute que l’écran', () => {
    render(<div tabIndex={-1}>étape</div>);
    const step = screen.getByText('étape');
    vi.spyOn(step, 'getBoundingClientRect').mockReturnValue({ top: -200 } as DOMRect);
    focusOnStep(step);
    expect(document.activeElement).toBe(step);
    expect(scroll).toHaveBeenLastCalledWith({ block: 'start' });
  });
});
