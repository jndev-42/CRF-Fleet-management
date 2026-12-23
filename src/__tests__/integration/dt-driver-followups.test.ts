/**
 * Livrable 5/5 (suite) : parcours d'un chauffeur d'une autre UL sur un véhicule propre d'une DT
 * (liste de contrôle, responsables de désinfection, séries récurrentes, photos d'emprunt, liste
 * globale) et acheminement des notifications vers les porteurs DT (prise, retour, kilométrage,
 * cron quotidien). `@/lib/push` n'est PAS mocké : on lit les lignes `Notification`.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/db', async () => {
    const { db } = await import('./setup');
    return { db };
});
vi.mock('@/auth', () => ({ auth: vi.fn() }));
vi.mock('@/lib/vehicle-connection', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/vehicle-connection')>()),
    getRenaultVehicleData: vi.fn().mockResolvedValue(null),
    isConnectedInDb: vi.fn().mockResolvedValue(false),
}));
vi.mock('@/lib/r2', async (importOriginal) => {
    const actual = await importOriginal<typeof import('@/lib/r2')>();
    return {
        ...actual,
        putObject: vi.fn(async () => undefined),
        getObject: vi.fn(async () => null),
        deleteObject: vi.fn(async () => undefined),
        listObjects: vi.fn(async () => []),
        deletePrefix: vi.fn(async () => 0),
    };
});

import { GET as getChecklist, POST as postChecklist } from '@/app/api/vehicles/[id]/checklist/route';
import { GET as getResponsables } from '@/app/api/vehicles/[id]/desinf-responsables/route';
import { GET as getVehicle } from '@/app/api/vehicles/[id]/route';
import { GET as getVehicles } from '@/app/api/vehicles/route';
import { PATCH as patchMetrics } from '@/app/api/vehicles/[id]/metrics/route';
import { DELETE as deleteSeries, PATCH as patchSeries } from '@/app/api/reservations/recurrence/[groupId]/route';
import { PATCH as patchReservation } from '@/app/api/reservations/[id]/route';
import { PATCH as patchCheckin } from '@/app/api/trips/[id]/checkin/route';
import { POST as postTrip } from '@/app/api/trips/route';
import { POST as upload } from '@/app/api/media/upload/route';
import { GET as cron } from '@/app/api/cron/daily-alerts/route';
import { sendPushNotification } from '@/lib/push';
import { SCHEDULED_ALERT_DDL } from '@/lib/alerts/schema';
import { parisToday } from '@/lib/themes/catalog';
import { addDays } from '@/lib/alerts/detect';
import { auth } from '@/auth';
import {
    db, seedRoles, seedUser, seedUserRole, seedUserUL, seedVehicle, seedTrip, seedUniteLocale,
    seedDirectionTerritoriale, seedDtBackingUl,
} from './setup';

const mockedAuth = vi.mocked(auth);
const HOUR = 60 * 60 * 1000;
const iso = (h: number) => new Date(Date.now() + h * HOUR).toISOString();
const BACKING = 'ul-dt-dt-75';
const DT_UL_IDS = ['ul-a', 'ul-b', BACKING];
const params = (id: string) => ({ params: Promise.resolve({ id }) });
const json = (body: unknown, method = 'POST') => new Request('http://localhost/x', {
    method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});

function session(id: string, roles: string[], ulId = 'ul-a', dtUlIds?: string[]) {
    mockedAuth.mockResolvedValue({
        user: { id, email: `${id}@dev.local`, name: id, roles, ulId, ...(dtUlIds ? { dtUlIds, dtId: 'dt-dt-75' } : {}) },
    } as never);
}
async function notifs(userId: string) {
    return (await db.execute({ sql: `SELECT title, ulId FROM "Notification" WHERE userId = ?`, args: [userId] })).rows;
}
async function user(id: string, ulId: string, roles: string[], isHome = true) {
    await seedUser({ id, email: `${id}@dev.local`, name: id });
    for (const r of roles) await seedUserRole(id, r);
    await seedUserUL({ userId: id, ulId, isHome, roles });
}
async function series(owner = 'chvl') {
    for (const [id, off] of [['s1', 24], ['s2', 48]] as const) {
        await db.execute({
            sql: `INSERT INTO "Reservation" (id, vehicleId, userEmail, userName, startTime, endTime, status, recurrenceGroupId) VALUES (?, 'DTV', ?, ?, ?, ?, 'PENDING', 'grp')`,
            args: [id, `${owner}@dev.local`, owner, iso(off), iso(off + 2)],
        });
    }
}
const seriesParams = { params: Promise.resolve({ groupId: 'grp' }) };

beforeEach(async () => {
    await seedRoles();
    await seedRoles(['DT']);
    await seedDirectionTerritoriale({ id: 'dt-dt-75', name: 'DT 75', slug: 'dt-75' });
    await seedDirectionTerritoriale({ id: 'dt-dt-69', name: 'DT 69', slug: 'dt-69' });
    await seedUniteLocale({ id: 'ul-a', name: 'UL A', slug: 'ul-a', dtId: 'dt-dt-75' });
    await seedUniteLocale({ id: 'ul-b', name: 'UL B', slug: 'ul-b', dtId: 'dt-dt-75' });
    await seedUniteLocale({ id: 'ul-x', name: 'UL X', slug: 'ul-x', dtId: 'dt-dt-69' });
    await seedDtBackingUl('dt-dt-75');
    await seedVehicle({ id: 'DTV', name: 'DT VL', type: 'VL', plate: 'DT-001-VL', ulId: BACKING });
    await seedVehicle({ id: 'DTP', name: 'DT VPSP', type: 'VPSP', plate: 'DT-002-VP', ulId: BACKING, desinfTracking: 1, nextDesinfMaxDate: addDays(parisToday(), 10) });
    await seedVehicle({ id: 'ULV', name: 'UL B VL', type: 'VL', plate: 'UB-001-VL', ulId: 'ul-b' });
    await user('chvl', 'ul-a', ['CHVL']);
    await user('chvlx', 'ul-x', ['CHVL']);
    await user('chvl2', 'ul-a', ['CHVL']);
    await user('adminchvl', 'ul-a', ['ADMIN', 'CHVL']);
    await user('dtholder', 'ul-b', ['DT']);
});

describe('liste de contrôle et responsables de désinfection', () => {
    it('un chauffeur d\'une autre UL lit la liste de contrôle d\'un véhicule de la DT ; ni écriture ni lecture hors DT', async () => {
        await db.execute(`INSERT INTO "VehicleChecklistItem" (id, vehicleId, label, type, required, "order") VALUES ('c1','DTV','Pneus','checkout',0,0)`);
        session('chvlx', ['CHVL'], 'ul-x');
        const res = await getChecklist(new Request('http://localhost/api/vehicles/DTV/checklist?type=checkout'), params('DTV'));
        expect(res.status).toBe(200);
        const body = await res.json();
        expect(JSON.stringify(body)).toContain('Pneus');
        expect((await getChecklist(new Request('http://localhost/x'), params('ULV'))).status).toBe(404);

        session('adminchvl', ['ADMIN', 'CHVL']);
        const post = await postChecklist(json({ label: 'Feux', type: 'checkout' }), params('DTV'));
        expect(post.status).toBe(404);
    });

    it('responsables de désinfection : membres actifs de l\'UL du chauffeur, jamais de l\'UL d\'appui', async () => {
        session('chvlx', ['CHVL'], 'ul-x');
        const res = await getResponsables(new Request('http://localhost/x'), params('DTP'));
        expect(res.status).toBe(200);
        const ids = ((await res.json()).users as { id: string }[]).map(u => u.id);
        expect(ids).toEqual(['chvlx']);
    });
});

describe('lecture et liste globale', () => {
    it('un chauffeur d\'une autre DT ouvre la fiche d\'un véhicule de la DT (200)', async () => {
        session('chvlx', ['CHVL'], 'ul-x');
        const res = await getVehicle(new Request('http://localhost/x'), params('DT VL'));
        expect(res.status).toBe(200);
        expect((await res.json()).isDtOwned).toBe(true);
    });

    it('GET /api/vehicles?view=dt : isDtOwned vrai pour l\'UL d\'appui, faux pour une UL', async () => {
        session('chvl', ['CHVL']);
        const res = await getVehicles(new Request('http://localhost/api/vehicles?view=dt'));
        expect(res.status).toBe(200);
        const list = await res.json() as { id: string; isDtOwned: boolean }[];
        expect(list.find(v => v.id === 'DTV')?.isDtOwned).toBe(true);
        expect(list.find(v => v.id === 'ULV')?.isDtOwned).toBe(false);
    });
});

describe('séries de réservations récurrentes sur un véhicule de DT', () => {
    it('le propriétaire annule sa série (200) ; un autre chauffeur et un ADMIN+CHVL non propriétaire : 404', async () => {
        await series();
        session('chvl2', ['CHVL']);
        expect((await deleteSeries(json({}, 'DELETE'), seriesParams)).status).toBe(404);
        session('adminchvl', ['ADMIN', 'CHVL']);
        expect((await deleteSeries(json({}, 'DELETE'), seriesParams)).status).toBe(404);
        session('chvl', ['CHVL']);
        expect((await deleteSeries(json({}, 'DELETE'), seriesParams)).status).toBe(200);
        expect((await db.execute(`SELECT id FROM "Reservation" WHERE recurrenceGroupId = 'grp'`)).rows).toHaveLength(0);
    });

    it('validation de série : porteur DT en DT active 200 ; propriétaire chauffeur 403 ; ADMIN+CHVL d\'UL 404', async () => {
        await series();
        session('chvl', ['CHVL']);
        expect((await patchSeries(json({}, 'PATCH'), seriesParams)).status).toBe(403);
        session('adminchvl', ['ADMIN', 'CHVL']);
        expect((await patchSeries(json({}, 'PATCH'), seriesParams)).status).toBe(404);
        session('dtholder', ['DT'], BACKING, DT_UL_IDS);
        const ok = await patchSeries(json({}, 'PATCH'), seriesParams);
        expect(ok.status).toBe(200);
        expect((await ok.json()).validated).toBe(2);
    });

    it('e-mail du propriétaire comparé sans tenir compte de la casse', async () => {
        await db.execute({
            sql: `INSERT INTO "Reservation" (id, vehicleId, userEmail, userName, startTime, endTime, status) VALUES ('rc','DTV','CHVL@Dev.Local','chvl',?,?,'PENDING')`,
            args: [iso(24), iso(26)],
        });
        session('chvl', ['CHVL']);
        const res = await patchReservation(new Request('http://localhost/x', {
            method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reason: 'ok' }),
        }), params('rc'));
        expect(res.status).toBe(200);
    });
});

describe('photos d\'emprunt', () => {
    function up(fields: Record<string, string>) {
        const fd = new FormData();
        for (const [k, v] of Object.entries(fields)) fd.append(k, v);
        fd.append('files', new File(['jpeg'], 'IMG 1.JPG', { type: 'image/jpeg' }));
        return upload({ formData: async () => fd, headers: new Headers(), method: 'POST', url: 'http://localhost/api/media/upload' } as unknown as Request);
    }

    it('trip-photos sur un VL de la DT par un chauffeur d\'une autre UL : 2xx ; CHVL seul sur un VPSP de la DT : 403', async () => {
        session('chvlx', ['CHVL'], 'ul-x');
        const ok = await up({ type: 'trip-photos', vehicleId: 'DTV', stage: 'emprunt' });
        expect(ok.status).toBeLessThan(300);
        const ko = await up({ type: 'trip-photos', vehicleId: 'DTP', stage: 'emprunt' });
        expect(ko.status).toBe(403);
    });
});

describe('notifications vers les porteurs DT, par site d\'appel', () => {
    async function onlyDtHolder() {
        expect((await notifs('dtholder')).length).toBeGreaterThanOrEqual(1);
        expect((await notifs('dtholder'))[0].ulId).toBe(BACKING);
        for (const id of ['chvl', 'adminchvl']) expect(await notifs(id)).toHaveLength(0);
    }

    it('prise : incident signalé et données incorrectes', async () => {
        session('chvlx', ['CHVL'], 'ul-x');
        const res = await postTrip(json({ vehicleId: 'DTV', missionType: 'Logistique', conditionOut: 'Problème signalé', dsaChecked: false, mileage: 5, confirmMileageDecrease: true }));
        expect(res.status).toBe(201);
        await onlyDtHolder();
    });

    it('retour : incident signalé', async () => {
        await seedTrip({ id: 't1', vehicleId: 'DTV', driverId: 'chvlx' });
        session('chvlx', ['CHVL'], 'ul-x');
        const res = await patchCheckin(json({ conditionIn: 'Problème signalé', incident: 'Rayure', mileageIn: 10120, fuelIn: 60 }, 'PATCH'), params('t1'));
        expect(res.status).toBe(200);
        await onlyDtHolder();
    });

    it('kilométrage corrigé à la main (metrics) par un porteur DT en DT active', async () => {
        session('dtholder', ['DT'], BACKING, DT_UL_IDS);
        const res = await patchMetrics(json({ mileage: 12345 }, 'PATCH'), params('DTV'));
        expect(res.status).toBe(200);
        // L'auteur est exclu : un second porteur DT reçoit la notification.
        await user('dtholder2', 'ul-a', ['DT']);
        session('dtholder', ['DT'], BACKING, DT_UL_IDS);
        await patchMetrics(json({ mileage: 12400 }, 'PATCH'), params('DTV'));
        expect((await notifs('dtholder2')).length).toBeGreaterThanOrEqual(1);
        expect(await notifs('chvl')).toHaveLength(0);
    });

    it('cron quotidien : échéance de désinfection d\'un VPSP de la DT', async () => {
        await db.execute(SCHEDULED_ALERT_DDL);
        // Papiers à jour : le même cron préviendrait sinon chaque chauffeur que les siens sont à revalider.
        await db.execute({ sql: `UPDATE "User" SET last_validation = ?`, args: [iso(0).slice(0, 10)] });
        const res = await cron(new Request('http://localhost/api/cron/daily-alerts'));
        expect(res.status).toBe(200);
        expect((await res.json()).desinfAlerts).toBe(1);
        await onlyDtHolder();
    });
});

describe('repli des destinataires', () => {
    const args = { headings: { fr: 'T' }, contents: { fr: 'M' }, mail: { kind: 'expense-submitted' as const } };

    it('aucun porteur DT : les SUPER_ADMIN sont notifiés (avertissement journalisé)', async () => {
        await db.execute(`DELETE FROM "UserUL" WHERE userId = 'dtholder'`);
        await user('boss', 'ul-x', ['SUPER_ADMIN']);
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        await sendPushNotification({ ...args, roles: ['ADMIN'], ulId: BACKING });
        expect(await notifs('boss')).toHaveLength(1);
        expect(warn).toHaveBeenCalled();
        warn.mockRestore();
    });

    it('destinataire sans UL de rattachement principale : une autre de ses UL, puis \'default\'', async () => {
        await seedUser({ id: 'nomain', email: 'nomain@dev.local', name: 'n' });
        await seedUserUL({ userId: 'nomain', ulId: 'ul-b', isHome: false, roles: ['CHVL'] });
        await seedUser({ id: 'noul', email: 'noul@dev.local', name: 'n' });
        await sendPushNotification({ ...args, roles: [], userIds: ['nomain', 'noul'], ulId: BACKING });
        expect((await notifs('nomain'))[0].ulId).toBe('ul-b');
        expect((await notifs('noul'))[0].ulId).toBe('default');
    });
});
