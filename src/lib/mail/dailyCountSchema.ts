/**
 * DDL du compteur journalier de mails, partagé par la migration prod, la base de dev et les tests.
 *
 * Une ligne par jour (Europe/Paris) où au moins un mail a été tenté : deux nombres, jamais une
 * adresse, un compte ni le contenu d'une notification.
 */

export const MAIL_DAILY_COUNT_TABLE = 'MailDailyCount';

export const MAIL_DAILY_COUNT_DDL = `CREATE TABLE IF NOT EXISTS "${MAIL_DAILY_COUNT_TABLE}" (
    "day"     TEXT NOT NULL PRIMARY KEY,
    "sent"    INTEGER NOT NULL DEFAULT 0,
    "refused" INTEGER NOT NULL DEFAULT 0
)`;
