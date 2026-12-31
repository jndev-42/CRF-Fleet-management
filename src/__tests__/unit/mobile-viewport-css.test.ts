import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(process.cwd(), 'src/app/globals.css'), 'utf8');
const stats = readFileSync(join(process.cwd(), 'src/components/stats/stats.module.css'), 'utf8');

/** Corps des règles dont le sélecteur est exactement celui demandé. */
function rules(selector: RegExp): string[] {
    return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
        .filter(([, sel]) => selector.test(sel.replace(/\/\*[\s\S]*?\*\//g, '').trim()))
        .map(([, , body]) => body);
}

describe('fenêtres sur téléphone', () => {
    it('la hauteur suit la partie visible de l’écran, barres du navigateur déduites', () => {
        const bodies = rules(/^\.modal(-content)?(,\s*\.modal-content)?$/).filter((b) => b.includes('max-height'));
        expect(bodies).toHaveLength(3);
        for (const body of bodies) {
            const heights = [...body.matchAll(/max-height:\s*([^;]+);/g)].map((m) => m[1]);
            // La dernière déclaration gagne : c'est elle qui doit être en dvh.
            expect(heights.at(-1)).toMatch(/dvh/);
        }
    });

    it('le titre et « Fermer » restent visibles pendant le défilement', () => {
        const [header] = rules(/^\.modal > \.modal-header$/);
        expect(header).toContain('position: sticky');
        expect(header).toContain('top: 0');
    });
});

describe('filtres des statistiques sur téléphone', () => {
    it('ne reviennent pas à la ligne en colonne, ce qui élargissait la page', () => {
        expect(stats).toMatch(/flex-direction: column;[^}]*flex-wrap: nowrap;/);
    });
});

describe('titres d’écran', () => {
    it('gardent leur dernière lettre : ni largeur rognée, ni coupure en plein mot', () => {
        const [title] = rules(/^\.page-title$/).filter((b) => b.includes('fit-content'));
        expect(title).toMatch(/max-width:\s*100%/);
        expect(title).not.toContain('margin-left');
        expect(title).not.toMatch(/overflow-wrap:\s*anywhere/);
    });
});

describe('guide de bienvenue', () => {
    it('les points de progression ont leur propre ligne, hors des boutons', () => {
        const [progress] = rules(/^\.tour-progress$/);
        expect(progress).toContain('flex: 1 0 100%');
        expect(rules(/^\.tour-controls$/)[0]).toContain('flex-wrap: wrap');
    });
});
