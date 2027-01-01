/**
 * Alerte dans l'appli quand les mails de production échouent (serveur uniquement), appelée par
 * `send.ts`. Destinataires : les SUPER_ADMIN, seuls à voir le compteur de mails. Ni push ni mail :
 * le canal mail est justement en panne.
 *
 * Une alerte par jour de Paris et par gravité : des refus isolés le matin ne masquent pas un
 * blocage du compte l'après-midi. Clé dans `ScheduledAlert`, sans migration.
 */
import { db } from '@/lib/db';
import { claimKeys, deleteKeys } from '@/lib/alerts/store';
import { NOT_GLOBALLY_INACTIVE_SQL } from '@/lib/blockedAccounts';
import { findHomeUlIds } from '@/lib/dt/recipients';
import { parisDay } from '@/lib/maintenanceUtils';
import { getErrorMessage } from '@/lib/utils/error';
import { currentMailEnv, mailMode } from './mode';

/** `blocked` : plus aucun mail ne part ; `refused` : des mails isolés n'ont pas été acceptés. */
export type MailFailure = { kind: 'blocked'; cause: string } | { kind: 'refused' };

export const MAIL_FAILURE_PREFIX = 'mail-failure:';
const COUNTER_URL = '/users?onglet=audit';

function alertText(failure: MailFailure): { title: string; message: string } {
    return failure.kind === 'blocked'
        ? {
            title: 'Les mails ne partent plus',
            message: `L'envoi des mails est interrompu : ${failure.cause}. Envoyez-vous un mail de test depuis le journal d'audit pour vérifier.`,
        }
        : {
            title: 'Des mails ont été refusés',
            message: "Au moins un mail n'a pas été accepté aujourd'hui. Le nombre de refus est affiché en haut du journal d'audit.",
        };
}

/** Prévient les super admins, une fois par jour et par gravité. Production seulement. Ne lève jamais. */
export async function alertMailFailure(failure: MailFailure): Promise<void> {
    if (mailMode(currentMailEnv()) !== 'real') return;
    const key = `${MAIL_FAILURE_PREFIX}${failure.kind}:${parisDay()}`;
    let claimed: string[] = [];
    try {
        claimed = await claimKeys([key]);
        if (claimed.length === 0) return;
        const res = await db.execute(`
            SELECT DISTINCT u.id
            FROM "User" u
            JOIN "UserRole" ur ON ur.userId = u.id
            JOIN "Role" r ON r.id = ur.roleId
            WHERE r.name = 'SUPER_ADMIN' AND ${NOT_GLOBALLY_INACTIVE_SQL}
        `);
        const userIds = res.rows.map(row => String(row.id));
        if (userIds.length === 0) return;
        // La cloche n'affiche que les notifications de l'UL active : celle de rattachement par défaut.
        const homes = await findHomeUlIds(userIds);
        const { title, message } = alertText(failure);
        await db.batch(userIds.map(userId => ({
            sql: `INSERT INTO "Notification" (id, userId, title, message, url, ulId) VALUES (?, ?, ?, ?, ?, ?)`,
            args: [crypto.randomUUID(), userId, title, message, COUNTER_URL, homes.get(userId) ?? 'default'],
        })), 'write');
    } catch (e: unknown) {
        console.error('[mail] alerte aux super admins impossible :', getErrorMessage(e));
        // Rien n'a été écrit : le prochain échec du jour retentera.
        await deleteKeys(claimed).catch(() => {});
    }
}
