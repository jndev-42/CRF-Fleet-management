/**
 * Tests d'intégration — qui reçoit le mail d'une notification adressée à des rôles
 * (src/lib/mail/audience.ts, `findMailRecipients`). DB réelle ; l'envoi est remplacé par un espion.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/db', async () => {
    const { db } = await import('./setup');
    return { db };
});
vi.mock('@/lib/demo/server', () => ({ isDemoRequest: vi.fn(async () => false) }));
vi.mock('@/lib/mail/send', () => ({ scheduleNotificationMail: vi.fn(async () => undefined) }));

import { MAIL_NOTICE_KINDS, type MailNotice, type MailNoticeKind } from '@/lib/mail/notices';
import { mailMissingTreasurer } from '@/lib/expenses/missingTreasurer';
import { mailAudience } from '@/lib/mail/audience';
import { scheduleNotificationMail } from '@/lib/mail/send';
import { findMailRecipients, notifyUsers, sendPushNotification } from '@/lib/push';
import { db, seedDirectionTerritoriale, seedDtBackingUl, seedRoles, seedUniteLocale, seedUser, seedUserUL } from './setup';

const UL = 'ul-a';
const ALL = ['ADMIN', 'PRESIDENT', 'CADRE', 'RESP_VEHICULE', 'RESP_MISSION', 'RESP_INVENTAIRE', 'RESPO', 'TRESORIER', 'CHVPSP'];

async function people(accounts: Record<string, string[]>, ulId = UL) {
    for (const [id, roles] of Object.entries(accounts)) {
        await seedUser({ id, email: `${id}@test.com` });
        await seedUserUL({ userId: id, ulId, isHome: true, roles });
    }
}
const mailed = () => vi.mocked(scheduleNotificationMail).mock.calls.flatMap(([call]) => call.userIds).sort();
const inApp = async () => (await db.execute(`SELECT userId FROM "Notification" ORDER BY userId`)).rows.map(r => r.userId);
const send = (mail: MailNotice, extra: { userIds?: string[]; excludeUserId?: string; roles?: string[] } = {}) =>
    sendPushNotification({ roles: ALL, headings: { fr: 'T' }, contents: { fr: 'M' }, mail, ulId: UL, ...extra });

beforeEach(async () => {
    vi.mocked(scheduleNotificationMail).mockClear();
    await seedRoles();
    await seedRoles(['DT', 'GUEST']);
    await seedDirectionTerritoriale({ id: 'dt-75', name: 'DT 75', slug: 'dt-75' });
    await seedUniteLocale({ id: UL, name: 'A', slug: 'a', dtId: 'dt-75' });
    await seedUniteLocale({ id: 'ul-b', name: 'B', slug: 'b' });
});

/** Rangs attendus, du responsable désigné au dernier recours. */
const VEHICLES = ['RESP_VEHICULE', 'PRESIDENT', 'ADMIN'];
const EXPECTED: Partial<Record<MailNoticeKind, string[]>> = {
    ...Object.fromEntries([
        'reservation-requested', 'recurrence-requested', 'reservation-to-revalidate', 'reservation-waiting', 'vehicle-not-returned',
        'checkout-data-corrected', 'checkout-incident', 'checkin-incident', 'incident-declared', 'vehicle-metrics-updated',
        'suspicious-use', 'desinfection-soon', 'desinfection-overdue', 'desinfection-digest', 'controls-digest', 'appointment-tomorrow',
        'mechanical-check-issues', 'mechanical-check-skipped',
    ].map(kind => [kind, VEHICLES])),
    'mission-incident': ['RESP_MISSION', 'ADMIN'],
    'mission-report-created': ['RESP_MISSION', 'ADMIN'],
    'stock-digest': ['RESP_INVENTAIRE', 'ADMIN'],
    'expense-submitted': ['RESPO', 'PRESIDENT', 'ADMIN'],
    'expense-awaiting-president': ['PRESIDENT', 'ADMIN'],
};

describe('rangs', () => {
    it('chaque notification adressée à des rôles a les siens, les autres aucun', () => {
        for (const kind of MAIL_NOTICE_KINDS) expect(mailAudience(kind)?.ranks.flat(), kind).toEqual(kind === 'expense-no-treasurer' ? ['PRESIDENT', 'ADMIN'] : EXPECTED[kind]);
    });

    it.each(Object.entries(EXPECTED))('%s : le premier rang pourvu, et lui seul', async (kind, ranks) => {
        await people(Object.fromEntries([...ranks, 'CADRE', 'CHVPSP'].map(role => [role.toLowerCase(), [role]])));
        for (const role of ranks) {
            expect(await findMailRecipients(kind as MailNoticeKind, ALL, UL)).toEqual([role.toLowerCase()]);
            await db.execute({ sql: `DELETE FROM "UserUL" WHERE userId = ?`, args: [role.toLowerCase()] });
        }
        expect(await findMailRecipients(kind as MailNoticeKind, ALL, UL)).toEqual([]);
    });
});

