/** Tests unitaires — points d'attention (`src/lib/fleetTracking/attention.ts`) : niveaux, ordre, filtre par UL. */
import { describe, it, expect } from 'vitest';
import type { MaintenanceRecord } from '@/app/vehicles/[id]/types';
import {
    buildAttention, filterByUl, incidentTypeLabel, resolveUlFilter,
    type AttentionAppointment, type AttentionIncident, type AttentionSources, type AttentionVehicleSource,
} from '@/lib/fleetTracking/attention';

const TODAY = '2026-12-23';

function vehicle(name: string, overrides: Partial<AttentionVehicleSource> = {}): AttentionVehicleSource {
    return {
        id: name, name, plate: null, type: 'VL', mileage: 50_000, firstRegistrationDate: null,
        revisionKmInterval: null, revisionYearInterval: null, desinfTracking: false, nextDesinfMaxDate: null,
        pollutionTracking: false, nextCtDateOverride: '2030-01-01', nextPollutionDateOverride: null, owner: null,
        ...overrides,
    };
}
const revision = (vehicleId: string, date: string, mileage: number | null = null): MaintenanceRecord =>
    ({ id: `${vehicleId}-${date}`, vehicleId, date, type: 'REVISION', mileage, createdAt: '' });
const incident = (vehicleId: string, day: string, id = `${vehicleId}-${day}`): AttentionSources['incidents'][number] => ({
    vehicleId,
    incident: { kind: 'INCIDENT', level: 2, id, type: 'ACCIDENT', at: `${day}T10:00:00.000Z`, day, dayIsDeclaration: false, location: null, dossierStatus: 'NEW' } satisfies AttentionIncident,
});
const build = (vehicles: AttentionVehicleSource[], rest: Partial<Omit<AttentionSources, 'vehicles'>> = {}) =>
    buildAttention({ vehicles, records: [], appointments: [], incidents: [], ...rest }, TODAY);
const summary = (list: ReturnType<typeof build>) => list.map(v => `${v.name}:${v.points.map(p => p.level).join('')}`);

