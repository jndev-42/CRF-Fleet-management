import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * La charte interdit les emojis : écrans, notifications, mails, PDF et visite guidée.
 * Une icône vient de `lucide-react` ou de `@/components/icons` ; là où une icône est
 * impossible (option de liste, notification, mail), le mot suffit.
 */
const ROOT = process.cwd();

/** Pictogrammes, dingbats (✓ ✕ ✗ compris), formes pleines, drapeaux, sélecteur emoji. © ® ™ et les flèches de texte restent permis. */
const EMOJI = /[\u231A\u231B\u23E9-\u23FF\u25A0-\u25FF\u2600-\u27BF\u2B00-\u2BFF\u{1F000}-\u{1FAFF}\uFE0F\u20E3]/u;

function sources(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sources(path);
        return /\.(tsx?|css|js|json)$/.test(entry.name) ? [path] : [];
    });
}

describe('charte : aucun emoji dans le code de l\'application', () => {
    it.each(['src', 'public'])('%s/ n\'en contient aucun', dir => {
        const offenders = sources(join(ROOT, dir)).flatMap(file =>
            readFileSync(file, 'utf8').split('\n').flatMap((line, i) =>
                EMOJI.test(line) ? [`${relative(ROOT, file)}:${i + 1} ${line.trim().slice(0, 80)}`] : []));
        expect(offenders).toEqual([]);
    });
});
