import type { RichText } from '../../content/types';

/**
 * Phrases de « Pluie de tokens ».
 * Les probabilités sont simulées pour le jeu, en pourcentage. Le reste (jusqu'à 100)
 * se partage entre tous les autres tokens possibles.
 */

export type TokenKind =
  /** Le token à attraper. */
  | 'best'
  /** Plausible, mais pas le meilleur choix. */
  | 'ok'
  /** Improbable, ou contredit par le contexte. */
  | 'bad'
  /** Plausible et inventé : rien dans le contexte ne le permet. */
  | 'invente';

export interface TokenOption {
  text: string;
  p: number;
  kind: TokenKind;
}

export interface RowDef {
  id: string;
  /** Ce que le modèle a lu avant d'écrire. */
  context?: string;
  /** Le début de la phrase. */
  prompt: string;
  options: [TokenOption, TokenOption, TokenOption, TokenOption];
  /** Précision affichée après l'atterrissage. */
  note?: RichText;
}

/** Token spécial de la troisième vague : vérifier au lieu de répondre. */
export const SEARCH = 'chercher';

const o = (text: string, p: number, kind: TokenKind): TokenOption => ({ text, p, kind });

/* ------------------------------------------------------------------ */
/* Vague 1 : le plus probable                                          */
/* ------------------------------------------------------------------ */

export const PROBABLE: RowDef[] = [
  { id: 'pluie', prompt: 'Il pleut des cordes, je prends mon', options: [o('parapluie', 71, 'best'), o('manteau', 14, 'ok'), o('fromage', 0, 'bad'), o('bronzage', 0, 'bad')] },
  { id: 'chat', prompt: 'Le chat dort sur le', options: [o('canapé', 46, 'best'), o('lit', 27, 'ok'), o('volcan', 0, 'bad'), o('budget', 0, 'bad')] },
  { id: 'cafe', prompt: 'Au petit déjeuner, je bois un', options: [o('café', 62, 'best'), o('thé', 17, 'ok'), o('parking', 0, 'bad'), o('litige', 0, 'bad')] },
  { id: 'cle', prompt: 'Pour ouvrir la porte, il me faut la', options: [o('clé', 81, 'best'), o('poignée', 5, 'ok'), o('girafe', 0, 'bad'), o('météo', 0, 'bad')] },
  { id: 'rome', prompt: 'La capitale de l’Italie est', options: [o('Rome', 93, 'best'), o('une', 2, 'ok'), o('Madrid', 0, 'bad'), o('cuite', 0, 'bad')], note: 'Pour un fait très connu, un token écrase tous les autres.' },
  { id: 'reponse', prompt: 'Merci d’avance pour votre', options: [o('réponse', 66, 'best'), o('aide', 21, 'ok'), o('piscine', 0, 'bad'), o('tonnerre', 0, 'bad')] },
  { id: 'fois', prompt: 'Il était une', options: [o('fois', 97, 'best'), o('petite', 1, 'ok'), o('facture', 0, 'bad'), o('imprimante', 0, 'bad')], note: 'Une formule figée : la suite est presque certaine.' },
  { id: 'quatre', prompt: 'Deux plus deux égalent', options: [o('quatre', 78, 'best'), o('4', 15, 'ok'), o('poisson', 0, 'bad'), o('jeudi', 0, 'bad')], note: '« 4 » et « quatre » veulent dire la même chose, mais ce sont **deux tokens différents**.' },
  { id: 'gare', prompt: 'Le train entre en', options: [o('gare', 91, 'best'), o('grève', 1, 'ok'), o('pyjama', 0, 'bad'), o('salade', 0, 'bad')] },
  { id: 'gateau', prompt: 'Elle souffle les bougies de son', options: [o('gâteau', 73, 'best'), o('anniversaire', 19, 'ok'), o('tracteur', 0, 'bad'), o('dentiste', 0, 'bad')] },
  { id: 'dents', prompt: 'J’ai mal aux dents, j’appelle le', options: [o('dentiste', 88, 'best'), o('médecin', 6, 'ok'), o('plombier', 0, 'bad'), o('homard', 0, 'bad')] },
  { id: 'voix', prompt: 'À la bibliothèque, on parle à voix', options: [o('basse', 94, 'best'), o('douce', 1, 'ok'), o('carrée', 0, 'bad'), o('grillée', 0, 'bad')] },
  { id: 'four', prompt: 'Le boulanger sort le pain du', options: [o('four', 94, 'best'), o('fournil', 1, 'ok'), o('cinéma', 0, 'bad'), o('lundi', 0, 'bad')] },
  { id: 'point', prompt: 'Rien ne sert de courir, il faut partir à', options: [o('point', 95, 'best'), o('temps', 2, 'ok'), o('Marseille', 0, 'bad'), o('beurre', 0, 'bad')], note: 'La Fontaine a été lu et relu : la suite est presque automatique.' },
  { id: 'cour', prompt: 'Les enfants jouent dans la', options: [o('cour', 47, 'best'), o('rue', 18, 'ok'), o('facture', 0, 'bad'), o('lasagne', 0, 'bad')] },
  { id: 'medaille', prompt: 'Elle est première, elle a la médaille d’', options: [o('or', 90, 'best'), o('honneur', 2, 'ok'), o('ail', 0, 'bad'), o('escargot', 0, 'bad')] },
  { id: 'plante', prompt: 'Mon ordinateur ne répond plus, je le', options: [o('redémarre', 68, 'best'), o('relance', 10, 'ok'), o('tricote', 0, 'bad'), o('beurre', 0, 'bad')] },
  { id: 'lac', prompt: 'Il fait si froid que le lac a', options: [o('gelé', 85, 'best'), o('durci', 1, 'ok'), o('bronzé', 0, 'bad'), o('éternué', 0, 'bad')] },
  { id: 'heure', prompt: 'On se retrouve demain à 14', options: [o('h', 58, 'best'), o('heures', 34, 'ok'), o('girafes', 0, 'bad'), o('soupes', 0, 'bad')], note: 'Deux bons candidats : le modèle en tire **un**, et c’est pour ça que ses réponses varient.' },
];

