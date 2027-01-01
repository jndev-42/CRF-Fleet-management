/**
 * Connexion à Gmail et lecture de ses réponses, communes aux notifications (`send.ts`) et au mail de
 * test (`testMail.ts`). Aucune adresse ne sort d'ici : une réponse SMTP cite celle du destinataire.
 */

export const SENDER_NAME = 'Martine';
/** Les délais par défaut (2 à 10 minutes) dépassent la durée maximale de certaines routes (30 s). */
const SMTP_TIMEOUT_MS = 10_000;

export const SMTP_OPTIONS = {
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    connectionTimeout: SMTP_TIMEOUT_MS,
    greetingTimeout: SMTP_TIMEOUT_MS,
    socketTimeout: SMTP_TIMEOUT_MS,
    dnsTimeout: SMTP_TIMEOUT_MS,
} as const;

export interface GmailAuth {
    user: string;
    pass: string;
}

/** Compte expéditeur, ou `null` si l'une des deux variables d'environnement manque. */
export function gmailAuth(): GmailAuth | null {
    const user = process.env.GMAIL_USER;
    const pass = process.env.GMAIL_APP_PASSWORD;
    return user && pass ? { user, pass } : null;
}

interface MailError {
    code?: string;
    responseCode?: number;
    response?: string;
}

/** Codes seulement, jamais le message : une réponse SMTP contient l'adresse refusée. */
export function describeError(e: unknown): string {
    const { code, responseCode, response } = (e ?? {}) as MailError;
    const enhanced = enhancedCode(response);
    const parts = [code, responseCode, enhanced].filter(Boolean);
    return parts.length > 0 ? parts.join(' ') : e instanceof Error ? e.name : 'erreur inconnue';
}

/** Code SMTP étendu (ex. `5.4.5`) d'une réponse du serveur. */
function enhancedCode(response: string | undefined): string | undefined {
    return /^\d{3}[ -](\d\.\d{1,3}\.\d{1,3})\b/.exec(response ?? '')?.[1];
}

const CONNECTION_ERRORS = new Set(['ECONNECTION', 'ETIMEDOUT', 'ESOCKET', 'EDNS', 'ETLS']);

export const GMAIL_UNREACHABLE = 'Gmail injoignable';

/** Cause qui touche tout le compte, et non un destinataire : inutile de tenter les mails suivants. */
export function accountFailure(e: unknown): string | null {
    const { code, responseCode, response } = (e ?? {}) as MailError;
    if (code === 'EAUTH' || code === 'ENOAUTH') return 'authentification refusée';
    if (enhancedCode(response) === '5.4.5') return 'quota atteint';
    if (responseCode === 421 || responseCode === 454) return 'compte temporairement bloqué';
    return null;
}

export function isConnectionError(e: unknown): boolean {
    const { code } = (e ?? {}) as MailError;
    return code !== undefined && CONNECTION_ERRORS.has(code);
}
