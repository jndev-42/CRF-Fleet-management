import { describe, it, expect } from 'vitest';
import { stripEmoji } from '@/lib/stripEmoji';

describe('stripEmoji', () => {
    it('retire l\'emoji et l\'espace qui le suit', () => {
        expect(stripEmoji('### \u2728 Ajouté')).toBe('### Ajouté');
        expect(stripEmoji('type « \u{1F9FC} Simple »')).toBe('type « Simple »');
    });

    it('retire le sélecteur de variante et les emojis accolés ou composés', () => {
        expect(stripEmoji('un tag \u2699\uFE0F apparaît')).toBe('un tag apparaît');
        expect(stripEmoji('« \u{1F501}\u2715 Annuler tout »')).toBe('« Annuler tout »');
        expect(stripEmoji('\u{1F9D1}\u200D\u2708\uFE0F Chauffeur')).toBe('Chauffeur');
    });

    it('garde les flèches de texte, les accents et les retours à la ligne', () => {
        const text = '\u2191 \u2193 \u2190 \u2192 © ™ été\n\n- « Départ »';
        expect(stripEmoji(text)).toBe(text);
        expect(stripEmoji('fin \u{1F3AE}\nsuite')).toBe('fin \nsuite');
    });
});
