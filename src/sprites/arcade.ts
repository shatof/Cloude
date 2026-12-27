import type { ArcadeGameId, Medal } from '../arcade/types';
import { PixelGrid, spriteFromRows, type Sprite } from './pixel';

/** Sprites de la salle d'arcade : bornes, médailles, moquette et mini-Bob. */

/* ------------------------------------------------------------------ */
/* Mini-Bob (12 × 12), pour les plateaux de jeu                         */
/* ------------------------------------------------------------------ */

const MINI_ROWS = [
  '..krorrk..',
  '.kiiiiiik.',
  'kinnnnnnik',
  'kincnncnik',
  'kincnncnik',
  'kinnnnnnik',
  'kinnccnnik',
  '.kiiiiiik.',
  '..kkkkkk..',
];

export const BOB_MINI: Sprite = new PixelGrid(12, 12).stamp(MINI_ROWS, 1, 1).toSprite();

/* ------------------------------------------------------------------ */
/* Scènes affichées sur l'écran des bornes (20 × 14)                    */
/* ------------------------------------------------------------------ */

const SCENE_W = 20;
const SCENE_H = 14;

function scene(draw: (g: PixelGrid) => void, bg = 'k'): Sprite {
  const g = new PixelGrid(SCENE_W, SCENE_H).rect(0, 0, SCENE_W, SCENE_H, bg);
  draw(g);
  return g.toSprite();
}

const TINY_BOB = ['.rorr.', 'iiiiii', 'icnnci', 'iiiiii'];

export const SCENES: Record<ArcadeGameId, Sprite> = {
  pluie: scene((g) => {
    g.rect(1, 1, 4, 3, 's').rect(6, 5, 4, 3, 'l').rect(11, 2, 4, 3, 'y').rect(16, 6, 3, 3, 'o');
    g.hline(1, 4, 0, 'n').hline(6, 9, 4, 'n').hline(11, 14, 1, 'n').hline(16, 18, 5, 'n');
    g.stamp(TINY_BOB, 6, 9).hline(0, 19, 13, 'm');
  }, 'n'),
  programme: scene((g) => {
    for (let x = 0; x < 20; x += 4) g.vline(x, 0, 13, 'n');
    for (let y = 1; y < 14; y += 4) g.hline(0, 19, y, 'n');
    g.rect(1, 9, 8, 2, 't').rect(7, 3, 2, 8, 't').rect(7, 3, 7, 2, 't');
    g.stamp(['yyy', 'yy.', 'y..', 'y..'], 15, 1);
    g.stamp(['.r.', 'iii', 'cnc', 'iii'], 1, 8);
  }),
  mission: scene((g) => {
    g.rect(2, 4, 6, 8, 'w').rect(3, 5, 4, 3, 's').hline(3, 6, 9, 'i').hline(3, 5, 10, 'i');
    g.rect(12, 4, 6, 8, 'w').rect(13, 5, 4, 3, 'o').hline(13, 16, 9, 'i').hline(13, 15, 10, 'i');
    g.rect(6, 2, 8, 10, 'k').rect(7, 2, 6, 9, 'y').rect(8, 3, 4, 3, 'l').hline(8, 11, 7, 'o').hline(8, 10, 9, 'o');
  }, 'p'),
  controle: scene((g) => {
    g.rect(3, 3, 9, 9, 'w').hline(4, 10, 5, 'i').hline(4, 9, 7, 'i').hline(4, 10, 9, 'i');
    g.stamp(['..rr..', '..rr..', '.rrrr.', 'rrrrrr'], 12, 2);
    g.stamp(['r....r', '.r..r.', '..rr..', '.r..r.', 'r....r'], 12, 7);
  }, 't'),
  essaim: scene((g) => {
    for (const [x, y] of [[2, 1], [15, 1], [2, 10], [15, 10]] as const) {
      g.stamp(['i.i', 'ccc', '.i.'], x, y);
    }
    g.set(6, 4, 'm').set(7, 5, 'm').set(13, 4, 'm').set(12, 5, 'm').set(6, 9, 'm').set(7, 8, 'm').set(13, 9, 'm').set(12, 8, 'm');
    g.rect(8, 5, 4, 4, 'y').rect(9, 6, 2, 2, 'o');
  }, 'n'),
  traces: scene((g) => {
    g.hline(1, 12, 2, 's').hline(3, 7, 4, 'l').hline(6, 14, 6, 'l').hline(9, 11, 8, 'r').hline(11, 17, 10, 'l');
    g.ring(10.5, 8.5, 4, 1, 'y').set(14, 11, 'y').set(15, 12, 'y').set(16, 13, 'y');
  }),
  defense: scene((g) => {
    g.rect(0, 5, 20, 4, 'd');
    g.stamp(['.x.', 'xxx', 'x.x'].map((r) => r.replace(/x/g, 'r')), 2, 6).stamp(['rr', 'rr'], 8, 6);
    g.rect(5, 1, 3, 4, 'i').hline(5, 7, 0, 'w').rect(12, 1, 3, 4, 'i').hline(12, 14, 0, 'w');
    g.rect(8, 9, 3, 4, 'i').hline(8, 10, 9, 'w');
    g.set(6, 5, 'c').set(6, 6, 'c').set(13, 5, 'c').set(13, 6, 'c');
    g.stamp(['.r.', 'iii', 'cnc', 'iii'], 16, 5);
  }),
};

