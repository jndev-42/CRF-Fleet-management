/**
 * Tests d'intégration — canal mail des notifications (src/lib/mail/send.ts), via push.ts.
 * DB réelle ; `nodemailer` (Gmail) et `after()` mockés : les envois partent quand `runAfter()` est appelé.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('@/lib/db', async () => {
    const { db } = await import('./setup');
    return { db };
});
vi.mock('@/auth', () => ({ auth: vi.fn() }));
vi.mock('@/lib/demo/server', () => ({ isDemoRequest: vi.fn(async () => false) }));

const { afterTasks, sendMail, close, createTransport } = vi.hoisted(() => {
    const sendMail = vi.fn();
    const close = vi.fn();
    return {
        afterTasks: [] as (() => Promise<void>)[],
        sendMail, close,
        createTransport: vi.fn<(options: Record<string, unknown>) => unknown>(() => ({ sendMail, close })),
    };
});
vi.mock('next/server', async (importOriginal) => ({
    ...(await importOriginal<typeof import('next/server')>()),
    after: vi.fn((task: () => Promise<void>) => { afterTasks.push(task); }),
}));
// Import statique dans send.ts : un import dynamique concurrent contournait ce mock et joignait Gmail.
vi.mock('nodemailer', () => ({ createTransport }));

import { after } from 'next/server';
import { auth } from '@/auth';
import { PATCH as patchReservation } from '@/app/api/reservations/[id]/route';
import { notifyMissionIncident, notifyMissionReportCreated } from '@/lib/missions/incident-alert';
import { isDemoRequest } from '@/lib/demo/server';
import type { MailNotice } from '@/lib/mail/notices';
import { verifyUnsubscribeToken } from '@/lib/mail/unsubscribe';
import { notifyUsers, sendPushNotification } from '@/lib/push';
import { db, seedRoles, seedUniteLocale, seedUser, seedUserRole, seedUserUL, seedVehicle } from './setup';

interface SentMail {
    from: { name: string; address: string };
    to: { name: string; address: string };
    subject: string;
    text: string;
    html: string;
    headers: Record<string, string>;
}

const UL = 'ul-paris-18';
const TEST_ADDRESS = 'jeannoel.durand@croix-rouge.fr';
const sent = () => sendMail.mock.calls.map(([mail]) => mail as SentMail);
const recipients = () => sent().map(mail => mail.to.address).sort();
const notified = async () => (await db.execute(`SELECT userId FROM "Notification" ORDER BY userId`)).rows.map(r => r.userId);
const runAfter = () => Promise.all(afterTasks.splice(0).map(task => task()));

function asProduction() {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('VERCEL_ENV', 'production');
    vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', 'flotte.example');
}
function asPreview() {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('VERCEL_ENV', 'preview');
    vi.stubEnv('NEXT_PUBLIC_APP_ENV', 'preview');
    vi.stubEnv('VERCEL_URL', 'flotte-abc.vercel.app');
}

async function seedPeople(...ids: string[]) {
    for (const id of ids) {
        await seedUser({ id, email: `${id}@test.com` });
        await seedUserUL({ userId: id, ulId: UL, roles: ['CHVL'] });
    }
}
const notify = (userIds: string[], mail: MailNotice = { kind: 'task-assigned' }) =>
    notifyUsers({ userIds, title: 'Titre de Camille', message: 'Message de Camille', mail, url: '/vehicles', ulId: UL });

/** Compte et catégorie visés par le lien de désinscription d'un mail. */
const unsubscribeTarget = (mail: SentMail) => {
    const url = new URL(/Ne plus recevoir ces mails : (\S+)/.exec(mail.text)?.[1] ?? '');
    return { page: url.origin + url.pathname, claims: verifyUnsubscribeToken(url.searchParams.get('token')) };
};
const setPreference = (id: string, value: string | null) =>
    db.execute({ sql: `UPDATE "User" SET mailPreference = ? WHERE id = ?`, args: [value, id] });

/** Lignes du compteur journalier : jour, envoyés, refusés. */
const counts = async () => (await db.execute(`SELECT day, sent, refused FROM "MailDailyCount" ORDER BY day`)).rows
    .map(r => [r.day, r.sent, r.refused]);

let errorSpy: ReturnType<typeof vi.spyOn>;
let warnSpy: ReturnType<typeof vi.spyOn>;
const logged = () => [...errorSpy.mock.calls, ...warnSpy.mock.calls].map(args => args.map(String).join(' '));
const mailLogs = () => logged().filter(line => line.startsWith('[mail]'));

