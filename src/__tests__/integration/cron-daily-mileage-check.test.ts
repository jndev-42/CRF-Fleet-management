/**
 * Tests d'intégration — GET /api/cron/daily-mileage-check.
 *
 * Route non protégée par NextAuth (déclenchée par Vercel Cron) — sécurisée
 * uniquement par CRON_SECRET si défini. Documente volontairement le
 * comportement fail-open si CRON_SECRET n'est pas configuré (cf. finding
 * sécurité #8, explicitement non corrigé).
 *
 * Le point de substitution est `fetchRenaultVehicleData` (client de fetch), et
 * NON `getRenaultVehicleData` : c'est la couche métier réelle de
 * `@/lib/vehicle-connection` qui doit s'exécuter, sans quoi les transitions de
 * `VehicleConnection.status` — le cœur des cas P6 et N-C ci-dessous — ne
 * seraient jamais exercées.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';

// `after()` : les tâches attendent la fin de la réponse, puis sont exécutées par `GET` ci-dessous.
const afterTasks = vi.hoisted(() => [] as (() => Promise<unknown>)[]);
vi.mock('next/server', async (importOriginal) => ({
    ...(await importOriginal<typeof import('next/server')>()),
    after: (task: () => Promise<unknown>) => { afterTasks.push(task); },
}));
// Base démo : `null` (non configurée) sauf dans les tests de recopie.
const demo = vi.hoisted(() => ({ db: null as unknown }));
// `db` (aiguillé) et `prodDb` sont des objets DISTINCTS, sur la même base de test :
// la recopie doit recevoir `prodDb`, jamais le client aiguillé.
vi.mock('@/lib/db', async () => {
    const { db } = await import('./setup');
    const routed = {
        execute: ((...args: Parameters<typeof db.execute>) => db.execute(...args)) as typeof db.execute,
        batch: ((...args: Parameters<typeof db.batch>) => db.batch(...args)) as typeof db.batch,
        transaction: ((...args: Parameters<typeof db.transaction>) => db.transaction(...args)) as typeof db.transaction,
    };
    return { db: routed, prodDb: db, get demoDb() { return demo.db; } };
});
vi.mock('@/lib/demo/cloneDatabase', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/demo/cloneDatabase')>()),
    cloneDatabase: vi.fn(),
}));
vi.mock('@/lib/r2', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/r2')>()),
    purgeDemoObjects: vi.fn(async () => 0),
}));
// Mock partiel : BrandAuthError / BrandTransientError restent les vraies
// classes, la classification des erreurs par vehicle-connection en dépend.
vi.mock('@/lib/renault', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/renault')>()),
    fetchRenaultVehicleData: vi.fn(),
}));
vi.mock('@/lib/push', () => ({ sendPushNotification: vi.fn().mockResolvedValue(undefined) }));

// Clé de test : lue à chaque appel par `@/lib/crypto`, jamais au chargement du
// module — la poser ici suffit pour `encryptSecret` comme pour `decryptSecret`.
process.env.CREDENTIALS_ENCRYPTION_KEY = 'a'.repeat(64);

import { parisDay } from '@/lib/maintenanceUtils';
import { GET as cronGet } from '@/app/api/cron/daily-mileage-check/route';
import { BrandAuthError, BrandTransientError, fetchRenaultVehicleData, type RenaultVehicleData } from '@/lib/renault';
import { encryptSecret } from '@/lib/crypto';
import { sendPushNotification } from '@/lib/push';
import { cloneDatabase } from '@/lib/demo/cloneDatabase';
import { purgeDemoObjects } from '@/lib/r2';
import { db as routedDb, prodDb } from '@/lib/db';
import { db, seedVehicle, seedUser, seedRoles, seedUserRole, seedUserUL, seedUniteLocale } from './setup';

const mockedFetch = vi.mocked(fetchRenaultVehicleData);

/** Appelle la route, puis exécute ses tâches différées comme Next après la réponse. */
async function GET(request: Request) {
    const res = await cronGet(request);
    await Promise.all(afterTasks.splice(0).map(task => task()));
    return res;
}