/* ------------------------------------------------------------------ */
/* Bornes (32 × 52)                                                     */
/* ------------------------------------------------------------------ */

interface CabinetColors {
  body: string;
  light: string;
  dark: string;
  marquee: string;
}

export const CABINET_COLORS: Record<ArcadeGameId, CabinetColors> = {
  pluie: { body: 'b', light: 's', dark: 'n', marquee: 'c' },
  programme: { body: 'g', light: 'l', dark: 't', marquee: 'l' },
  mission: { body: 'p', light: 'r', dark: 'k', marquee: 'y' },
  controle: { body: 't', light: 'g', dark: 'n', marquee: 'w' },
  essaim: { body: 'o', light: 'y', dark: 'r', marquee: 'y' },
  traces: { body: 'n', light: 'b', dark: 'k', marquee: 's' },
  defense: { body: 'r', light: 'o', dark: 'p', marquee: 'o' },
};

function cabinet(id: ArcadeGameId, on: boolean): Sprite {
  const c = on ? CABINET_COLORS[id] : { body: 'd', light: 'm', dark: 'k', marquee: 'd' };
  const g = new PixelGrid(32, 52);
  // Caisse
  g.bevelBox(2, 4, 28, 45, { fill: c.body, hi: c.light, lo: c.dark, r: 1 });
  // Fronton lumineux
  g.bevelBox(0, 0, 32, 9, { fill: c.marquee, hi: on ? 'w' : 'm', lo: c.dark, r: 1 });
  if (on) {
    // Enseigne : des lettres stylisées, trop petites pour être lues
    for (const [x, w] of [[5, 3], [9, 4], [14, 2], [17, 5], [23, 3]] as const) g.rect(x, 3, w, 3, 'k');
  } else {
    g.rect(8, 4, 16, 1, 'm');
  }
  // Écran, dans son cadre
  g.bevelBox(4, 10, 24, 18, { fill: 'k', outline: 'k', r: 0 });
  if (on) {
    g.stamp(SCENES[id].rows, 6, 12);
    g.hline(6, 12, 12, 'i').set(6, 13, 'i');
  } else {
    g.rect(6, 12, 20, 14, 'k');
    g.stamp(['..dd..', '.d..d.', '.d..d.', 'dddddd', 'dddddd', 'ddkkdd', 'dddddd'], 13, 15);
  }
  // Pupitre
  g.rect(1, 29, 30, 7, 'k');
  g.rect(2, 30, 28, 4, on ? 'i' : 'm').hline(2, 29, 34, on ? 'm' : 'd');
  // Manche et boutons
  g.rect(7, 27, 1, 4, 'k').rect(8, 28, 1, 3, 'm').rect(6, 25, 4, 3, on ? 'r' : 'd').set(7, 25, on ? 'o' : 'm');
  g.rect(15, 31, 3, 2, on ? 'y' : 'd').rect(20, 31, 3, 2, on ? 'g' : 'd').rect(25, 31, 3, 2, on ? 's' : 'd');
  // Monnayeur et pied
  g.bevelBox(10, 38, 12, 8, { fill: c.dark, outline: 'k', r: 0 });
  g.rect(12, 40, 3, 4, on ? 'y' : 'd').rect(17, 40, 3, 4, on ? 'y' : 'd').vline(13, 41, 42, 'k').vline(18, 41, 42, 'k');
  g.rect(3, 49, 26, 3, 'k').hline(4, 27, 49, 'd');
  return g.toSprite();
}

function buildCabinets(on: boolean): Record<ArcadeGameId, Sprite> {
  const ids = Object.keys(SCENES) as ArcadeGameId[];
  return Object.fromEntries(ids.map((id) => [id, cabinet(id, on)])) as Record<ArcadeGameId, Sprite>;
}

export const CABINETS_ON = buildCabinets(true);
export const CABINETS_OFF = buildCabinets(false);

/* ------------------------------------------------------------------ */
/* Médailles (12 × 14) : la forme change aussi, pas seulement la couleur */
/* ------------------------------------------------------------------ */

function medal(level: Medal): Sprite {
  const g = new PixelGrid(12, 14);
  const [fill, hi, lo] = ([
    ['d', 'm', 'k'],
    ['o', 'y', 'r'],
    ['i', 'w', 'm'],
    ['y', 'w', 'o'],
  ] as const)[level];
  // Ruban
  if (level > 0) g.stamp(['bb.rr', 'bb.rr', '.bbr.', '.bbr.'], 3, 0).stamp(['b.r'], 4, 4);
  g.disc(6, 9, 5, 'k').disc(6, 9, 4, fill);
  g.set(4, 6, hi).set(3, 7, hi).set(3, 8, hi).set(8, 11, lo).set(7, 12, lo).set(8, 10, lo);
  // 1, 2 ou 3 barres gravées
  if (level === 0) g.hline(5, 6, 9, 'm');
  for (let i = 0; i < level; i += 1) g.vline(6 - level + 1 + i * 2 - (level === 1 ? 1 : 0), 7, 10, 'k');
  return g.toSprite();
}

