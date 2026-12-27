import type { RichText } from '../../content/types';
import type { Move, Observation, Program, ProgramMode, WorldDef } from './logic';

export interface Puzzle {
  id: string;
  title: string;
  /** Ce qu'on attend de Bob. */
  brief: RichText;
  modes: ProgramMode[];
  worlds: WorldDef[];
  /** Indice d'un monde masqué tant que les autres ne sont pas réussis (jeu de test caché). */
  hiddenWorld?: number;
  observations: Observation[];
  moves: Move[];
  /** Nombre maximal de lignes dans le programme. */
  slots: number;
  /** Longueur du programme de référence (3 étoiles). */
  par: number;
  /** Piste affichée après deux échecs. */
  hint: RichText;
  /** Ce que l'énigme vient de montrer. */
  lesson: RichText;
  /** Programme de référence : prouve par les tests que l'énigme a une solution. */
  solution: Program;
}

const script = (...steps: Move[]): Program => ({ mode: 'script', steps, rules: [] });
const boucle = (...rules: [Observation, Move][]): Program => ({
  mode: 'boucle',
  steps: [],
  rules: rules.map(([when, then]) => ({ when, then })),
});

export const PUZZLES: Puzzle[] = [
  {
    id: 'p1',
    title: 'Le script',
    brief: 'Un seul monde, toujours le même. Écris la liste de gestes qui mène Bob à la sortie.',
    modes: ['script'],
    worlds: [{ name: 'Le bureau', rows: ['#######', '#>..###', '###.###', '###..E#', '#######'], maxSteps: 14 }],
    observations: [],
    moves: ['avancer', 'droite', 'gauche'],
    slots: 10,
    par: 8,
    hint: 'Suis le couloir du doigt : avance jusqu’au mur, tourne à droite, descends, puis tourne à gauche vers la sortie.',
    lesson:
      'Tu viens d’écrire un **script** (on dit aussi *workflow*) : des gestes fixés d’avance. C’est rapide, prévisible et bon marché, tant que le monde ne change pas.',
    solution: script('avancer', 'avancer', 'droite', 'avancer', 'avancer', 'gauche', 'avancer', 'avancer'),
  },
  {
    id: 'p2',
    title: 'Deux couloirs',
    brief: 'La sortie n’est plus toujours au même endroit. Le **même** programme doit réussir dans les deux mondes.',
    modes: ['script', 'boucle'],
    worlds: [
      { name: 'Sortie proche', rows: ['#########', '#>..E...#', '#########'], maxSteps: 14 },
      { name: 'Sortie lointaine', rows: ['#########', '#>.....E#', '#########'], maxSteps: 14 },
    ],
    observations: ['sortie-ici', 'toujours'],
    moves: ['avancer', 'terminer'],
    slots: 8,
    par: 2,
    hint: 'Aucun script ne peut marcher : il faudrait avancer de 3 cases ici et de 6 là. Passe en **boucle d’agent** et dis à Bob quoi faire *quand* il est sur la sortie.',
    lesson:
      'Voilà un **agent** : à chaque tour, il observe, choisit, agit. Deux règles remplacent une infinité de scripts, et la **condition d’arrêt** lui dit quand la mission est finie.',
    solution: boucle(['sortie-ici', 'terminer'], ['toujours', 'avancer']),
  },
  {
    id: 'p3',
    title: 'Le virage',
    brief: 'Les couloirs tournent, jamais au même endroit. Bob doit s’en rendre compte tout seul.',
    modes: ['script', 'boucle'],
    worlds: [
      { name: 'Virage court', rows: ['########', '#>..####', '###.####', '###E####', '########'], maxSteps: 16 },
      { name: 'Virage long', rows: ['########', '#>.....#', '######.#', '######E#', '########'], maxSteps: 16 },
      { name: 'Double virage', rows: ['########', '#>....##', '#####.##', '#E....##', '########'], maxSteps: 20 },
    ],
    observations: ['sortie-ici', 'mur-devant', 'toujours'],
    moves: ['avancer', 'droite', 'gauche', 'terminer'],
    slots: 6,
    par: 3,
    hint: 'Quand Bob voit un mur devant lui, avancer ne sert à rien. Quelle règle placer **avant** « avancer » ?',
    lesson:
      'Bob ne connaît pas le plan : il réagit à ses **observations**. C’est la boucle percevoir, raisonner, agir, observer du niveau 1.',
    solution: boucle(['sortie-ici', 'terminer'], ['mur-devant', 'droite'], ['toujours', 'avancer']),
  },
  {
    id: 'p4',
    title: 'La porte et le fichier',
    brief: 'Bob a deux outils de plus : **ouvrir** et **prendre**. Il doit sortir avec le fichier.',
    modes: ['boucle'],
    worlds: [
      { name: 'Porte puis fichier', rows: ['#########', '#>.D.F.E#', '#########'], maxSteps: 16 },
      { name: 'Fichier puis porte', rows: ['#######', '#>.F.##', '####.##', '####D##', '####E##', '#######'], maxSteps: 18 },
      { name: 'Deux portes', rows: ['########', '#>D.F.##', '#####.##', '#E.D..##', '########'], maxSteps: 24 },
    ],
    observations: ['sortie-ici', 'fichier-ici', 'porte-devant', 'mur-devant', 'toujours'],
    moves: ['avancer', 'droite', 'gauche', 'prendre', 'ouvrir', 'terminer'],
    slots: 7,
    par: 5,
    hint: 'Une règle par situation : sortie, fichier, porte, mur, et le cas par défaut.',
    lesson:
      'Chaque outil a **son bon moment**. Un outil sans règle pour s’en servir ne sert à rien : c’est tout l’enjeu d’une bonne description d’outil.',
    solution: boucle(
      ['sortie-ici', 'terminer'],
      ['fichier-ici', 'prendre'],
      ['porte-devant', 'ouvrir'],
      ['mur-devant', 'droite'],
      ['toujours', 'avancer'],
    ),
  },
  {
    id: 'p5',
    title: 'Le monde caché',
    brief: 'Deux mondes connus, et un **troisième que tu ne verras qu’au moment du test**. Prévois l’imprévu.',
    modes: ['boucle'],
    worlds: [
      { name: 'Connu : l’équerre', rows: ['########', '#>...###', '####.###', '####.###', '####E###', '########'], maxSteps: 18 },
      { name: 'Connu : le crochet', rows: ['########', '#>.....#', '######.#', '#E.....#', '########'], maxSteps: 24 },
      { name: 'Caché : l’escalier', rows: ['########', '#>..####', '###..###', '####..##', '#####E##', '########'], maxSteps: 24 },
    ],
    hiddenWorld: 2,
    observations: ['sortie-ici', 'mur-devant', 'libre-devant', 'libre-droite', 'libre-gauche', 'toujours'],
    moves: ['avancer', 'droite', 'gauche', 'terminer'],
    slots: 6,
    par: 4,
    hint: 'Dans les mondes connus, tous les virages vont à droite. Rien ne le garantit ailleurs : fais **regarder** Bob à droite avant de tourner, et prévois le cas contraire.',
    lesson:
      'Réussir les exemples connus ne prouve rien : ton programme peut les avoir appris par cœur. On évalue un agent sur des **cas qu’il n’a jamais vus** (niveau 10).',
    solution: boucle(['sortie-ici', 'terminer'], ['libre-devant', 'avancer'], ['libre-droite', 'droite'], ['toujours', 'gauche']),
  },
  {
    id: 'p6',
    title: 'La main droite',
    brief: 'De vrais labyrinthes, avec des carrefours et des impasses. Nouveau geste : **tourner et avancer** d’un seul coup.',
    modes: ['boucle'],
    worlds: [
      { name: 'Carrefours', rows: ['#########', '#>......#', '###.#.#.#', '#E..#.#.#', '###.#.#.#', '#...#...#', '#########'], maxSteps: 40 },
      { name: 'Impasse', rows: ['#########', '#>..#####', '#.#.#...#', '#.#...#.#', '#.#####.#', '#..#E...#', '#########'], maxSteps: 60 },
      { name: 'Spirale', rows: ['#########', '#>..#..E#', '###.#.###', '#...#...#', '#.#####.#', '#.......#', '#########'], maxSteps: 50 },
    ],
    observations: ['sortie-ici', 'mur-devant', 'libre-devant', 'libre-droite', 'libre-gauche', 'toujours'],
    moves: ['avancer', 'droite', 'gauche', 'virer-droite', 'virer-gauche', 'terminer'],
    slots: 6,
    par: 4,
    hint: 'Garde une main sur le mur de droite : si la voie est libre à droite, prends-la ; sinon tout droit ; sinon tourne à gauche.',
    lesson:
      'Quatre règles suffisent pour des labyrinthes jamais vus. Une bonne **stratégie générale** vaut mieux qu’une longue liste de cas particuliers.',
    solution: boucle(
      ['sortie-ici', 'terminer'],
      ['libre-droite', 'virer-droite'],
      ['libre-devant', 'avancer'],
      ['toujours', 'gauche'],
    ),
  },
  {
    id: 'p7',
    title: 'La pièce vide',
    brief: 'Plus de couloirs : une grande pièce, et la sortie au milieu. Bob reçoit une **mémoire** : il reconnaît les cases où il est déjà passé.',
    modes: ['boucle'],
    worlds: [
      { name: 'La salle de réunion', rows: ['#######', '#>....#', '#.....#', '#..E..#', '#.....#', '#.....#', '#######'], maxSteps: 60 },
      { name: 'Le gymnase', rows: ['########', '#>.....#', '#......#', '#.E....#', '#......#', '########'], maxSteps: 60 },
      { name: 'Le couloir large', rows: ['#########', '#>......#', '#.....E.#', '#.......#', '#########'], maxSteps: 60 },
    ],
    observations: ['sortie-ici', 'mur-devant', 'vu-devant', 'libre-droite', 'libre-gauche', 'toujours'],
    moves: ['avancer', 'droite', 'gauche', 'virer-droite', 'virer-gauche', 'terminer'],
    slots: 7,
    par: 4,
    hint: 'Sans mémoire, Bob longe les murs pour toujours. Et si une case **déjà visitée** comptait comme un mur ? Il tournerait de plus en plus près du centre.',
    lesson:
      'Sans mémoire, un agent refait le même tour à l’infini. Noter **ce qui est déjà fait** transforme une boucle stérile en exploration (niveau 5).',
    solution: boucle(['sortie-ici', 'terminer'], ['mur-devant', 'droite'], ['vu-devant', 'droite'], ['toujours', 'avancer']),
  },
  {
    id: 'p8',
    title: 'Fini, vraiment ?',
    brief: 'La sortie arrive parfois **avant** le fichier. Être arrivé ne veut pas dire avoir fini : Bob doit vérifier avant de s’arrêter.',
    modes: ['boucle'],
    worlds: [
      { name: 'Aller-retour', rows: ['##########', '#>..E...F#', '##########'], maxSteps: 30 },
      { name: 'Autour du coin', rows: ['########', '#>.E..##', '#####.##', '#####F##', '########'], maxSteps: 30 },
      { name: 'Dans l’ordre', rows: ['########', '#>.F..##', '#####.##', '###E..##', '########'], maxSteps: 30 },
    ],
    observations: ['sortie-ici', 'mission-prete', 'fichier-ici', 'mur-devant', 'libre-devant', 'libre-droite', 'toujours'],
    moves: ['avancer', 'droite', 'gauche', 'prendre', 'terminer'],
    slots: 7,
    par: 5,
    hint: 'Remplace « sortie sur cette case » par une condition plus exigeante. Pour le demi-tour, pense au programme du monde caché.',
    lesson:
      'Un agent sans vérification annonce volontiers « c’est fait » trop tôt. Une bonne condition d’arrêt **vérifie le résultat**, elle ne se fie pas à l’impression d’être arrivé (niveau 7).',
    solution: boucle(
      ['mission-prete', 'terminer'],
      ['fichier-ici', 'prendre'],
      ['libre-devant', 'avancer'],
      ['libre-droite', 'droite'],
      ['toujours', 'gauche'],
    ),
  },
  {
    id: 'p9',
    title: 'Budget serré',
    brief: 'La totale : portes, fichiers, labyrinthe… et un **budget de tours** qui ne pardonne pas. Chaque tour coûte des tokens.',
    modes: ['boucle'],
    worlds: [
      {
        name: 'Les archives',
        rows: ['##########', '#F..D..E##', '#.########', '#.......##', '#.#####.##', '#^#####.##', '##########'],
        maxSteps: 22,
      },
      {
        name: 'La réserve',
        rows: ['##########', '#E...#####', '####.#####', '#>FD.....#', '####.###.#', '#....###.#', '##########'],
        maxSteps: 22,
      },
    ],
    observations: ['sortie-ici', 'fichier-ici', 'porte-devant', 'libre-devant', 'libre-droite', 'libre-gauche', 'toujours'],
    moves: ['avancer', 'droite', 'gauche', 'virer-droite', 'virer-gauche', 'prendre', 'ouvrir', 'terminer'],
    slots: 8,
    par: 6,
    hint: 'La main droite marche, mais elle visite tout. Compare avec la main **gauche** : même résultat, moins de tours.',
    lesson:
      'Deux agents corrects n’ont pas le même coût. **Nombre de tours × taille du contexte** : voilà la facture. Un budget oblige à choisir la stratégie sobre.',
    solution: boucle(
      ['sortie-ici', 'terminer'],
      ['fichier-ici', 'prendre'],
      ['porte-devant', 'ouvrir'],
      ['libre-gauche', 'virer-gauche'],
      ['libre-devant', 'avancer'],
      ['toujours', 'droite'],
    ),
  },
];

export function getPuzzle(id: string): Puzzle | undefined {
  return PUZZLES.find((p) => p.id === id);
}
