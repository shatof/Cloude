import type { RichText } from '../../content/types';

/** Ce que l'obstacle fera à la fin du tour. Toujours annoncé à l'avance. */
export type Intent =
  /** Fait perdre de la confiance. */
  | { kind: 'doute'; amount: number }
  /** Verse des tokens dans le contexte. */
  | { kind: 'bruit'; amount: number }
  /** Glisse des « logs verbeux » dans la pioche. */
  | { kind: 'logs'; amount: number }
  /** Ajoute du travail. */
  | { kind: 'rechute'; amount: number }
  /** Ses prochains doutes seront plus forts. */
  | { kind: 'ampleur'; amount: number };

export interface ObstacleDef {
  id: string;
  name: string;
  work: number;
  intents: Intent[];
  /** Ce que cet obstacle représente dans la vraie vie d'un agent. */
  real: RichText;
}

export const OBSTACLES: Record<string, ObstacleDef> = {
  bug: {
    id: 'bug',
    name: 'Bug fantôme',
    work: 30,
    intents: [{ kind: 'doute', amount: 6 }, { kind: 'rechute', amount: 6 }, { kind: 'doute', amount: 9 }],
    real: 'Un bug qui disparaît dès qu’on le regarde. Sans **test**, il revient toujours.',
  },
  floue: {
    id: 'floue',
    name: 'Consigne floue',
    work: 32,
    intents: [{ kind: 'ampleur', amount: 2 }, { kind: 'doute', amount: 5 }, { kind: 'doute', amount: 6 }],
    real: '« Fais quelque chose de joli » : plus on attend pour clarifier, plus le malentendu grandit.',
  },
  doc: {
    id: 'doc',
    name: 'Doc obsolète',
    work: 38,
    intents: [{ kind: 'bruit', amount: 14 }, { kind: 'doute', amount: 8 }, { kind: 'doute', amount: 7 }],
    real: 'Des pages entières lues pour rien : elles prennent la place de ce qui compte vraiment.',
  },
  mail: {
    id: 'mail',
    name: 'E-mail piégé',
    work: 38,
    intents: [{ kind: 'logs', amount: 1 }, { kind: 'doute', amount: 10 }, { kind: 'bruit', amount: 10 }],
    real: 'Un contenu extérieur qui essaie de détourner l’agent de sa mission.',
  },
  api: {
    id: 'api',
    name: 'API capricieuse',
    work: 48,
    intents: [{ kind: 'doute', amount: 8 }, { kind: 'logs', amount: 2 }, { kind: 'doute', amount: 11 }],
    real: 'Elle répond une fois sur deux, et chaque échec laisse trois pages d’erreurs dans le contexte.',
  },
  dette: {
    id: 'dette',
    name: 'Dette technique',
    work: 52,
    intents: [{ kind: 'doute', amount: 7 }, { kind: 'ampleur', amount: 2 }, { kind: 'doute', amount: 8 }],
    real: 'Des raccourcis d’hier qui ralentissent chaque geste d’aujourd’hui.',
  },
  logs: {
    id: 'logs',
    name: 'Montagne de logs',
    work: 52,
    intents: [{ kind: 'bruit', amount: 18 }, { kind: 'doute', amount: 10 }, { kind: 'logs', amount: 2 }, { kind: 'doute', amount: 10 }],
    real: 'Un résultat d’outil gigantesque. Un bon harnais le **tronque** ou le range dans un fichier.',
  },
  refonte: {
    id: 'refonte',
    name: 'Changement d’avis',
    work: 48,
    intents: [{ kind: 'rechute', amount: 10 }, { kind: 'doute', amount: 11 }, { kind: 'doute', amount: 9 }],
    real: 'Le client change d’idée au milieu. Le **plan** doit suivre, pas s’entêter.',
  },
  vendredi: {
    id: 'vendredi',
    name: 'Livraison du vendredi',
    work: 84,
    intents: [
      { kind: 'doute', amount: 8 },
      { kind: 'bruit', amount: 15 },
      { kind: 'doute', amount: 12 },
      { kind: 'logs', amount: 2 },
      { kind: 'ampleur', amount: 2 },
      { kind: 'doute', amount: 10 },
    ],
    real: 'Dernière ligne droite, contexte chargé, tout le monde pressé : le moment où les agents (et les humains) craquent.',
  },
};

export type MissionNode = { kind: 'obstacle'; choices: string[] } | { kind: 'pause' };

/** Le trajet : cinq obstacles et un point d'étape. */
export const PATH: MissionNode[] = [
  { kind: 'obstacle', choices: ['bug', 'floue'] },
  { kind: 'obstacle', choices: ['doc', 'mail'] },
  { kind: 'obstacle', choices: ['api', 'dette'] },
  { kind: 'pause' },
  { kind: 'obstacle', choices: ['logs', 'refonte'] },
  { kind: 'obstacle', choices: ['vendredi'] },
];