describe('envoi', () => {
    const incident: MailNotice = { kind: 'checkin-incident', vehicle: 'VL 18' };

    it('appli et push : tous les rôles ; mail : tous les responsables véhicule, eux seuls', async () => {
        await people({ rv1: ['RESP_VEHICULE'], rv2: ['RESP_VEHICULE', 'ADMIN'], pre: ['PRESIDENT'], cad: ['CADRE'], adm: ['ADMIN'] });
        await send(incident);
        expect(await inApp()).toEqual(['adm', 'cad', 'pre', 'rv1', 'rv2']);
        expect(mailed()).toEqual(['rv1', 'rv2']);
    });

    it('un responsable d\'une autre UL ou inactif ne compte pas', async () => {
        await people({ inactif: ['RESP_VEHICULE', 'INACTIF'], pre: ['PRESIDENT'] });
        await people({ ailleurs: ['RESP_VEHICULE'] }, 'ul-b');
        await send(incident);
        expect(mailed()).toEqual(['pre']);
    });

    it('mission sans responsable : mail aux admins, appli inchangée', async () => {
        await people({ adm: ['ADMIN'], sup: ['SUPER_ADMIN'], pre: ['PRESIDENT'] });
        await send({ kind: 'mission-incident' }, { roles: ['RESP_MISSION'] });
        expect(mailed()).toEqual(['adm', 'sup']);
        expect(await inApp()).toEqual([]);
    });

    it('nouveau rapport de mission sans responsable : repli mail aux admins (auteur exclu), INACTIF et GUEST exclus', async () => {
        await people({ adm: ['ADMIN'], sup: ['SUPER_ADMIN'], pre: ['PRESIDENT'], inactif: ['RESP_MISSION', 'INACTIF'], guest: ['GUEST'] });
        await send({ kind: 'mission-report-created' }, { roles: ['RESP_MISSION'], excludeUserId: 'adm' });
        expect(mailed()).toEqual(['sup']);
        expect(await inApp()).toEqual([]);
    });

    it('nouveau rapport de mission : responsable mission auteur seul → aucun mail, pas de repli aux admins', async () => {
        await people({ rm: ['RESP_MISSION'], adm: ['ADMIN'], sup: ['SUPER_ADMIN'] });
        await send({ kind: 'mission-report-created' }, { roles: ['RESP_MISSION'], excludeUserId: 'rm' });
        expect(mailed()).toEqual([]);
        expect(await inApp()).toEqual([]);
    });

    it('auteur seul responsable : aucun mail, mais pas de repli vers le président', async () => {
        await people({ rv: ['RESP_VEHICULE'], pre: ['PRESIDENT'] });
        await send(incident, { excludeUserId: 'rv' });
        expect(mailed()).toEqual([]);
    });

    it('note de frais du seul responsable d\'activité : le président, car il ne peut pas valider la sienne', async () => {
        await people({ res: ['RESPO'], pre: ['PRESIDENT'] });
        await send({ kind: 'expense-submitted' }, { excludeUserId: 'res' });
        expect(mailed()).toEqual(['pre']);
    });

    it.each(['expense-submitted', 'expense-awaiting-president', 'expense-no-treasurer'] as const)('%s : jamais le super admin, sauf s\'il est aussi admin', async kind => {
        await people({ sup: ['SUPER_ADMIN'] });
        expect(await findMailRecipients(kind, ALL, UL)).toEqual([]);
        await people({ adm: ['ADMIN'], deux: ['SUPER_ADMIN', 'ADMIN'] });
        expect((await findMailRecipients(kind, ALL, UL)).sort()).toEqual(['adm', 'deux']);
    });

    it('trésorier à définir : président et admins ensemble, par mail seulement ; rien si un trésorier existe', async () => {
        await people({ pre: ['PRESIDENT'], adm: ['ADMIN'], sup: ['SUPER_ADMIN'], cad: ['CADRE'], ancien: ['TRESORIER', 'INACTIF'] });
        await mailMissingTreasurer(UL);
        expect(mailed()).toEqual(['adm', 'pre']);
        expect(vi.mocked(scheduleNotificationMail).mock.calls[0][0]).toMatchObject({ mail: { kind: 'expense-no-treasurer' }, url: '/users', ulId: UL });
        expect(await inApp()).toEqual([]);

        vi.mocked(scheduleNotificationMail).mockClear();
        await people({ tre: ['TRESORIER'] });
        await mailMissingTreasurer(UL);
        expect(mailed()).toEqual([]);
    });

    it('un utilisateur nommé reçoit toujours le mail, une seule fois', async () => {
        await people({ rv: ['RESP_VEHICULE'], chauffeur: ['CHVL'], pre: ['PRESIDENT'] });
        await send({ kind: 'vehicle-not-returned', vehicle: 'VL 18', end: new Date() }, { userIds: ['chauffeur', 'rv'] });
        expect(mailed()).toEqual(['chauffeur', 'rv']);
    });

    it('véhicule propre d\'une DT : les porteurs du rôle DT', async () => {
        const backing = await seedDtBackingUl('dt-75');
        await people({ dt: ['DT'], rv: ['RESP_VEHICULE'] });
        const ulId = typeof backing === 'string' ? backing : 'ul-dt-75';
        await sendPushNotification({ roles: ALL, headings: { fr: 'T' }, contents: { fr: 'M' }, mail: incident, ulId });
        expect(mailed()).toEqual(['dt']);
    });

    it('notifyUsers : `mailUserIds` limite le mail, l\'auteur reste exclu', async () => {
        await people({ a: ['CHVL'], b: ['CHVL'], c: ['CHVL'] });
        await notifyUsers({ userIds: ['a', 'b', 'c'], mailUserIds: ['a', 'b'], title: 'T', message: 'M', mail: { kind: 'task-assigned' }, ulId: UL, excludeUserId: 'a' });
        expect(await inApp()).toEqual(['b', 'c']);
        expect(mailed()).toEqual(['b']);
    });
});