beforeEach(async () => {
    afterTasks.length = 0;
    sendMail.mockReset();
    sendMail.mockResolvedValue({ accepted: [] });
    close.mockReset();
    createTransport.mockClear();
    vi.mocked(after).mockClear();
    vi.mocked(isDemoRequest).mockResolvedValue(false);
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubEnv('AUTH_SECRET', 'secret-de-test');
    vi.stubEnv('GMAIL_USER', 'expediteur@example.test');
    vi.stubEnv('GMAIL_APP_PASSWORD', 'mot-de-passe-factice');
    await seedRoles();
    await seedUniteLocale({ id: UL });
});

afterEach(() => {
    vi.unstubAllEnvs();
    errorSpy.mockRestore();
    warnSpy.mockRestore();
});

describe('production', () => {
    beforeEach(asProduction);

    it('par rôle : un mail par responsable véhicule, même s\'il cumule des rôles, avec un lien absolu', async () => {
        await seedUser({ id: 'cumul', email: 'cumul@test.com' });
        await seedUserUL({ userId: 'cumul', ulId: UL, roles: ['RESP_VEHICULE', 'PRESIDENT'] });
        await seedUser({ id: 'resp', email: 'resp@test.com' });
        await seedUserUL({ userId: 'resp', ulId: UL, roles: ['RESP_VEHICULE'] });
        await seedPeople('chauffeur');

        await sendPushNotification({
            roles: ['ADMIN', 'PRESIDENT', 'CADRE', 'RESP_VEHICULE'],
            headings: { fr: 'Nouvelle demande' }, contents: { fr: 'Camille Durand demande VL 18' },
            mail: { kind: 'reservation-requested', vehicle: 'VL 18', start: new Date('2027-01-05T08:00:00Z'), end: new Date('2027-01-06T08:00:00Z') },
            url: '/vehicles/VL%2018', ulId: UL,
        });
        await runAfter();

        expect(recipients()).toEqual(['cumul@test.com', 'resp@test.com']);
        for (const mail of sent()) {
            expect(mail.from).toEqual({ name: 'Martine', address: 'expediteur@example.test' });
            expect(mail.subject).toBe('Demande de réservation à valider');
            expect(mail.text).toContain('https://flotte.example/vehicles/VL%2018');
            expect(JSON.stringify(mail)).not.toContain('Camille');
            // Chacun son mail : aucune autre adresse visible.
            const other = mail.to.address === 'cadre@test.com' ? 'cumul@test.com' : 'cadre@test.com';
            expect(JSON.stringify(mail)).not.toContain(other);
        }
        expect(mailLogs()).toEqual([]);
    });

    it('envoie aussi les alertes des tâches planifiées', async () => {
        await seedPeople('u1');
        await notify(['u1'], { kind: 'suspicious-use', vehicle: 'VL 18', distanceKm: 12 });
        await runAfter();
        expect(recipients()).toEqual(['u1@test.com']);
    });

    it('n\'attend pas Gmail : la notification rend la main avant tout envoi', async () => {
        await seedPeople('u1');
        sendMail.mockReturnValue(new Promise(() => {}));
        expect(await notify(['u1'])).toBe(true);
        expect(await notified()).toEqual(['u1']);
        expect(afterTasks).toHaveLength(1);
        expect(sendMail).not.toHaveBeenCalled();
    });

    it('compte INACTIF ou GUEST, en global ou dans l\'UL : pas de mail, appli inchangée', async () => {
        await db.execute(`INSERT INTO "Role" (id, name) VALUES ('guest', 'GUEST')`);
        await seedUniteLocale({ id: 'ul-b', name: 'B', slug: 'b' });
        const ids = ['actif', 'autre-ul', 'g-global', 'g-ul', 'i-global', 'i-home', 'i-ul'];
        await seedPeople(...ids);
        await seedUserRole('i-global', 'INACTIF');
        await seedUserRole('g-global', 'GUEST');
        await seedUserUL({ userId: 'i-ul', ulId: UL, isHome: false, roles: ['CHVL', 'INACTIF'] });
        await seedUserUL({ userId: 'g-ul', ulId: UL, roles: ['GUEST'] });
        // Bloqué dans son UL de rattachement : le compte entier l'est.
        await seedUserUL({ userId: 'i-home', ulId: UL, isHome: false, roles: ['CHVL'] });
        await seedUserUL({ userId: 'i-home', ulId: 'ul-b', isHome: true, roles: ['INACTIF'] });
        // Bloqué dans une UL secondaire sans rapport avec la notification : il garde ses mails.
        await seedUserUL({ userId: 'autre-ul', ulId: 'ul-b', isHome: false, roles: ['INACTIF'] });

        await notify(ids);
        await runAfter();

        expect(recipients()).toEqual(['actif@test.com', 'autre-ul@test.com']);
        expect(await notified()).toEqual(ids);
    });

    it('un refus isolé n\'arrête pas les autres ; l\'adresse n\'est pas journalisée', async () => {
        await seedPeople('u1', 'u2', 'u3');
        sendMail.mockImplementation(async (mail: SentMail) => {
            if (mail.to.address !== 'u2@test.com') return {};
            throw Object.assign(new Error('all recipients were rejected: u2@test.com'), {
                code: 'EENVELOPE', responseCode: 550, response: '550-5.1.1 The email account u2@test.com does not exist', rejected: ['u2@test.com'],
            });
        });

        await notify(['u1', 'u2', 'u3']);
        await runAfter();

        expect(sendMail).toHaveBeenCalledTimes(3);
        expect(mailLogs()).toEqual(['[mail] mail refusé : EENVELOPE 550 5.1.1']);
        expect(logged().join()).not.toContain('@');
        expect(close).toHaveBeenCalledTimes(1);
    });

    it.each([
        ['authentification refusée', { code: 'EAUTH', responseCode: 535, response: '535-5.7.8 Username and Password not accepted' }],
        ['quota atteint', { code: 'EENVELOPE', responseCode: 550, response: '550-5.4.5 Daily user sending limit exceeded' }],
        ['compte temporairement bloqué', { code: 'EMESSAGE', responseCode: 421, response: '421-4.7.0 Try again later' }],
    ])('%s : le reste du lot est abandonné, une seule ligne de log', async (cause, error) => {
        const ids = Array.from({ length: 10 }, (_, i) => `u${i}`);
        await seedPeople(...ids);
        sendMail.mockRejectedValue(Object.assign(new Error('u0@test.com'), error));

        await notify(ids);
        await runAfter();

        // Les trois connexions ouvertes en même temps, puis plus rien.
        expect(sendMail).toHaveBeenCalledTimes(3);
        expect(mailLogs()).toHaveLength(1);
        expect(mailLogs()[0]).toContain(cause);
        expect(mailLogs()[0]).not.toContain('@');
        expect(close).toHaveBeenCalledTimes(1);
        expect(await notified()).toEqual(ids);
    });

    it('coupure passagère des trois connexions : seuls les mails touchés sont perdus', async () => {
        const ids = Array.from({ length: 10 }, (_, i) => `u${i}`);
        await seedPeople(...ids);
        for (let i = 0; i < 3; i++) sendMail.mockRejectedValueOnce(Object.assign(new Error('reset'), { code: 'ESOCKET' }));

        await notify(ids);
        await runAfter();

        expect(sendMail).toHaveBeenCalledTimes(10);
        expect(mailLogs()).toEqual(Array(3).fill('[mail] mail refusé : ESOCKET'));
    });

    it('Gmail injoignable : abandon au sixième échec de connexion de suite', async () => {
        const ids = Array.from({ length: 20 }, (_, i) => `u${i}`);
        await seedPeople(...ids);
        sendMail.mockRejectedValue(Object.assign(new Error('u0@test.com'), { code: 'ETIMEDOUT' }));

        await notify(ids);
        await runAfter();

        // Au plus les deux autres connexions déjà en cours d'envoi au moment de l'abandon.
        expect(sendMail.mock.calls.length).toBeLessThanOrEqual(8);
        expect(mailLogs()).toHaveLength(6);
        expect(mailLogs()[5]).toBe('[mail] envoi abandonné, Gmail injoignable : ETIMEDOUT');
        expect(close).toHaveBeenCalledTimes(1);
    });

    it('trois connexions au plus, partagées par les lots simultanés et fermées avec le dernier', async () => {
        await seedPeople('u1', 'u2');
        for (let i = 0; i < 5; i++) await notify(['u1', 'u2']);
        await runAfter();

        expect(mailLogs()).toEqual([]);
        expect(sendMail).toHaveBeenCalledTimes(10);
        expect(createTransport).toHaveBeenCalledTimes(1);
        expect(createTransport.mock.calls[0][0]).toMatchObject({
            host: 'smtp.gmail.com', port: 465, secure: true, pool: true, maxConnections: 3,
            connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 10_000,
        });
        expect(close).toHaveBeenCalledTimes(1);

        await notify(['u1']);
        await runAfter();
        expect(createTransport).toHaveBeenCalledTimes(2);
        expect(close).toHaveBeenCalledTimes(2);
    });

    it('compte bloqué : la file des autres lots est vidée, une seule ligne de log', async () => {
        await seedPeople('u1', 'u2');
        // Comme nodemailer : le premier mail est refusé, les suivants attendent et échouent à la fermeture.
        const waiting: ((e: Error) => void)[] = [];
        sendMail.mockImplementation(() => new Promise((_resolve, reject) => { waiting.push(reject); }));
        close.mockImplementation(() => waiting.splice(0).forEach(reject => reject(new Error('Connection pool was closed'))));

        for (let i = 0; i < 4; i++) await notify(['u1', 'u2']);
        const done = runAfter();
        await vi.waitFor(() => expect(waiting).toHaveLength(8));
        waiting.shift()?.(Object.assign(new Error('refus'), { code: 'EAUTH', responseCode: 535 }));
        await done;

        expect(sendMail).toHaveBeenCalledTimes(8);
        expect(close).toHaveBeenCalledTimes(1);
        expect(mailLogs()).toEqual(['[mail] envoi abandonné, authentification refusée : EAUTH 535']);
    });

    it('secret absent : appli et push comme avant, un avertissement', async () => {
        vi.stubEnv('GMAIL_APP_PASSWORD', '');
        await seedPeople('u1', 'u2');
        expect(await notify(['u1', 'u2'])).toBe(true);
        await runAfter();
        expect(createTransport).not.toHaveBeenCalled();
        expect(await notified()).toEqual(['u1', 'u2']);
        expect(mailLogs()).toHaveLength(1);
        expect(mailLogs()[0]).toContain('GMAIL_APP_PASSWORD');
    });

    it('hors contexte de requête, `after()` lève : rien ne part et la notification réussit', async () => {
        vi.mocked(after).mockImplementationOnce(() => { throw new Error('outside a request scope'); });
        await seedPeople('u1');
        expect(await notify(['u1'])).toBe(true);
        expect(await notified()).toEqual(['u1']);
        expect(sendMail).not.toHaveBeenCalled();
    });

    it('incident de mission : ni « ACR » ni nom de mission', async () => {
        await seedUser({ id: 'resp', email: 'resp@test.com' });
        await seedUserUL({ userId: 'resp', ulId: UL, roles: ['RESP_MISSION'] });
        await notifyMissionIncident({ id: 'm1', missionName: 'Poste Gare du Nord', ulId: UL, dtCode: null, submittedBy: null }, ['had_acr']);
        await runAfter();

        expect(recipients()).toEqual(['resp@test.com']);
        expect(sent()[0].subject).toBe('Incident de mission déclaré');
        expect(sent()[0].text).toContain('https://flotte.example/missions/m1');
        expect(JSON.stringify(sent()[0])).not.toMatch(/ACR|cardio|Gare du Nord/);
        // L'appli garde son texte.
        const row = (await db.execute(`SELECT title, message FROM "Notification"`)).rows[0];
        expect(row.title).toBe('Incident déclaré — Poste Gare du Nord');
        expect(row.message).toContain('ACR');
    });

    it('nouveau rapport de mission sans incident : mail neutre, lien direct, désinscription « missions », auteur exclu', async () => {
        await seedUser({ id: 'auteur', email: 'auteur@test.com', name: 'Camille Durand' });
        await seedUserUL({ userId: 'auteur', ulId: UL, roles: ['RESP_MISSION'] });
        await seedUser({ id: 'resp', email: 'resp@test.com', name: 'Alex Lefevre' });
        await seedUserUL({ userId: 'resp', ulId: UL, roles: ['RESP_MISSION'] });

        await notifyMissionReportCreated(
            { id: 'm2', missionName: 'Poste Gare du Nord', ulId: UL, dtCode: null, submittedBy: 'auteur' },
            [],
            'auteur',
        );
        await runAfter();

        expect(recipients()).toEqual(['resp@test.com']);
        const [mail] = sent();
        expect(mail.subject).toBe('Nouveau rapport de mission');
        expect(mail.text).toContain("Un nouveau rapport de mission a été enregistré. Le détail est dans l'appli.");
        expect(mail.text).toContain('https://flotte.example/missions/m2');
        expect(unsubscribeTarget(mail)).toEqual({
            page: 'https://flotte.example/desinscription-mails',
            claims: { userId: 'resp', category: 'missions' },
        });
        expect(JSON.stringify(mail)).not.toMatch(/Gare du Nord|Camille|Durand|Alex|Lefevre/);
        expect((mail as unknown as { attachments?: unknown }).attachments).toBeUndefined();

        const rows = (await db.execute(`SELECT userId, title, message FROM "Notification"`)).rows;
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({
            userId: 'resp',
            title: 'Nouveau rapport de mission — Poste Gare du Nord',
            message: 'Un nouveau compte rendu de mission a été enregistré.',
        });
    });

    it('nouveau rapport de mission : RESP_MISSION ayant coupé « missions » ou tout coupé ne reçoit pas le mail, garde l\'in-app, sans repli aux admins', async () => {
        await seedUser({ id: 'resp1', email: 'resp1@test.com' });
        await seedUserUL({ userId: 'resp1', ulId: UL, roles: ['RESP_MISSION'] });
        await setPreference('resp1', '{"missions":false}');
        await seedUser({ id: 'resp2', email: 'resp2@test.com' });
        await seedUserUL({ userId: 'resp2', ulId: UL, roles: ['RESP_MISSION'] });
        await setPreference('resp2', '{"enabled":false}');
        await seedUser({ id: 'adm', email: 'adm@test.com' });
        await seedUserUL({ userId: 'adm', ulId: UL, roles: ['ADMIN'] });

        await notifyMissionReportCreated(
            { id: 'm3', missionName: 'DPS Stade', ulId: UL, dtCode: null, submittedBy: null },
            [],
        );
        await runAfter();

        expect(recipients()).toEqual([]);
        expect(await notified()).toEqual(['resp1', 'resp2']);
    });

    it('chaque mail porte le lien de désinscription de son destinataire, sans son adresse', async () => {
        await seedPeople('u1', 'u2');
        await notify(['u1', 'u2'], { kind: 'expense-paid' });
        await runAfter();

        expect(sent()).toHaveLength(2);
        for (const mail of sent()) {
            const userId = mail.to.address.split('@')[0];
            expect(unsubscribeTarget(mail)).toEqual({
                page: 'https://flotte.example/desinscription-mails', claims: { userId, category: 'expenses' },
            });
            expect(mail.html).toContain('/desinscription-mails?token=');
            expect(mail.text + mail.html).not.toContain(mail.to.address);
        }
    });

    it('réglages : catégorie coupée, tout coupé, autre catégorie, NULL ou illisible', async () => {
        const settings: Record<string, string | null> = {
            'rien-regle': null, 'illisible': '{cassé', 'pas-un-objet': '[false]', 'pas-un-booleen': '{"enabled":0,"expenses":"non"}',
            'autre-coupee': '{"vehicles":false}', 'frais-coupes': '{"expenses":false}',
            'tout-coupe': '{"enabled":false,"expenses":true}',
        };
        const ids = Object.keys(settings);
        await seedPeople(...ids);
        for (const id of ids) await setPreference(id, settings[id]);

        await notify(ids, { kind: 'expense-paid' });
        await runAfter();
        expect(recipients()).toEqual(['autre-coupee', 'illisible', 'pas-un-booleen', 'pas-un-objet', 'rien-regle'].map(id => `${id}@test.com`));
        // L'appli n'est pas concernée.
        expect(await notified()).toEqual([...ids].sort());

        sendMail.mockClear();
        await notify(['frais-coupes', 'autre-coupee'], { kind: 'task-assigned' });
        await runAfter();
        expect(recipients()).toEqual(['frais-coupes@test.com']);
    });

    it('colonne absente (avant la migration) : les mails partent, avec un avertissement', async () => {
        await seedPeople('u1');
        await db.execute(`ALTER TABLE "User" DROP COLUMN mailPreference`);
        try {
            await notify(['u1']);
            await runAfter();
            expect(recipients()).toEqual(['u1@test.com']);
            expect(mailLogs()).toEqual([expect.stringContaining('User.mailPreference absente')]);
        } finally {
            await db.execute(`ALTER TABLE "User" ADD COLUMN mailPreference TEXT`);
        }
    });

    it('requête démo : aucun mail', async () => {
        vi.mocked(isDemoRequest).mockResolvedValue(true);
        await seedPeople('u1');
        await notify(['u1']);
        expect(after).not.toHaveBeenCalled();
    });
});

