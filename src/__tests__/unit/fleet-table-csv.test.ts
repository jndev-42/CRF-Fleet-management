import { describe, it, expect } from 'vitest';
import { buildFleetCsv, csvCell, fleetCsvFileName } from '@/app/vehicles/fleetTableCsv';
import { displayedColumns } from '@/app/vehicles/fleetTableColumns';
import type { DashboardVehicle, FleetTableData } from '@/app/vehicles/types';

function vehicle(name: string, overrides: Partial<DashboardVehicle> = {}, table: Partial<FleetTableData> = {}): DashboardVehicle {
    return {
        id: name, name, type: 'VPSP', plate: 'AB-123-CD', status: 'AVAILABLE', hasActiveMaintenance: false,
        parkingSpot: null, fuelLevel: 40, mileage: 12345, hasDSA: false, notes: null, vin: null, connection: null,
        fuelType: null, transmission: null, photoUpdatedAt: null, trips: [], ulName: 'Paris 18',
        fleetTable: {
            brand: null, model: null, firstRegistrationDate: null, seats: null, insurance: null, bausSerialNumber: null,
            nextCtDate: null, nextPollutionDate: null, nextRevisionDate: null, nextRevisionRemainingKm: null, nextDesinfDate: null,
            lastMechanicalCheckDate: null,
            ...table,
        },
        ...overrides,
    };
}

describe('csvCell', () => {
    it.each([
        ['simple', 'simple'],
        ['a;b', '"a;b"'],
        ['dit "oui"', '"dit ""oui"""'],
        ['ligne\nsuite', '"ligne\nsuite"'],
        ['=SOMME(A1)', "'=SOMME(A1)"],
        ['@cmd', "'@cmd"],
        ['-12', '-12'],
        ['-x', "'-x"],
        ['', ''],
    ])('%j → %j', (input, expected) => {
        expect(csvCell(input)).toBe(expected);
    });
});

describe('buildFleetCsv', () => {
    it('BOM, en-têtes, point-virgule, CRLF ; colonnes et lignes dans l\'ordre reçu', () => {
        const defs = displayedColumns(['name', 'status', 'nextCtDate', 'mileage', 'fuelLevel', 'brand'], false);
        const csv = buildFleetCsv([
            vehicle('VPSP 2', { status: 'IN_USE' }, { nextCtDate: '2027-03-10', brand: 'Renault; Trafic' }),
            vehicle('VPSP 1'),
        ], defs, false);
        expect(csv.startsWith('﻿')).toBe(true);
        expect(csv.slice(1).split('\r\n')).toEqual([
            'Indicatif;Statut;Prochain CT;Kilométrage;Carburant;Marque',
            'VPSP 2;En mission;10/03/2027;12345;40;"Renault; Trafic"',
            'VPSP 1;Disponible;;12345;40;',
            '',
        ]);
    });

    it('Vue DT : colonne UL au nom de l\'UL, statut de disponibilité', () => {
        const defs = displayedColumns(['ul', 'name', 'status'], true);
        const csv = buildFleetCsv([
            vehicle('VL DT', { ulName: 'DT 75 (DT)', assignedUlName: 'Paris 15', availability: { status: 'RESERVED' } as DashboardVehicle['availability'] }),
        ], defs, true);
        expect(csv.slice(1).split('\r\n')[1]).toBe('DT 75 (DT);VL DT;Réservé');
    });
});

describe('fleetCsvFileName', () => {
    it('nom réduit, date du jour', () => {
        expect(fleetCsvFileName('Paris 18', '2026-12-01')).toBe('flotte-paris-18-2026-12-01.csv');
        expect(fleetCsvFileName('DT 75 — Évry', '2026-12-01')).toBe('flotte-dt-75-evry-2026-12-01.csv');
        expect(fleetCsvFileName(null, '2026-12-01')).toBe('flotte-vehicules-2026-12-01.csv');
    });
});
