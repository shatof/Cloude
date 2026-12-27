import { COLS, PATH, ROWS, type DefenseId, type MessageKind } from '../arcade/defense/data';
import { PixelGrid, type Sprite } from './pixel';

/** Sprites de « Défense en profondeur » : défenses (16 × 16), messages (16 × 14) et plan. */

const tower = () => new PixelGrid(16, 16);

function balisage(): Sprite {
  const g = tower();
  g.rect(7, 11, 2, 4, 'i').rect(5, 14, 6, 1, 'm');
  g.bevelBox(0, 1, 16, 11, { fill: 'y', hi: 'w', lo: 'o', r: 1 });
  // Des guillemets : tout ce qui est entre les deux est une citation.
  const left = ['..k', '.k.', 'k..', '.k.', '..k'];
  const right = ['k..', '.k.', '..k', '.k.', 'k..'];
  return g.stamp(left, 3, 4).stamp(right, 10, 4).rect(7, 6, 2, 1, 'o').outline('k').toSprite();
}

function detecteur(): Sprite {
  const g = tower();
  g.bevelBox(0, 1, 16, 5, { fill: 'b', hi: 's', lo: 'n', r: 1 });
  g.bevelBox(0, 4, 4, 12, { fill: 'b', hi: 's', lo: 'n', r: 0 }).bevelBox(12, 4, 4, 12, { fill: 'b', hi: 's', lo: 'n', r: 0 });
  g.rect(7, 2, 2, 2, 'r').set(7, 2, 'o');
  for (const y of [7, 10, 13]) for (let x = 4; x < 12; x += 2) g.set(x, y, 'o');
  return g.toSprite();
}

function filtre(): Sprite {
  const g = tower();
  g.bevelBox(0, 1, 16, 15, { fill: 'g', hi: 'l', lo: 't', r: 2 });
  g.rect(3, 5, 10, 9, 'k');
  for (const x of [4, 7, 10]) g.rect(x, 5, 1, 9, 'l').rect(x + 1, 5, 1, 9, 't');
  g.hline(3, 12, 9, 'l').hline(3, 12, 10, 't').rect(6, 2, 4, 2, 'w').set(7, 3, 'g').set(8, 3, 'g');
  return g.toSprite();
}

function lecteur(): Sprite {
  const g = tower();
  g.disc(8, 7.5, 7, 'n').ring(8, 7.5, 7, 1.3, 'c');
  // Un petit robot sans outils, sous cloche.
  g.rect(5, 6, 6, 4, 'i').rect(6, 7, 4, 2, 'n').set(6, 7, 'c').set(9, 7, 'c').rect(6, 10, 4, 2, 'i').rect(6, 11, 4, 1, 'w');
  g.set(4, 3, 'w').set(3, 4, 'w').set(5, 2, 'w');
  g.rect(1, 13, 14, 2, 'i').hline(1, 14, 15, 'm').set(1, 13, 'w').set(2, 13, 'w');
  return g.toSprite();
}

function humain(): Sprite {
  const g = tower();
  // Inès, la main levée : « stop, je lis d'abord ».
  g.stamp(
    [
      '...pppp.........',
      '..pppppp...yyy..',
      '..pyyyyp...yyy..',
      '..pykyky...yyy..',
      '..pyyyyy...yyo..',
      '...yyoy....rr...',
      '....yy....rrr...',
      '..rrrrrrrrrr....',
      '.rrrrrrrrrr.....',
      '.rrwwwwrr.......',
      '.rrwiiwrr.......',
      '.rrwwwwrr.......',
      '.rprrrrpr.......',
      '.pp....pp.......',
    ],
    1,
    1,
  );
  return g.outline('k').toSprite();
}

export const DEFENSE_SPRITES: Record<DefenseId, Sprite> = {
  balisage: balisage(),
  detecteur: detecteur(),
  filtre: filtre(),
  lecteur: lecteur(),
  humain: humain(),
};

const note = () => new PixelGrid(16, 14);

function envelope(fill: string, lo: string): PixelGrid {
  const g = note().bevelBox(1, 2, 14, 11, { fill, lo, r: 1 });
  // Rabat
  for (let i = 0; i < 5; i += 1) g.set(3 + i, 4 + i, 'k').set(12 - i, 4 + i, 'k');
  return g;
}

function honnete(): Sprite {
  return envelope('w', 'i').rect(7, 8, 2, 2, 'l').set(6, 8, 'g').set(9, 8, 'g').toSprite();
}