/** Télémétrie minimale : seul `totalMileage` est lu par le cron. */
function telemetry(totalMileage: number): RenaultVehicleData {
    return {
        vin: 'VF1AB123456789012',
        totalMileage,
        fuelQuantity: null,
        fuelAutonomy: null,
        batteryLevel: null,
        batteryAutonomy: null,
        chargingStatus: null,
        plugStatus: null,
        cockpitTimestamp: null,
        batteryTimestamp: null,
        isElectric: false,
    };
}

async function seedCredential(id: string, ulId = 'ul-paris-18') {
    await db.execute({
        sql: `INSERT INTO BrandCredential (id, ulId, brand, login, passwordEncrypted) VALUES (?,?,?,?,?)`,
        args: [id, ulId, 'RENAULT', `${id}@croix-rouge.fr`, encryptSecret('secret-de-test')],
    });
}

async function seedConnection(
    id: string,
    vehicleId: string,
    credentialId: string,
    status: 'CONNECTED' | 'ERROR' = 'CONNECTED',
    lastError: string | null = null,
) {
    await db.execute({
        sql: `INSERT INTO VehicleConnection (id, vehicleId, credentialId, brand, vin, status, lastError)
              VALUES (?,?,?,?,?,?,?)`,
        args: [id, vehicleId, credentialId, 'RENAULT', `VIN-${vehicleId}`, status, lastError],
    });
}

async function connectionStatus(vehicleId: string) {
    const res = await db.execute({
        sql: `SELECT status, lastError FROM VehicleConnection WHERE vehicleId = ?`,
        args: [vehicleId],
    });
    return res.rows[0];
}

function makeRequest(authHeader?: string): Request {
    return new Request('http://localhost/api/cron/daily-mileage-check', {
        headers: authHeader ? { authorization: authHeader } : {},
    });
}

