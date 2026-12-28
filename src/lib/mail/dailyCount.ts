/**
 * Compteur journalier de mails (serveur uniquement) : écrit par `send.ts`, lu par
 * `/api/audit-logs/mail-counts`, purgé avec le journal d'audit.
 *
 * `sent` : accepté par Gmail. `refused` : tenté et non accepté (refus, ou Gmail injoignable). Un
 * mail abandonné sans avoir été tenté n'entre dans aucun des deux.
 */
import { db } from '@/lib/db';
import { addDays } from '@/lib/alerts/detect';
import { AUDIT_RETENTION_DAYS } from '@/lib/audit/schema';
import { parisDay } from '@/lib/maintenanceUtils';
import { getErrorMessage } from '@/lib/utils/error';
import { MAIL_DAILY_COUNT_TABLE } from './dailyCountSchema';

/** Limite approximative de Gmail pour un compte personnel. */
export const MAIL_DAILY_LIMIT = 500;

/** Un lot long écrit au plus à ce rythme : interrompu par la plateforme, il ne perd que ce délai. */
const WRITE_DELAY_MS = 2_000;

type Outcome = 'sent' | 'refused';
type DayTotals = Record<Outcome, number>;

export interface MailDayCount extends DayTotals {
    /** Jour `YYYY-MM-DD` (Europe/Paris). */
    day: string;
}

/** Ajoute des totaux aux jours concernés, en une écriture atomique. Ne lève jamais. */
async function addToDays(totals: Map<string, DayTotals>): Promise<void> {
    try {
        await db.execute({
            sql: `INSERT INTO "${MAIL_DAILY_COUNT_TABLE}" (day, sent, refused)
                  VALUES ${Array.from(totals, () => '(?, ?, ?)').join(', ')}
                  ON CONFLICT(day) DO UPDATE SET sent = sent + excluded.sent, refused = refused + excluded.refused`,
            args: Array.from(totals, ([day, { sent, refused }]) => [day, sent, refused]).flat(),
        });
    } catch (e: unknown) {
        // Pas de nouvel essai : une écriture passée malgré l'erreur serait comptée deux fois.
        console.error('[mail] compteur journalier non mis à jour :', getErrorMessage(e));
    }
}

export interface MailCounter {
    /** Compte un mail au jour présent. N'attend jamais la base. */
    add(outcome: Outcome): void;
    /** Écrit ce qui reste et attend les écritures en cours. Ne lève jamais. */
    close(): Promise<void>;
}

/** Compteur d'un lot : cumule en mémoire, écrit à la fin et toutes les deux secondes au plus. */
export function openMailCounter(): MailCounter {
    let pending = new Map<string, DayTotals>();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let writes = Promise.resolve();

    const write = () => {
        clearTimeout(timer);
        timer = undefined;
        if (pending.size === 0) return;
        const totals = pending;
        pending = new Map();
        writes = writes.then(() => addToDays(totals));
    };

    return {
        add(outcome) {
            const day = parisDay();
            const totals = pending.get(day) ?? { sent: 0, refused: 0 };
            totals[outcome]++;
            pending.set(day, totals);
            timer ??= setTimeout(write, WRITE_DELAY_MS);
        },
        close() {
            write();
            return writes;
        },
    };
}

/** Les `AUDIT_RETENTION_DAYS` derniers jours, aujourd'hui en premier ; un jour sans mail vaut 0. */
export async function readMailCounts(): Promise<MailDayCount[]> {
    const today = parisDay();
    const days = Array.from({ length: AUDIT_RETENTION_DAYS }, (_, i) => addDays(today, -i));
    const res = await db.execute({
        sql: `SELECT day, sent, refused FROM "${MAIL_DAILY_COUNT_TABLE}" WHERE day >= ?`,
        args: [days[days.length - 1]],
    });
    const byDay = new Map(res.rows.map(r => [String(r.day), r]));
    return days.map(day => ({
        day,
        sent: Number(byDay.get(day)?.sent ?? 0),
        refused: Number(byDay.get(day)?.refused ?? 0),
    }));
}

/** Supprime les jours plus anciens que la rétention du journal d'audit. Renvoie leur nombre. */
export async function purgeMailCounts(): Promise<number> {
    const res = await db.execute({
        sql: `DELETE FROM "${MAIL_DAILY_COUNT_TABLE}" WHERE day < ?`,
        args: [addDays(parisDay(), -AUDIT_RETENTION_DAYS)],
    });
    return res.rowsAffected;
}
