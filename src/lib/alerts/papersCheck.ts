/**
 * Contrôle quotidien des papiers des chauffeurs (serveur uniquement), appelé par
 * `/api/cron/daily-alerts`, et notification de leur validation.
 *
 * Seul endroit qui constate une expiration et démarre les 14 jours. Démarrer et prévenir sont deux
 * étapes : un envoi raté laisse le délai intact et se rejoue au contrôle suivant. L'état se lit en
 * base et non au jour près : un contrôle sauté, relancé ou doublé n'envoie rien de plus et ne
 * déplace aucune date.
 */
import { db } from '@/lib/db';
import { HOME_INACTIVE_SQL, NOT_GLOBALLY_INACTIVE_SQL } from '@/lib/blockedAccounts';
import { HOLDS_DRIVER_ROLE_SQL } from '@/lib/licenseLifecycle';
import { getLicenseStatus, INVALIDATION_GRACE_DAYS, type LicenseRow } from '@/lib/licenseStatus';
import { resolveNotice, type MailNotice } from '@/lib/mail/notices';
import { getErrorMessage } from '@/lib/utils/error';
import { addDays, normalizeDay } from './detect';
import {
    PAPERS_KEY_PREFIX,
    papersCycleKey,
    papersCycleKeys,
    papersNotice,
    papersNoticeKey,
    papersStage,
    silencedStages,
    type PapersStage,
} from './papers';
import { deleteKeys } from './store';

/**
 * Rappels envoyés par passage. Gmail refuse au-delà d'environ 500 mails par jour, toutes
 * notifications confondues : le surplus attend le lendemain, les plus urgents d'abord.
 */
export const PAPERS_NOTICES_PER_RUN = 300;
const CONCURRENCY = 10;

/**
 * Chauffeurs non bloqués. `muted` : compte bloqué par son UL de rattachement, dont le délai court
 * (il reste désignable comme 2ème conducteur) mais qui ne reçoit rien.
 */
const DRIVERS_SQL = `
    SELECT u.id, u.papiers_valides, u.last_validation, u.start_date_invalidation_process,
           (SELECT uu.ulId FROM "UserUL" uu WHERE uu.userId = u.id ORDER BY uu.is_home DESC, uu.ulId ASC LIMIT 1) AS homeUlId,
           ${HOME_INACTIVE_SQL} AS muted
    FROM "User" u
    WHERE ${HOLDS_DRIVER_ROLE_SQL} AND ${NOT_GLOBALLY_INACTIVE_SQL}`;

interface DriverRow extends LicenseRow {
    id: string;
    homeUlId: string | null;
    muted: number;
}

export interface PapersReminder {
    userId: string;
    /** UL de rattachement : la cloche de l'appli n'affiche que les notifications de l'UL active. */
    ulId: string | undefined;
    start: string;
    stage: PapersStage;
    blockDate: string;
    daysLeft: number;
}

export interface PapersCheck {
    /** Rappels vrais aujourd'hui et pas encore envoyés, les plus urgents d'abord. */
    due: PapersReminder[];
    /** Clés des cycles en cours, à garder tant qu'ils durent. */
    activeKeys: string[];
    started: number;
    failures: number;
}

/** Traite chaque élément, quelques-uns à la fois. Renvoie le nombre d'échecs, qui n'arrêtent pas les autres. */
async function forEachIsolated<T>(items: T[], label: string, task: (item: T) => Promise<void>): Promise<number> {
    const queue = [...items];
    let failures = 0;
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, async () => {
        for (let item = queue.shift(); item !== undefined; item = queue.shift()) {
            try {
                await task(item);
            } catch (e: unknown) {
                failures++;
                console.error(`[daily-alerts] papiers, ${label} :`, getErrorMessage(e));
            }
        }
    }));
    return failures;
}

/**
 * Démarre le délai et marque le cycle, ensemble ou pas du tout. `false` si l'état a changé depuis
 * la lecture (validation, autre contrôle en cours) : rien n'est alors écrit.
 */
async function startDelay(driver: DriverRow, start: string): Promise<boolean> {
    const unchanged = `id = ? AND papiers_valides IS ? AND last_validation IS ? AND start_date_invalidation_process IS ?`;
    const state = [
        driver.id,
        driver.papiers_valides ?? null,
        driver.last_validation ?? null,
        driver.start_date_invalidation_process ?? null,
    ];
    const [, update] = await db.batch([
        {
            sql: `INSERT OR IGNORE INTO "ScheduledAlert" ("key") SELECT ? FROM "User" WHERE ${unchanged}`,
            args: [papersCycleKey(driver.id, start), ...state],
        },
        {
            sql: `UPDATE "User" SET papiers_valides = 0, start_date_invalidation_process = ? WHERE ${unchanged}`,
            args: [start, ...state],
        },
    ], 'write');
    return update.rowsAffected > 0;
}

