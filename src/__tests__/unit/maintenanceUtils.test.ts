import { describe, it, expect } from 'vitest';
import { getNextCtDate, getNextRevision, formatDuration, getRevisionDisplay, fuelThresholdLabel, getCtSchedule, getPollutionSchedule, getNextPollutionDate, defaultPollutionTracking, ctCycleYears, lastRecordDay } from '@/lib/maintenanceUtils';
import type { MaintenanceRecord } from '@/app/vehicles/[id]/types';

// ─────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────

function makeRecord(overrides: Partial<MaintenanceRecord> = {}): MaintenanceRecord {
    return {
        id: 'rec-1',
        vehicleId: 'v-1',
        date: '2024-01-15',
        type: 'CT',
        mileage: null,
        createdAt: '2024-01-15T10:00:00.000Z',
        ...overrides,
    };
}

// ─────────────────────────────────────────────
// getNextCtDate
// ─────────────────────────────────────────────

describe('getNextCtDate', () => {
    it('VPSP without history: firstRegistrationDate + 1 year', () => {
        const vehicle = { type: 'VPSP', firstRegistrationDate: '2021-09-01' };
        const result = getNextCtDate(vehicle, []);
        expect(result).not.toBeNull();
        expect(result!.toISOString().startsWith('2022-09-01')).toBe(true);
    });

    it('VPSP with CT history: lastCT + 1 year', () => {
        const vehicle = { type: 'VPSP', firstRegistrationDate: '2021-09-01' };
        const records = [makeRecord({ date: '2025-02-20', type: 'CT' })];
        const result = getNextCtDate(vehicle, records);
        expect(result).not.toBeNull();
        expect(result!.toISOString().startsWith('2026-02-20')).toBe(true);
    });

    it('VL without history: firstRegistrationDate + 4 years', () => {
        const vehicle = { type: 'VL', firstRegistrationDate: '2018-03-20' };
        const result = getNextCtDate(vehicle, []);
        expect(result).not.toBeNull();
        expect(result!.toISOString().startsWith('2022-03-20')).toBe(true);
    });

    it('VL with CT history: lastCT + 2 years', () => {
        const vehicle = { type: 'VL', firstRegistrationDate: '2018-03-20' };
        const records = [makeRecord({ date: '2023-06-10', type: 'CT' })];
        const result = getNextCtDate(vehicle, records);
        expect(result).not.toBeNull();
        expect(result!.toISOString().startsWith('2025-06-10')).toBe(true);
    });

    it('VL with CT_REVISION history: uses CT_REVISION record', () => {
        const vehicle = { type: 'VL', firstRegistrationDate: '2018-03-20' };
        const records = [makeRecord({ date: '2023-01-01', type: 'CT_REVISION' })];
        const result = getNextCtDate(vehicle, records);
        expect(result).not.toBeNull();
        expect(result!.toISOString().startsWith('2025-01-01')).toBe(true);
    });

    it('returns null when no firstRegistrationDate and no records', () => {
        const vehicle = { type: 'VL', firstRegistrationDate: null };
        const result = getNextCtDate(vehicle, []);
        expect(result).toBeNull();
    });

    it('picks the latest CT record when multiple exist', () => {
        const vehicle = { type: 'VL', firstRegistrationDate: '2018-03-20' };
        const records = [
            makeRecord({ id: 'r1', date: '2021-06-10', type: 'CT' }),
            makeRecord({ id: 'r2', date: '2023-06-10', type: 'CT' }),
        ];
        const result = getNextCtDate(vehicle, records);
        expect(result!.toISOString().startsWith('2025-06-10')).toBe(true);
    });
});

// ─────────────────────────────────────────────
// formatDuration
// ─────────────────────────────────────────────