export const MEDALS: Record<Medal, Sprite> = { 0: medal(0), 1: medal(1), 2: medal(2), 3: medal(3) };

/* ------------------------------------------------------------------ */
/* Moquette de salle d'arcade (motif répétable, 32 × 16)                */
/* ------------------------------------------------------------------ */

export const CARPET: Sprite = (() => {
  const g = new PixelGrid(32, 16).rect(0, 0, 32, 16, 'k');
  g.stamp(['pp..', '.pp.', '..pp'], 2, 2).stamp(['..tt', '.tt.', 'tt..'], 18, 9);
  g.stamp(['.n.', 'nnn', '.n.'], 11, 9).stamp(['.d.', 'ddd', '.d.'], 26, 2);
  g.set(9, 3, 'r').set(10, 3, 'r').set(22, 5, 'y').set(4, 12, 't').set(5, 12, 't').set(15, 5, 'd').set(29, 13, 'p').set(30, 13, 'p');
  g.set(16, 1, 'n').set(8, 14, 'd').set(24, 14, 'n');
  return g.toSprite();
})();

/* ------------------------------------------------------------------ */
/* Tuiles de « Bob programmable » (12 × 12)                             */
/* ------------------------------------------------------------------ */

export const TILE = 12;

const WALL = spriteFromRows([
  'mmmmmkmmmmmm',
  'mddddkmddddd',
  'mddddkmddddd',
  'mddddkmddddd',
  'mddddkmddddd',
  'kkkkkkkkkkkk',
  'mmkmmmmmkmmm',
  'ddkmddddkmdd',
  'ddkmddddkmdd',
  'ddkmddddkmdd',
  'ddkmddddkmdd',
  'kkkkkkkkkkkk',
]);

const FLOOR = spriteFromRows([
  'kkkkkkkkkkkk',
  'kkkkkkkkkkkk',
  'kkkkkkkkkkkk',
  'kkkkkkkkkkkk',
  'kkkkkkkkkkkk',
  'kkkkkddkkkkk',
  'kkkkkddkkkkk',
  'kkkkkkkkkkkk',
  'kkkkkkkkkkkk',
  'kkkkkkkkkkkk',
  'kkkkkkkkkkkk',
  'kkkkkkkkkkkk',
]);

const EXIT = spriteFromRows([
  'yyyyyyyyyyyy',
  'ykkkkkkkkkky',
  'ykkllllllkky',
  'ykklggggllky',
  'ykklggllglky',
  'ykklgllgglky',
  'ykklgllgglky',
  'ykklggllglky',
  'ykklggggllky',
  'ykkllllllkky',
  'ykkkkkkkkkky',
  'yyyyyyyyyyyy',
]);

export const TILE_FILE: Sprite = spriteFromRows([
  '............',
  '..kkkkkkk...',
  '..kwwwwwkk..',
  '..kwssswwk..',
  '..kwwwwwwk..',
  '..kwsssswk..',
  '..kwwwwwwk..',
  '..kwssswwk..',
  '..kwwwwwwk..',
  '..kwwwwwwk..',
  '..kkkkkkkk..',
  '............',
]);

export const TILE_DOOR: Sprite = spriteFromRows([
  'rrrrrrrrrrrr',
  'rooorooorooo',
  'rooorooorooo',
  'rooorooorooo',
  'rrrrrrrrrrrr',
  'rooooookyyko',
  'rooooookyyko',
  'rooooookkkko',
  'rrrrrrrrrrrr',
  'rooorooorooo',
  'rooorooorooo',
  'rrrrrrrrrrrr',
]);

export const TILE_VISITED: Sprite = spriteFromRows([
  '............',
  '............',
  '............',
  '............',
  '....tttt....',
  '....tttt....',
  '....tttt....',
  '....tttt....',
  '............',
  '............',
  '............',
  '............',
]);

/** Compose les murs, le sol et les sorties d'un plateau en un seul sprite (peu de rectangles SVG). */
export function boardSprite(rows: readonly string[]): Sprite {
  const w = Math.max(...rows.map((r) => r.length));
  const g = new PixelGrid(w * TILE, rows.length * TILE);
  rows.forEach((row, y) => {
    for (let x = 0; x < w; x += 1) {
      const c = row[x] ?? '#';
      g.stamp((c === '#' ? WALL : c === 'E' ? EXIT : FLOOR).rows, x * TILE, y * TILE);
    }
  });
  return g.toSprite();
}

/** Motif de pluie (32 × 32), répété en fond de « Pluie de tokens ». */
export const RAIN: Sprite = (() => {
  const g = new PixelGrid(32, 32);
  const drops: [number, number, number][] = [[3, 2, 3], [11, 9, 2], [19, 4, 3], [27, 13, 2], [7, 19, 3], [15, 25, 2], [23, 21, 3], [30, 28, 2]];
  for (const [x, y, h] of drops) g.vline(x, y, y + h, 'd');
  return g.toSprite();
})();