describe('alerte aux super admins', () => {
    const alerts = async () => (await db.execute(
        `SELECT userId, title, message, url, ulId FROM "Notification" WHERE url = '/users?onglet=audit' ORDER BY title, userId`,
    )).rows;
    const refusal = Object.assign(new Error('u1@test.com'), { code: 'EENVELOPE', responseCode: 550, response: '550-5.1.1 u1@test.com unknown' });
    const authError = Object.assign(new Error('refus'), { code: 'EAUTH', responseCode: 535 });

    beforeEach(async () => {
        asProduction();
        vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-23T12:00:00Z') });
        await seedPeople('u1');
        await seedUser({ id: 'super', email: 'super@test.com' });
        await seedUserUL({ userId: 'super', ulId: UL, roles: ['CHVL'] });
        await seedUserRole('super', 'SUPER_ADMIN');
        await seedUser({ id: 'sans-ul', email: 'sans-ul@test.com' });
        await seedUserRole('sans-ul', 'SUPER_ADMIN');
        await seedUser({ id: 'bloque', email: 'bloque@test.com' });
        await seedUserRole('bloque', 'SUPER_ADMIN');
        await seedUserRole('bloque', 'INACTIF');
        await seedUser({ id: 'admin', email: 'admin@test.com' });
        await seedUserRole('admin', 'ADMIN');
    });
    afterEach(() => { vi.useRealTimers(); });
    const fail = async (error: Error) => {
        sendMail.mockRejectedValueOnce(error);
        await notify(['u1']);
        await runAfter();
    };

    it('mail refusé : super admins actifs seulement, dans leur UL, sans adresse, une fois par jour', async () => {
        await fail(refusal);
        await fail(refusal);
        const rows = await alerts();
        expect(rows.map(r => [r.userId, r.ulId, r.title])).toEqual([
            ['sans-ul', 'default', 'Des mails ont été refusés'],
            ['super', UL, 'Des mails ont été refusés'],
        ]);
        expect(JSON.stringify(rows)).not.toContain('@');

        vi.setSystemTime(new Date('2026-12-24T12:00:00Z'));
        await fail(refusal);
        expect(await alerts()).toHaveLength(4);
    });

    it('compte bloqué le même jour : une seconde alerte, avec la cause', async () => {
        await fail(refusal);
        await fail(authError);
        const titles = (await alerts()).map(r => r.title);
        expect(titles).toEqual([...Array(2).fill('Des mails ont été refusés'), ...Array(2).fill('Les mails ne partent plus')]);
        expect((await alerts())[2].message).toContain('authentification refusée');
    });

    it('variables Gmail absentes : alerte', async () => {
        vi.stubEnv('GMAIL_USER', '');
        await notify(['u1']);
        await runAfter();
        expect((await alerts())[0].message).toContain("n'est pas configuré");
    });

    it('envoi réussi, ou échec en preview : aucune alerte', async () => {
        await notify(['u1']);
        await runAfter();
        asPreview();
        await fail(authError);
        expect(await alerts()).toHaveLength(0);
    });

    it('écriture de l\'alerte impossible : journalisée, et retentée au prochain échec', async () => {
        const real = db.batch.bind(db);
        const batch = vi.spyOn(db, 'batch').mockImplementation(async (statements, mode) => {
            if (JSON.stringify(statements).includes('INSERT INTO \\"Notification')) throw new Error('base indisponible');
            return real(statements, mode);
        });
        await fail(refusal);
        batch.mockRestore();
        expect(await alerts()).toHaveLength(0);
        expect(mailLogs().join()).toContain('alerte aux super admins impossible');

        await fail(refusal);
        expect(await alerts()).toHaveLength(2);
    });
});

