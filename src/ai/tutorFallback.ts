import type { TutorEntry } from '../content/types';

/**
 * Tuteur hors-ligne : retrouve la réponse prédéfinie la plus proche de la question.
 * Entièrement déterministe (aucun hasard, aucun réseau).
 */

const STOPWORDS = new Set(
  (
    'le la les un une des de du d l et ou en a au aux est c ce cet cette ces qui que qu quoi quel quelle quels quelles ' +
    'comment pourquoi quand ou est ca il elle on je j tu t nous vous ils elles me m te se s mon ma mes ton ta tes son sa ses ' +
    'pour par sur dans avec sans pas ne n plus moins tres bien y avoir etre fait faire peut peux veut vraiment donc alors ' +
    'cest si sa leur leurs moi toi lui eux entre comme mais aussi tout tous toute toutes chose truc dire explique expliquer ' +
    'bob stp svp merci bonjour salut hello oui non'
  ).split(/\s+/),
);

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’']/g, ' ')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/-/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** « s'arrête-t-il » → « s'arrête » : le pronom collé au verbe n'aide pas à chercher. */
const INVERSION = /-(t-)?(je|tu|il|elle|on|nous|vous|ils|elles|ce|moi)(?![\p{L}\p{N}-])/giu;

export function tokenize(text: string): string[] {
  return normalize(text.replace(INVERSION, ' '))
    .split(' ')
    .filter((w) => w.length >= 2 && !STOPWORDS.has(w));
}

/** Un mot de la question face à un mot-clé : identique (3) ou de la même famille (2). */
function wordScore(keyword: string, token: string): number {
  if (keyword === token) return 3;
  if (keyword.length >= 5 && token.length >= 5 && (token.startsWith(keyword) || keyword.startsWith(token))) return 2;
  return 0;
}

export function scoreEntry(entry: TutorEntry, question: string): number {
  const tokens = tokenize(question);
  if (tokens.length === 0) return 0;
  const normalizedQuestion = ` ${normalize(question)} `;
  const keywords = entry.keywords.map(normalize).filter(Boolean);
  const phrases = keywords.filter((kw) => kw.includes(' '));
  const words = keywords.filter((kw) => !kw.includes(' '));
  const entryTokens = new Set(tokenize(entry.question));
  let score = 3 * phrases.filter((kw) => normalizedQuestion.includes(kw)).length;
  for (const t of tokens) {
    const hits = words.map((kw) => wordScore(kw, t)).filter((s) => s > 0);
    // Plusieurs mots-clés de la même famille n'ajoutent qu'un point : sinon « agent », proche
    // de « agents » et de « agentique », l'emporterait sur le vrai sujet de la question.
    if (hits.length > 0) score += Math.max(...hits) + (hits.length > 1 ? 1 : 0);
    if (entryTokens.has(t)) score += 1;
  }
  return score;
}

export const MIN_SCORE = 3;

/** Meilleure entrée (la première en cas d'égalité), ou null si rien n'est assez proche. */
export function findBestEntry(question: string, entries: readonly TutorEntry[]): TutorEntry | null {
  let best: TutorEntry | null = null;
  let bestScore = 0;
  for (const entry of entries) {
    const s = scoreEntry(entry, question);
    if (s > bestScore) {
      best = entry;
      bestScore = s;
    }
  }
  return bestScore >= MIN_SCORE ? best : null;
}

export const UNKNOWN_ANSWER =
  'Je n’ai pas de réponse toute prête à cette question : en mode simulé, je ne connais que les questions du cours. Essaie une question suggérée, reformule avec un mot-clé (token, agent, boucle, harnais…), ou connecte un vrai modèle dans les Réglages pour une réponse sur mesure.';
