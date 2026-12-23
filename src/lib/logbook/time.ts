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
