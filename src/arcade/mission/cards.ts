import type { RichText } from '../../content/types';

/**
 * Cartes de « Mission longue ».
 * Chaque pièce du harnais donne sa carte : plus le parcours avance, plus le paquet s'enrichit.
 * Les tokens sont comptés en milliers (« 5k »).
 */

export type CardKind = 'travail' | 'controle' | 'contexte' | 'moteur';

export const KIND_LABELS: Record<CardKind, string> = {
  travail: 'Travail',
  controle: 'Vérification',
  contexte: 'Contexte',
  moteur: 'Moteur',
};

export type PowerId = 'boucle' | 'mcp' | 'consignes' | 'architecture';

export interface CardEffect {
  /** Travail, en une ou plusieurs passes. */
  work?: number;
  hits?: number;
  /** Points de vérification : ils protègent la confiance pendant ce tour. */
  block?: number;
  draw?: number;
  energyNext?: number;
  /** Tokens retirés (en milliers). */
  clean?: number;
  /** Divise le contexte par deux. */
  halve?: boolean;
  /** La prochaine carte de travail compte double. */
  double?: boolean;
  /** Travail ajouté à la prochaine carte de travail. */
  boost?: number;
  power?: PowerId;
  /** Annule le prochain effet spécial de l'obstacle. */
  shield?: boolean;
  endTurn?: boolean;
}

export interface CardDef {
  id: string;
  name: string;
  kind: CardKind;
  cost: number;
  /** Tokens ajoutés au contexte quand on la joue (en milliers). */
  tokens: number;
  icon: string;
  text: RichText;
  effect: CardEffect;
  /** Pièce de harnais qui débloque la carte. */
  pieceId?: string;
  /** Une seule fois par obstacle. */
  once?: boolean;
  /** Travaille dans son propre contexte : ignore le malus de contexte chargé. */
  isolated?: boolean;
  /** Carte encombrante, ajoutée par un obstacle. */
  junk?: boolean;
}