describe('compteur journalier', () => {
    const refusal = Object.assign(new Error('refus'), { code: 'EENVELOPE', responseCode: 550, response: '550-5.1.1 unknown' });

    beforeEach(() => {
        asProduction();
        // Seule la date est simulée : les minuteries et la base restent réelles.
        vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-23T12:00:00Z') });
    });
    afterEach(() => { vi.useRealTimers(); });

    it('trois envoyés et un refusé, en une seule écriture et sans adresse', async () => {
        await seedPeople('u1', 'u2', 'u3', 'u4');
        sendMail.mockRejectedValueOnce(refusal);
        const execute = vi.spyOn(db, 'execute');
        try {
            await notify(['u1', 'u2', 'u3', 'u4']);
            await runAfter();
            const writes = execute.mock.calls.map(([stmt]) => stmt as unknown as { sql?: string; args?: unknown[] })
                .filter(stmt => stmt.sql?.includes('MailDailyCount'));
            expect(writes).toHaveLength(1);
            expect(writes[0].args).toEqual(['2026-12-23', 3, 1]);
        } finally {
            execute.mockRestore();
        }
        expect(await counts()).toEqual([['2026-12-23', 3, 1]]);
    });

    it.each([
        ['hiver', '2026-12-23T22:59:59Z', '2026-12-23T23:00:00Z', '2026-12-23', '2026-12-24'],
        ['été', '2026-07-14T21:59:59Z', '2026-07-14T22:00:00Z', '2026-07-14', '2026-07-15'],
    ])('change de jour à minuit heure de Paris, au sein d\'un même lot (%s)', async (_label, before, after, dayBefore, dayAfter) => {
        await seedPeople('u1', 'u2');
        sendMail.mockImplementationOnce(async () => { vi.setSystemTime(new Date(before)); });
        sendMail.mockImplementationOnce(async () => {
            await new Promise(resolve => setTimeout(resolve, 20));
            vi.setSystemTime(new Date(after));
        });
        await notify(['u1', 'u2']);
        await runAfter();
        expect(await counts()).toEqual([[dayBefore, 1, 0], [dayAfter, 1, 0]]);
    });

    it('lots simultanés : tous comptés', async () => {
        await seedPeople('u1', 'u2', 'u3');
        for (let i = 0; i < 12; i++) await notify(['u1', 'u2', 'u3']);
        await runAfter();
        expect(await counts()).toEqual([['2026-12-23', 36, 0]]);
    });

    it('compte bloqué : seuls les mails présentés à Gmail comptent, pas ceux restés en file', async () => {
        await seedPeople(...Array.from({ length: 10 }, (_, i) => `u${i}`));
        // Trois connexions : un envoi réussi, un refus du compte, un mail encore en file que la fermeture vide.
        let drain: (e: Error) => void = () => {};
        close.mockImplementation(() => drain(new Error('Connection pool was closed')));
        sendMail
            .mockResolvedValueOnce({})
            .mockImplementationOnce(() => new Promise((_resolve, reject) => { drain = reject; }))
            .mockRejectedValue(Object.assign(new Error('refus'), { code: 'EAUTH', responseCode: 535 }));
        await notify(Array.from({ length: 10 }, (_, i) => `u${i}`));
        await runAfter();

        const [[, sentCount, refused]] = await counts();
        expect(sentCount).toBe(1);
        // Tous les appels, sauf l'envoi réussi et celui vidé de la file.
        expect(refused).toBe(sendMail.mock.calls.length - 2);
        expect(sendMail.mock.calls.length).toBeLessThan(10);
    });

    it('lot interrompu avant la fin : ce qui est parti est déjà compté', async () => {
        await seedPeople('u1', 'u2');
        let finish: () => void = () => {};
        sendMail.mockResolvedValueOnce({});
        sendMail.mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve; }));
        await notify(['u1', 'u2']);
        const done = runAfter();
        // Gmail ne répond pas au second mail : le premier est écrit sans attendre la fin du lot.
        await vi.waitFor(async () => expect(await counts()).toEqual([['2026-12-23', 1, 0]]), { timeout: 4_000, interval: 100 });
        finish();
        await done;
        expect(await counts()).toEqual([['2026-12-23', 2, 0]]);
    });

    it('table absente (avant la migration) : les mails partent, l\'échec est journalisé', async () => {
        await seedPeople('u1', 'u2');
        await db.execute(`ALTER TABLE "MailDailyCount" RENAME TO "MailDailyCount_hidden"`);
        try {
            await notify(['u1', 'u2']);
            await runAfter();
            expect(recipients()).toEqual(['u1@test.com', 'u2@test.com']);
            expect(close).toHaveBeenCalledTimes(1);
            expect(mailLogs()).toEqual([expect.stringContaining('compteur journalier non mis à jour')]);
            expect(logged().join()).not.toContain('@');
        } finally {
            await db.execute(`ALTER TABLE "MailDailyCount_hidden" RENAME TO "MailDailyCount"`);
        }
    });

    it('preview : le mail de test compte pour un, quel que soit le nombre de destinataires', async () => {
        asPreview();
        await seedPeople('u1', 'u2', 'u3');
        await notify(['u1', 'u2', 'u3']);
        await runAfter();
        expect(await counts()).toEqual([['2026-12-23', 1, 0]]);
    });

    it('production : un nouveau rapport de mission incrémente le compteur journalier', async () => {
        await seedUser({ id: 'resp1', email: 'resp1@test.com' });
        await seedUserUL({ userId: 'resp1', ulId: UL, roles: ['RESP_MISSION'] });
        await seedUser({ id: 'resp2', email: 'resp2@test.com' });
        await seedUserUL({ userId: 'resp2', ulId: UL, roles: ['RESP_MISSION'] });

        await notifyMissionReportCreated(
            { id: 'm-count', missionName: 'PAPS Mairie', ulId: UL, dtCode: null, submittedBy: null },
            [],
        );
        await runAfter();

        expect(await counts()).toEqual([['2026-12-23', 2, 0]]);
    });
});

