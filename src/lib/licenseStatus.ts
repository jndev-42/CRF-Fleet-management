/**
 * Décision « les papiers de ce conducteur sont-ils bloquants ? » : la règle unique, partagée par
 * le bandeau (`GET /api/me/license-check`), la garde d'emprunt (`@/lib/licenseGuard`) et le
 * contrôle quotidien (`@/lib/alerts/papersCheck`), qui annoncent donc la même date.
 *
 * Fonction **pure** : elle n'écrit rien. Le délai de grâce n'est démarré que par le contrôle
 * quotidien (expiration) et par les transitions de rôle (nouveau chauffeur). Tant qu'il ne l'est
 * pas, des papiers expirés ne sont pas valides mais ne bloquent pas, et aucune date n'est annoncée.
 *
 * Elle ne vaut que pour un chauffeur (CHVL / CHVPSP) : la règle de rôle est portée par
 * `@/lib/licenseGuard` et `@/lib/licenseLifecycle`.
 */
import { addDays, normalizeDay } from '@/lib/alerts/detect';

/** Délai de grâce entre l'invalidation et le blocage effectif. */
export const INVALIDATION_GRACE_DAYS = 14;

/** Durée de validité d'une validation (2 fois par an, ~6 mois). */
export const VALIDATION_VALIDITY_DAYS = 182;

export interface LicenseRow {
    papiers_valides: number | null | undefined;
    last_validation: string | null | undefined;
    start_date_invalidation_process: string | null | undefined;
}

export interface LicenseStatus {
    validated: boolean;
    /** Jours avant le blocage ; `null` si les papiers sont valides ou si le délai n'a pas démarré. */
    daysLeft: number | null;
    /** Premier jour (`YYYY-MM-DD`) où l'emprunt est refusé ; `null` dans les mêmes cas. */
    blockDate: string | null;
    blocked: boolean;
    /** Date de départ que le contrôle quotidien doit enregistrer, `null` si rien à écrire. */
    startDateToPersist: string | null;
    /** `true` si les papiers sont encore marqués valides alors que leur validation a expiré. */
    justInvalidated: boolean;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Écart en jours entre deux dates `YYYY-MM-DD`, lues en UTC : un changement d'heure n'y change rien. */
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);

/**
 * @param row    ligne `User` (papiers_valides, last_validation, start_date_invalidation_process)
 * @param today  jour de Paris au format `YYYY-MM-DD`
 */
export function getLicenseStatus(row: LicenseRow, today: string): LicenseStatus {
    const markedValid = Number(row.papiers_valides ?? 1) === 1;
    // Une date illisible vaut une date absente : elle ne rend pas des papiers valides à vie.
    const lastValidation = normalizeDay(row.last_validation);
    const start = normalizeDay(row.start_date_invalidation_process);
    const expired = lastValidation === null || addDays(lastValidation, VALIDATION_VALIDITY_DAYS) < today;

    if (markedValid && !expired) {
        return { validated: true, daysLeft: null, blockDate: null, blocked: false, startDateToPersist: null, justInvalidated: false };
    }

    if (markedValid || start === null) {
        return {
            validated: false,
            daysLeft: null,
            blockDate: null,
            blocked: false,
            startDateToPersist: expired ? today : null,
            justInvalidated: markedValid,
        };
    }

    const blockDate = addDays(start, INVALIDATION_GRACE_DAYS);
    const daysLeft = Math.max(0, daysBetween(today, blockDate));
    return { validated: false, daysLeft, blockDate, blocked: daysLeft === 0, startDateToPersist: null, justInvalidated: false };
}
