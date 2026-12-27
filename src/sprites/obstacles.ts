import { PixelGrid, type Sprite } from './pixel';

/** Obstacles de « Mission longue » (28 × 26). */

const W = 28;
const H = 26;
const grid = () => new PixelGrid(W, H);

/** Deux yeux fâchés. */
function angryEyes(g: PixelGrid, x: number, y: number, gap = 6, white = 'w', pupil = 'k'): PixelGrid {
  g.rect(x, y, 3, 3, white).rect(x + gap, y, 3, 3, white);
  g.set(x + 1, y + 1, pupil).set(x + 1, y + 2, pupil).set(x + gap + 1, y + 1, pupil).set(x + gap + 1, y + 2, pupil);
  return g.set(x, y, 'k').set(x + gap + 2, y, 'k');
}

function bug(): Sprite {
  const g = grid();
  // Corps de fantôme à carapace
  g.disc(14, 11, 8, 's').rect(6, 11, 16, 8, 's');
  g.disc(12, 9, 5, 'w').rect(8, 11, 3, 6, 'c');
  g.vline(14, 4, 18, 'b').hline(6, 21, 15, 'b');
  for (const x of [6, 10, 14, 18]) g.rect(x + 1, 19, 3, 2, 's').rect(x, 19, 1, 1, 's');
  angryEyes(g, 9, 9);
  g.hline(12, 16, 14, 'k').set(13, 15, 'w');
  // Antennes et pattes
  g.set(9, 3, 'o').set(10, 2, 'o').set(8, 1, 'r').set(9, 1, 'r').set(18, 3, 'o').set(17, 2, 'o').set(19, 1, 'r').set(18, 1, 'r');
  g.hline(2, 5, 12, 'b').hline(22, 25, 12, 'b').hline(3, 5, 16, 'b').hline(22, 24, 16, 'b').set(2, 11, 'b').set(25, 11, 'b');
  return g.outline('k').toSprite();
}

function floue(): Sprite {
  const g = grid();
  g.disc(9, 13, 6, 'i').disc(18, 13, 7, 'i').disc(13, 9, 6, 'i').rect(5, 13, 19, 6, 'i');
  g.disc(12, 8, 4, 'w').disc(17, 11, 4, 'w').rect(6, 17, 17, 2, 'm');
  // Un point d'interrogation à la place du nez
  g.stamp(['.pppp.', 'pp..pp', '....pp', '..ppp.', '..pp..', '......', '..pp..'], 11, 6);
  g.rect(6, 11, 3, 2, 'k').rect(20, 11, 3, 2, 'k');
  g.set(8, 22, 'i').set(9, 22, 'i').set(13, 23, 'i').set(18, 22, 'i').set(19, 22, 'i');
  return g.outline('k').toSprite();
}

function doc(): Sprite {
  const g = grid();
  // Vieux grimoire
  g.bevelBox(4, 5, 20, 17, { fill: 'p', hi: 'r', lo: 'n', r: 1 });
  g.rect(6, 19, 17, 2, 'w').hline(6, 22, 19, 'i').rect(4, 6, 3, 15, 'r').vline(7, 6, 18, 'k');
  g.rect(10, 7, 11, 3, 'y').hline(11, 19, 8, 'o');
  angryEyes(g, 10, 11, 7, 'y');
  g.hline(12, 18, 16, 'k').set(13, 17, 'w').set(15, 17, 'w').set(17, 17, 'w');
  // Toile d'araignée et fissure
  g.set(24, 5, 'i').set(23, 6, 'i').set(22, 7, 'i').set(24, 8, 'i').set(23, 9, 'i').set(21, 5, 'i').set(20, 6, 'i').set(24, 11, 'i');
  g.set(9, 3, 'i').set(12, 2, 'm').set(17, 3, 'i').set(20, 1, 'm');
  return g.outline('k').toSprite();
}

function mail(): Sprite {
  const g = grid();
  g.bevelBox(2, 7, 24, 16, { fill: 'w', hi: 'w', lo: 'i', r: 1 });
  // Rabat ouvert sur une gueule
  g.rect(4, 12, 20, 6, 'k').rect(5, 13, 18, 4, 'r');
  for (let x = 5; x < 23; x += 3) g.set(x, 12, 'w').set(x + 1, 12, 'w').set(x, 13, 'w').set(x + 1, 17, 'w').set(x + 2, 17, 'w');
  angryEyes(g, 8, 8, 9, 'y');
  // Hameçon
  g.vline(14, 0, 4, 'i').set(13, 5, 'i').set(12, 5, 'i').set(11, 4, 'i').set(14, 5, 'i').set(11, 3, 'w');
  g.stamp(['rrr', 'rwr', 'rrr'], 21, 19);
  return g.outline('k').toSprite();
}

function api(): Sprite {
  const g = grid();
  // Prise électrique avec du caractère
  g.rect(9, 1, 3, 6, 'i').rect(17, 1, 3, 6, 'i').hline(9, 11, 1, 'w').hline(17, 19, 1, 'w');
  g.bevelBox(5, 6, 19, 13, { fill: 'o', hi: 'y', lo: 'r', r: 2 });
  angryEyes(g, 9, 9, 7);
  g.stamp(['k.k.k.k', '.k.k.k.'], 11, 15);
  // Câble en vrille
  g.rect(13, 19, 3, 2, 'r').set(16, 21, 'r').set(17, 22, 'r').set(16, 23, 'r').set(15, 24, 'r');
  // Étincelles
  g.stamp(['.y', 'yy', 'y.', 'yy', '.y'], 1, 8).stamp(['y.', 'yy', '.y', 'yy', 'y.'], 25, 11);
  return g.outline('k').toSprite();
}