describe('formatDuration', () => {
    it('20 days → "20 jours"', () => {
        expect(formatDuration(20)).toBe('20 jours');
    });

    it('1 day → "1 jour"', () => {
        expect(formatDuration(1)).toBe('1 jour');
    });

    it('0 days → "0 jour"', () => {
        expect(formatDuration(0)).toBe('0 jour');
    });

    it('45 days → "1 mois"', () => {
        expect(formatDuration(45)).toBe('1 mois');
    });

    it('90 days → "3 mois"', () => {
        expect(formatDuration(90)).toBe('3 mois');
    });

    it('400 days → "1 an et 1 mois"', () => {
        expect(formatDuration(400)).toBe('1 an et 1 mois');
    });

    it('730 days → "2 ans"', () => {
        expect(formatDuration(730)).toBe('2 ans');
    });

    it('365 days → "1 an"', () => {
        expect(formatDuration(365)).toBe('1 an');
    });
});

// ─────────────────────────────────────────────
// getNextRevision
// ─────────────────────────────────────────────

describe('getNextRevision', () => {
    const baseVehicle = {
        mileage: 20000,
        firstRegistrationDate: '2020-06-15',
        revisionKmInterval: 15000,
        revisionYearInterval: 1,
    };

    it('returns null when both intervals are null', () => {
        const vehicle = { ...baseVehicle, revisionKmInterval: null, revisionYearInterval: null };
        expect(getNextRevision(vehicle, [])).toBeNull();
    });

    it('returns nextDate and remainingKm when no history — uses firstRegistrationDate', () => {
        const result = getNextRevision(baseVehicle, []);
        expect(result).not.toBeNull();
        expect(result!.nextDate).toBeInstanceOf(Date);
        // With no base mileage from record, remainingKm = full interval
        expect(result!.remainingKm).toBe(15000);
    });

    it('uses last REVISION record as baseline for date and km', () => {
        const records = [
            makeRecord({ date: '2024-01-15', type: 'REVISION', mileage: 10000 }),
        ];
        const vehicle = { ...baseVehicle, mileage: 12000 };
        const result = getNextRevision(vehicle, records);
        expect(result).not.toBeNull();
        // nextDate = 2024-01-15 + 1 year = 2025-01-15
        expect(result!.nextDate.toISOString().startsWith('2025-01-15')).toBe(true);
        // remainingKm = 15000 - (12000 - 10000) = 13000
        expect(result!.remainingKm).toBe(13000);
    });

    it('uses last CT_REVISION record as baseline', () => {
        const records = [
            makeRecord({ date: '2024-06-01', type: 'CT_REVISION', mileage: 5000 }),
        ];
        const vehicle = { ...baseVehicle, mileage: 8000 };
        const result = getNextRevision(vehicle, records);
        expect(result).not.toBeNull();
        expect(result!.nextDate.toISOString().startsWith('2025-06-01')).toBe(true);
        // remainingKm = 15000 - (8000 - 5000) = 12000
        expect(result!.remainingKm).toBe(12000);
    });

    it('returns correct values when only km interval is set', () => {
        const vehicle = { ...baseVehicle, revisionYearInterval: null, mileage: 12000 };
        const records = [makeRecord({ date: '2024-01-01', type: 'REVISION', mileage: 10000 })];
        const result = getNextRevision(vehicle, records);
        expect(result).not.toBeNull();
        // No year interval → nextDate uses firstRegistrationDate fallback? No, no year interval so nextDate falls back to today
        expect(result!.remainingKm).toBe(13000);
    });
});

// ─────────────────────────────────────────────
// getRevisionDisplay / fuelThresholdLabel
// ─────────────────────────────────────────────

describe('getRevisionDisplay', () => {
    const base = { mileage: 45000, firstRegistrationDate: '2024-01-01', revisionKmInterval: 30000, revisionYearInterval: 2 };

    it('sans historique : date seule, jamais de km', () => {
        const r = getRevisionDisplay(base, []);
        expect(r).not.toBeNull();
        expect(r!.nextDate!.getFullYear()).toBe(2026);
        expect(r!.remainingKm).toBeNull();
    });

    it('intervalle km seul avec dernière révision à 40 000 km : km sans date', () => {
        const r = getRevisionDisplay(
            { ...base, revisionYearInterval: null },
            [makeRecord({ type: 'REVISION', mileage: 40000, date: '2025-01-01' })],
        );
        expect(r).toEqual({ nextDate: null, remainingKm: 25000 });
    });

    it('date et km quand les deux sont calculables', () => {
        const r = getRevisionDisplay(base, [makeRecord({ type: 'CT_REVISION', mileage: 40000, date: '2025-06-01' })]);
        expect(r!.nextDate!.getFullYear()).toBe(2027);
        expect(r!.remainingKm).toBe(25000);
    });

    it('retourne null sans aucun calcul possible', () => {
        expect(getRevisionDisplay({ ...base, revisionYearInterval: null }, [])).toBeNull();
        expect(getRevisionDisplay({ ...base, firstRegistrationDate: null, revisionKmInterval: null }, [])).toBeNull();
    });
});

