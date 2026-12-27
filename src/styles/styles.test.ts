import { describe, expect, it } from 'vitest';

/**
 * Chaque jeu charge sa feuille de style à la demande, et elle reste en place ensuite.
 * Si deux feuilles définissent la même classe, l'une déforme l'autre selon l'ordre
 * de visite des écrans : chaque classe appartient donc à une seule feuille.
 */
const sheets = import.meta.glob<string>('../**/*.css', { query: '?raw', import: 'default', eager: true });

/** Classes définies pour elles-mêmes (`.duel {`), sans les cas particuliers (`.mis .meter {`). */
function ownClasses(css: string): Set<string> {
  const found = new Set<string>();
  const plain = css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const [, selectors = ''] of plain.matchAll(/([^{}]+)\{/g)) {
    for (const selector of selectors.split(',')) {
      const name = /^\.([\w-]+)$/.exec(selector.trim())?.[1];
      if (name) found.add(name);
    }
  }
  return found;
}

describe('Feuilles de style', () => {
  it('se lisent bien pendant les tests', () => {
    expect(Object.keys(sheets).length).toBeGreaterThan(10);
    for (const [path, css] of Object.entries(sheets)) expect(css.length, path).toBeGreaterThan(100);
  });

  it('ne définissent jamais deux fois la même classe', () => {
    const owner = new Map<string, string>();
    const clashes: string[] = [];
    for (const [path, css] of Object.entries(sheets)) {
      for (const name of ownClasses(css)) {
        const other = owner.get(name);
        if (other) clashes.push(`.${name} : ${other} et ${path}`);
        else owner.set(name, path);
      }
    }
    expect(clashes).toEqual([]);
  });

  it('ne partagent aucun nom d’animation', () => {
    const names = Object.values(sheets).flatMap((css) => [...new Set([...css.matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1]))]);
    expect(names.length).toBe(new Set(names).size);
  });
});