function dette(): Sprite {
  const g = grid();
  // Pile de blocs mal empilés, tenus par du ruban
  g.bevelBox(3, 17, 22, 7, { fill: 'm', hi: 'i', lo: 'd', r: 0 });
  g.bevelBox(6, 10, 15, 8, { fill: 'g', hi: 'l', lo: 't', r: 0 });
  g.bevelBox(9, 3, 14, 8, { fill: 'b', hi: 's', lo: 'n', r: 0 });
  angryEyes(g, 12, 5, 6);
  g.stamp(['yy..', '.yy.', '..yy'], 5, 14).stamp(['yy...', '.yyy.', '...yy'], 17, 16);
  g.set(10, 20, 'k').set(11, 21, 'k').set(11, 22, 'k').set(12, 19, 'k').set(20, 19, 'k').set(19, 20, 'k');
  g.hline(9, 14, 14, 'k').set(10, 15, 'w').set(13, 15, 'w');
  return g.outline('k').toSprite();
}

function logs(): Sprite {
  const g = grid();
  // Une montagne de papier
  for (let y = 5; y < 24; y += 1) {
    const half = Math.round(2 + (y - 5) * 0.58);
    g.hline(14 - half, 13 + half, y, y % 3 === 0 ? 'i' : 'w');
  }
  const ink: [number, number, number][] = [[12, 15, 9], [9, 12, 14], [15, 19, 14], [7, 11, 19], [14, 18, 19], [6, 8, 22], [11, 20, 22]];
  for (const [a, b, y] of ink) g.hline(a, b, y, 'm');
  angryEyes(g, 10, 10, 6, 'y');
  g.rect(12, 16, 5, 2, 'k').set(12, 16, 'w').set(14, 16, 'w').set(16, 16, 'w');
  g.stamp(['ww', 'ww', 'wi'], 2, 4).stamp(['ww', 'iw', 'ww'], 23, 7).stamp(['wi', 'ww'], 20, 2);
  return g.outline('k').toSprite();
}

function refonte(): Sprite {
  const g = grid();
  // Panneau à deux têtes qui montre deux directions
  g.rect(13, 6, 3, 18, 'o').vline(13, 6, 23, 'y');
  g.stamp(['..kkkkkkkkkkk', '.kssssssssssk', 'kssssssssssss', '.kbbbbbbbbbbb', '..kkkkkkkkkkk'].map((r) => r.replace(/k/g, 'b')), 2, 4);
  g.stamp(['rrrrrrrrrrr..', 'oooooooooooo.', 'ooooooooooooo', 'rrrrrrrrrrrr.', 'rrrrrrrrrrr..'], 13, 12);
  g.rect(6, 5, 2, 2, 'w').set(6, 6, 'k').rect(10, 5, 2, 2, 'w').set(10, 6, 'k');
  g.rect(16, 13, 2, 2, 'w').set(17, 14, 'k').rect(20, 13, 2, 2, 'w').set(21, 14, 'k');
  g.rect(9, 23, 11, 2, 'g').hline(9, 19, 23, 'l');
  return g.outline('k').toSprite();
}

function vendredi(): Sprite {
  const g = grid();
  // Un réveil cornu, minuit moins deux
  g.stamp(['r..', 'rr.', '.rr'], 4, 1).stamp(['..r', '.rr', 'rr.'], 21, 1);
  g.disc(14, 14, 10.5, 'r').disc(14, 14, 8.6, 'w').disc(14, 14, 8.6, 'w');
  g.disc(13, 12, 5, 'w');
  for (const [x, y] of [[13, 6], [14, 6], [13, 21], [14, 21], [6, 13], [6, 14], [21, 13], [21, 14]] as const) g.set(x, y, 'p');
  g.vline(14, 8, 14, 'k').vline(13, 9, 14, 'k');
  g.set(12, 12, 'k').set(11, 11, 'k').set(10, 10, 'k');
  g.rect(8, 11, 3, 2, 'r').rect(18, 11, 3, 2, 'r').set(9, 12, 'k').set(19, 12, 'k').set(8, 10, 'k').set(20, 10, 'k');
  g.rect(9, 16, 11, 3, 'k');
  for (let x = 9; x < 20; x += 2) g.set(x, 16, 'w').set(x + 1, 18, 'w');
  g.rect(5, 23, 4, 2, 'p').rect(19, 23, 4, 2, 'p');
  g.set(1, 12, 'y').set(0, 14, 'y').set(1, 16, 'y').set(26, 12, 'y').set(27, 14, 'y').set(26, 16, 'y');
  return g.outline('k').toSprite();
}

export const OBSTACLE_SPRITES: Record<string, Sprite> = {
  bug: bug(),
  floue: floue(),
  doc: doc(),
  mail: mail(),
  api: api(),
  dette: dette(),
  logs: logs(),
  refonte: refonte(),
  vendredi: vendredi(),
};
