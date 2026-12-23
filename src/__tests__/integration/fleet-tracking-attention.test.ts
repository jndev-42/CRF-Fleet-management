/**
 * Tests d'intégration — GET /api/fleet-tracking/attention : accès, contrôles, dates inconnues,
 * incidents au dossier ouvert, périmètres UL et DT, cloisonnement de ce qui parvient à la DT.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('@/lib/db', async () => {
    const { db } = await import('./setup');
    return { db };
});
vi.mock('@/auth', () => ({ auth: vi.fn() }));

import { GET } from '@/app/api/fleet-tracking/attention/route';
import { GET as getControls } from '@/app/api/fleet-tracking/controls/route';
import { auth } from '@/auth';
import { filterByUl, type AttentionResponse, type AttentionVehicle } from '@/lib/fleetTracking/attention';
import type { ControlRow } from '@/lib/fleetTracking/controls';
import { createIncidentDossier } from '@/lib/fleetTracking/incidentDossiers';
import { db, seedDirectionTerritoriale, seedDtBackingUl, seedUniteLocale, seedUser, seedVehicle } from './setup';

const as = (user: Record<string, unknown> | null) =>
    vi.mocked(auth).mockResolvedValue((user && { user: { id: 'u-1', email: 'u@test.com', ...user } }) as never);
const asUl = (ulId = 'ul-a', roles = ['RESP_VEHICULE']) => as({ roles, ulId, dtId: null, dtUlIds: [] });
const DT_ULS = ['ul-dt-dt-75', 'ul-a', 'ul-b'];
const asDt = (dtUlIds = DT_ULS) => as({ roles: ['DT'], ulId: 'ul-dt-dt-75', dtId: 'dt-dt-75', dtUlIds });

async function get(): Promise<AttentionResponse> {
    const res = await GET();
    expect(res.status).toBe(200);
    return res.json();
}
const names = async () => (await get()).vehicles.map(v => v.name);
const points = async (name: string) => (await get()).vehicles.find(v => v.name === name)?.points ?? [];

const set = (id: string, column: string, value: string | number | null) =>
    db.execute({ sql: `UPDATE "Vehicle" SET ${column} = ? WHERE id = ?`, args: [value, id] });

/** Véhicule au CT daté (lointain par défaut) : aucun point d'attention. */
async function seed(id: string, ulId: string, ct: string | null = '2030-01-01', overrides: Parameters<typeof seedVehicle>[0] = {}) {
    await seedVehicle({ id, name: id, plate: `P-${id}`, ulId, ...overrides });
    await set(id, 'nextCtDateOverride', ct);
}

async function seedIncident(id: string, vehicleId: string, o: { status?: string; occurredAt?: string | null; dossier?: boolean } = {}) {
    await db.execute({
        sql: `INSERT INTO "IncidentReport" (id, vehicleId, userId, type, status, occurredAt, location, description, createdAt)
              VALUES (?, ?, 'u-author', 'ACCIDENT', ?, ?, 'Rue Ordener', 'SECRET description', '2026-12-13 23:30:00')`,
        args: [id, vehicleId, o.status ?? 'SUBMITTED', o.occurredAt === undefined ? '2026-12-12T09:00' : o.occurredAt],
    });
    if (o.dossier !== false) expect(await createIncidentDossier(id)).toBeTruthy();
}
const setDossier = (incidentId: string, status: string) =>
    db.execute({ sql: `UPDATE "FleetDossier" SET status = ? WHERE sourceId = ?`, args: [status, incidentId] });

const seedAppointment = (vehicleId: string, controlType: string, date: string, ulId = 'ul-a') => db.execute({
    sql: `INSERT INTO "FleetControlAppointment" (id, ulId, vehicleId, controlType, appointmentDate, contactId, notes, createdAt, updatedAt)
          VALUES (?, ?, ?, ?, ?, 'c-secret', 'SECRET notes', 't', 't')`,
    args: [`${vehicleId}-${controlType}`, ulId, vehicleId, controlType, date],
});

