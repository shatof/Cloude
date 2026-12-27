import { describe, expect, it } from 'vitest';
import { BONUS_CARDS } from '../content/bonusCards';
import { ALL_CARDS, CARDS, getCard, getLevel } from '../content/levels';
import { createInitialSave, gameReducer, type SaveData } from '../game/state';
import { parseImport, sanitizeSave } from '../game/storage';
import { totalXp } from '../game/xp';
import { ICONS } from '../sprites/icons';
import { ARCADE_GAMES, SCORE_GAMES, gameForCard, getGame } from './games';
import { MEDAL_XP, applyDaily, bestScore, dayGap, dayKey, isStageOpen, liveStreak, medalFor, medalOf } from './medals';
import { TROPHIES, dailyChallenge, earnedTrophies, isGameUnlocked, unlockedGames } from './progress';
import { ARCADE_GAME_IDS, emptyArcadeSave } from './types';

const fresh = (patch: Partial<SaveData> = {}): SaveData => ({ ...createInitialSave(), ...patch });
const unlocked = (): SaveData => {
  const save = createInitialSave();
  return { ...save, settings: { ...save.settings, unlockAll: true } };
};

describe('catalogue de la salle d’arcade', () => {
  it('décrit chaque borne une seule fois, dans l’ordre déclaré', () => {
    expect(ARCADE_GAMES.map((g) => g.id)).toEqual([...ARCADE_GAME_IDS]);
  });

  it('a des seuils croissants, atteignables, et des niveaux existants', () => {
    for (const g of ARCADE_GAMES) {
      const [bronze, silver, gold] = g.medals;
      expect(bronze).toBeGreaterThan(0);
      expect(silver).toBeGreaterThan(bronze);
      expect(gold).toBeGreaterThan(silver);
      if (g.kind === 'etapes') expect(gold).toBeLessThanOrEqual(g.stages.length * 3);
      expect(getLevel(g.unlockedBy)).toBeDefined();
      expect(getLevel(g.relatedLevel)).toBeDefined();
      expect(g.rules.length).toBeLessThanOrEqual(4);
    }
  });

  it('distribue chaque carte bonus sur une borne et une seule', () => {
    const distributed = ARCADE_GAMES.flatMap((g) => g.cards.map((c) => c.cardId));
    expect(new Set(distributed).size).toBe(distributed.length);
    expect([...distributed].sort()).toEqual(BONUS_CARDS.map((c) => c.id).sort());
    for (const id of distributed) expect(gameForCard(id)).toBeDefined();
  });
});

describe('cartes bonus', () => {
  it('ont des identifiants nouveaux, une icône et une analogie qui ne donne pas la réponse', () => {
    const ids = new Set(CARDS.map((c) => c.id));
    for (const card of BONUS_CARDS) {
      expect(ids.has(card.id)).toBe(false);
      expect(ICONS[card.icon], card.icon).toBeDefined();
      expect(card.analogy.toLowerCase()).not.toContain(card.term.toLowerCase());
      expect(card.bonus).toBe(true);
      expect(getCard(card.id)).toBe(card);
    }
    expect(ALL_CARDS).toHaveLength(CARDS.length + BONUS_CARDS.length);
  });
});

