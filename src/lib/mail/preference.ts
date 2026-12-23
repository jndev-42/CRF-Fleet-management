/**
 * Réglage des mails d'un compte (`User.mailPreference`) — module pur.
 *
 * JSON à plat : `{ "enabled": false, "expenses": false, … }`. Seul `false` coupe : une valeur NULL,
 * illisible ou absente laisse les mails activés. `enabled` est l'interrupteur général ; il
 * n'efface pas les choix par catégorie.
 */
import { MAIL_CATEGORIES, type MailCategory } from './categories';

export const MAIL_PREFERENCE_KEYS = ['enabled', ...MAIL_CATEGORIES] as const;
export type MailPreferenceKey = (typeof MAIL_PREFERENCE_KEYS)[number];
export type MailPreference = Record<MailPreferenceKey, boolean>;

/** Réponse de `/api/me/mail-preferences` : l'interrupteur général et les catégories visibles. */
export interface MailSettingsView {
    enabled: boolean;
    categories: { id: MailCategory; label: string; enabled: boolean }[];
}

function parseObject(raw: unknown): Record<string, unknown> {
    if (typeof raw !== 'string') return {};
    try {
        const parsed: unknown = JSON.parse(raw);
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {};
    } catch {
        return {};
    }
}

/** Réglage lu en base, toujours complet en sortie. */
export function parseMailPreference(raw: unknown): MailPreference {
    const stored = parseObject(raw);
    return Object.fromEntries(MAIL_PREFERENCE_KEYS.map(key => [key, stored[key] !== false])) as MailPreference;
}

/** Le compte accepte-t-il les mails de cette catégorie ? */
export function acceptsMail(raw: unknown, category: MailCategory): boolean {
    const preference = parseMailPreference(raw);
    return preference.enabled && preference[category];
}