describe('fuelThresholdLabel', () => {
    it.each([[25, '25 % (1/4)'], [50, '50 % (1/2)'], [75, '75 % (3/4)'], [30, '30 %']])('%i → %s', (p, label) => {
        expect(fuelThresholdLabel(p)).toBe(label);
    });
});

// ─────────────────────────────────────────────
// Story 2 — CT par type, pollution, surcharges
// ─────────────────────────────────────────────

describe('getCtSchedule — périodicités par type et surcharge', () => {
    const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

    it('Remorque : aucun CT, même avec une MEC ou une surcharge', () => {
        expect(getCtSchedule({ type: 'Remorque', firstRegistrationDate: '2020-05-01' }, [])).toEqual({ date: null, isManualOverride: false });
        expect(getCtSchedule({ type: 'Remorque', firstRegistrationDate: '2020-05-01', nextCtDateOverride: '2026-12-20' }, []).date).toBeNull();
    });

    it('Quad sans historique : MEC + 5 ans', () => {
        expect(day(getNextCtDate({ type: 'Quad', firstRegistrationDate: '2022-03-10' }, []))).toBe('2027-03-10');
    });

    it('Moto avec CT : dernier CT + 3 ans', () => {
        expect(day(getNextCtDate({ type: 'Moto', firstRegistrationDate: '2019-01-01' }, [makeRecord({ date: '2024-06-01' })]))).toBe('2027-06-01');
    });

    it('VL avec CT : dernier CT + 2 ans ; Minibus et PCM idem', () => {
        const records = [makeRecord({ date: '2025-01-15' })];
        for (const type of ['VL', 'Minibus', 'PCM', 'Utilitaire']) {
            expect(day(getNextCtDate({ type, firstRegistrationDate: '2018-01-01' }, records))).toBe('2027-01-15');
        }
    });

    it('surcharge valide prioritaire (isManualOverride)', () => {
        const s = getCtSchedule({ type: 'VL', firstRegistrationDate: '2018-01-01', nextCtDateOverride: '2026-12-20' }, [makeRecord({ date: '2025-01-15' })]);
        expect(day(s.date)).toBe('2026-12-20');
        expect(s.isManualOverride).toBe(true);
    });

    it('surcharge invalide ignorée : calcul automatique', () => {
        const s = getCtSchedule({ type: 'VL', firstRegistrationDate: '2018-01-01', nextCtDateOverride: '20/12/2026' }, [makeRecord({ date: '2025-01-15' })]);
        expect(day(s.date)).toBe('2027-01-15');
        expect(s.isManualOverride).toBe(false);
    });

    it('les passages POLLUTION et REVISION ne comptent pas comme CT', () => {
        const records = [makeRecord({ date: '2025-01-15', type: 'POLLUTION' }), makeRecord({ date: '2025-02-15', type: 'REVISION' })];
        expect(day(getNextCtDate({ type: 'VL', firstRegistrationDate: '2022-03-20' }, records))).toBe('2026-03-20');
    });
});

describe('defaultPollutionTracking', () => {
    it.each([
        ['PCM', null, true],
        ['VPSP', 'Diesel', true],
        ['Utilitaire', 'Essence', true],
        ['Utilitaire', 'Électrique', false],
        ['VL', 'Diesel', false],
        ['Remorque', null, false],
        ['VPSP', 'Non applicable', false],
        ['Quad', 'Essence', false],
    ])('(%s, %s) → %s', (type, fuel, expected) => {
        expect(defaultPollutionTracking(type, fuel)).toBe(expected);
    });
});