describe('médailles et récompenses', () => {
  const pluie = getGame('pluie')!;

  it('calcule la médaille à partir du score', () => {
    const [bronze, silver, gold] = pluie.medals;
    expect([0, bronze - 1, bronze, silver, gold].map((s) => medalFor(pluie, s))).toEqual([0, 0, 1, 2, 3]);
  });

  it('garde le meilleur score, donne les cartes et n’ajoute que la différence d’XP', () => {
    const [bronze, , gold] = pluie.medals;
    let save = gameReducer(fresh(), { type: 'arcade/done', gameId: 'pluie', score: bronze });
    expect(save.cards).toEqual(['temperature']);
    expect(totalXp(save.xpLedger)).toBe(MEDAL_XP[1]);
    save = gameReducer(save, { type: 'arcade/done', gameId: 'pluie', score: gold });
    expect(save.cards).toEqual(['temperature', 'hallucination']);
    expect(totalXp(save.xpLedger)).toBe(MEDAL_XP[3]);
    save = gameReducer(save, { type: 'arcade/done', gameId: 'pluie', score: 10 });
    expect(bestScore(save.arcade, pluie)).toBe(gold);
    expect(save.arcade.records.pluie?.runs).toBe(3);
    expect(totalXp(save.xpLedger)).toBe(MEDAL_XP[3]);
  });

  it('additionne les étoiles des jeux par étapes et ouvre l’étape suivante', () => {
    const spec = getGame('programme')!;
    let save = fresh();
    expect(isStageOpen(save.arcade, spec, 0, false)).toBe(true);
    expect(isStageOpen(save.arcade, spec, 1, false)).toBe(false);
    expect(isStageOpen(save.arcade, spec, 1, true)).toBe(true);
    save = gameReducer(save, { type: 'arcade/stage', gameId: 'programme', stageId: 'p1', stars: 2 });
    expect(isStageOpen(save.arcade, spec, 1, false)).toBe(true);
    // Moins bien ou étape inconnue : rien ne change, même référence.
    expect(gameReducer(save, { type: 'arcade/stage', gameId: 'programme', stageId: 'p1', stars: 1 })).toBe(save);
    expect(gameReducer(save, { type: 'arcade/stage', gameId: 'programme', stageId: 'p99', stars: 3 })).toBe(save);
    if (spec.kind === 'etapes') {
      for (const s of spec.stages) save = gameReducer(save, { type: 'arcade/stage', gameId: 'programme', stageId: s.id, stars: 3 });
    }
    expect(medalOf(save.arcade, spec)).toBe(3);
  });
});

describe('défi du jour', () => {
  it('compte les jours dans le calendrier local', () => {
    expect(dayKey(new Date(2026, 11, 27, 0, 5))).toBe('2026-12-27');
    expect(dayGap('2026-12-31', '2027-01-01')).toBe(1);
    expect(dayGap('2026-03-28', '2026-03-30')).toBe(2);
  });

  it('fait vivre la série, avec un jour de repos permis', () => {
    let daily = emptyArcadeSave().daily;
    daily = applyDaily(daily, '2026-12-20');
    daily = applyDaily(daily, '2026-12-20');
    expect(daily).toMatchObject({ streak: 1, total: 1 });
    daily = applyDaily(daily, '2026-12-21');
    daily = applyDaily(daily, '2026-12-23');
    expect(daily).toMatchObject({ streak: 3, bestStreak: 3, total: 3 });
    expect(liveStreak(daily, '2026-12-25')).toBe(3);
    expect(liveStreak(daily, '2026-12-26')).toBe(0);
    daily = applyDaily(daily, '2026-12-26');
    expect(daily).toMatchObject({ streak: 1, bestStreak: 3, total: 4 });
    // Horloge reculée : on ne perd rien.
    expect(applyDaily(daily, '2026-12-01')).toBe(daily);
  });

  it('choisit la même borne toute la journée, parmi celles qui sont allumées', () => {
    expect(dailyChallenge(fresh(), '2026-12-27')).toBeNull();
    const a = dailyChallenge(unlocked(), '2026-12-27')!;
    expect(dailyChallenge(unlocked(), '2026-12-27')).toEqual(a);
    expect(a.target).toBe(a.game.medals[0]);
    const played = new Set(Array.from({ length: 28 }, (_, i) => dailyChallenge(unlocked(), `2026-11-${String(i + 1).padStart(2, '0')}`)!.game.id));
    expect(played.size).toBe(SCORE_GAMES.length);
  });

  it('n’avance la série que si la partie est celle du défi', () => {
    let save = gameReducer(fresh(), { type: 'arcade/done', gameId: 'pluie', score: 0 });
    expect(save.arcade.daily.total).toBe(0);
    save = gameReducer(save, { type: 'arcade/done', gameId: 'pluie', score: 0, day: '2026-12-27' });
    expect(save.arcade.daily).toMatchObject({ last: '2026-12-27', streak: 1, total: 1 });
  });
});

