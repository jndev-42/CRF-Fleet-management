/**
 * Canal mail des notifications (serveur uniquement), appelé par `src/lib/push.ts`.
 *
 * Tout se passe après la réponse (`after()`) : ni la lecture des adresses ni Gmail n'allongent
 * ou ne font échouer l'action, l'appli et le push. Un mail refusé n'est pas renvoyé. Les logs ne
 * portent que des codes d'erreur : les réponses SMTP citent l'adresse du destinataire.
 */
import { after } from 'next/server';
import { createTransport, type Transporter } from 'nodemailer';
import { db } from '@/lib/db';
import { NOT_GLOBALLY_INACTIVE_SQL } from '@/lib/blockedAccounts';
import { isDemoRequest } from '@/lib/demo/server';
import { getErrorMessage } from '@/lib/utils/error';
import { currentMailEnv, mailMode, mailOrigin, staysInApp, TEST_RECIPIENT } from './mode';
import type { MailCategory } from './categories';
import { openMailCounter } from './dailyCount';
import { alertMailFailure, type MailFailure } from './failureAlert';
import { resolveNotice, type MailNotice } from './notices';
import { acceptsMail } from './preference';
import { absoluteLink, renderMail, type RenderedMail } from './render';
import { accountFailure, describeError, GMAIL_UNREACHABLE, gmailAuth, isConnectionError, SENDER_NAME, SMTP_OPTIONS, type GmailAuth } from './smtp';
import { unsubscribeLink } from './unsubscribe';

const MAX_CONNECTIONS = 3;
/** Une coupure peut toucher les connexions ouvertes en même temps : Gmail n'est jugé injoignable qu'au second tour. */
const MAX_CONSECUTIVE_CONNECTION_FAILURES = 2 * MAX_CONNECTIONS;

export interface NotificationMail {
    userIds: string[];
    mail: MailNotice;
    url?: string;
    ulId?: string;
}

/**
 * Programme l'envoi d'une notification par mail, une fois la réponse rendue. Ne lève jamais.
 * Hors contexte de requête (script, test), `after()` lève : rien ne part.
 */
export async function scheduleNotificationMail({ userIds, mail, url, ulId }: NotificationMail): Promise<void> {
    try {
        const env = currentMailEnv();
        const mode = mailMode(env);
        if (mode === 'off' || userIds.length === 0) return;
        const notice = resolveNotice(mail);
        if (staysInApp(notice.origin, env)) return;
        // À lire avant after() : la base démo recopie les adresses réelles.
        if (await isDemoRequest()) return;

        const auth = gmailAuth();
        if (!auth) {
            console.warn('[mail] GMAIL_USER ou GMAIL_APP_PASSWORD absent : aucun mail envoyé.');
            if (mode === 'real') after(() => alertMailFailure({ kind: 'blocked', cause: 'le compte Gmail n\'est pas configuré' }));
            return;
        }

        const origin = mailOrigin(env);
        const link = absoluteLink(url, origin);
        after(async () => {
            try {
                const planned = await findRecipients(userIds, ulId, notice.category);
                if (planned.length === 0) return;
                const isTest = mode !== 'real';
                // Hors production, un seul mail : celui du premier destinataire prévu, à l'adresse de test.
                await sendBatch(auth, (isTest ? planned.slice(0, 1) : planned).map(({ userId, address }) => ({
                    address: isTest ? TEST_RECIPIENT : address,
                    mail: renderMail({
                        ...notice,
                        link,
                        unsubscribeUrl: unsubscribeLink(origin, { userId, category: notice.category }),
                        plannedRecipients: isTest ? planned.length : undefined,
                    }),
                })));
            } catch (e: unknown) {
                console.error('[mail] envoi impossible :', describeError(e));
            }
        });
    } catch (e: unknown) {
        console.error('[mail] envoi non programmé :', describeError(e));
    }
}

interface Recipient {
    userId: string;
    address: string;
}

/**
 * Destinataires dans l'ordre de `userIds`, sans ceux qui ont coupé cette catégorie ou tous leurs
 * mails (`User.mailPreference`), ni les comptes bloqués (INACTIF ou GUEST) : dans les rôles
 * globaux, dans l'UL de rattachement (le blocage est une propriété du compte, cf.
 * `session-roles.ts`) ou dans l'UL de la notification.
 */
