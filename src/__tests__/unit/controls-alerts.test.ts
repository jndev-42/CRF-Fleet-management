import { describe, it, expect } from 'vitest';
import {
    buildControlsDigestMessage,
    controlCycleKeys,
    detectControlAlerts,
    staleOverdueKeys,
    toControlsDigest,
    type ControlDue,
} from '@/lib/alerts/controls';
import { addDays, computeControls, type ControlAppointment, type ControlVehicle } from '@/lib/fleetTracking/controls';
import type { MaintenanceRecord } from '@/app/vehicles/[id]/types';

const TODAY = '2027-01-10';
const day = (n: number) => addDays(TODAY, n);
const none: ReadonlySet<string> = new Set();

const vehicle = (over: Partial<ControlVehicle> = {}): ControlVehicle => ({
    id: 'v1', name: 'VL 18', plate: null, type: 'VL', mileage: 10_000, firstRegistrationDate: null,
    revisionKmInterval: null, revisionYearInterval: null, desinfTracking: false, nextDesinfMaxDate: null,
    pollutionTracking: false, nextCtDateOverride: null, nextPollutionDateOverride: null, ...over,
});
const appointment = (date: string): ControlAppointment =>
    ({ id: 'a', vehicleId: 'v1', controlType: 'CT', appointmentDate: date, contactId: null, contactName: null, notes: null, taskId: null });
const rowsOf = (v: ControlVehicle, appointments: ControlAppointment[] = [], records: MaintenanceRecord[] = []) =>
    computeControls([v], records, appointments, TODAY);
const stages = (v: ControlVehicle, appointments?: ControlAppointment[], records?: MaintenanceRecord[]) =>
    detectControlAlerts(rowsOf(v, appointments, records), TODAY, none).map(a => a.stage);

/** Révision du 01/09/2026 à 10 000 km, tous les 15 000 km ou 1 an. */
const revised = (mileage: number) => vehicle({ mileage, revisionKmInterval: 15_000, revisionYearInterval: 1 });
const REVISION: MaintenanceRecord = { id: 'r', vehicleId: 'v1', date: '2026-09-01', type: 'REVISION', mileage: 10_000, createdAt: '' };

describe('detectControlAlerts', () => {
    it.each([[31, []], [30, ['soon']], [0, ['soon']], [-1, ['overdue']], [-400, ['overdue']]])('CT à %i jour(s) : %j', (n, expected) => {
        expect(stages(vehicle({ nextCtDateOverride: day(n) }))).toEqual(expected);
    });

    it('rendez-vous à venir : tait « à prévoir », pas « dépassé »', () => {
        expect(stages(vehicle({ nextCtDateOverride: day(10) }), [appointment(TODAY)])).toEqual([]);
        expect(stages(vehicle({ nextCtDateOverride: day(-1) }), [appointment(day(5))])).toEqual(['overdue']);
    });

    it('rendez-vous passé : ne compte plus, comme dans l\'onglet', () => {
        expect(stages(vehicle({ nextCtDateOverride: day(10) }), [appointment(day(-1))])).toEqual(['soon']);
    });

    it('jamais la désinfection', () => {
        expect(stages(vehicle({ type: 'VPSP', desinfTracking: true, nextDesinfMaxDate: day(-3) }))).toEqual([]);
    });

    it('révision au kilométrage : même clé quel que soit le kilométrage, puis quand la date passe', () => {
        const alertAt = (mileage: number, today = TODAY) =>
            detectControlAlerts(computeControls([revised(mileage)], [REVISION], [], today), today, none);
        expect(alertAt(24_999)).toEqual([]);
        const [first] = alertAt(25_000);
        expect(first).toMatchObject({ key: 'control-overdue:v1:REVISION:2027-09-01', stage: 'overdue', dueDate: null });
        expect(alertAt(31_000)[0].key).toBe(first.key);
        expect(alertAt(31_000, '2027-09-02')[0]).toMatchObject({ key: first.key, dueDate: '2027-09-01' });
    });

    it('clé déjà envoyée tue ; une nouvelle échéance a d\'autres clés', () => {
        const rows = rowsOf(vehicle({ nextCtDateOverride: day(10) }));
        expect(detectControlAlerts(rows, TODAY, new Set(controlCycleKeys(rows[0])))).toEqual([]);
        const next = rowsOf(vehicle({ nextCtDateOverride: day(12) }));
        expect(detectControlAlerts(next, TODAY, new Set(controlCycleKeys(rows[0])))).toHaveLength(1);
    });
});

describe('staleOverdueKeys', () => {
    it('kilométrage corrigé sous le seuil : la clé « dépassé » est libérée, pas tant qu\'il est atteint', () => {
        const key = 'control-overdue:v1:REVISION:2027-09-01';
        const at = (mileage: number) => staleOverdueKeys(rowsOf(revised(mileage), [], [REVISION]), TODAY, new Set([key]));
        expect(at(26_000)).toEqual([]);
        expect(at(12_000)).toEqual([key]);
    });
});

describe('buildControlsDigestMessage', () => {
    const due = (i: number): ControlDue => ({ vehicle: `VL ${i}`, controlType: 'CT', dueDate: '2027-01-05' });
    const many = (n: number) => Array.from({ length: n }, (_, i) => due(i + 1));

    it('une seule étape, au singulier', () => {
        expect(buildControlsDigestMessage({ overdue: many(1), soon: [] })).toBe('1 contrôle dépassé : VL 1 (contrôle technique, 05/01/2027).');
    });

    it('liste plafonnée, avec le nombre restant par étape', () => {
        const message = buildControlsDigestMessage({ overdue: many(5), soon: many(40) });
        expect(message).toContain('5 contrôles dépassés : VL 1 (');
        expect(message).toContain('VL 4 (contrôle technique, 05/01/2027) et 1 autre. 40 contrôles à prévoir sous 30 jours : ');
        expect(message).toMatch(/ et 36 autres\.$/);
        expect(message).not.toContain('VL 5 (');
        expect(message.length).toBeLessThan(500);
    });

    it('le résumé ne garde que véhicule, contrôle et échéance', () => {
        const alerts = detectControlAlerts(rowsOf(vehicle({ nextCtDateOverride: day(-1) })), TODAY, none);
        expect(toControlsDigest(alerts)).toEqual({ overdue: [{ vehicle: 'VL 18', controlType: 'CT', dueDate: day(-1) }], soon: [] });
    });
});
