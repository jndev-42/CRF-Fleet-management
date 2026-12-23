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
