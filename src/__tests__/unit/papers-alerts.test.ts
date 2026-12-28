import { describe, it, expect } from 'vitest';
import {
    papersCycleKey,
    papersCycleKeys,
    papersNotice,
    papersNoticeKey,
    papersStage,
    silencedStages,
} from '@/lib/alerts/papers';

describe('rappels des papiers', () => {
    it('un seul rappel vrai par jour', () => {
        expect([14, 4].map(papersStage)).toEqual(['expired', 'expired']);
        expect([3, 2, 1].map(papersStage)).toEqual(['soon', 'soon', 'soon']);
        expect(papersStage(0)).toBe('blocked');
    });

    it('les clés portent le compte et le cycle', () => {
        expect(papersCycleKey('u1', '2027-01-01')).toBe('papers-cycle:u1:2027-01-01');
        expect(papersNoticeKey('soon', 'u1', '2027-01-01')).toBe('papers-soon:u1:2027-01-01');
        expect(papersCycleKeys('u1', '2027-01-01')).toHaveLength(4);
        expect(papersCycleKeys('u1', '2027-01-01')).not.toEqual(papersCycleKeys('u1', '2027-08-01'));
    });

    it('cycle découvert : tait les seuils passés, pas celui du jour', () => {
        const today = '2027-01-10';
        expect(silencedStages('2027-01-15', 5, today)).toEqual(['expired']);
        expect(silencedStages('2027-01-13', 3, today)).toEqual(['expired']);
        expect(silencedStages('2027-01-12', 2, today)).toEqual(['expired', 'soon']);
        expect(silencedStages(today, 0, today)).toEqual(['expired', 'soon']);
        expect(silencedStages('2027-01-09', 0, today)).toEqual(['expired', 'soon', 'blocked']);
    });

    it('contenu de chaque rappel', () => {
        expect(papersNotice('expired', '2027-01-15', 14)).toEqual({ kind: 'papers-expired', blockDate: '2027-01-15' });
        expect(papersNotice('soon', '2027-01-15', 2)).toEqual({ kind: 'papers-block-soon', blockDate: '2027-01-15', daysLeft: 2 });
        expect(papersNotice('blocked', '2027-01-15', 0)).toEqual({ kind: 'papers-blocked', blockDate: '2027-01-15' });
    });
});
