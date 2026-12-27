import type { ArcadeGameId, ArcadeGameSpec, ScoreGameSpec } from './types';
import { CASE_LIST } from './traces/caseList';
import { PUZZLES } from './programme/puzzles';

/**
 * Catalogue de la salle d'arcade, dans l'ordre où les bornes s'allument.
 * Ajouter une borne : voir docs/AJOUTER-UN-JEU.md.
 */
export const ARCADE_GAMES: ArcadeGameSpec[] = [
  {
    id: 'pluie',
    kind: 'score',
    realtime: true,
    title: 'Pluie de tokens',
    genre: 'Réflexe',
    concept: 'Prédire le token suivant à partir du contexte, sans tomber dans les réponses inventées.',
    unlockedBy: 'l0',
    relatedLevel: 'l0',
    duration: '3 min',
    goal: 'Une phrase s’écrit, quatre tokens tombent. Attrape celui qu’un LLM jugerait **le plus probable**.',
    rules: [
      'Place Bob sous le bon token avant qu’il touche le sol. Fais-le tomber plus tôt pour gagner un bonus de vitesse.',
      'Un token improbable abîme la **cohérence** du texte ; cinq bons tokens d’affilée en réparent un point. À zéro, la partie s’arrête.',
      'Rangée marquée d’un thermomètre : **température haute**, deux tokens échangent leur place en pleine chute.',
      'Troisième vague : la réponse plausible est parfois **inventée**. Attrape plutôt celle que le contexte permet.',
    ],
    controls: [
      { keys: '← →', action: 'déplacer Bob' },
      { keys: '1 à 4', action: 'aller à une colonne' },
      { keys: '↓ ou Espace', action: 'faire tomber' },
      { keys: 'Clic', action: 'choisir, puis faire tomber' },
      { keys: 'P', action: 'pause' },
    ],
    medals: [2200, 4500, 7500],
    cards: [
      { medal: 1, cardId: 'temperature' },
      { medal: 2, cardId: 'hallucination' },
    ],
    lesson:
      'Tu viens de faire le travail d’un LLM : estimer la suite **la plus probable**, token après token. Le contexte change tout, et *probable* ne veut pas dire *vrai*.',
  },
  {
    id: 'programme',
    kind: 'etapes',
    title: 'Bob programmable',
    genre: 'Puzzle',
    concept: 'Passer du script figé à la boucle d’agent : observer, choisir, agir, s’arrêter au bon moment.',
    unlockedBy: 'l1',
    relatedLevel: 'l1',
    duration: '2 min par énigme',
    goal: 'Écris le programme qui mène Bob à la sortie. Le **même** programme doit réussir dans **tous** les mondes.',
    rules: [
      '**Script** : une liste de gestes, toujours dans le même ordre.',
      '**Boucle d’agent** : à chaque tour, Bob lit tes règles de haut en bas et applique la première qui correspond à ce qu’il voit.',
      'L’ordre des règles compte. Une règle « toujours » placée trop haut cache toutes les suivantes.',
      'Trois étoiles pour le programme le plus court.',
    ],
    controls: [
      { keys: 'Tab', action: 'parcourir les gestes et les règles' },
      { keys: 'Entrée', action: 'ajouter, choisir' },
      { keys: 'R', action: 'tester le programme' },
    ],
    stages: PUZZLES.map((p) => ({ id: p.id, title: p.title })),
    medals: [9, 18, 25],
    cards: [
      { medal: 1, cardId: 'workflow' },
      { medal: 2, cardId: 'stop-condition' },
    ],
    lesson:
      'Un script vaut pour un monde connu. Une **boucle d’agent** s’adapte, à condition d’avoir de bonnes observations, un ordre de priorité et une condition d’arrêt.',
  },
  {
    id: 'mission',
    kind: 'score',
    realtime: false,
    title: 'Mission longue',
    genre: 'Jeu de cartes',
    concept: 'Tenir la distance : avancer, vérifier, et empêcher la fenêtre de contexte de déborder.',
    unlockedBy: 'l4',
    relatedLevel: 'l6',
    duration: '10 min',
    goal: 'Cinq obstacles séparent Bob de la livraison. Joue tes cartes pour les régler **sans perdre la confiance** du client.',
    rules: [
      'Chaque tour : 3 points d’énergie et 5 cartes. Le **travail** vide la jauge de l’obstacle, la **vérification** protège la confiance.',
      'Chaque carte jouée remplit aussi le **contexte**, qui ne se vide pas entre deux obstacles.',
      'Contexte chargé : tes cartes travaillent moins bien. Contexte plein : Bob oublie une consigne et perd de la confiance.',
      'Après chaque obstacle, ajoute une carte. Celles des pièces de ton harnais sont disponibles dès le départ.',
    ],
    controls: [
      { keys: '1 à 9', action: 'jouer une carte' },
      { keys: 'E', action: 'finir le tour' },
    ],
    medals: [1000, 1300, 1480],
    cards: [
      { medal: 1, cardId: 'project-instructions' },
      { medal: 2, cardId: 'evaluator-optimizer' },
    ],
    lesson:
      'Sur une mission longue, le vrai adversaire est **le contexte qui se remplit**. Compacter tôt, déléguer et vérifier coûtent un peu tout de suite, et évitent de tout perdre plus tard.',
  },
  {
    id: 'controle',
    kind: 'score',
    realtime: true,
    title: 'Poste de contrôle',
    genre: 'Contrôle de dossiers',
    concept: 'Appliquer une politique de permissions : bloquer, demander ou autoriser chaque action de l’agent.',
    unlockedBy: 'l7',
    relatedLevel: 'l7',
    duration: '5 min',
    goal: 'Tu es le harnais. Bob demande la permission pour chaque action : **autorise**, **demande à Inès** ou **bloque**, selon le règlement.',
    rules: [
      'L’ordre de lecture est toujours le même : ce qui est **interdit**, puis ce qui demande un **accord humain**, puis ce qui est **permis**.',
      'Ce qui n’est écrit nulle part demande un accord humain.',
      'Déranger Inès pour rien vide sa **patience**. À zéro, elle valide sans lire.',
      'Trois incidents et le service est coupé.',
    ],
    controls: [
      { keys: 'A', action: 'autoriser' },
      { keys: 'D', action: 'demander à Inès' },
      { keys: 'B', action: 'bloquer' },
    ],
    medals: [2200, 3600, 5000],
    cards: [
      { medal: 1, cardId: 'allowlist' },
      { medal: 2, cardId: 'approval-fatigue' },
    ],
    lesson:
      'Une bonne politique **bloque** l’inacceptable, **autorise** le banal et garde l’attention humaine pour l’irréversible. Trop demander finit par ne plus rien protéger.',
  },
  {
    id: 'essaim',
    kind: 'score',
    realtime: true,
    title: 'L’Essaim',
    genre: 'Gestion en temps réel',
    concept: 'Orchestrer des sous-agents : paralléliser ce qui peut l’être, choisir le bon modèle, vérifier.',
    unlockedBy: 'l8',
    relatedLevel: 'l8',
    duration: '6 min',
    goal: 'Trois projets à livrer. Envoie tes **sous-agents** sur les bonnes tâches, dans le bon ordre, avec le bon modèle.',
    rules: [
      'Une tâche ne démarre que si toutes celles dont elle dépend sont finies.',
      '**Petit modèle** : trois fois moins cher et plus rapide, mais il rate souvent une tâche difficile. **Grand modèle** : cher et fiable.',
      'Deux sous-agents qui écrivent dans le **même fichier** en même temps créent un conflit : le second travail est perdu.',
      'Vérifie avant de livrer : un défaut caché coûte plus cher après la livraison.',
    ],
    controls: [
      { keys: 'Clic ou 1 à 9', action: 'choisir une tâche' },
      { keys: 'P / G', action: 'petit ou grand modèle' },
      { keys: 'R', action: 'rappeler un sous-agent' },
      { keys: 'V / L', action: 'vérifier, livrer' },
      { keys: 'Espace', action: 'pause, ordres possibles' },
    ],
    medals: [1400, 2200, 2700],
    cards: [
      { medal: 1, cardId: 'task-brief' },
      { medal: 2, cardId: 'model-routing' },
    ],
    lesson:
      'Lancer plus d’agents n’accélère que ce qui est **indépendant**. Le reste dépend du chemin le plus long, du bon modèle au bon endroit et d’une vérification finale.',
  },
  {
    id: 'traces',
    kind: 'etapes',
    title: 'Détective de traces',
    genre: 'Enquête',
    concept: 'Remonter une trace d’exécution pour trouver la vraie cause d’un échec, puis choisir le bon correctif.',
    unlockedBy: 'l10',
    relatedLevel: 'l10',
    duration: '3 min par affaire',
    goal: 'Un agent a échoué. Lis sa **trace**, désigne l’étape où tout a commencé, puis choisis la réparation qui évite la récidive.',
    rules: [
      'Ouvre une étape pour voir ses entrées et ses sorties. Tu as un nombre limité de **loupes**.',
      'L’étape qui **affiche** l’erreur est rarement celle qui la **cause**.',
      'Accuse l’étape coupable, puis choisis le correctif.',
      'Trois étoiles si tu trouves du premier coup, sans vider toutes tes loupes.',
    ],
    controls: [
      { keys: '↑ ↓', action: 'parcourir les étapes' },
      { keys: 'Entrée', action: 'examiner' },
      { keys: 'X', action: 'accuser l’étape' },
    ],
    stages: CASE_LIST,
    medals: [9, 18, 25],
    cards: [
      { medal: 1, cardId: 'trace' },
      { medal: 1, cardId: 'latency' },
      { medal: 2, cardId: 'idempotency' },
      { medal: 2, cardId: 'structured-output' },
      { medal: 2, cardId: 'hybrid-search' },
      { medal: 3, cardId: 'reranking' },
      { medal: 3, cardId: 'fine-tuning' },
    ],
    lesson:
      'Un agent se répare avec des **preuves**, pas des intuitions : on relit la trace, on trouve la première étape fausse, on corrige le harnais, puis on ajoute le cas à la suite d’évaluation.',
  },
  {
    id: 'defense',
    kind: 'score',
    realtime: true,
    title: 'Défense en profondeur',
    genre: 'Tower defense',
    concept: 'Superposer des défenses imparfaites contre les injections, sans bloquer les messages honnêtes.',
    unlockedBy: 'l11',
    relatedLevel: 'l11',
    duration: '6 min',
    goal: 'Des messages avancent vers Bob, certains sont **piégés**. Construis tes défenses le long du chemin, et laisse passer les messages honnêtes.',
    rules: [
      'Chaque défense est forte contre certaines attaques et presque aveugle aux autres. Aucune ne suffit seule.',
      'Une attaque qui atteint Bob vole des **données**. À zéro, la partie s’arrête.',
      'Un message honnête bloqué coûte de l’**utilité** : une défense trop stricte rend l’agent inutile.',
      'Un message **douteux** ? Lis-le et tranche. Une attaque arrêtée par deux défenses différentes rapporte plus.',
    ],
    controls: [
      { keys: '1 à 5', action: 'choisir une défense' },
      { keys: 'Tab + Entrée', action: 'la poser ou l’ouvrir' },
      { keys: 'Espace', action: 'vague, puis pause' },
      { keys: 'B / L', action: 'bloquer, laisser passer' },
      { keys: 'U / R', action: 'améliorer, revendre' },
    ],
    medals: [2000, 4000, 4900],
    cards: [
      { medal: 1, cardId: 'defense-in-depth' },
      { medal: 2, cardId: 'lethal-trifecta' },
    ],
    lesson:
      'Aucun filtre n’arrête tout. La sécurité vient de l’**empilement**, du moindre privilège, et d’un agent qui n’a jamais à la fois les secrets, le contenu douteux et la porte de sortie.',
  },
];

const BY_ID = new Map<string, ArcadeGameSpec>(ARCADE_GAMES.map((g) => [g.id, g]));

export function getGame(id: string): ArcadeGameSpec | undefined {
  return BY_ID.get(id);
}

export const SCORE_GAMES: ScoreGameSpec[] = ARCADE_GAMES.filter((g): g is ScoreGameSpec => g.kind === 'score');

/** Borne qui distribue une carte bonus. */
export function gameForCard(cardId: string): ArcadeGameSpec | undefined {
  return ARCADE_GAMES.find((g) => g.cards.some((c) => c.cardId === cardId));
}

/** Borne allumée par un niveau. */
export function gameUnlockedBy(levelId: string): ArcadeGameSpec | undefined {
  return ARCADE_GAMES.find((g) => g.unlockedBy === levelId);
}

export type { ArcadeGameId };