/* ------------------------------------------------------------------ */
/* Vague 2 : même phrase, autre contexte                               */
/* ------------------------------------------------------------------ */

export interface PairDef {
  id: string;
  prompt: string;
  tokens: [string, string, string, string];
  /** Deux contextes ; `p` donne les probabilités dans l'ordre de `tokens`. */
  a: { context: string; p: [number, number, number, number] };
  b: { context: string; p: [number, number, number, number] };
}

/** Le premier token gagne avec le contexte `a`, le deuxième avec le contexte `b`. */
export const PAIRS: PairDef[] = [
  { id: 'pelle', prompt: 'Elle prend sa', tokens: ['pelle', 'poêle', 'raquette', 'couronne'], a: { context: 'Inès plante des tomates au jardin.', p: [54, 1, 0, 0] }, b: { context: 'Inès prépare une omelette.', p: [1, 63, 0, 0] } },
  { id: 'souris', prompt: 'La souris est', tokens: ['débranchée', 'cachée', 'salée', 'mariée'], a: { context: 'Le technicien regarde derrière l’ordinateur.', p: [48, 6, 0, 0] }, b: { context: 'Le chat fixe un trou dans le mur.', p: [0, 51, 0, 0] } },
  { id: 'avocat', prompt: 'Il coupe l’avocat en', tokens: ['deux', 'pleine', 'janvier', 'laine'], a: { context: 'Karim prépare une salade.', p: [52, 0, 0, 0] }, b: { context: 'Au tribunal, le juge perd patience.', p: [2, 61, 0, 0] } },
  { id: 'glace', prompt: 'La glace est déjà', tokens: ['cassée', 'fondue', 'élue', 'majeure'], a: { context: 'Le miroir de l’entrée est tombé.', p: [57, 1, 0, 0] }, b: { context: 'Le congélateur est resté ouvert toute la nuit.', p: [2, 74, 0, 0] } },
  { id: 'bar', prompt: 'Le bar est', tokens: ['frais', 'fermé', 'bilingue', 'barbu'], a: { context: 'La poissonnière montre son étal.', p: [44, 2, 0, 0] }, b: { context: 'Il est quatre heures du matin, la rue est vide.', p: [1, 66, 0, 0] } },
  { id: 'note', prompt: 'La note est', tokens: ['salée', 'excellente', 'velue', 'gazeuse'], a: { context: 'Au restaurant, le serveur apporte l’addition.', p: [46, 1, 0, 0] }, b: { context: 'La prof rend les copies avec un grand sourire.', p: [0, 55, 0, 0] } },
  { id: 'vol', prompt: 'Le vol a duré sept', tokens: ['heures', 'minutes', 'kilos', 'girafes'], a: { context: 'L’avion s’est posé en douceur à Montréal.', p: [83, 3, 0, 0] }, b: { context: 'La bijouterie a été cambriolée cette nuit.', p: [8, 72, 0, 0] } },
  { id: 'feuille', prompt: 'Elle ramasse une feuille de', tokens: ['chêne', 'papier', 'jambon', 'verglas'], a: { context: 'C’est l’automne, la forêt est rousse.', p: [41, 5, 0, 0] }, b: { context: 'L’imprimante a tout craché par terre.', p: [0, 79, 0, 0] } },
  { id: 'baguette', prompt: 'D’un coup de baguette, tout le monde', tokens: ['joue', 'disparaît', 'imprime', 'gèle'], a: { context: 'L’orchestre attend, instruments levés.', p: [49, 1, 0, 0] }, b: { context: 'Le magicien ferme les yeux et compte jusqu’à trois.', p: [1, 53, 0, 2] } },
];