describe('hors production', () => {
    it('preview, validation de la réservation d\'un autre : un seul mail, à l\'adresse de test', async () => {
        asPreview();
        await seedVehicle({ id: 'VL001', name: 'VL 18' });
        await seedPeople('chauffeur');
        await db.execute({
            sql: `INSERT INTO "Reservation" (id, vehicleId, userEmail, userName, startTime, endTime, reason, status)
                  VALUES ('res-1', 'VL001', 'chauffeur@test.com', 'Camille Durand', '2027-01-05T08:00:00.000Z', '2027-01-06T08:00:00.000Z', 'Motif privé', 'PENDING')`,
            args: [],
        });
        vi.mocked(auth).mockResolvedValue({ user: { id: 'admin', email: 'admin@test.com', name: 'Admin', roles: ['ADMIN'], ulId: UL } } as never);

        const res = await patchReservation(new Request('http://hote-forge.example/api/reservations/res-1', { method: 'PATCH' }), { params: Promise.resolve({ id: 'res-1' }) });
        expect(res.status).toBe(200);
        await runAfter();

        expect(recipients()).toEqual([TEST_ADDRESS]);
        const [mail] = sent();
        expect(mail.subject).toBe('[TEST] Réservation validée');
        expect(mail.text).toContain('Votre réservation de VL 18, du 05/01/2027 au 06/01/2027, a été validée.');
        expect(mail.text).toContain('https://flotte-abc.vercel.app/vehicles/VL%2018');
        expect(mail.text).toContain('Destinataires prévus : 1');
        expect(JSON.stringify(mail)).not.toMatch(/Camille|Motif privé|chauffeur@test\.com|hote-forge/);
    });

    it.each([
        ['preview', asPreview],
        ['dev', () => vi.stubEnv('NODE_ENV', 'development')],
        ['environnement non reconnu', () => vi.stubEnv('NODE_ENV', 'production')],
    ])('%s : trois destinataires prévus, un seul mail de test ; rien pour une tâche planifiée', async (_label, setEnv) => {
        setEnv();
        await seedPeople('u1', 'u2', 'u3');
        await notify(['u1', 'u2', 'u3']);
        await runAfter();
        expect(recipients()).toEqual([TEST_ADDRESS]);
        expect(sent()[0].text).toContain('Destinataires prévus : 3');
        // Le lien vise le premier destinataire prévu, jamais l'adresse de test.
        expect(unsubscribeTarget(sent()[0]).claims).toEqual({ userId: 'u1', category: 'vehicles' });

        sendMail.mockClear();
        for (const mail of [
            { kind: 'suspicious-use', vehicle: 'VL 18', distanceKm: 12 },
            { kind: 'desinfection-soon', vehicle: 'VL 18', dueDate: '2027-01-05' },
            { kind: 'desinfection-overdue', vehicle: 'VL 18', dueDate: '2027-01-05' },
            { kind: 'stock-digest', digest: { ulId: UL, soonBatches: [], expiredBatches: [], lowItems: [], keys: [] } },
        ] satisfies MailNotice[]) await notify(['u1'], mail);
        await runAfter();
        expect(sendMail).not.toHaveBeenCalled();
    });

    it('catégorie coupée : hors du décompte et du lien ; coupée par tous, aucun mail de test', async () => {
        asPreview();
        await seedPeople('u1', 'u2', 'u3');
        await setPreference('u1', '{"vehicles":false}');
        await notify(['u1', 'u2', 'u3']);
        await runAfter();
        expect(sent()).toHaveLength(1);
        expect(sent()[0].text).toContain('Destinataires prévus : 2');
        expect(unsubscribeTarget(sent()[0]).claims?.userId).toBe('u2');

        sendMail.mockClear();
        await setPreference('u2', '{"vehicles":false}');
        await setPreference('u3', '{"enabled":false}');
        await notify(['u1', 'u2', 'u3']);
        await runAfter();
        expect(sendMail).not.toHaveBeenCalled();
    });

    it('tous les destinataires exclus : aucun mail, même de test', async () => {
        asPreview();
        await seedPeople('bloque');
        await seedUserRole('bloque', 'INACTIF');
        await notify(['bloque']);
        await notify([]);
        await runAfter();
        expect(sendMail).not.toHaveBeenCalled();
    });

    it('preview : nouveau rapport de mission → un seul mail [TEST] avec le nombre de destinataires prévus', async () => {
        asPreview();
        await seedUser({ id: 'resp1', email: 'resp1@test.com' });
        await seedUserUL({ userId: 'resp1', ulId: UL, roles: ['RESP_MISSION'] });
        await seedUser({ id: 'resp2', email: 'resp2@test.com' });
        await seedUserUL({ userId: 'resp2', ulId: UL, roles: ['RESP_MISSION'] });

        await notifyMissionReportCreated(
            { id: 'm-prev', missionName: 'Poste Confidentiel', ulId: UL, dtCode: null, submittedBy: null },
            [],
        );
        await runAfter();

        expect(recipients()).toEqual([TEST_ADDRESS]);
        expect(sent()[0].subject).toBe('[TEST] Nouveau rapport de mission');
        expect(sent()[0].text).toContain('Destinataires prévus : 2');
        expect(JSON.stringify(sent()[0])).not.toContain('Confidentiel');
    });

    it('tests automatiques : aucun mail', async () => {
        vi.stubEnv('VERCEL_ENV', 'production');
        await seedPeople('u1');
        await notify(['u1']);
        expect(after).not.toHaveBeenCalled();
    });
});