describe('buildAttention', () => {
    it('ordre de l\'exemple de issue-rules.md, quel que soit l\'ordre d\'entrée', () => {
        const list = build([
            vehicle('75-182', { nextCtDateOverride: null }),
            vehicle('75-184', { pollutionTracking: true, nextPollutionDateOverride: '2027-01-13' }),
            vehicle('75-186'),
            vehicle('75-190', { revisionYearInterval: 1 }),
            vehicle('75-188', { nextCtDateOverride: '2026-12-19' }),
            vehicle('75-192'),
        ], {
            records: [revision('75-190', '2025-12-22')],
            appointments: [{ vehicleId: '75-190', controlType: 'REVISION', appointmentDate: '2026-12-28' }],
            incidents: [incident('75-186', '2026-12-20'), incident('75-188', '2026-12-12')],
        });
        expect(summary(list)).toEqual(['75-188:12', '75-190:1', '75-186:2', '75-184:3', '75-182:4']);
        expect(list[0].points[0]).toMatchObject({ dueDate: '2026-12-19', daysUntilDue: -4 });
        expect(list[1].points[0]).toMatchObject({ dueDate: '2026-12-22', appointmentDate: '2026-12-28' });
    });

    it('30 jours présent, 31 jours absent, aujourd\'hui à venir et hier dépassé', () => {
        const list = build([
            vehicle('j30', { nextCtDateOverride: '2027-01-22' }),
            vehicle('j31', { nextCtDateOverride: '2027-01-23' }),
            vehicle('j0', { nextCtDateOverride: TODAY }),
            vehicle('j-1', { nextCtDateOverride: '2026-12-22' }),
        ]);
        expect(summary(list)).toEqual(['j-1:1', 'j0:3', 'j30:3']);
    });

    it('dans un véhicule : dépassés du plus ancien, incidents du plus récent, à venir, date inconnue', () => {
        const [v] = build([vehicle('v', {
            type: 'VPSP', nextCtDateOverride: '2026-12-20', pollutionTracking: true, nextPollutionDateOverride: '2026-12-01',
            desinfTracking: true, nextDesinfMaxDate: '2027-01-02', revisionYearInterval: 1,
        })], { incidents: [incident('v', '2026-12-02'), incident('v', '2026-12-10')] });
        expect(v.points.map(p => p.kind === 'INCIDENT' ? p.day : p.controlType))
            .toEqual(['POLLUTION', 'CT', '2026-12-10', '2026-12-02', 'DESINFECTION', 'REVISION']);
    });

    it('entre véhicules à égalité de niveau : incident le plus récent, puis nom (ordre numérique)', () => {
        const list = build([
            vehicle('VL 10', { nextCtDateOverride: null }), vehicle('VL 9', { nextCtDateOverride: null }),
            vehicle('a'), vehicle('b'),
            vehicle('d', { nextCtDateOverride: '2026-12-20' }), vehicle('c', { nextCtDateOverride: '2026-12-20' }),
        ], { incidents: [incident('a', '2026-12-01'), incident('b', '2026-12-05')] });
        expect(list.map(v => v.name)).toEqual(['c', 'd', 'b', 'a', 'VL 9', 'VL 10']);
    });

    it('révision au kilométrage atteint, date lointaine : niveau 1', () => {
        const v = vehicle('v', { revisionYearInterval: 2, revisionKmInterval: 10_000 });
        const [over] = build([v], { records: [revision('v', '2026-06-01', 38_760)] });
        expect(over.points[0]).toMatchObject({ level: 1, controlType: 'REVISION', dueDate: '2028-06-01', remainingKm: -1240 });
        expect(build([v], { records: [revision('v', '2026-06-01', 40_000)] })[0].points[0]).toMatchObject({ level: 1, remainingKm: 0 });
        expect(build([v], { records: [revision('v', '2026-06-01', 40_001)] })).toEqual([]);
    });

    it('kilométrage de la dernière révision inconnu : kilomètres restants non affichés', () => {
        const [v] = build([vehicle('v', { revisionYearInterval: 1, revisionKmInterval: 10_000 })], { records: [revision('v', '2025-12-30')] });
        expect(v.points[0]).toMatchObject({ level: 3, remainingKm: null });
    });

    it('rendez-vous : à venir ou du jour gardé, passé ignoré, y compris pour une date inconnue', () => {
        const at = (vehicleId: string, appointmentDate: string): AttentionAppointment => ({ vehicleId, controlType: 'CT', appointmentDate });
        const list = build([
            vehicle('passe', { nextCtDateOverride: '2026-12-10' }),
            vehicle('jour', { nextCtDateOverride: '2026-12-11' }),
            vehicle('inconnue', { nextCtDateOverride: null }),
        ], { appointments: [at('passe', '2026-12-22'), at('jour', TODAY), at('inconnue', '2027-01-05')] });
        expect(list.map(v => v.points[0].kind !== 'INCIDENT' && v.points[0].appointmentDate)).toEqual([null, TODAY, '2027-01-05']);
    });
});

describe('filtre par UL', () => {
    const list = build([
        vehicle('own', { nextCtDateOverride: null, owner: { ulId: null, assignedUlId: null } }),
        vehicle('assigned', { nextCtDateOverride: null, owner: { ulId: null, assignedUlId: 'ul-x' } }),
        vehicle('x', { nextCtDateOverride: null, owner: { ulId: 'ul-x', assignedUlId: null } }),
        vehicle('y', { nextCtDateOverride: null, owner: { ulId: 'ul-y', assignedUlId: null } }),
    ]);
    const names = (filter: string | null) => filterByUl(list, filter).map(v => v.name).sort();

    it('un véhicule attribué répond à son UL et aux véhicules de la DT', () => {
        expect(names(null)).toEqual(['assigned', 'own', 'x', 'y']);
        expect(names('ul-x')).toEqual(['assigned', 'x']);
        expect(names('dt')).toEqual(['assigned', 'own']);
    });

    it('UL inconnue ou périmètre UL : filtre ignoré', () => {
        const uls = [{ id: 'ul-x', name: 'X' }];
        expect(resolveUlFilter('ul-x', { scope: 'dt', uls })).toBe('ul-x');
        expect(resolveUlFilter('dt', { scope: 'dt', uls })).toBe('dt');
        expect(resolveUlFilter('ul-z', { scope: 'dt', uls })).toBeNull();
        expect(resolveUlFilter('dt', { scope: 'ul', uls: [] })).toBeNull();
    });
});

it('libellés des types d\'incident', () => {
    expect([incidentTypeLabel('ACCIDENT'), incidentTypeLabel('FLASH'), incidentTypeLabel(null)]).toEqual(['Accident', 'Flash radar', 'Non défini']);
});
