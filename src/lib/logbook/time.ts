/** Heures du carnet de bord : tout est ramené à un même repère (ms UTC) avant comparaison. */
import { parisDay } from '@/lib/maintenanceUtils';

const HAS_ZONE = /(?:Z|[+-]\d{2}:?\d{2})$/i;

/** Instant UTC enregistré : ISO avec zone, ou `AAAA-MM-JJ HH:MM:SS` de SQLite (UTC sans zone). `null` si illisible. */
export function parseUtc(value: string | null | undefined): number | null {
    if (!value) return null;
    const iso = value.trim().replace(' ', 'T');
    const ms = Date.parse(!iso.includes('T') || HAS_ZONE.test(iso) ? iso : `${iso}Z`);
    return Number.isNaN(ms) ? null : ms;
}

/** Jour de Paris (`AAAA-MM-JJ`) d'un instant. */
export function dayOf(ms: number): string {
    return parisDay(new Date(ms));
}

const PARIS_CLOCK = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Paris', hourCycle: 'h23',
    year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
});

/** Décalage de Paris (ms) à un instant donné. */
function parisOffset(ms: number): number {
    const parts = Object.fromEntries(PARIS_CLOCK.formatToParts(new Date(ms)).map(p => [p.type, Number(p.value)]));
    return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second) - Math.floor(ms / 1000) * 1000;
}

/**
 * Heure de Paris saisie sans fuseau (`AAAA-MM-JJTHH:MM`), heure d'été comprise. Une heure qui existe
 * deux fois (fin de l'heure d'été) est la première. Une valeur qui porte un fuseau est lue telle quelle.
 */
export function parseParisLocal(value: string | null | undefined): number | null {
    if (!value) return null;
    if (HAS_ZONE.test(value.trim()) && value.includes(':')) return parseUtc(value);
    const wall = parseUtc(value);
    if (wall === null) return null;
    // Décalage de la veille d'abord : il donne la première des deux heures ambiguës.
    const early = wall - parisOffset(wall - 86_400_000);
    if (early + parisOffset(early) === wall) return early;
    return wall - parisOffset(early);
}

/** Bornes ajoutées par l'application à un jour saisi : elles ne désignent pas un instant. */
const DAY_ONLY = /^\d{4}-\d{2}-\d{2}(?:T(?:00:00:00(?:\.000)?|23:59:59(?:\.999)?)Z)?$/;

/**
 * Jour calendaire d'un entretien ou d'une immobilisation. Un jour saisi n'est jamais décalé, même
 * complété par `T00:00:00.000Z` ou `T23:59:59.999Z` ; un véritable instant (remise en service) donne
 * son jour à Paris.
 */
export function calendarDay(value: string | null | undefined): string | null {
    if (!value) return null;
    if (DAY_ONLY.test(value)) return value.slice(0, 10);
    const ms = parseUtc(value);
    return ms === null ? null : dayOf(ms);
}
