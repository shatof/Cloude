import { Component, type ReactNode } from 'react';
import { href } from '../router';
import { Icon } from './Icon';

interface Props {
  /** Adresse de l'écran affiché : en changer redonne sa chance à l'application. */
  place: string;
  children: ReactNode;
}

/**
 * Écran de secours. Sans lui, une erreur dans un seul jeu viderait toute la page,
 * sans bouton pour en sortir. Cas typique : le site a été mis à jour pendant la partie,
 * et le fichier du jeu demandé n'existe plus.
 */
export class CrashGuard extends Component<Props, { place: string; crashed: boolean }> {
  override state = { place: this.props.place, crashed: false };

  static getDerivedStateFromError() {
    return { crashed: true };
  }

  static getDerivedStateFromProps(props: Props, state: { place: string; crashed: boolean }) {
    return props.place === state.place ? null : { place: props.place, crashed: false };
  }

  override render() {
    if (!this.state.crashed) return this.props.children;
    return (
      <div className="page-404" role="alert">
        <h1>Cet écran a planté</h1>
        <p className="muted">Ta progression est sauvegardée. Recharge la page pour reprendre ici, ou repars de l’atelier.</p>
        <div className="page-404__actions">
          <button type="button" className="btn" onClick={() => window.location.reload()}>
            <Icon name="review" size={12} /> Recharger la page
          </button>
          <a className="btn btn--secondary" href={href({ name: 'home' })}>
            <Icon name="home" size={12} /> Retour à l’atelier
          </a>
        </div>
      </div>
    );
  }
}