describe('getPollutionSchedule', () => {
    const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
    const base = { firstRegistrationDate: null as string | null, pollutionTracking: true };

    it('suivi désactivé : null', () => {
        expect(getPollutionSchedule({ ...base, type: 'VPSP', pollutionTracking: false, firstRegistrationDate: '2021-01-01' }, [])).toEqual({ date: null, isManualOverride: false });
    });

    it('Remorque : null', () => {
        expect(getNextPollutionDate({ ...base, type: 'Remorque', firstRegistrationDate: '2021-01-01' }, [])).toBeNull();
    });

    it('VPSP : dernier événement POLLUTION/CT + 1 an', () => {
        const records = [makeRecord({ date: '2025-04-01', type: 'CT' }), makeRecord({ id: 'p', date: '2025-06-01', type: 'POLLUTION' })];
        expect(day(getNextPollutionDate({ ...base, type: 'VPSP' }, records))).toBe('2026-06-01');
    });

    it('VPSP sans historique : MEC + 1 an', () => {
        expect(day(getNextPollutionDate({ ...base, type: 'VPSP', firstRegistrationDate: '2025-09-01' }, []))).toBe('2026-09-01');
    });

    it('Utilitaire, contrôle du cycle fait : dernier CT + 3 ans', () => {
        const records = [makeRecord({ date: '2025-01-10', type: 'CT' }), makeRecord({ id: 'p', date: '2026-01-20', type: 'POLLUTION' })];
        expect(day(getNextPollutionDate({ ...base, type: 'Utilitaire' }, records))).toBe('2028-01-10');
    });

    it('Utilitaire, contrôle à faire : dernier CT + 1 an', () => {
        expect(day(getNextPollutionDate({ ...base, type: 'Utilitaire' }, [makeRecord({ date: '2025-01-10', type: 'CT_REVISION' })]))).toBe('2026-01-10');
    });

    it('sans CT : dernier contrôle pollution + 2 ans, sinon MEC + 5 ans, sinon null', () => {
        expect(day(getNextPollutionDate({ ...base, type: 'PCM' }, [makeRecord({ date: '2025-03-01', type: 'POLLUTION' })]))).toBe('2027-03-01');
        expect(day(getNextPollutionDate({ ...base, type: 'PCM', firstRegistrationDate: '2021-02-01' }, []))).toBe('2026-02-01');
        expect(getNextPollutionDate({ ...base, type: 'PCM' }, [])).toBeNull();
    });

    it('surcharge prioritaire (isManualOverride)', () => {
        const s = getPollutionSchedule({ ...base, type: 'VL', nextPollutionDateOverride: '2027-02-02' }, [makeRecord({ date: '2025-01-10' })]);
        expect(day(s.date)).toBe('2027-02-02');
        expect(s.isManualOverride).toBe(true);
    });
});

describe('ctCycleYears', () => {
    it('périodicités CT par type', () => {
        expect(ctCycleYears('Remorque')).toBeNull();
        expect(ctCycleYears('VPSP')).toEqual({ first: 1, next: 1 });
        expect(ctCycleYears('Moto')).toEqual({ first: 5, next: 3 });
        expect(ctCycleYears('quad')).toEqual({ first: 5, next: 3 });
        expect(ctCycleYears('VL')).toEqual({ first: 4, next: 2 });
        expect(ctCycleYears('PCM')).toEqual({ first: 4, next: 2 });
        expect(ctCycleYears(null)).toEqual({ first: 4, next: 2 });
    });
});

describe('lastRecordDay', () => {
    const rec = (date: string, type: MaintenanceRecord['type']): MaintenanceRecord => ({ id: date, vehicleId: 'v', date, type, mileage: null, createdAt: date });
    it('dernier jour parmi les types demandés, horodatage ramené au jour', () => {
        const records = [rec('2025-01-10', 'CT'), rec('2026-02-01', 'REVISION'), rec('2025-06-01T08:00:00Z', 'CT_REVISION')];
        expect(lastRecordDay(records, ['CT', 'CT_REVISION'])).toBe('2025-06-01');
        expect(lastRecordDay(records, ['POLLUTION'])).toBeNull();
    });
});