beforeEach(async () => {
    // Aujourd'hui = 23/12/2026 à Paris.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-23T12:00:00Z'));
    await seedDirectionTerritoriale();
    await seedDtBackingUl();
    await seedUniteLocale({ id: 'ul-a', name: 'Paris 18', slug: 'paris-18', dtId: 'dt-dt-75' });
    await seedUniteLocale({ id: 'ul-b', name: 'Paris 7', slug: 'paris-7', dtId: 'dt-dt-75' });
    await seedUniteLocale({ id: 'ul-z', name: 'Lyon', slug: 'lyon' });
    await seedUser({ id: 'u-author', email: 'author@test.com', name: 'SECRET auteur' });
    asUl();
});
afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe('accès', () => {
    it('401 sans session', async () => {
        as(null);
        expect((await GET()).status).toBe(401);
    });
    it.each([[['CHVL']], [['CADRE', 'PRESIDENT']], [['ADMIN', 'INACTIF']]])('403 pour %j', async roles => {
        asUl('ul-a', roles);
        expect((await GET()).status).toBe(403);
    });
    it.each([[undefined], ['default']])('400 sans UL active (%s)', async ulId => {
        as({ roles: ['ADMIN'], ulId });
        expect((await GET()).status).toBe(400);
    });
});

describe('périmètre UL : contrôles et dates inconnues', () => {
    it('véhicule de l\'UL et véhicule attribué présents, autre UL de la même DT absente', async () => {
        await seed('a', 'ul-a', '2026-12-20');
        await seed('b', 'ul-b', '2026-12-20');
        await seed('dt', 'ul-dt-dt-75', '2026-12-21');
        await seed('assigned', 'ul-dt-dt-75', '2026-12-22');
        await set('assigned', 'assignedUlId', 'ul-a');
        const body = await get();
        expect(body).toMatchObject({ today: '2026-12-23', scope: 'ul', uls: [] });
        expect(body.vehicles.map(v => v.name)).toEqual(['a', 'assigned']);
        expect(body.vehicles.every(v => v.owner === null)).toBe(true);
    });

    it('SUPER_ADMIN : cloisonné à son UL active', async () => {
        await seed('a', 'ul-a', null);
        await seed('z', 'ul-z', null);
        asUl('ul-a', ['SUPER_ADMIN']);
        expect(await names()).toEqual(['a']);
    });

    it('échéance à 30 jours présente, à 31 jours absente', async () => {
        await seed('j30', 'ul-a', '2027-01-22');
        await seed('j31', 'ul-a', '2027-01-23');
        expect(await names()).toEqual(['j30']);
    });

    it('CT dépassé avec rendez-vous à venir : les deux dates ; rendez-vous passé non rendu', async () => {
        await seed('a', 'ul-a', '2026-12-19');
        await seedAppointment('a', 'CT', '2026-12-28');
        expect(await points('a')).toEqual([{
            kind: 'CONTROL', level: 1, controlType: 'CT', dueDate: '2026-12-19', daysUntilDue: -4, remainingKm: null, appointmentDate: '2026-12-28',
        }]);
        await db.execute(`UPDATE "FleetControlAppointment" SET appointmentDate = '2026-12-22'`);
        expect(await points('a')).toMatchObject([{ level: 1, appointmentDate: null }]);
    });

    it('révision au kilométrage atteint, date lointaine : niveau 1', async () => {
        await seed('a', 'ul-a', '2030-01-01', { mileage: 50_000, revisionKmInterval: 10_000, revisionYearInterval: 2 });
        await db.execute(`INSERT INTO "VehicleMaintenanceRecord" (id, vehicleId, date, type, mileage) VALUES ('r', 'a', '2026-06-01', 'REVISION', 40000)`);
        expect(await points('a')).toMatchObject([{ level: 1, controlType: 'REVISION', remainingKm: 0 }]);
    });

    it('CT sans aucune base : date inconnue, retirée par la première immatriculation ; remorque absente', async () => {
        await seed('a', 'ul-a', null);
        await seed('remorque', 'ul-a', null, { type: 'Remorque' });
        await set('remorque', 'pollutionTracking', 1);
        expect((await get()).vehicles).toMatchObject([{ name: 'a', points: [{ kind: 'UNKNOWN', level: 4, controlType: 'CT', appointmentDate: null }] }]);
        await set('a', 'firstRegistrationDate', '2025-01-01');
        expect(await names()).toEqual([]);
    });

    it('mêmes contrôles datés que le filtre « Sous 30 jours » de l\'onglet Contrôles, dont la réponse est inchangée', async () => {
        await seed('a', 'ul-a', '2026-12-19', { type: 'VPSP', desinfTracking: true, nextDesinfMaxDate: '2027-01-10', firstRegistrationDate: '2026-01-01', revisionYearInterval: 1 });
        await set('a', 'pollutionTracking', 1);
        await seed('b', 'ul-a', '2027-06-01');
        await seedAppointment('a', 'CT', '2026-12-28');
        const { controls } = await (await getControls()).json() as { controls: ControlRow[] };
        const soon = controls.filter(c => c.soon).map(c => `${c.vehicle.name}:${c.controlType}:${c.dueDate}`).sort();
        const dated = (await get()).vehicles.flatMap(v => v.points.flatMap(p => p.kind === 'CONTROL' ? [`${v.name}:${p.controlType}:${p.dueDate}`] : [])).sort();
        expect(dated).toEqual(soon);
        expect(soon).toHaveLength(4);
        expect(Object.keys(controls[0].vehicle)).toEqual(['id', 'name', 'plate', 'type']);
    });
});

