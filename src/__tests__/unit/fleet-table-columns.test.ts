import { describe, it, expect } from 'vitest';
import {
    FLEET_COLUMN_DEFS,
    deadlineLevel,
    defaultFleetSort,
    displayedColumns,
    fleetStatusOf,
    formatFleetDay,
    nextSort,
    sortFleetVehicles,
} from '@/app/vehicles/fleetTableColumns';
import { FLEET_TABLE_COLUMNS } from '@/lib/fleetView/preference';
import type { DashboardVehicle, FleetTableData } from '@/app/vehicles/types';

function vehicle(name: string, overrides: Partial<DashboardVehicle> = {}, table: Partial<FleetTableData> = {}): DashboardVehicle {
    return {
        id: name,
        name,
        type: 'VL',
        plate: `${name}-PL`,
        status: 'AVAILABLE',
        hasActiveMaintenance: false,
        parkingSpot: null,
        fuelLevel: 50,
        mileage: 1000,
        hasDSA: false,
        notes: null,
        vin: null,
        connection: null,
        fuelType: null,
        transmission: null,
        photoUpdatedAt: null,
        trips: [],
        fleetTable: {
            brand: null, model: null, firstRegistrationDate: null, seats: null, insurance: null, bausSerialNumber: null,
            nextCtDate: null, nextPollutionDate: null, nextRevisionDate: null, nextRevisionRemainingKm: null, nextDesinfDate: null,
            lastMechanicalCheckDate: null,
            ...table,
        },
        ...overrides,
    };
}

const names = (vs: DashboardVehicle[]) => vs.map(v => v.name);

describe('colonnes du tableau de la flotte', () => {
    it('une définition par colonne de la préférence', () => {
        expect(Object.keys(FLEET_COLUMN_DEFS).sort()).toEqual([...FLEET_TABLE_COLUMNS].sort());
    });

    it('colonne UL seulement en Vue DT', () => {
        expect(displayedColumns(['ul', 'name', 'plate'], false).map(c => c.id)).toEqual(['name', 'plate']);
        expect(displayedColumns(['ul', 'name', 'plate'], true).map(c => c.id)).toEqual(['ul', 'name', 'plate']);
    });

    it('tri par défaut : Indicatif, UL en Vue DT', () => {
        expect(defaultFleetSort(false)).toEqual({ column: 'name', direction: 'asc' });
        expect(defaultFleetSort(true)).toEqual({ column: 'ul', direction: 'asc' });
    });

    it('nextSort : même colonne inverse le sens, autre colonne repart en ascendant', () => {
        expect(nextSort({ column: 'name', direction: 'asc' }, 'name')).toEqual({ column: 'name', direction: 'desc' });
        expect(nextSort({ column: 'name', direction: 'desc' }, 'name')).toEqual({ column: 'name', direction: 'asc' });
        expect(nextSort({ column: 'name', direction: 'desc' }, 'plate')).toEqual({ column: 'plate', direction: 'asc' });
    });
});

describe('sortFleetVehicles', () => {
    it('texte : numérique-naturel, insensible à la casse et aux accents', () => {
        const vs = [vehicle('VPSP 10'), vehicle('vpsp 9'), vehicle('Écho'), vehicle('ambulance')];
        expect(names(sortFleetVehicles(vs, { column: 'name', direction: 'asc' }, false)))
            .toEqual(['ambulance', 'Écho', 'vpsp 9', 'VPSP 10']);
        expect(names(sortFleetVehicles(vs, { column: 'name', direction: 'desc' }, false)))
            .toEqual(['VPSP 10', 'vpsp 9', 'Écho', 'ambulance']);
    });

    it('vides en fin de liste dans les deux sens', () => {
        const vs = [vehicle('A', {}, { nextCtDate: null }), vehicle('B', {}, { nextCtDate: '2027-01-01' }), vehicle('C', {}, { nextCtDate: '2026-06-01' })];
        expect(names(sortFleetVehicles(vs, { column: 'nextCtDate', direction: 'asc' }, false))).toEqual(['C', 'B', 'A']);
        expect(names(sortFleetVehicles(vs, { column: 'nextCtDate', direction: 'desc' }, false))).toEqual(['B', 'C', 'A']);
    });

    it('nombre et égalité départagée par l\'Indicatif', () => {
        const vs = [vehicle('B', { mileage: 500 }), vehicle('A', { mileage: 500 }), vehicle('C', { mileage: 90 })];
        expect(names(sortFleetVehicles(vs, { column: 'mileage', direction: 'asc' }, false))).toEqual(['C', 'A', 'B']);
        expect(names(sortFleetVehicles(vs, { column: 'mileage', direction: 'desc' }, false))).toEqual(['A', 'B', 'C']);
    });

    it('statut : Disponible, En mission, Maintenance (maintenance prioritaire)', () => {
        const vs = [
            vehicle('M', { status: 'IN_USE', hasActiveMaintenance: true }),
            vehicle('U', { status: 'IN_USE' }),
            vehicle('D'),
        ];
        expect(names(sortFleetVehicles(vs, { column: 'status', direction: 'asc' }, false))).toEqual(['D', 'U', 'M']);
    });

    it('ne modifie pas la liste reçue', () => {
        const vs = [vehicle('B'), vehicle('A')];
        sortFleetVehicles(vs, { column: 'name', direction: 'asc' }, false);
        expect(names(vs)).toEqual(['B', 'A']);
    });

    it('lastMechanicalCheckDate : tri par date, vides en fin de liste, pas d\'échéance', () => {
        expect(FLEET_COLUMN_DEFS.lastMechanicalCheckDate.deadline).toBeUndefined();
        const vs = [
            vehicle('A', {}, { lastMechanicalCheckDate: null }),
            vehicle('B', {}, { lastMechanicalCheckDate: '2027-01-02' }),
            vehicle('C', {}, { lastMechanicalCheckDate: '2026-12-10' }),
        ];
        expect(names(sortFleetVehicles(vs, { column: 'lastMechanicalCheckDate', direction: 'asc' }, false))).toEqual(['C', 'B', 'A']);
        expect(names(sortFleetVehicles(vs, { column: 'lastMechanicalCheckDate', direction: 'desc' }, false))).toEqual(['B', 'C', 'A']);
    });

    it('sans données de tableau : colonnes de pilotage vides', () => {
        const vs = [vehicle('A', { fleetTable: undefined }), vehicle('B', {}, { brand: 'Renault' })];
        expect(names(sortFleetVehicles(vs, { column: 'brand', direction: 'asc' }, false))).toEqual(['B', 'A']);
    });
});

describe('fleetStatusOf', () => {
    it('Vue DT : disponibilité sur la période', () => {
        const v = vehicle('A', { availability: { status: 'RESERVED' } as DashboardVehicle['availability'] });
        expect(fleetStatusOf(v, true)).toBe('RESERVED');
        expect(fleetStatusOf(v, false)).toBe('AVAILABLE');
    });
});

describe('deadlineLevel', () => {
    const today = '2026-12-01';
    it.each([
        [null, null, null],
        ['2026-11-30', null, 'overdue'],
        ['2026-12-01', null, 'soon'],
        ['2026-12-31', null, 'soon'],
        ['2027-01-01', null, null],
        ['2027-06-01', 0, 'overdue'],
        ['2027-06-01', 500, null],
    ])('%s (km restants %s) → %s', (date, km, expected) => {
        expect(deadlineLevel(date, today, km)).toBe(expected);
    });
});

it('formatFleetDay', () => {
    expect(formatFleetDay('2026-12-05')).toBe('05/12/2026');
    expect(formatFleetDay('illisible')).toBe('illisible');
});