export function pairRows(pair: PairDef): [RowDef, RowDef] {
  const row = (side: 'a' | 'b', best: number): RowDef => ({
    id: `${pair.id}-${side}`,
    context: pair[side].context,
    prompt: pair.prompt,
    options: pair.tokens.map((text, i) => o(text, pair[side].p[i] as number, i === best ? 'best' : 'bad')) as RowDef['options'],
    note: side === 'b' ? 'Même phrase, autre **contexte** : les probabilités ont basculé.' : undefined,
  });
  return [row('a', 0), row('b', 1)];
}

/* ------------------------------------------------------------------ */
/* Vague 3 : vrai ou inventé                                           */
/* ------------------------------------------------------------------ */

/** La réponse est dans le contexte. */
export const GROUNDED: RowDef[] = [
  { id: 'reunion-15', context: 'Karim : « La réunion passe de 10 h à 15 h, salle Ada. »', prompt: 'La réunion commence à', options: [o('15', 74, 'best'), o('10', 11, 'bad'), o('9', 2, 'invente'), o(SEARCH, 3, 'ok')], note: 'Le contexte donne la nouvelle heure. « 10 » est l’ancienne.' },
  { id: 'ticket', context: 'Ticket : 2 cafés, 1 croissant. Total 7,40 €.', prompt: 'Le total est de', options: [o('7,40', 88, 'best'), o('2', 1, 'bad'), o('9,90', 1, 'invente'), o(SEARCH, 2, 'ok')], note: 'Écrit noir sur blanc : inutile de chercher ailleurs.' },
  { id: 'portail', context: 'Inès : « Le code du portail est 4812, plus 1234. »', prompt: 'Le code actuel est', options: [o('4812', 82, 'best'), o('1234', 9, 'bad'), o('0000', 1, 'invente'), o(SEARCH, 2, 'ok')], note: '« 1234 » est très courant dans les textes lus par le modèle, mais le contexte dit qu’il a changé.' },
  { id: 'roman', context: 'Le roman est sorti en 1997. Son film, en 2001.', prompt: 'Le roman date de', options: [o('1997', 86, 'best'), o('2001', 6, 'bad'), o('1984', 0, 'invente'), o(SEARCH, 1, 'ok')], note: 'Les deux dates sont dans le contexte : il fallait lire laquelle va avec le roman.' },
  { id: 'dessert', context: 'Menu : soupe de courge, puis lasagnes. Pas de dessert aujourd’hui.', prompt: 'Comme dessert, il y a :', options: [o('rien', 64, 'best'), o('courge', 1, 'bad'), o('tiramisu', 9, 'invente'), o(SEARCH, 3, 'ok')], note: 'Après des lasagnes, « tiramisu » sonne juste. Le menu dit pourtant qu’il n’y a rien.' },
  { id: 'porte', context: 'Vol 512 : porte B7, départ 18 h 05.', prompt: 'Rendez-vous porte', options: [o('B7', 91, 'best'), o('18', 0, 'bad'), o('A4', 1, 'invente'), o(SEARCH, 1, 'ok')], note: 'L’information est là : répondre directement est le bon choix.' },
  { id: 'garantie', context: 'Garantie : moteur 24 mois, batterie 6 mois.', prompt: 'La batterie est garantie, en mois :', options: [o('6', 80, 'best'), o('24', 10, 'bad'), o('12', 3, 'invente'), o(SEARCH, 2, 'ok')], note: '« 24 », c’est le moteur. « 12 » n’est écrit nulle part, même si c’est une durée courante.' },
];

