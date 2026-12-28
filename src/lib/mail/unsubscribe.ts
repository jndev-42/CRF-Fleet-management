/**
 * Lien de désinscription d'un mail (serveur uniquement).
 *
 * Le jeton désigne un compte (son identifiant, jamais son adresse) et une catégorie, signés en
 * HMAC-SHA256 avec `AUTH_SECRET` sous un usage qui lui est propre : un jeton d'un autre usage est
 * refusé. Format : `<payload base64url>.<signature base64url>`.
 *
 * Il n'expire pas : un mail se lit parfois des mois plus tard, et le lien ne sait que couper des
 * mails, ce qui se rétablit dans l'appli. Changer `AUTH_SECRET` invalide les anciens liens.
 */
import { createHmac, timingSafeEqual } from 'crypto';
import { MAIL_CATEGORIES, type MailCategory } from './categories';

export const UNSUBSCRIBE_PATH = '/desinscription-mails';

export interface UnsubscribeClaims {
    userId: string;
    category: MailCategory;
}

/** Lu à l'appel, jamais au chargement : `next build` importe les modules sans secrets. */
function secret(): string {
    const value = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
    if (!value) throw new Error('AUTH_SECRET absent : lien de désinscription impossible');
    return value;
}

function sign(data: string): string {
    return createHmac('sha256', secret()).update(`crf-mail-unsubscribe:${data}`).digest('base64url');
}

export function signUnsubscribeToken({ userId, category }: UnsubscribeClaims): string {
    const data = Buffer.from(JSON.stringify({ userId, category }), 'utf8').toString('base64url');
    return `${data}.${sign(data)}`;
}

/** Compte et catégorie d'un jeton authentique ; `null` sinon (jamais d'exception). */
export function verifyUnsubscribeToken(token: unknown): UnsubscribeClaims | null {
    if (typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [data, signature] = parts;
    try {
        // Comparées en texte : décodées, deux écritures base64url d'une même signature se valent.
        const expected = Buffer.from(sign(data));
        const given = Buffer.from(signature);
        if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

        const { userId, category } = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as Partial<UnsubscribeClaims>;
        if (typeof userId !== 'string' || !userId) return null;
        if (!category || !MAIL_CATEGORIES.includes(category)) return null;
        return { userId, category };
    } catch {
        return null;
    }
}

export function unsubscribeLink(origin: string, claims: UnsubscribeClaims): string {
    const url = new URL(UNSUBSCRIBE_PATH, origin);
    url.searchParams.set('token', signUnsubscribeToken(claims));
    return url.href;
}
