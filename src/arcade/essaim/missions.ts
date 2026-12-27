import type { RichText } from '../../content/types';

/** Les trois projets de « L'Essaim ». `col` et `row` placent la tâche sur le plan. */

export interface TaskDef {
  id: string;
  name: string;
  /** Difficile : le petit modèle la rate souvent. */
  hard: boolean;
  /** Durée avec le grand modèle, en secondes. */
  work: number;
  deps: string[];
  /** Fichier que la tâche écrit : deux écritures en même temps se marchent dessus. */
  file: string;
  col: number;
  row: number;
}

export interface MissionDef {
  id: string;
  title: string;
  /** Qui attend quoi. */
  client: string;
  brief: RichText;
  drones: number;
  /** Temps accordé, en secondes. */
  limit: number;
  /** Au-delà de ce budget, plus aucun bonus d'économie. */
  budget: number;
  /** Nombre de sous-agents qui vont tourner en rond. */
  loops: number;
  tasks: TaskDef[];
}

export const MISSIONS: MissionDef[] = [
  {
    id: 'lyon',
    title: 'Un week-end à Lyon',
    client: 'Karim part vendredi avec six amis.',
    brief: 'Deux sous-agents, pas de piège. Repère ce qui peut avancer **en même temps**, et garde le grand modèle pour les tâches **difficiles**.',
    drones: 2,
    limit: 60,
    budget: 135,
    loops: 0,
    tasks: [
      { id: 'hotels', name: 'Chercher cinq hôtels', hard: false, work: 8, deps: [], file: 'hotels.md', col: 0, row: 0 },
      { id: 'trains', name: 'Chercher les trains', hard: false, work: 7, deps: [], file: 'trains.md', col: 0, row: 1 },
      { id: 'restos', name: 'Lister dix restaurants', hard: false, work: 8, deps: [], file: 'restos.md', col: 0, row: 2 },
      { id: 'budget', name: 'Comparer les budgets', hard: true, work: 10, deps: ['hotels', 'trains'], file: 'budget.md', col: 1, row: 0 },
      { id: 'programme', name: 'Proposer un programme', hard: true, work: 11, deps: ['budget', 'restos'], file: 'programme.md', col: 2, row: 1 },
    ],
  },
  {
    id: 'fete',
    title: 'Le site de la fête',
    client: 'La fête du quartier a lieu dans dix jours.',
    brief: 'Deux tâches écrivent dans **index.html** : ne les lance pas ensemble. Et un sous-agent va **tourner en rond** : rappelle-le vite, il consomme pour rien.',
    drones: 3,
    limit: 72,
    budget: 180,
    loops: 1,
    tasks: [
      { id: 'textes', name: 'Rédiger les textes', hard: false, work: 8, deps: [], file: 'textes.md', col: 0, row: 0 },
      { id: 'structure', name: 'Construire la page', hard: true, work: 9, deps: [], file: 'index.html', col: 0, row: 1 },
      { id: 'photos', name: 'Trier les photos', hard: false, work: 7, deps: [], file: 'photos/', col: 0, row: 3 },
      { id: 'agenda', name: 'Ajouter l’agenda', hard: false, work: 8, deps: ['textes', 'structure'], file: 'index.html', col: 1, row: 0 },
      { id: 'menu', name: 'Ajouter le menu', hard: false, work: 7, deps: ['structure'], file: 'index.html', col: 1, row: 1 },
      { id: 'style', name: 'Dessiner le style', hard: true, work: 10, deps: ['structure'], file: 'style.css', col: 1, row: 2 },
      { id: 'galerie', name: 'Monter la galerie', hard: false, work: 7, deps: ['structure', 'photos'], file: 'galerie.html', col: 1, row: 3 },
      { id: 'mobile', name: 'Adapter au téléphone', hard: true, work: 10, deps: ['agenda', 'menu', 'style'], file: 'style.css', col: 2, row: 1 },
    ],
  },
  {
    id: 'club',
    title: 'Le rapport du club',
    client: 'Le club de sport perd des membres et veut savoir pourquoi.',
    brief: 'Quatre sous-agents, dont deux vont tourner en rond. Une erreur cachée **contamine tout ce qui s’appuie dessus** : vérifie avant les étapes longues.',
    drones: 4,
    limit: 90,
    budget: 250,
    loops: 2,
    tasks: [
      { id: 'export', name: 'Exporter la liste', hard: false, work: 6, deps: [], file: 'inscrits.csv', col: 0, row: 0 },
      { id: 'avis', name: 'Lire les avis', hard: false, work: 9, deps: [], file: 'avis.md', col: 0, row: 2 },
      { id: 'voisins', name: 'Étudier les rivaux', hard: true, work: 11, deps: [], file: 'voisins.md', col: 0, row: 3 },
      { id: 'nettoyage', name: 'Nettoyer la liste', hard: false, work: 8, deps: ['export'], file: 'donnees.csv', col: 1, row: 0 },
      { id: 'plaintes', name: 'Trier les plaintes', hard: false, work: 8, deps: ['avis'], file: 'rapport.md', col: 1, row: 2 },
      { id: 'graphiques', name: 'Tracer les courbes', hard: false, work: 8, deps: ['nettoyage'], file: 'graphes/', col: 2, row: 0 },
      { id: 'tendances', name: 'Trouver les causes', hard: true, work: 11, deps: ['nettoyage'], file: 'rapport.md', col: 2, row: 1 },
      { id: 'conseils', name: 'Écrire les conseils', hard: true, work: 12, deps: ['tendances', 'plaintes', 'voisins'], file: 'rapport.md', col: 3, row: 2 },
      { id: 'diapos', name: 'Faire les diapos', hard: false, work: 8, deps: ['graphiques', 'conseils'], file: 'diapos/', col: 4, row: 1 },
    ],
  },
];
