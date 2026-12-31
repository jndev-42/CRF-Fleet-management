import { describe, expect, it } from 'vitest';
import { formatDecimal, formatEuros } from '@/lib/utils/formatDecimal';

const spaces = (text: string) => text.replace(/\s/g, ' ');

describe('formatDecimal', () => {
    it('écrit une virgule et garde le nombre de décimales demandé', () => {
        expect(formatDecimal(14.72)).toBe('14,7');
        expect(formatDecimal(3)).toBe('3,0');
        expect(formatDecimal(12.6, 0)).toBe('13');
    });
});

describe('formatEuros', () => {
    it('écrit un montant à la française', () => {
        expect(spaces(formatEuros(584.56))).toBe('584,56 €');
        expect(spaces(formatEuros(1234.5))).toBe('1 234,50 €');
        expect(spaces(formatEuros(0))).toBe('0,00 €');
    });

    it('ne laisse pas le symbole passer seul à la ligne', () => {
        expect(formatEuros(5)).not.toContain(' €');
    });
});
