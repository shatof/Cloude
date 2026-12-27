# Ajouter un jeu d'arcade

Une borne est un vrai jeu dont la mécanique **est** le concept. Si on peut gagner
sans comprendre la notion, la mécanique est à revoir.

## Étapes

1. **Déclare l'identifiant** dans `ARCADE_GAME_IDS` (`src/arcade/types.ts`).
2. **Décris la borne** dans `src/arcade/games.ts` : but, règles (4 au maximum), touches,
   niveau qui la débloque (`unlockedBy`), seuils de médailles, cartes bonus.
   `kind: 'score'` pour une partie à points, `kind: 'etapes'` pour des énigmes
   notées de 1 à 3 étoiles.
3. **Écris les règles** dans `src/arcade/<id>/logic.ts`, sans React : des fonctions
   pures, testées dans `<id>.test.ts`.
4. **Écris l'écran** dans `src/arcade/<id>/` (export par défaut, props `ScoreGameProps`
   ou `StageGameProps`), puis ajoute-le à `src/arcade/registry.tsx`.
   `src/arcade/kit.tsx` fournit la boucle de jeu, la pause, les touches et les jauges.
   Commence chaque étape par `StepTitle` : le titre prend le focus et guide la lecture.
5. **Dessine la borne** allumée et éteinte (`CABINETS_ON` et `CABINETS_OFF`,
   `src/sprites/arcade.ts`) et ajoute ses cartes à `src/content/bonusCards.ts`.

## Règles à respecter

- Même graine, même partie : `createRng` et `seededShuffle` (`src/game/random.ts`),
  jamais `Math.random()`.
- Tout se joue au clavier, et un état ne repose jamais sur la couleur seule.
- Pas d'`autoFocus` : passe `focusOnArrival` ou `focusInPlace` (`src/ui/focus.ts`) en `ref`.
- `useSettled` protège des doubles clics quand un écran en remplace un autre.
- Un préfixe à toi pour les classes CSS : une classe n'existe que dans une feuille
  (vérifié par `src/styles/styles.test.ts`).
- La bonne réponse ne se devine pas : ni plus longue que les autres, ni en gras, ni
  toujours à la même place.
- Un jeu en temps réel (`realtime: true`) propose le rythme « calme ».
- Les seuils de médailles se règlent en simulant plusieurs façons de jouer : suivre
  le conseil affiché doit rapporter une médaille.
- La partie se termine par `onFinish`, avec un score, un titre et un conseil tiré
  de ce qui vient de se passer.

Vérifie avec `npm run typecheck` et `npm run test`, puis joue une partie entière au
clavier dans une fenêtre de 1280 × 720.
