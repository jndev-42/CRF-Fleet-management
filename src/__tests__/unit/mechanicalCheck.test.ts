import { describe, it, expect } from 'vitest';
import {
    MECHANICAL_CHECK_ITEMS,
    checkInMechanicalCheckSchema,
    freezeMechanicalCheckItems,
    mechanicalCheckSubmissionSchema,
    parisMonth,
    type MechanicalCheckItemInput,
} from '@/lib/mechanicalCheck';
import { resolveNotice } from '@/lib/mail/notices';
import { mailAudience } from '@/lib/mail/audience';
import { ROLES } from '@/lib/roles';

function makeAllOkItems(): MechanicalCheckItemInput[] {
    return MECHANICAL_CHECK_ITEMS.map(item => ({ key: item.key, status: 'OK' }));
}

describe('mechanicalCheck — module pur', () => {
    it('valide une checklist complète de 11 points à OK sans commentaire', () => {
        const parsed = mechanicalCheckSubmissionSchema.parse({ items: makeAllOkItems() });
        expect(parsed.items).toHaveLength(11);
    });

    it('refuse une checklist où un point manque', () => {
        const items = makeAllOkItems().slice(0, 10);
        const result = mechanicalCheckSubmissionSchema.safeParse({ items });
        expect(result.success).toBe(false);
    });

    it('refuse une checklist avec un point inconnu ou en double', () => {
        const dup = [...makeAllOkItems().slice(0, 10), { key: MECHANICAL_CHECK_ITEMS[0].key, status: 'OK' as const }];
        expect(mechanicalCheckSubmissionSchema.safeParse({ items: dup }).success).toBe(false);

        const unknown = [...makeAllOkItems().slice(0, 10), { key: 'unknown_key', status: 'OK' as const }];
        expect(mechanicalCheckSubmissionSchema.safeParse({ items: unknown }).success).toBe(false);
    });

    it('refuse FIXED ou UNRESOLVED sans commentaire ou avec espaces seuls', () => {
        for (const status of ['FIXED', 'UNRESOLVED'] as const) {
            const missingComment = makeAllOkItems();
            missingComment[0] = { key: missingComment[0].key, status };
            expect(mechanicalCheckSubmissionSchema.safeParse({ items: missingComment }).success).toBe(false);

            const blankComment = makeAllOkItems();
            blankComment[0] = { key: blankComment[0].key, status, comment: '   ' };
            expect(mechanicalCheckSubmissionSchema.safeParse({ items: blankComment }).success).toBe(false);
        }
    });

    it('accepte FIXED et UNRESOLVED avec commentaire non vide et fige les libellés serveur', () => {
        const items = makeAllOkItems();
        items[0] = { key: items[0].key, status: 'OK', comment: 'ignoré' };
        items[1] = { key: items[1].key, status: 'FIXED', comment: '  Appoint fait  ' };
        items[2] = { key: items[2].key, status: 'UNRESOLVED', comment: '  Réservoir fissuré  ' };

        const parsed = mechanicalCheckSubmissionSchema.parse({ items });
        const frozen = freezeMechanicalCheckItems(parsed.items);

        expect(frozen.hasIssues).toBe(true);
        expect(frozen.hasUnresolvedIssues).toBe(true);
        expect(frozen.items[0].label).toBe(MECHANICAL_CHECK_ITEMS[0].label);
        expect(frozen.items[0].comment).toBeNull();
        expect(frozen.items[1].comment).toBe('Appoint fait');
        expect(frozen.items[2].comment).toBe('Réservoir fissuré');
    });

    it('calcule hasIssues=true et hasUnresolvedIssues=false lorsque seuls des problèmes corrigés existent', () => {
        const items = makeAllOkItems();
        items[3] = { key: items[3].key, status: 'FIXED', comment: 'Liquide complété' };
        const frozen = freezeMechanicalCheckItems(items);
        expect(frozen.hasIssues).toBe(true);
        expect(frozen.hasUnresolvedIssues).toBe(false);
    });

    it('valide et refuse correctement le payload d’esquive au retour', () => {
        expect(checkInMechanicalCheckSchema.safeParse({ mode: 'SKIPPED', reason: 'Départ urgent' }).success).toBe(true);
        expect(checkInMechanicalCheckSchema.safeParse({ mode: 'SKIPPED', reason: '   ' }).success).toBe(false);
        expect(checkInMechanicalCheckSchema.safeParse({ mode: 'COMPLETED', items: makeAllOkItems() }).success).toBe(true);
    });

    it('calcule le mois calendaire en heure de Paris (bascule UTC+2)', () => {
        // 31 mars 2026 à 21h30 UTC = 23h30 Paris (mars)
        expect(parisMonth(new Date('2026-03-31T21:30:00Z'))).toBe('2026-03');
        // 31 mars 2026 à 22h30 UTC = 00h30 le 1er avril Paris (avril)
        expect(parisMonth(new Date('2026-03-31T22:30:00Z'))).toBe('2026-04');
    });

    it('résout les notices mail N43 et N44 en français, neutres et dans la catégorie vehicles', () => {
        const issues = resolveNotice({ kind: 'mechanical-check-issues', vehicle: 'VL 18' });
        expect(issues.category).toBe('vehicles');
        expect(issues.origin).toBe('action');
        expect(issues.subject).toContain('VL 18');
        expect(issues.sentence).toContain('VL 18');

        const skipped = resolveNotice({ kind: 'mechanical-check-skipped', vehicle: 'VPSP 753' });
        expect(skipped.category).toBe('vehicles');
        expect(skipped.origin).toBe('action');
        expect(skipped.subject).toContain('VPSP 753');
        expect(skipped.sentence).toContain('VPSP 753');

        const expectedRanks = [[ROLES.RESP_VEHICULE], [ROLES.PRESIDENT], [ROLES.ADMIN]];
        expect(mailAudience('mechanical-check-issues')?.ranks).toEqual(expectedRanks);
        expect(mailAudience('mechanical-check-skipped')?.ranks).toEqual(expectedRanks);
    });
});