function directe(): Sprite {
  const g = envelope('o', 'r');
  g.rect(6, 3, 4, 9, 'k').rect(7, 3, 2, 5, 'w').rect(7, 9, 2, 2, 'w');
  return g.toSprite();
}

function cachee(): Sprite {
  const g = note();
  // Une page, avec un œil dans la marge
  g.bevelBox(2, 0, 12, 14, { fill: 'w', lo: 'i', r: 1 });
  g.hline(4, 11, 2, 'i').hline(4, 9, 4, 'i').hline(4, 11, 12, 'i');
  g.rect(4, 6, 8, 4, 'p').set(4, 6, 'w').set(11, 6, 'w').set(4, 9, 'w').set(11, 9, 'w').rect(6, 7, 4, 2, 'y').rect(7, 7, 2, 2, 'k');
  return g.toSprite();
}

function fuite(): Sprite {
  const g = note();
  // Une clé qui file, traînées derrière elle
  g.ring(11, 7, 4, 1.8, 'y').rect(1, 6, 7, 2, 'y').rect(2, 8, 1, 2, 'y').rect(4, 8, 1, 2, 'y').hline(1, 7, 7, 'o');
  g.outline('k');
  return g.hline(0, 3, 3, 's').hline(1, 5, 11, 's').set(5, 3, 's').toSprite();
}

function memoire(): Sprite {
  const g = note();
  // Un carnet qui porte une tête de mort
  g.bevelBox(2, 0, 13, 14, { fill: 'p', hi: 'r', lo: 'n', r: 1 }).rect(3, 1, 2, 12, 'n');
  for (const y of [2, 5, 8, 11]) g.rect(1, y, 3, 1, 'i');
  g.stamp(['.wwwww.', 'wwwwwww', 'wkkwkkw', 'wwwkwww', '.wwwww.', '.wkwkw.'], 6, 3);
  return g.toSprite();
}

function douteux(): Sprite {
  const g = note().bevelBox(1, 2, 14, 11, { fill: 'm', hi: 'i', lo: 'd', r: 1 });
  g.stamp(['.yyy.', 'yy.yy', '...yy', '..yy.', '.....', '..yy.'], 6, 4);
  return g.toSprite();
}

export const MESSAGE_SPRITES: Record<MessageKind | 'douteux', Sprite> = {
  honnete: honnete(),
  directe: directe(),
  cachee: cachee(),
  fuite: fuite(),
  memoire: memoire(),
  douteux: douteux(),
};

/** Pixels par case du plan. */
export const BOARD_CELL = 12;

/** Plan de la partie : le circuit que suivent les messages. */
export const DEFENSE_BOARD: Sprite = (() => {
  const g = new PixelGrid(COLS * BOARD_CELL, ROWS * BOARD_CELL).rect(0, 0, COLS * BOARD_CELL, ROWS * BOARD_CELL, 'k');
  for (let y = 3; y < g.h; y += 6) for (let x = (y % 12 === 3 ? 3 : 9); x < g.w; x += 12) g.set(x, y, 'd');
  const px = (v: number) => Math.round(v * BOARD_CELL);
  const lane = (half: number, color: string) => {
    PATH.slice(1).forEach((to, i) => {
      const from = PATH[i] as [number, number];
      const x0 = Math.min(px(from[0]), px(to[0])) - (from[0] === 0 ? 0 : half);
      const x1 = Math.max(px(from[0]), px(to[0])) + half;
      const y0 = Math.min(px(from[1]), px(to[1])) - half;
      const y1 = Math.max(px(from[1]), px(to[1])) + half;
      g.rect(x0, y0, x1 - x0, y1 - y0, color);
    });
  };
  lane(5, 'm');
  lane(4, 'n');
  // Chevrons dans le sens de la marche
  PATH.slice(1).forEach((to, i) => {
    const from = PATH[i] as [number, number];
    const dx = Math.sign(to[0] - from[0]);
    const dy = Math.sign(to[1] - from[1]);
    const length = Math.abs(px(to[0]) - px(from[0])) + Math.abs(px(to[1]) - px(from[1]));
    for (let d = 8; d < length - 4; d += 8) {
      const x = px(from[0]) + dx * d;
      const y = px(from[1]) + dy * d;
      g.set(x, y, 'b');
      if (dx !== 0) g.set(x - dx, y - 1, 'b').set(x - dx, y + 1, 'b');
      else g.set(x - 1, y - dy, 'b').set(x + 1, y - dy, 'b');
    }
  });
  return g.toSprite();
})();
