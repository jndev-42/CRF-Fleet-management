/**
 * Tests d'intégration — champs de la vue tableau dans `GET /api/vehicles` (`fleetTable`).
 *
 *  1. CHVL, CADRE : aucun champ `fleetTable` (réponse chauffeur inchangée)
 *  2. RESP_VEHICULE, ADMIN : métadonnées et échéances reçues
 *  3. N° BAUS renvoyé pour un VPSP seulement
 *  4. Échéances identiques à Suivi technique › Contrôles (surcharge manuelle CT comprise)
 *  5. Échéances non suivies ou non calculables : `null`
 *  6. Vue DT : un porteur DT reçoit les champs pour les véhicules de toutes les UL de sa DT
 *  7. DT + INACTIF : aucun champ
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/db', async () => {
    const { db } = await import('./setup');
    return { db };
});
vi.mock('@/auth', () => ({ auth: vi.fn() }));

import { GET as listVehicles } from '@/app/api/vehicles/route';
import { loadUlControls } from '@/lib/fleetTracking/controlsStore';
import { parisDay } from '@/lib/maintenanceUtils';
import { auth } from '@/auth';
import { db, seedDirectionTerritoriale, seedDtBackingUl, seedUniteLocale, seedVehicle } from './setup';
import type { DashboardVehicle } from '@/app/vehicles/types';

const mockedAuth = vi.mocked(auth);
const UL = 'ul-paris-18';

const ulSession = (roles: string[]) =>
    ({ user: { id: 'u-test', email: 'u@test.com', roles, ulId: UL, dtId: null, dtUlIds: [] } }) as never;
const dtSession = (roles: string[] = ['DT']) =>
    ({ user: { id: 'u-dt', email: 'dt@test.com', roles, ulId: 'ul-dt-dt-75', dtId: 'dt-dt-75', dtUlIds: ['ul-dt-dt-75', UL] } }) as never;

async function list(url = 'http://localhost/api/vehicles'): Promise<DashboardVehicle[]> {
    const res = await listVehicles(new Request(url));
    expect(res.status).toBe(200);
    return res.json();
}

const byName = (vehicles: DashboardVehicle[], name: string) => {
    const v = vehicles.find(x => x.name === name);
    if (!v) throw new Error(`véhicule ${name} absent`);
    return v;
};

beforeEach(async () => {
    await seedDirectionTerritoriale({ id: 'dt-dt-75', name: 'DT 75', slug: 'dt-75' });
    await seedUniteLocale({ id: UL, name: 'Paris 18', slug: 'paris-18', dtId: 'dt-dt-75' });
    await seedDtBackingUl('dt-dt-75', { name: 'DT 75 (DT)', slug: 'dt-dt-75' });

    await seedVehicle({
        id: 'V-VPSP', name: 'VPSP 18', type: 'VPSP', plate: 'VP-018-AA', ulId: UL,
        firstRegistrationDate: '2020-01-01', revisionYearInterval: 1, revisionKmInterval: 20000,
        desinfTracking: true, nextDesinfMaxDate: '2027-02-01',
    });
    await db.execute({
        sql: `UPDATE Vehicle SET brand = 'Renault', model = 'Master', seats = 4, insurance = 'Tous risques',
                     bausSerialNumber = 'P01234-01', pollutionTracking = 1 WHERE id = 'V-VPSP'`,
        args: [],
    });
    await db.execute({
        sql: `INSERT INTO "VehicleMaintenanceRecord" (id, vehicleId, date, type, mileage) VALUES ('r-ct', 'V-VPSP', '2026-03-10', 'CT_REVISION', 9000)`,
        args: [],
    });

    // VL avec N° BAUS en base (ne doit pas sortir) et CT ajusté à la main.
    await seedVehicle({ id: 'V-VL', name: 'VL 18', type: 'VL', plate: 'VL-018-AA', ulId: UL, firstRegistrationDate: '2024-05-01' });
    await db.execute({
        sql: `UPDATE Vehicle SET bausSerialNumber = 'NE-PAS-SORTIR', nextCtDateOverride = '2027-01-15' WHERE id = 'V-VL'`,
        args: [],
    });

    // Remorque sans date de MEC : aucune échéance calculable.
    await seedVehicle({ id: 'V-REM', name: 'REM 18', type: 'Remorque', plate: 'RE-018-AA', ulId: UL });

    // Véhicule propre de la DT (Vue DT seulement).
    await seedVehicle({ id: 'V-DT', name: 'VL DT', type: 'VL', plate: 'DT-001-AA', ulId: 'ul-dt-dt-75' });
});

describe('GET /api/vehicles — champs de la vue tableau', () => {
    it.each([['CHVL'], ['CADRE'], ['CHVPSP']])('1. %s : aucun champ fleetTable', async role => {
        mockedAuth.mockResolvedValue(ulSession([role]));
        const vehicles = await list();
        expect(vehicles.length).toBeGreaterThan(0);
        for (const v of vehicles) expect(v).not.toHaveProperty('fleetTable');
    });

    it.each([['RESP_VEHICULE'], ['ADMIN']])('2. %s : métadonnées reçues', async role => {
        mockedAuth.mockResolvedValue(ulSession([role]));
        const vpsp = byName(await list(), 'VPSP 18');
        expect(vpsp.fleetTable).toMatchObject({
            brand: 'Renault',
            model: 'Master',
            seats: 4,
            insurance: 'Tous risques',
            firstRegistrationDate: '2020-01-01',
            nextDesinfDate: '2027-02-01',
        });
    });

    it('3. N° BAUS pour un VPSP seulement', async () => {
        mockedAuth.mockResolvedValue(ulSession(['RESP_VEHICULE']));
        const vehicles = await list();
        expect(byName(vehicles, 'VPSP 18').fleetTable?.bausSerialNumber).toBe('P01234-01');
        expect(byName(vehicles, 'VL 18').fleetTable?.bausSerialNumber).toBeNull();
    });

    it('4. échéances identiques à Suivi technique › Contrôles', async () => {
        mockedAuth.mockResolvedValue(ulSession(['RESP_VEHICULE']));
        const vehicles = await list();
        const controls = await loadUlControls(UL, parisDay());
        const due = (vehicleId: string, type: string) =>
            controls.find(c => c.vehicle.id === vehicleId && c.controlType === type)?.dueDate ?? null;

        const vpsp = byName(vehicles, 'VPSP 18').fleetTable!;
        expect(vpsp.nextCtDate).toBe(due('V-VPSP', 'CT'));
        expect(vpsp.nextCtDate).not.toBeNull();
        expect(vpsp.nextPollutionDate).toBe(due('V-VPSP', 'POLLUTION'));
        expect(vpsp.nextRevisionDate).toBe(due('V-VPSP', 'REVISION'));
        expect(vpsp.nextRevisionRemainingKm).toBe(controls.find(c => c.key === 'V-VPSP:REVISION')?.remainingKm ?? null);
        expect(vpsp.nextDesinfDate).toBe(due('V-VPSP', 'DESINFECTION'));

        const vl = byName(vehicles, 'VL 18').fleetTable!;
        expect(vl.nextCtDate).toBe('2027-01-15');
        expect(vl.nextCtDate).toBe(due('V-VL', 'CT'));
    });

    it('5. échéances non suivies ou non calculables : null', async () => {
        mockedAuth.mockResolvedValue(ulSession(['RESP_VEHICULE']));
        const rem = byName(await list(), 'REM 18').fleetTable!;
        expect(rem).toMatchObject({
            nextCtDate: null,
            nextPollutionDate: null,
            nextRevisionDate: null,
            nextRevisionRemainingKm: null,
            nextDesinfDate: null,
            brand: null,
            seats: null,
        });
    });

    it('6. Vue DT : un porteur DT reçoit les champs pour toutes les UL de sa DT', async () => {
        mockedAuth.mockResolvedValue(dtSession());
        const vehicles = await list('http://localhost/api/vehicles?view=dt');
        expect(vehicles.map(v => v.name).sort()).toEqual(['REM 18', 'VL 18', 'VL DT', 'VPSP 18']);
        for (const v of vehicles) expect(v.fleetTable).toBeDefined();
        expect(byName(vehicles, 'VPSP 18').fleetTable?.brand).toBe('Renault');
    });

    it('7. DT + INACTIF : aucun champ', async () => {
        mockedAuth.mockResolvedValue(ulSession(['DT', 'INACTIF']));
        for (const v of await list()) expect(v).not.toHaveProperty('fleetTable');
    });

    it('8. lastMechanicalCheckDate : dernière vérification effectuée (Europe/Paris), esquives ignorées, null sinon', async () => {
        await db.execute({
            sql: `INSERT INTO "VehicleMechanicalCheck" (id, vehicleId, tripId, month, status, stage, performedByName, performedAt, items, hasIssues, hasUnresolvedIssues)
                  VALUES
                  ('mc-1', 'V-VPSP', NULL, '2026-12', 'COMPLETED', 'CHECKOUT', 'Alice', '2026-12-10T10:00:00.000Z', '[]', 0, 0),
                  ('mc-2', 'V-VPSP', NULL, '2027-01', 'COMPLETED', 'CHECKIN', 'Bob', '2027-01-01T23:30:00.000Z', '[]', 0, 0),
                  ('mc-3', 'V-VPSP', NULL, '2027-01', 'SKIPPED', 'CHECKIN', 'Charlie', '2027-01-05T12:00:00.000Z', '[]', 0, 0),
                  ('mc-4', 'V-VL', NULL, '2027-01', 'SKIPPED', 'CHECKIN', 'Charlie', '2027-01-03T12:00:00.000Z', '[]', 0, 0)`,
            args: [],
        });

        mockedAuth.mockResolvedValue(ulSession(['RESP_VEHICULE']));
        const vehicles = await list();
        // 2027-01-01T23:30:00Z = 2027-01-02 00:30 à Paris ; l'esquive du 05/01 est ignorée.
        expect(byName(vehicles, 'VPSP 18').fleetTable?.lastMechanicalCheckDate).toBe('2027-01-02');
        // Uniquement une esquive → null.
        expect(byName(vehicles, 'VL 18').fleetTable?.lastMechanicalCheckDate).toBeNull();
        // Aucune vérification → null.
        expect(byName(vehicles, 'REM 18').fleetTable?.lastMechanicalCheckDate).toBeNull();
    });
});