async function findRecipients(userIds: string[], ulId: string | undefined, category: MailCategory): Promise<Recipient[]> {
    const query = (preferenceColumn: string) => db.execute({
        sql: `
            SELECT u.id, u.email, ${preferenceColumn}
            FROM "User" u
            WHERE u.id IN (${userIds.map(() => '?').join(',')})
              AND ${NOT_GLOBALLY_INACTIVE_SQL}
              AND NOT EXISTS (
                SELECT 1 FROM "UserUL" uu
                WHERE uu.userId = u.id
                  AND (uu.is_home = 1 OR uu.ulId = ?)
                  AND (',' || uu.roles || ',' LIKE '%,INACTIF,%' OR ',' || uu.roles || ',' LIKE '%,GUEST,%')
              )
        `,
        args: [...userIds, ulId ?? ''],
    });
    let res: Awaited<ReturnType<typeof query>>;
    try {
        res = await query('u.mailPreference');
    } catch (e: unknown) {
        // Avant la migration, personne n'a pu couper ses mails.
        if (!/no such column/i.test(getErrorMessage(e))) throw e;
        console.warn('[mail] colonne User.mailPreference absente (scripts/add-user-mail-preference.ts) : réglages des mails ignorés.');
        res = await query('NULL AS mailPreference');
    }

    const rowsById = new Map(res.rows.map(row => [String(row.id), row]));
    const byAddress = new Map<string, Recipient>();
    for (const userId of userIds) {
        const row = rowsById.get(userId);
        const address = String(row?.email ?? '').trim().toLowerCase();
        if (!row || !address || byAddress.has(address) || !acceptsMail(row.mailPreference, category)) continue;
        byAddress.set(address, { userId, address });
    }
    return Array.from(byAddress.values());
}

/** Mail vidé de la file à la fermeture du pool (nodemailer) : il n'a jamais été présenté à Gmail. */
function wasNeverTried(e: unknown): boolean {
    return e instanceof Error && e.message === 'Connection pool was closed';
}

interface MailPool {
    transporter: Transporter;
    batches: number;
    /** Échecs de connexion de suite, tous lots confondus ; remis à zéro par un envoi réussi. */
    connectionFailures: number;
    /** Le compte est bloqué : tous les lots en cours s'arrêtent. */
    blocked: boolean;
}

/**
 * Connexions partagées par les lots simultanés : une tâche planifiée peut en programmer des
 * dizaines, et Gmail refuse un compte qui ouvre trop de connexions. Fermées avec le dernier lot.
 */
let sharedPool: MailPool | null = null;

function acquirePool(auth: GmailAuth): MailPool {
    sharedPool ??= {
        transporter: createTransport({
            ...SMTP_OPTIONS,
            pool: true,
            auth,
            maxConnections: MAX_CONNECTIONS,
            // Une connexion coupée avant l'envoi est rouverte une fois ; un mail refusé ne repart jamais.
            maxRequeues: 1,
        }),
        batches: 0,
        connectionFailures: 0,
        blocked: false,
    };
    sharedPool.batches++;
    return sharedPool;
}

function releasePool(pool: MailPool): void {
    pool.batches--;
    if (pool.batches > 0) return;
    if (sharedPool === pool) sharedPool = null;
    if (!pool.blocked) pool.transporter.close();
}

interface AddressedMail {
    address: string;
    mail: RenderedMail;
}

/** Envoie chaque mail à son destinataire, un par message. Un refus isolé n'arrête pas les autres. */
async function sendBatch(auth: GmailAuth, mails: AddressedMail[]): Promise<void> {
    const pool = acquirePool(auth);
    const counter = openMailCounter();
    const queue = [...mails];
    let failure: MailFailure | null = null;
    const worker = async () => {
        while (!pool.blocked) {
            const next = queue.shift();
            if (!next) return;
            try {
                await pool.transporter.sendMail({
                    from: { name: SENDER_NAME, address: auth.user },
                    to: { name: '', address: next.address },
                    // Évite les réponses automatiques d'absence.
                    headers: { 'Auto-Submitted': 'auto-generated' },
                    ...next.mail,
                });
                counter.add('sent');
                pool.connectionFailures = 0;
            } catch (e: unknown) {
                if (!wasNeverTried(e)) counter.add('refused');
                // Cause déjà journalisée : les mails encore en file échouent à la fermeture du pool.
                if (pool.blocked) return;
                pool.connectionFailures = isConnectionError(e) ? pool.connectionFailures + 1 : 0;
                const cause = pool.connectionFailures >= MAX_CONSECUTIVE_CONNECTION_FAILURES
                    ? GMAIL_UNREACHABLE
                    : accountFailure(e);
                if (!cause) {
                    console.error('[mail] mail refusé :', describeError(e));
                    failure ??= { kind: 'refused' };
                    continue;
                }
                pool.blocked = true;
                failure = { kind: 'blocked', cause };
                console.error(`[mail] envoi abandonné, ${cause} :`, describeError(e));
                // Vide la file : sans cela, chaque mail en attente retenterait une connexion au compte bloqué.
                pool.transporter.close();
            }
        }
    };
    try {
        await Promise.all(Array.from({ length: Math.min(MAX_CONNECTIONS, mails.length) }, worker));
    } finally {
        releasePool(pool);
        await counter.close();
        if (failure) await alertMailFailure(failure);
    }
}