describe('incidents', () => {
    beforeEach(() => seed('a', 'ul-a'));

    it('dossier Nouveau, En cours, En attente : présent ; clos : absent ; rouvert : présent ; supprimé : absent', async () => {
        await seedIncident('i1', 'a');
        for (const status of ['NEW', 'OPEN', 'WAITING']) {
            await setDossier('i1', status);
            expect(await points('a')).toEqual([{
                kind: 'INCIDENT', level: 2, id: 'i1', type: 'ACCIDENT', at: '2026-12-12T08:00:00.000Z', day: '2026-12-12',
                dayIsDeclaration: false, location: 'Rue Ordener', dossierStatus: status,
            }]);
        }
        await setDossier('i1', 'CLOSED');
        expect(await names()).toEqual([]);
        await setDossier('i1', 'OPEN');
        expect(await names()).toEqual(['a']);
        await db.execute(`DELETE FROM "FleetDossier"`);
        expect(await names()).toEqual([]);
    });

    it('brouillon (même avec un dossier) et déclaration sans dossier : absents', async () => {
        await seedIncident('draft', 'a', { status: 'DRAFT' });
        await seedIncident('orphan', 'a', { dossier: false });
        expect(await names()).toEqual([]);
    });

    it('sans date d\'incident : jour de Paris de la déclaration, signalé', async () => {
        await seedIncident('i1', 'a', { occurredAt: null });
        // 13/12 à 23:30 UTC = 14/12 à Paris.
        expect(await points('a')).toMatchObject([{ day: '2026-12-14', dayIsDeclaration: true }]);
    });

    it('heure de Paris : un incident à 00:30 garde son jour', async () => {
        await seedIncident('i1', 'a', { occurredAt: '2026-12-12T00:30' });
        expect(await points('a')).toMatchObject([{ day: '2026-12-12', at: '2026-12-11T23:30:00.000Z' }]);
    });

    it('dossier de plusieurs véhicules : seul le véhicule de la déclaration, une fois', async () => {
        await seed('a2', 'ul-a');
        await seedIncident('i1', 'a');
        await db.execute(`INSERT INTO "FleetDossierVehicle" (dossierId, vehicleId, position) SELECT id, 'a2', 1 FROM "FleetDossier"`);
        expect((await get()).vehicles.map(v => [v.name, v.points.length])).toEqual([['a', 1]]);
    });

    it('véhicule attribué : l\'UL attributaire et la DT voient l\'incident, une autre UL non', async () => {
        await seed('assigned', 'ul-dt-dt-75');
        await set('assigned', 'assignedUlId', 'ul-a');
        await seedIncident('i1', 'assigned');
        expect(await names()).toEqual(['assigned']);
        asDt();
        expect(await names()).toEqual(['assigned']);
        asUl('ul-b');
        expect(await names()).toEqual([]);
    });
});