const list: CardDef[] = [
  /* Paquet de départ */
  { id: 'coder', name: 'Coder', kind: 'travail', cost: 1, tokens: 5, icon: 'wrench', text: '**6** de travail.', effect: { work: 6 } },
  { id: 'relire', name: 'Relire', kind: 'controle', cost: 1, tokens: 3, icon: 'check-circle', text: '**6** de vérification.', effect: { block: 6 } },
  { id: 'tester', name: 'Tester', kind: 'travail', cost: 1, tokens: 4, icon: 'gauge', text: '**4** de travail et **4** de vérification.', effect: { work: 4, block: 4 } },
  { id: 'chercher', name: 'Chercher', kind: 'contexte', cost: 0, tokens: 6, icon: 'magnifier', text: 'Pioche **2** cartes.', effect: { draw: 2 } },
  { id: 'resumer', name: 'Résumer', kind: 'contexte', cost: 1, tokens: 0, icon: 'compress', text: 'Retire **18k** du contexte.', effect: { clean: 18 } },

  /* Cartes du harnais */
  { id: 'jauge', name: 'Jauge', kind: 'contexte', cost: 0, tokens: 0, icon: 'gauge', pieceId: 'context-gauge', text: 'Retire **6k**. Pioche **1** carte.', effect: { clean: 6, draw: 1 } },
  { id: 'boucle', name: 'Moteur de boucle', kind: 'moteur', cost: 1, tokens: 3, icon: 'loop-ui', pieceId: 'loop-engine', once: true, text: 'À la fin de chaque tour : **4** de travail.', effect: { power: 'boucle' } },
  { id: 'outil', name: 'Appel d’outil', kind: 'travail', cost: 1, tokens: 11, icon: 'hammer', pieceId: 'tool-belt', text: '**11** de travail. Le résultat brut encombre le contexte.', effect: { work: 11 } },
  { id: 'reflechir', name: 'Réfléchir', kind: 'controle', cost: 1, tokens: 4, icon: 'thought', pieceId: 'thinking-hourglass', text: 'Ta prochaine carte de travail compte **double**.', effect: { double: true } },
  { id: 'plan', name: 'Plan', kind: 'controle', cost: 1, tokens: 2, icon: 'checklist', pieceId: 'plan-board', text: '**3** de vérification. **+2** d’énergie au prochain tour.', effect: { block: 3, energyNext: 2 } },
  { id: 'memoire', name: 'Note en mémoire', kind: 'contexte', cost: 1, tokens: 0, icon: 'notebook', pieceId: 'memory-pack', text: 'Retire **12k** et ajoute **5** de vérification.', effect: { clean: 12, block: 5 } },
  { id: 'skill', name: 'Skill', kind: 'contexte', cost: 0, tokens: 2, icon: 'cartridge', pieceId: 'skill-cartridges', text: 'Pioche **2** cartes, pour presque rien.', effect: { draw: 2 } },
  { id: 'compaction', name: 'Compaction', kind: 'contexte', cost: 1, tokens: 0, icon: 'suitcase', pieceId: 'harness-frame', once: true, text: 'Divise le contexte par **deux**.', effect: { halve: true } },
  { id: 'drone', name: 'Sous-agent', kind: 'travail', cost: 2, tokens: 2, icon: 'drone', pieceId: 'drone-bay', isolated: true, text: '**15** de travail, dans **son propre** contexte.', effect: { work: 15 } },
  { id: 'mcp', name: 'Serveur MCP', kind: 'moteur', cost: 1, tokens: 3, icon: 'plug', pieceId: 'protocol-antenna', once: true, text: 'Tes cartes de travail : **+2** de travail et **3k** de moins.', effect: { power: 'mcp' } },
  { id: 'suite', name: 'Suite de tests', kind: 'controle', cost: 1, tokens: 3, icon: 'clipboard', pieceId: 'eval-badge', text: '**10** de vérification.', effect: { block: 10 } },
  { id: 'bouclier', name: 'Bouclier', kind: 'controle', cost: 1, tokens: 2, icon: 'shield-ui', pieceId: 'prompt-shield', text: '**6** de vérification. Annule le prochain **effet spécial**.', effect: { block: 6, shield: true } },
  { id: 'arret', name: 'Arrêt d’urgence', kind: 'controle', cost: 0, tokens: 0, icon: 'stop', pieceId: 'kill-switch', once: true, text: '**18** de vérification, mais ton tour s’arrête.', effect: { block: 18, endTurn: true } },
  { id: 'architecture', name: 'Architecture', kind: 'moteur', cost: 2, tokens: 4, icon: 'blueprint', pieceId: 'architect-cape', once: true, text: '**+1** d’énergie à chaque tour.', effect: { power: 'architecture' } },

  /* Cartes à gagner en route */
  { id: 'correctif', name: 'Petit correctif', kind: 'travail', cost: 0, tokens: 4, icon: 'bolt', text: '**4** de travail.', effect: { work: 4 } },
  { id: 'chantier', name: 'Grand chantier', kind: 'travail', cost: 2, tokens: 10, icon: 'summit', text: '**17** de travail.', effect: { work: 17 } },
  { id: 'diviser', name: 'Diviser la tâche', kind: 'travail', cost: 1, tokens: 4, icon: 'split', text: '**4** de travail, **deux fois**.', effect: { work: 4, hits: 2 } },
  { id: 'prompt', name: 'Consigne claire', kind: 'controle', cost: 0, tokens: 1, icon: 'chat', text: 'Ta prochaine carte de travail : **+5**.', effect: { boost: 5 } },
  { id: 'croisee', name: 'Relecture croisée', kind: 'controle', cost: 1, tokens: 4, icon: 'exchange', text: '**8** de vérification. Pioche **1** carte.', effect: { block: 8, draw: 1 } },
  { id: 'consignes', name: 'Fichier de consignes', kind: 'moteur', cost: 1, tokens: 5, icon: 'scroll', once: true, text: 'Au début de chaque tour : **4** de vérification.', effect: { power: 'consignes' } },
  { id: 'nettoyage', name: 'Grand ménage', kind: 'contexte', cost: 0, tokens: 0, icon: 'trash', once: true, text: 'Retire **15k** du contexte.', effect: { clean: 15 } },

  /* Encombrement */
  { id: 'log', name: 'Log verbeux', kind: 'contexte', cost: 1, tokens: 0, icon: 'receipt', junk: true, once: true, text: 'Joue-la pour t’en débarrasser. Gardée en main : **+7k** en fin de tour.', effect: {} },
];

export const CARDS = new Map(list.map((c) => [c.id, c]));

export function cardDef(id: string): CardDef {
  const def = CARDS.get(id);
  if (!def) throw new Error(`Carte inconnue : ${id}`);
  return def;
}

export const STARTER_DECK = ['coder', 'coder', 'coder', 'coder', 'relire', 'relire', 'relire', 'tester', 'chercher', 'resumer'];

export const HARNESS_CARDS: CardDef[] = list.filter((c) => c.pieceId);
export const NEUTRAL_CARDS: CardDef[] = list.filter((c) => !c.pieceId && !c.junk && !STARTER_DECK.includes(c.id));

/** Cartes de harnais disponibles. Avec moins de cinq pièces (mode « tout débloquer »), on prête les cinq premières. */
export function harnessCardsFor(pieces: readonly string[]): CardDef[] {
  const owned = HARNESS_CARDS.filter((c) => pieces.includes(c.pieceId as string));
  return owned.length >= 5 ? owned : HARNESS_CARDS.slice(0, 5);
}