/** Constate les expirations, démarre les délais et liste les rappels à envoyer. N'envoie rien. */
export async function checkPapers(today: string): Promise<PapersCheck> {
    // Une seule lecture cohérente : un délai démarré par un contrôle simultané est vu avec sa marque.
    const [driversRes, keysRes] = await db.batch([
        DRIVERS_SQL,
        { sql: `SELECT "key" FROM "ScheduledAlert" WHERE "key" LIKE ?`, args: [`${PAPERS_KEY_PREFIX}%`] },
    ], 'read');
    const drivers = driversRes.rows as unknown as DriverRow[];
    const sentKeys = new Set(keysRes.rows.map(row => row.key as string));
    const check: PapersCheck = { due: [], activeKeys: [], started: 0, failures: 0 };

    // Les cycles en cours d'abord : leurs clés restent protégées même si le traitement du compte échoue.
    for (const driver of drivers) {
        const start = normalizeDay(driver.start_date_invalidation_process);
        if (start) check.activeKeys.push(...papersCycleKeys(driver.id, start));
    }

    check.failures = await forEachIsolated(drivers, 'chauffeur ignoré', async driver => {
        const status = getLicenseStatus(driver, today);
        let { blockDate, daysLeft } = status;
        let start = normalizeDay(driver.start_date_invalidation_process);

        if (status.startDateToPersist) {
            start = status.startDateToPersist;
            if (!(await startDelay(driver, start))) return;
            check.started++;
            check.activeKeys.push(...papersCycleKeys(driver.id, start));
            blockDate = addDays(start, INVALIDATION_GRACE_DAYS);
            daysLeft = INVALIDATION_GRACE_DAYS;
        }
        if (!start || blockDate === null || daysLeft === null) return;

        if (!status.startDateToPersist && !sentKeys.has(papersCycleKey(driver.id, start))) {
            const userId = driver.id;
            const cycleStart = start;
            const silenced = silencedStages(blockDate, daysLeft, today).map(stage => papersNoticeKey(stage, userId, cycleStart));
            await db.batch([papersCycleKey(userId, cycleStart), ...silenced].map(key => ({
                sql: `INSERT OR IGNORE INTO "ScheduledAlert" ("key") VALUES (?)`,
                args: [key],
            })), 'write');
            silenced.forEach(key => sentKeys.add(key));
        }

        const stage = papersStage(daysLeft);
        if (Number(driver.muted) === 1 || sentKeys.has(papersNoticeKey(stage, driver.id, start))) return;
        check.due.push({ userId: driver.id, ulId: driver.homeUlId ?? undefined, start, stage, blockDate, daysLeft });
    });

    check.due.sort((a, b) => a.daysLeft - b.daysLeft);
    return check;
}

/** Réserve le rappel, seulement si le cycle est encore en cours : une validation arrivée entre-temps l'annule. */
async function claimReminder({ userId, start, stage }: PapersReminder): Promise<string | null> {
    const key = papersNoticeKey(stage, userId, start);
    const res = await db.execute({
        sql: `INSERT OR IGNORE INTO "ScheduledAlert" ("key")
              SELECT ? FROM "User"
              WHERE id = ? AND papiers_valides = 0 AND substr(start_date_invalidation_process, 1, 10) = ?`,
        args: [key, userId, start],
    });
    return res.rowsAffected > 0 ? key : null;
}

/** Appli, push et mail au chauffeur : un même texte, neutre. `false` si l'envoi a échoué. */
async function notifyDriver(userId: string, ulId: string | undefined, mail: MailNotice, excludeUserId?: string): Promise<boolean> {
    const { subject, sentence } = resolveNotice(mail);
    const { notifyUsers } = await import('@/lib/push');
    return notifyUsers({ userIds: [userId], title: subject, message: sentence, mail, url: '/', ulId, excludeUserId });
}

/** Envoie les rappels, au plus `PAPERS_NOTICES_PER_RUN`. Un échec libère le rappel pour le contrôle suivant. */
export async function sendPapersReminders(due: PapersReminder[]): Promise<{ sent: number; postponed: number; failures: number }> {
    const batch = due.slice(0, PAPERS_NOTICES_PER_RUN);
    let sent = 0;
    const failures = await forEachIsolated(batch, 'rappel non envoyé', async reminder => {
        const key = await claimReminder(reminder);
        if (!key) return;
        let delivered = false;
        try {
            delivered = await notifyDriver(reminder.userId, reminder.ulId, papersNotice(reminder.stage, reminder.blockDate, reminder.daysLeft));
        } finally {
            if (!delivered) await deleteKeys([key]);
        }
        if (!delivered) throw new Error('envoi en échec, nouvel essai au prochain contrôle');
        sent++;
    });
    return { sent, postponed: due.length - batch.length, failures };
}

/** Prévient un chauffeur d'une action faite par quelqu'un d'autre. Rien pour un compte non chauffeur ou bloqué. Ne lève jamais : l'action est déjà enregistrée. */
async function notifyPapersAction(userId: string, mail: MailNotice, actorId: string | undefined): Promise<void> {
    try {
        const res = await db.execute({ sql: `${DRIVERS_SQL} AND u.id = ?`, args: [userId] });
        const driver = res.rows[0] as unknown as DriverRow | undefined;
        if (!driver || Number(driver.muted) === 1) return;
        await notifyDriver(userId, driver.homeUlId ?? undefined, mail, actorId);
    } catch (e: unknown) {
        console.error(`Papers notification failed (${mail.kind}):`, getErrorMessage(e));
    }
}

/** N32 : les papiers viennent d'être validés. */
export const notifyPapersValidated = (userId: string, actorId: string | undefined): Promise<void> =>
    notifyPapersAction(userId, { kind: 'papers-validated' }, actorId);

/**
 * N42 : la vérification vient d'être annulée. Tient lieu de N29 pour ce cycle, que le contrôle
 * quotidien n'a pas démarré et dont il tait donc le premier rappel (`silencedStages`).
 */
export const notifyPapersRevoked = (userId: string, blockDate: string, actorId: string | undefined): Promise<void> =>
    notifyPapersAction(userId, { kind: 'papers-revoked', blockDate }, actorId);
