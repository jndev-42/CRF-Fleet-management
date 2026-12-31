import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';
import { SEASONAL_THEMES } from '@/lib/themes/catalog';

/** Variables des règles dont le sélecteur vaut exactement `selector` ; la première valeur gagne (celle sans animation). */
function cssVars(css: string, selector: string): Record<string, string> {
    const vars: Record<string, string> = {};
    const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [, sel, body] of clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        if (sel.trim() !== selector) continue;
        for (const [, name, value] of body.matchAll(/(--[\w-]+):\s*([^;]+);/g)) vars[name] ??= value.trim();
    }
    return vars;
}

const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8');
const preview = read('src/components/admin/ThemePreview.module.css');

describe('Aperçu des thèmes saisonniers', () => {
    for (const { key } of SEASONAL_THEMES) {
        it(`${key} : l'aperçu reprend les valeurs de sa feuille de style`, () => {
            const season = read(`src/styles/seasons/${key}.css`);
            const light = cssVars(preview, `.${key}`);
            const dark = cssVars(preview, `:global(.dark) .${key}`);

            expect(Object.keys(light)).toEqual(expect.arrayContaining(['--saison-marqueur', '--fond-page', '--saison-filet', '--saison-guirlande']));
            expect(cssVars(season, `html[data-season="${key}"]`)).toMatchObject(light);
            expect(cssVars(season, `html[data-season="${key}"].dark`)).toMatchObject(dark);
        });
    }
});
