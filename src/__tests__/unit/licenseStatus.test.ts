/**
 * Tests unitaires de la décision « papiers de conduite ».
 *
 * `getLicenseStatus` est la règle unique du bandeau, de la garde d'emprunt et du contrôle
 * quotidien. Elle doit être **pure** : seul le contrôle quotidien enregistre le début du
 * délai de grâce ; ni une visite ni une prise de véhicule ne doivent écrire.
 */
import { describe, it, expect } from 'vitest';
import {
    getLicenseStatus,
    INVALIDATION_GRACE_DAYS,
    VALIDATION_VALIDITY_DAYS,
    type LicenseRow,
} from '@/lib/licenseStatus';

const TODAY = '2026-09-05';

/** Date décalée de `days` par rapport à TODAY, au format YYYY-MM-DD. */
function daysFromToday(days: number): string {
    const d = new Date(`${TODAY}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
}

function row(overrides: Partial<LicenseRow> = {}): LicenseRow {
    return {
        papiers_valides: 1,
        last_validation: daysFromToday(-10),
        start_date_invalidation_process: null,
        ...overrides,
    };
}

describe('getLicenseStatus', () => {
    it('papiers valides et validation récente → non bloqué', () => {
        const status = getLicenseStatus(row(), TODAY);
        expect(status.validated).toBe(true);
        expect(status.blocked).toBe(false);
        expect(status.daysLeft).toBeNull();
        expect(status.startDateToPersist).toBeNull();
        expect(status.justInvalidated).toBe(false);
    });

    it('validation absente → invalide, délai à démarrer par le contrôle, aucune date annoncée', () => {
        const status = getLicenseStatus(row({ last_validation: null }), TODAY);
        expect(status.validated).toBe(false);
        expect(status.justInvalidated).toBe(true);
        expect(status.startDateToPersist).toBe(TODAY);
        // Le délai n'a pas démarré : ni blocage, ni compte à rebours.
        expect(status.blocked).toBe(false);
        expect(status.daysLeft).toBeNull();
        expect(status.blockDate).toBeNull();
    });

    it('validation expirée (> 182 j) alors que papiers_valides = 1 → transition', () => {
        const expired = daysFromToday(-(VALIDATION_VALIDITY_DAYS + 1));
        const status = getLicenseStatus(row({ last_validation: expired }), TODAY);
        expect(status.validated).toBe(false);
        expect(status.justInvalidated).toBe(true);
        expect(status.startDateToPersist).toBe(TODAY);
    });

    it('validation encore valide à la limite des 182 jours → reste valide', () => {
        const almost = daysFromToday(-(VALIDATION_VALIDITY_DAYS - 1));
        const status = getLicenseStatus(row({ last_validation: almost }), TODAY);
        expect(status.validated).toBe(true);
        expect(status.blocked).toBe(false);
    });

    it('expiration au jour près : valide le 182e jour, expirée le 183e', () => {
        expect(getLicenseStatus(row({ last_validation: daysFromToday(-VALIDATION_VALIDITY_DAYS) }), TODAY).validated).toBe(true);
        expect(getLicenseStatus(row({ last_validation: daysFromToday(-VALIDATION_VALIDITY_DAYS - 1) }), TODAY))
            .toMatchObject({ validated: false, startDateToPersist: TODAY });
    });

    it('expirée depuis longtemps sans délai démarré → jamais bloquée d\'office', () => {
        for (const papiers_valides of [0, 1]) {
            expect(getLicenseStatus(row({ papiers_valides, last_validation: daysFromToday(-900) }), TODAY))
                .toMatchObject({ validated: false, blocked: false, daysLeft: null, blockDate: null, startDateToPersist: TODAY });
        }
    });

    it('la date de blocage est le premier jour refusé, veille encore ouverte', () => {
        const start = daysFromToday(-INVALIDATION_GRACE_DAYS + 1);
        const papers = row({ papiers_valides: 0, last_validation: null, start_date_invalidation_process: start });
        expect(getLicenseStatus(papers, TODAY)).toMatchObject({ blocked: false, daysLeft: 1, blockDate: daysFromToday(1) });
        expect(getLicenseStatus(papers, daysFromToday(1))).toMatchObject({ blocked: true, daysLeft: 0, blockDate: daysFromToday(1) });
    });

    it('date de validation illisible → expirée, pas valide à vie', () => {
        expect(getLicenseStatus(row({ last_validation: 'illisible' }), TODAY)).toMatchObject({ validated: false, startDateToPersist: TODAY });
    });

    it('déjà invalide sans date de départ → la date est posée, sans re-transition', () => {
        const status = getLicenseStatus(
            row({ papiers_valides: 0, last_validation: null, start_date_invalidation_process: null }),
            TODAY,
        );
        expect(status.startDateToPersist).toBe(TODAY);
        expect(status.justInvalidated).toBe(false);
    });

    it('dans le délai de grâce → non bloqué, jours restants corrects', () => {
        const startedDaysAgo = 4;
        const status = getLicenseStatus(
            row({
                papiers_valides: 0,
                last_validation: null,
                start_date_invalidation_process: daysFromToday(-startedDaysAgo),
            }),
            TODAY,
        );
        expect(status.blocked).toBe(false);
        expect(status.daysLeft).toBe(INVALIDATION_GRACE_DAYS - startedDaysAgo);
        // Date déjà enregistrée : rien à réécrire.
        expect(status.startDateToPersist).toBeNull();
    });

    it('à l\'expiration du délai de grâce → bloqué, 0 jour restant', () => {
        const status = getLicenseStatus(
            row({
                papiers_valides: 0,
                last_validation: null,
                start_date_invalidation_process: daysFromToday(-INVALIDATION_GRACE_DAYS),
            }),
            TODAY,
        );
        expect(status.blocked).toBe(true);
        expect(status.daysLeft).toBe(0);
    });

    it('bien après le délai de grâce → toujours bloqué, jours restants plancher à 0', () => {
        const status = getLicenseStatus(
            row({
                papiers_valides: 0,
                last_validation: null,
                start_date_invalidation_process: daysFromToday(-(INVALIDATION_GRACE_DAYS + 30)),
            }),
            TODAY,
        );
        expect(status.blocked).toBe(true);
        expect(status.daysLeft).toBe(0);
    });

    it('papiers invalides sans date de départ connue → pas de blocage calculable', () => {
        // `last_validation` récente : la branche « expirée » ne s'applique pas, donc
        // aucune date n'est posée et le blocage reste indéterminé.
        const status = getLicenseStatus(
            row({ papiers_valides: 0, start_date_invalidation_process: null }),
            TODAY,
        );
        expect(status.validated).toBe(false);
        expect(status.daysLeft).toBeNull();
        expect(status.blocked).toBe(false);
    });

    it('délai de grâce traversant un changement d\'heure → jours restants exacts', () => {
        const previousTz = process.env.TZ;
        process.env.TZ = 'Europe/Paris';
        try {
            // Passage à l'heure d'hiver le 25 octobre 2026, dans les 14 jours.
            const status = getLicenseStatus(
                row({ papiers_valides: 0, start_date_invalidation_process: '2026-10-17' }),
                '2026-10-17',
            );
            expect(status.daysLeft).toBe(INVALIDATION_GRACE_DAYS);
            expect(status.blocked).toBe(false);
        } finally {
            process.env.TZ = previousTz;
        }
    });

    it('est pure : ne modifie pas la ligne reçue', () => {
        const input = row({ papiers_valides: 1, last_validation: null });
        const snapshot = JSON.stringify(input);
        getLicenseStatus(input, TODAY);
        expect(JSON.stringify(input)).toBe(snapshot);
    });
});
