import type { TutorEntry } from './types';

/** Questions auxquelles le tuteur hors-ligne sait répondre partout dans le jeu. */
export const GLOBAL_TUTOR_ENTRIES: TutorEntry[] = [
  {
    id: 'g-brain',
    question: 'Pourquoi ton cerveau ne change-t-il jamais ?',
    keywords: ['cerveau', 'modele', 'change', 'changer', 'jamais', 'intelligent', 'meilleur', 'ameliorer', 'bob'],
    answer:
      'C’est le cœur du jeu : pour obtenir un meilleur agent, on n’a pas toujours besoin d’un meilleur modèle. À modèle égal, le harnais fait une énorme différence : boucle, outils, mémoire, permissions, vérifications… Chaque niveau t’apprend une pièce de harnais et la fixe sur moi. Mon cerveau reste exactement le même, du niveau 0 au boss final. On ne rend pas le cerveau plus intelligent : on lui construit un meilleur harnais.',
  },
  {
    id: 'g-game',
    question: 'Comment fonctionne GitGudAI ?',
    keywords: ['jeu', 'comment', 'fonctionne', 'marche', 'jouer', 'xp', 'niveau', 'niveaux', 'etape', 'etapes', 'regles', 'gitgudai'],
    answer:
      'Chaque niveau suit cinq étapes : j’échoue à une tâche (le problème), tu découvres le concept qui règle ça (3 écrans maximum), tu le manipules dans un mini-jeu, tu affrontes un boss (un quiz expliqué), puis tu gagnes une pièce de harnais, des cartes de glossaire et de l’XP. Certains niveaux allument aussi une borne dans la salle d’arcade. Tes progrès sont sauvegardés dans ce navigateur.',
  },
  {
    id: 'g-arcade',
    question: 'À quoi sert la salle d’arcade ?',
    keywords: ['arcade', 'borne', 'bornes', 'medaille', 'medailles', 'trophee', 'trophees', 'defi', 'record', 'serie'],
    answer:
      'À pratiquer les concepts en jouant. Sept bornes : réflexe, puzzle, cartes, contrôle de dossiers, gestion en temps réel, enquête et tower defense. Chacune s’allume quand tu termines un niveau précis. Une médaille rapporte de l’XP et souvent une carte bonus. Chaque jour, un défi t’attend : finir la partie prolonge ta série.',
  },
  {
    id: 'g-boss',
    question: 'Comment battre un boss ?',
    keywords: ['boss', 'combat', 'pouvoir', 'pouvoirs', 'pv', 'sablier', 'battre', 'perdre', 'quiz'],
    answer:
      'Une bonne réponse lui retire un point de vie, une erreur m’en retire un. Certaines pièces de mon harnais t’aident une fois par combat : la boucle permet de retenter après une erreur, le sablier écarte deux mauvaises réponses, la mémoire rouvre tes notes. Trois bonnes réponses d’affilée rechargent un pouvoir. Chaque réponse est expliquée, alors une défaite sert aussi à apprendre.',
  },
  {
    id: 'g-hybrid',
    question: 'C’est quoi, la recherche hybride ?',
    keywords: ['hybride', 'recherche hybride', 'mot exact', 'mots exacts', 'mots cles', 'motscles', 'reference', 'references', 'bm25'],
    answer:
      'Deux recherches lancées ensemble, puis réunies. La première compare le sens : elle comprend « un truc pour ne plus avoir froid ». La seconde cherche le mot exact : elle retrouve « KX-4410 » sans la confondre avec KX-4401. Le sens seul rate souvent les références, les noms et les codes. Le mot exact seul rate les synonymes. On garde le meilleur des deux listes, et seulement ça entre dans mon contexte. À essayer dans l’arcade : Détective de traces, affaire 7.',
  },
  {
    id: 'g-latency',
    question: 'Pourquoi un agent est-il parfois lent ?',
    keywords: ['latence', 'la latence', 'lent', 'lente', 'lents', 'lenteur', 'vitesse', 'attente', 'attendre', 'accelerer', 'streaming'],
    answer:
      'Parce que chaque tour de boucle prend du temps : le modèle écrit, l’outil travaille, et on recommence. Le délai entre la demande et la réponse s’appelle la latence. Avant de l’accuser, lis la trace : elle montre où passent les secondes. Ensuite, lance en même temps les appels indépendants, raccourcis le contexte, garde en cache le début du prompt. Tu peux aussi afficher la réponse au fil de l’écriture : le total ne change pas, mais on attend moins le premier mot. À essayer dans l’arcade : Détective de traces, affaire 8.',
  },
  {
    id: 'g-finetuning',
    question: 'Et si on réentraînait le modèle ?',
    keywords: ['finetuning', 'le finetuning', 'du finetuning', 'fine tuning', 'finetuner', 'affinage', 'reentrain', 'reentrainer', 'reentrainement', 'entrainer', 'distillation'],
    answer:
      'C’est possible : on lui montre beaucoup d’exemples choisis, et ses réglages internes (ses poids) s’ajustent. On appelle ça le fine-tuning, ou affinage. C’est utile pour fixer un ton, un format ou un geste très répété. C’est un mauvais moyen de lui apprendre des faits : un prix change, et il récite l’ancien. Pour les faits, on cherche le bon document et on le place dans le contexte. Et le harnais reste indispensable : même réentraîné, un modèle n’a ni outils ni mémoire tant qu’on ne les branche pas. À essayer dans l’arcade : Détective de traces, affaire 9.',
  },
  {
    id: 'g-review',
    question: 'À quoi sert le mode révision ?',
    keywords: ['revision', 'reviser', 'revoir', 'flashcard', 'flashcards', 'carte', 'cartes', 'leitner', 'memoriser'],
    answer:
      'Il transforme tes cartes de glossaire en flashcards : définition, analogie, idée reçue à démonter. Tu réponds de tête, tu retournes la carte et tu dis honnêtement si tu savais. Les cartes bien sues reviennent de moins en moins souvent (méthode des boîtes de Leitner). Une carte qui atteint la dernière boîte est maîtrisée et rapporte de l’XP.',
  },
  {
    id: 'g-ai',
    question: 'Peut-on connecter une vraie IA ?',
    keywords: ['ia', 'connecter', 'connexion', 'api', 'cle', 'vraie', 'reelle', 'claude', 'anthropic', 'mistral', 'llm'],
    answer:
      'Oui, en option, dans les Réglages : avec ta propre clé API (Mistral AI ou Anthropic), le tuteur (moi !), l’évaluation du boss final et le labo d’injection du niveau 11 utilisent un vrai modèle. Sans connexion, ils répondent avec des réponses préparées à l’avance. Le reste du jeu, scores et XP compris, ne dépend jamais de l’IA : il est entièrement simulé.',
  },
];

export const GLOBAL_SUGGESTIONS = ['g-brain', 'g-game'];