describe('périmètre DT', () => {
    beforeEach(async () => {
        await seed('own', 'ul-dt-dt-75', '2026-12-10');
        await seed('assigned', 'ul-dt-dt-75', '2026-12-11');
        await set('assigned', 'assignedUlId', 'ul-b');
        await seed('a', 'ul-a', '2026-12-12');
        await seed('b', 'ul-b', '2026-12-13');
        await seed('z', 'ul-z', '2026-12-01');
        await seedIncident('i-b', 'b');
        await seedAppointment('b', 'CT', '2026-12-28', 'ul-b');
    });

    it('véhicules propres, attribué et de deux UL, une fois chacun avec leur UL ; autre DT absente', async () => {
        asDt();
        const body = await get();
        expect(body.scope).toBe('dt');
        expect(body.uls).toEqual([{ id: 'ul-b', name: 'Paris 7' }, { id: 'ul-a', name: 'Paris 18' }]);
        expect(body.vehicles.map(v => [v.name, v.owner])).toEqual([
            ['own', { ulId: null, assignedUlId: null }],
            ['assigned', { ulId: null, assignedUlId: 'ul-b' }],
            ['a', { ulId: 'ul-a', assignedUlId: null }],
            ['b', { ulId: 'ul-b', assignedUlId: null }],
        ]);
    });

    it('filtre sur une UL : mêmes véhicules et mêmes points que la vue de cette UL', async () => {
        asDt();
        const strip = (list: AttentionVehicle[]) => list.map(v => ({ ...v, owner: null }));
        const filtered = strip(filterByUl((await get()).vehicles, 'ul-b'));
        asUl('ul-b');
        expect(filtered).toEqual((await get()).vehicles);
        expect(filtered.map(v => v.name)).toEqual(['assigned', 'b']);
    });

    it('porteur DT dont l\'UL est active : périmètre de cette UL', async () => {
        asUl('ul-a', ['DT']);
        expect(await names()).toEqual(['a']);
    });

    it('même nombre de requêtes SQL pour une et plusieurs UL', async () => {
        const spy = vi.spyOn(db, 'execute');
        const count = async (uls: string[]) => {
            asDt(uls);
            spy.mockClear();
            await get();
            return spy.mock.calls.length;
        };
        const one = await count(['ul-a']);
        expect(one).toBeGreaterThan(0);
        expect(await count(DT_ULS)).toBe(one);
    });

    it('aucun contenu de dossier, note, contact ni auteur dans la réponse', async () => {
        asDt();
        const body = await get();
        const text = JSON.stringify(body);
        expect(text).not.toMatch(/SECRET|c-secret|u-author/);
        const b = body.vehicles.find(v => v.name === 'b')!;
        expect(Object.keys(b.points.find(p => p.kind === 'INCIDENT')!).sort())
            .toEqual(['at', 'day', 'dayIsDeclaration', 'dossierStatus', 'id', 'kind', 'level', 'location', 'type']);
        expect(b.points.find(p => p.kind === 'CONTROL')).toMatchObject({ appointmentDate: '2026-12-28' });
    });
});

it('n\'écrit rien', async () => {
    await seed('a', 'ul-a', '2026-12-19');
    const spy = vi.spyOn(db, 'execute');
    await get();
    expect(spy.mock.calls.every(([q]) => /^\s*SELECT/.test((q as unknown as { sql: string }).sql))).toBe(true);
});