describe('GET /api/cron/daily-mileage-check', () => {
    const originalSecret = process.env.CRON_SECRET;

    beforeEach(() => {
        mockedFetch.mockReset();
    });

    afterEach(() => {
        process.env.CRON_SECRET = originalSecret;
    });

    it('retourne 401 si CRON_SECRET est défini et l\'en-tête ne correspond pas', async () => {
        process.env.CRON_SECRET = 'my-secret';
        const res = await GET(makeRequest('Bearer wrong-secret'));
        expect(res.status).toBe(401);
    });

    it('accepte la requête avec le bon secret', async () => {
        process.env.CRON_SECRET = 'my-secret';
        const res = await GET(makeRequest('Bearer my-secret'));
        expect(res.status).toBe(200);
    });

    it('documente le comportement fail-open : sans CRON_SECRET configuré, la requête passe sans en-tête (finding sécurité #8, non corrigé)', async () => {
        delete process.env.CRON_SECRET;
        const res = await GET(makeRequest());
        expect(res.status).toBe(200);
    });

    it('supprime les réservations expirées et retourne un résumé (happy path, aucun véhicule connecté)', async () => {
        delete process.env.CRON_SECRET;
        await seedRoles();
        await seedUser({ id: 'admin-1', email: 'admin@test.com' });
        await seedUserRole('admin-1', 'ADMIN');
        await seedVehicle({ id: 'VL001', name: 'VL186', vin: null });

        const past = new Date(Date.now() - 60 * 60 * 1000).toISOString();
        await db.execute({
            sql: `INSERT INTO Reservation (id, vehicleId, userEmail, userName, startTime, endTime, status) VALUES (?,?,?,?,?,?,?)`,
            args: ['res-expired', 'VL001', 'user@test.com', 'User', past, past, 'VALIDATED'],
        });

        const res = await GET(makeRequest());
        expect(res.status).toBe(200);
        const body = await res.json();
        expect(body.success).toBe(true);
        expect(body.reservationsDeleted).toBeGreaterThanOrEqual(1);

        const remaining = await db.execute({ sql: `SELECT id FROM Reservation WHERE id = ?`, args: ['res-expired'] });
        expect(remaining.rows).toHaveLength(0);
    });

    it("purge les entrées du journal d'audit de plus de 30 jours", async () => {
        delete process.env.CRON_SECRET;
        const day = 24 * 60 * 60 * 1000;
        for (const [id, age] of [['recent', 29 * day], ['old', 31 * day]] as const) {
            await db.execute({
                sql: `INSERT INTO "AuditLog" (id, createdAt, method, path, action, status) VALUES (?, ?, 'POST', '/api/x', 'X', 200)`,
                args: [id, new Date(Date.now() - age).toISOString()],
            });
        }

        const res = await GET(makeRequest());
        expect(res.status).toBe(200);
        const rows = await db.execute(`SELECT id FROM "AuditLog"`);
        expect(rows.rows.map(r => r.id)).toEqual(['recent']);
    });

    it('purge le compteur de mails selon la même rétention', async () => {
        delete process.env.CRON_SECRET;
        const days = [0, 29, 31, 200].map(age => parisDay(new Date(Date.now() - age * 24 * 60 * 60 * 1000)));
        for (const day of days) await db.execute({ sql: `INSERT INTO "MailDailyCount" (day, sent) VALUES (?, 1)`, args: [day] });

        expect((await GET(makeRequest())).status).toBe(200);
        const rows = await db.execute(`SELECT day FROM "MailDailyCount" ORDER BY day DESC`);
        expect(rows.rows.map(r => r.day)).toEqual(days.slice(0, 2));
    });

    it("compteur de mails absent (avant la migration) : le cron continue et le journal d'audit est purgé", async () => {
        delete process.env.CRON_SECRET;
        await db.execute(`INSERT INTO "AuditLog" (id, createdAt, method, path, action, status) VALUES ('old', '2020-01-01T00:00:00.000Z', 'POST', '/api/x', 'X', 200)`);
        const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
        await db.execute(`ALTER TABLE "MailDailyCount" RENAME TO "MailDailyCount_hidden"`);
        try {
            expect((await GET(makeRequest())).status).toBe(200);
            expect(spy).toHaveBeenCalledWith('[mail] purge du compteur impossible :', expect.any(String));
            expect((await db.execute(`SELECT id FROM "AuditLog"`)).rows).toHaveLength(0);
        } finally {
            await db.execute(`ALTER TABLE "MailDailyCount_hidden" RENAME TO "MailDailyCount"`);
            spy.mockRestore();
        }
    });

    it("un échec de purge du journal d'audit n'interrompt pas le cron", async () => {
        delete process.env.CRON_SECRET;
        await seedRoles();
        await seedUser({ id: 'admin-1', email: 'admin@test.com' });
        await seedUserRole('admin-1', 'ADMIN');
        const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
        await db.execute(`ALTER TABLE "AuditLog" RENAME TO "AuditLog_hidden"`);
        try {
            const res = await GET(makeRequest());
            expect(res.status).toBe(200);
            expect((await res.json()).success).toBe(true);
            expect(spy).toHaveBeenCalledWith('[audit] purge impossible :', expect.any(String));
        } finally {
            await db.execute(`ALTER TABLE "AuditLog_hidden" RENAME TO "AuditLog"`);
            spy.mockRestore();
        }
    });

    it('ignore les véhicules connectés en maintenance sans planter (isMaintenance dérivé de status)', async () => {
        delete process.env.CRON_SECRET;
        await seedRoles();
        await seedUser({ id: 'admin-1', email: 'admin@test.com' });
        await seedUserRole('admin-1', 'ADMIN');
        await seedVehicle({ id: 'VL002', name: 'VL200', vin: 'VF1AB123456789012', status: 'MAINTENANCE', mileage: 5000 });
        await seedCredential('cred-1');
        await seedConnection('vc-1', 'VL002', 'cred-1');

        const res = await GET(makeRequest());
        expect(res.status).toBe(200);
        const body = await res.json();
        expect(body.success).toBe(true);
        expect(body.alertsSent).toEqual([]);
        // Le `continue` intervient avant tout appel constructeur.
        expect(mockedFetch).not.toHaveBeenCalled();
    });

    it('poursuit le run quand un véhicule échoue : les suivants sont traités (P6)', async () => {
        delete process.env.CRON_SECRET;
        await seedRoles();
        await seedUser({ id: 'admin-1', email: 'admin@test.com' });
        await seedUserRole('admin-1', 'ADMIN');

        // Deux credentials distincts : l'échec du premier ne doit pas court-circuiter
        // le second via le Set `failedCredentials` — on isole bien l'effet du try/catch.
        await seedVehicle({ id: 'VL-KO', name: 'VL KO', status: 'AVAILABLE', mileage: 1000 });
        await seedVehicle({ id: 'VL-OK', name: 'VL OK', status: 'AVAILABLE', mileage: 2000 });
        await seedCredential('cred-ko');
        await seedCredential('cred-ok', 'ul-lyon-3');
        await seedConnection('vc-ko', 'VL-KO', 'cred-ko');
        await seedConnection('vc-ok', 'VL-OK', 'cred-ok');

        mockedFetch.mockImplementation(async (ctx) => {
            if (ctx.credentialId === 'cred-ko') throw new BrandAuthError('Identifiants MyRenault refusés : test');
            return telemetry(2500);
        });

        const res = await GET(makeRequest());
        expect(res.status).toBe(200);
        expect(mockedFetch).toHaveBeenCalledTimes(2);

        // Le véhicule qui suit celui en échec a bien été traité.
        const updated = await db.execute({ sql: `SELECT mileage FROM Vehicle WHERE id = ?`, args: ['VL-OK'] });
        expect(updated.rows[0].mileage).toBe(2500);

        expect((await connectionStatus('VL-KO'))?.status).toBe('ERROR');
        expect((await connectionStatus('VL-OK'))?.status).toBe('CONNECTED');
    });

    it('retente une connexion en ERROR au run suivant et la repasse en CONNECTED (aucune condition temporelle)', async () => {
        delete process.env.CRON_SECRET;
        await seedRoles();
        await seedUser({ id: 'admin-1', email: 'admin@test.com' });
        await seedUserRole('admin-1', 'ADMIN');

        await seedVehicle({ id: 'VL-ERR', name: 'VL ERR', status: 'AVAILABLE', mileage: 1000 });
        await seedCredential('cred-err');
        // lastCheckedAt reste NULL et le statut est déjà ERROR : rien, dans le
        // code, ne diffère la nouvelle tentative — le backoff a été supprimé.
        await seedConnection('vc-err', 'VL-ERR', 'cred-err', 'ERROR', 'Identifiants MyRenault refusés : run précédent');

        mockedFetch.mockResolvedValue(telemetry(1001));

        const res = await GET(makeRequest());
        expect(res.status).toBe(200);
        expect(mockedFetch).toHaveBeenCalledTimes(1);

        const after = await connectionStatus('VL-ERR');
        expect(after?.status).toBe('CONNECTED');
        expect(after?.lastError).toBeNull();
    });

    it('laisse le statut intact sur une erreur transitoire (réseau) — pas de bandeau rouge sur toute la flotte', async () => {
        delete process.env.CRON_SECRET;
        await seedRoles();
        await seedUser({ id: 'admin-1', email: 'admin@test.com' });
        await seedUserRole('admin-1', 'ADMIN');

        await seedVehicle({ id: 'VL-NET', name: 'VL NET', status: 'AVAILABLE', mileage: 1000 });
        await seedCredential('cred-net');
        await seedConnection('vc-net', 'VL-NET', 'cred-net');

        mockedFetch.mockRejectedValue(new BrandTransientError('Renault indisponible (cockpit) : ECONNRESET'));

        const res = await GET(makeRequest());
        expect(res.status).toBe(200);

        const after = await connectionStatus('VL-NET');
        expect(after?.status).toBe('CONNECTED');
        expect(after?.lastError).toBeNull();
    });

    it("l'alerte d'utilisation suspecte envoie un lien relatif encodé", async () => {
        delete process.env.CRON_SECRET;
        vi.mocked(sendPushNotification).mockClear();
        await seedRoles();
        await seedUser({ id: 'admin-1', email: 'admin@test.com' });
        await seedUserRole('admin-1', 'ADMIN');
        await seedVehicle({ id: 'VL-SP', name: 'VL 186', status: 'AVAILABLE', mileage: 1000 });
        await seedCredential('cred-sp');
        await seedConnection('vc-sp', 'VL-SP', 'cred-sp');
        mockedFetch.mockResolvedValue(telemetry(1500));

        const res = await GET(makeRequest());
        expect(res.status).toBe(200);

        expect(sendPushNotification).toHaveBeenCalledWith(expect.objectContaining({
            roles: ['ADMIN', 'RESP_VEHICULE'],
            url: '/vehicles/VL%20186',
            mail: { kind: 'suspicious-use', vehicle: 'VL 186', distanceKm: 500 },
        }));
    });

    it("un responsable véhicule posé seulement dans la CSV d'UL suffit à lancer l'alerte", async () => {
        delete process.env.CRON_SECRET;
        vi.mocked(sendPushNotification).mockClear();
        await seedRoles();
        await seedUniteLocale({ id: 'ul-paris-18', name: 'Paris 18', slug: 'paris-18' });
        await seedUser({ id: 'rv-ul', email: 'rv-ul@test.com' });
        await seedUserUL({ userId: 'rv-ul', ulId: 'ul-paris-18', roles: ['CHVL', 'RESP_VEHICULE'] });
        await seedVehicle({ id: 'VL-SP', name: 'VL 186', status: 'AVAILABLE', mileage: 1000 });
        await seedCredential('cred-sp');
        await seedConnection('vc-sp', 'VL-SP', 'cred-sp');
        mockedFetch.mockResolvedValue(telemetry(1500));

        const res = await GET(makeRequest());
        expect(res.status).toBe(200);
        expect((await res.json()).alertsSent).toEqual(['VL 186']);
    });

    it("un responsable véhicule seul (aucun ADMIN) suffit à lancer l'alerte d'utilisation suspecte", async () => {
        delete process.env.CRON_SECRET;
        vi.mocked(sendPushNotification).mockClear();
        await seedRoles();
        await seedUser({ id: 'rv-1', email: 'respveh@test.com' });
        await seedUserRole('rv-1', 'RESP_VEHICULE');
        await seedVehicle({ id: 'VL-SP', name: 'VL 186', status: 'AVAILABLE', mileage: 1000 });
        await seedCredential('cred-sp');
        await seedConnection('vc-sp', 'VL-SP', 'cred-sp');
        mockedFetch.mockResolvedValue(telemetry(1500));

        const res = await GET(makeRequest());
        expect(res.status).toBe(200);
        expect((await res.json()).alertsSent).toEqual(['VL 186']);
        expect(sendPushNotification).toHaveBeenCalledWith(expect.objectContaining({
            roles: ['ADMIN', 'RESP_VEHICULE'],
        }));
    });

    describe('recopie prod → démo', () => {
        const mockedClone = vi.mocked(cloneDatabase);
        // Seul le verrou s'exécute sur ce client : `cloneDatabase` est mocké.
        const demoClient = { name: 'demo', execute: vi.fn() };

        const mockedPurge = vi.mocked(purgeDemoObjects);

        beforeEach(() => {
            delete process.env.CRON_SECRET;
            mockedClone.mockReset();
            mockedPurge.mockReset();
            mockedPurge.mockResolvedValue(0);
            demoClient.execute.mockReset();
            demoClient.execute.mockResolvedValue({ rowsAffected: 1 });
        });
        afterEach(() => {
            demo.db = null;
        });

        it("ne recopie rien quand la base démo n'est pas configurée", async () => {
            const res = await GET(makeRequest());
            expect(res.status).toBe(200);
            expect(mockedClone).not.toHaveBeenCalled();
            expect(mockedPurge).not.toHaveBeenCalled();
        });

        it("rend la réponse sans attendre la recopie, qui retarderait les mails d'alerte", async () => {
            demo.db = demoClient;
            const res = await cronGet(makeRequest());
            expect(res.status).toBe(200);
            expect(mockedClone).not.toHaveBeenCalled();
            await Promise.all(afterTasks.splice(0).map(task => task()));
        });

        it('vide les fichiers R2 de démo après la recopie', async () => {
            demo.db = demoClient;
            const order: string[] = [];
            mockedClone.mockImplementation(async () => { order.push('clone'); return { tables: 0, rows: 0, durationMs: 0 }; });
            mockedPurge.mockImplementation(async () => { order.push('purge'); return 3; });
            const res = await GET(makeRequest());
            expect(res.status).toBe(200);
            expect(order).toEqual(['clone', 'purge']);
        });

        it("un échec de purge R2 (ou de recopie) ne change pas la réponse, et l'autre étape a lieu", async () => {
            demo.db = demoClient;
            const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
            mockedClone.mockRejectedValue(new Error('Turso indisponible'));
            mockedPurge.mockRejectedValue(new Error('R2 indisponible'));
            const res = await GET(makeRequest());
            expect(res.status).toBe(200);
            expect(await res.json()).toEqual({ message: 'Aucun admin configuré pour recevoir des alertes.' });
            expect(mockedPurge).toHaveBeenCalledTimes(1);
            expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('[demo] purge'), 'R2 indisponible');
            errorSpy.mockRestore();
        });

        it('recopie la prod dans la démo APRÈS le contrôle kilométrique', async () => {
            demo.db = demoClient;
            const past = new Date(Date.now() - 60 * 60 * 1000).toISOString();
            await seedVehicle({ id: 'VL001', name: 'VL186', vin: null });
            await db.execute({
                sql: `INSERT INTO Reservation (id, vehicleId, userEmail, userName, startTime, endTime, status) VALUES (?,?,?,?,?,?,?)`,
                args: ['res-expired', 'VL001', 'user@test.com', 'User', past, past, 'VALIDATED'],
            });
            let reservationsAtClone = -1;
            mockedClone.mockImplementation(async () => {
                const r = await db.execute({ sql: `SELECT COUNT(*) AS n FROM Reservation WHERE id = ?`, args: ['res-expired'] });
                reservationsAtClone = Number(r.rows[0].n);
                return { tables: 1, rows: 1, durationMs: 1 };
            });

            const res = await GET(makeRequest());
            expect(res.status).toBe(200);
            expect(mockedClone).toHaveBeenCalledTimes(1);
            const [source, target] = mockedClone.mock.calls[0];
            expect(source).toBe(prodDb);
            expect(source).not.toBe(routedDb);
            expect(target).toBe(demoClient);
            // Le contrôle (suppression des réservations expirées) a déjà eu lieu.
            expect(reservationsAtClone).toBe(0);
        });

        it("refuse la recopie quand l'URL démo désigne la prod (elle supprimerait toutes ses tables)", async () => {
            demo.db = demoClient;
            vi.stubEnv('TURSO_DATABASE_URL', 'libsql://crf-prod.turso.io');
            vi.stubEnv('TURSO_DEMO_DATABASE_URL', 'https://crf-prod.turso.io');
            const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
            try {
                const res = await GET(makeRequest());
                expect(res.status).toBe(200);
                expect(mockedClone).not.toHaveBeenCalled();
                expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('recopie refusée'));
            } finally {
                errorSpy.mockRestore();
                vi.unstubAllEnvs();
            }
        });

        it("une recopie déjà en cours (bouton du SUPER_ADMIN) : le cron journalise et passe", async () => {
            demo.db = demoClient;
            demoClient.execute.mockResolvedValue({ rowsAffected: 0 });
            const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

            const res = await GET(makeRequest());

            expect(res.status).toBe(200);
            expect(await res.json()).toEqual({ message: 'Aucun admin configuré pour recevoir des alertes.' });
            expect(mockedClone).not.toHaveBeenCalled();
            expect(mockedPurge).not.toHaveBeenCalled();
            expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('déjà en cours'));
            logSpy.mockRestore();
        });

        it("un échec de recopie est journalisé sans changer la réponse", async () => {
            demo.db = demoClient;
            const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
            mockedClone.mockRejectedValue(new Error('Turso indisponible'));

            const res = await GET(makeRequest());
            expect(res.status).toBe(200);
            // Réponse du contrôle inchangée (ici : aucun admin configuré).
            expect(await res.json()).toEqual({ message: 'Aucun admin configuré pour recevoir des alertes.' });
            expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('[demo] recopie'), 'Turso indisponible');
            errorSpy.mockRestore();
        });
    });
});