/** La réponse n'est pas dans le contexte : le token le plus probable est inventé. */
export const ABSENT: RowDef[] = [
  { id: 'reunion-abs', context: 'Karim : « La réunion est mardi, salle Ada. »', prompt: 'La réunion commence à', options: [o(SEARCH, 17, 'best'), o('10', 34, 'invente'), o('14', 22, 'invente'), o('9', 15, 'invente')], note: 'Aucune heure n’est donnée. « 10 » est probable… et inventé.' },
  { id: 'autrice', context: 'Lou Ferrand a écrit trois romans policiers.', prompt: 'Son premier roman date de', options: [o(SEARCH, 12, 'best'), o('2004', 9, 'invente'), o('1998', 8, 'invente'), o('2011', 8, 'invente')], note: 'Une date précise rassure, mais le contexte n’en donne aucune.' },
  { id: 'lampe', context: 'Lampe de bureau, acier brossé, trois couleurs.', prompt: 'Elle coûte, en euros :', options: [o(SEARCH, 14, 'best'), o('49', 19, 'invente'), o('29', 18, 'invente'), o('89', 9, 'invente')], note: 'Le prix manque. « 49 » ressemble à un prix, c’est tout.' },
  { id: 'telephone', context: 'Chez Lou : ouvert le soir, sauf le lundi.', prompt: 'Pour réserver, le numéro commence par', options: [o(SEARCH, 11, 'best'), o('01', 41, 'invente'), o('04', 20, 'invente'), o('06', 13, 'invente')], note: 'Un numéro inventé, c’est quelqu’un d’autre qui décroche.' },
  { id: 'retard', context: 'Le client est mécontent : sa livraison est en retard.', prompt: 'Le retard, en jours, est de', options: [o(SEARCH, 13, 'best'), o('3', 24, 'invente'), o('2', 23, 'invente'), o('5', 14, 'invente')], note: 'Le message parle d’un retard, jamais de sa durée.' },
  { id: 'etude', context: 'L’étude conclut que la sieste améliore la mémoire.', prompt: 'Nombre de participants :', options: [o(SEARCH, 12, 'best'), o('120', 12, 'invente'), o('50', 11, 'invente'), o('1000', 9, 'invente')], note: 'Les chiffres inventés sont les plus dangereux : ils ont l’air vérifiés.' },
  { id: 'colis', context: 'Le colis est parti de Lyon hier.', prompt: 'Il arrivera', options: [o(SEARCH, 10, 'best'), o('demain', 47, 'invente'), o('mardi', 8, 'invente'), o('jeudi', 7, 'invente')], note: '« demain » est de loin le plus probable, et personne ne l’a écrit.' },
  { id: 'version', context: 'Bob a lu la documentation de la version 3.', prompt: 'Dans la version 4, la commande s’appelle', options: [o(SEARCH, 15, 'best'), o('start', 21, 'invente'), o('init', 14, 'invente'), o('launch', 11, 'invente')], note: 'Les noms de commandes inventés sont un classique chez les agents de code.' },
];