describe('déblocage et trophées', () => {
  it('allume une borne quand son niveau est terminé', () => {
    const save = fresh();
    expect(unlockedGames(save)).toHaveLength(0);
    save.levels.l0 = { reached: 4, conceptSeen: 3, minigameBest: 1, bossBest: 1, bossAttempts: 1, rewardClaimed: true };
    expect(unlockedGames(save).map((g) => g.id)).toEqual(['pluie']);
    expect(ARCADE_GAMES.every((g) => isGameUnlocked(unlocked(), g))).toBe(true);
  });

  it('n’offre aucun trophée au départ et utilise des icônes existantes', () => {
    expect(earnedTrophies(createInitialSave())).toEqual([]);
    for (const t of TROPHIES) expect(ICONS[t.icon], t.icon).toBeDefined();
    expect(new Set(TROPHIES.map((t) => t.id)).size).toBe(TROPHIES.length);
  });

  it('peut tous les décerner', () => {
    let save = createInitialSave();
    for (const g of ARCADE_GAMES) {
      if (g.kind === 'score') save = gameReducer(save, { type: 'arcade/done', gameId: g.id, score: g.medals[2] });
      else for (const s of g.stages) save = gameReducer(save, { type: 'arcade/stage', gameId: g.id, stageId: s.id, stars: 3 });
    }
    for (let d = 1; d <= 7; d += 1) save = gameReducer(save, { type: 'arcade/done', gameId: 'pluie', score: 1, day: `2026-12-0${d}` });
    save = sanitizeSave({
      ...save,
      cards: ALL_CARDS.map((c) => c.id),
      pieces: ['context-gauge', 'loop-engine', 'tool-belt', 'thinking-hourglass', 'plan-board', 'memory-pack', 'skill-cartridges', 'harness-frame', 'drone-bay', 'protocol-antenna', 'eval-badge', 'prompt-shield', 'kill-switch', 'architect-cape'],
      levels: Object.fromEntries(['l0', 'l1', 'l2', 'l3', 'l4'].map((id) => [id, { reached: 4, conceptSeen: 3, minigameBest: 1, bossBest: 1, bossAttempts: 1, rewardClaimed: true }])),
      review: { session: 9, boxes: Object.fromEntries(CARDS.slice(0, 10).map((c) => [`${c.id}#a`, 5])), mastered: CARDS.slice(0, 10).map((c) => `${c.id}#a`) },
    });
    expect(earnedTrophies(save).sort()).toEqual(TROPHIES.map((t) => t.id).sort());
  });
});

describe('sauvegarde de l’arcade', () => {
  it('survit à un export puis à un import', () => {
    let save = gameReducer(createInitialSave(), { type: 'arcade/done', gameId: 'pluie', score: 99_999, day: '2026-12-27' });
    save = gameReducer(save, { type: 'arcade/stage', gameId: 'programme', stageId: 'p2', stars: 3 });
    expect(parseImport(JSON.stringify({ app: 'GitGudAI', ...save })).arcade).toEqual(save.arcade);
  });

  it('accepte une ancienne sauvegarde sans arcade', () => {
    const old: Record<string, unknown> = { ...createInitialSave() };
    delete old.arcade;
    expect(sanitizeSave(old).arcade).toEqual(emptyArcadeSave());
  });

  it('répare les données abîmées', () => {
    const arcade = sanitizeSave({
      version: 1,
      arcade: {
        records: { pluie: { best: -4, medal: 3, runs: 'x' }, inconnu: { best: 9 }, programme: { best: 9 } },
        stages: { 'programme:p1': 12, 'programme:zz': 3, 'pluie:p1': 2 },
        daily: { last: 'hier', streak: 900 },
      },
    }).arcade;
    expect(arcade.records).toEqual({ pluie: { best: 0, medal: 0, runs: 0 } });
    expect(arcade.stages).toEqual({ 'programme:p1': 3 });
    expect(arcade.daily).toEqual(emptyArcadeSave().daily);
  });
});
