/** Chronologie du carnet de bord : placement, ordre et pagination (module pur, cf. `timeline-rules.md`). */
import { dayOf } from './time';
import type { IncidentGap, LogbookEntry, LogbookIncident, LogbookTripRow, LogbookUpkeep } from './types';

/** Sorties par page. */
export const LOGBOOK_PAGE_SIZE = 20;

/** Incident lu en base, avant placement. `tripId` : lien enregistré, valide ou non. */
export type RawIncident = Omit<LogbookIncident, 'linked' | 'gap'> & { tripId: string | null };

/** Entrées qui restent toujours ensemble, dans leur ordre d'affichage. */
export interface Block {
    /** Jour de Paris, puis instant : ordre décroissant. */
    day: string;
    ms: number;
    id: string;
    entries: LogbookEntry[];
    hasTrip: boolean;
}

const start = (trip: LogbookTripRow): number => Date.parse(trip.checkOutAt);

/** Écart d'un instant à une sortie ; une sortie en cours s'arrête maintenant. */
export function gapTo(trip: LogbookTripRow, at: number, now: number): IncidentGap {
    const from = start(trip);
    const to = Math.max(from, trip.checkInAt ? Date.parse(trip.checkInAt) : now);
    if (at < from) return { tripId: trip.id, relation: 'before', minutes: (from - at) / 60_000, tripAt: trip.checkOutAt };
    if (at > to) return { tripId: trip.id, relation: 'after', minutes: (at - to) / 60_000, tripAt: new Date(to).toISOString() };
    return { tripId: trip.id, relation: 'during', minutes: 0, tripAt: trip.checkOutAt };
}

/** Sortie la plus proche ; à égalité, celle qui a commencé en premier. */
export function nearestGap(trips: readonly LogbookTripRow[], at: number, now: number): IncidentGap | null {
    let best: { gap: IncidentGap; from: number } | null = null;
    for (const trip of trips) {
        const gap = gapTo(trip, at, now);
        const from = start(trip);
        if (!best || gap.minutes < best.gap.minutes || (gap.minutes === best.gap.minutes && from < best.from)) best = { gap, from };
    }
    return best?.gap ?? null;
}

/** Rattache chaque incident à sa sortie liée, sinon à la plus proche. */
export function placeIncidents(trips: readonly LogbookTripRow[], incidents: readonly RawIncident[], now: number): LogbookIncident[] {
    const byId = new Map(trips.map(t => [t.id, t]));
    return incidents.map(({ tripId, ...incident }) => {
        const at = Date.parse(incident.at);
        const own = tripId ? byId.get(tripId) : undefined;
        return { ...incident, linked: Boolean(own), gap: own ? gapTo(own, at, now) : nearestGap(trips, at, now) };
    });
}

const newestFirst = (a: LogbookIncident, b: LogbookIncident): number => b.at.localeCompare(a.at) || b.id.localeCompare(a.id);

/**
 * Entrées placées → blocs, du plus récent au plus ancien. Un entretien, sans heure, passe au-dessus
 * des autres entrées de son jour.
 */
export function buildBlocks(trips: readonly LogbookTripRow[], incidents: readonly LogbookIncident[], upkeep: readonly LogbookUpkeep[] = []): Block[] {
    const tripIds = new Set(trips.map(t => t.id));
    const byTrip = new Map<string, LogbookIncident[]>();
    const blocks: Block[] = upkeep.map(u => ({ day: u.day, ms: Infinity, id: u.id, entries: [u], hasTrip: false }));
    for (const incident of [...incidents].sort(newestFirst)) {
        const tripId = incident.gap?.tripId;
        if (tripId && tripIds.has(tripId)) {
            byTrip.set(tripId, [...(byTrip.get(tripId) ?? []), incident]);
        } else {
            const ms = Date.parse(incident.at);
            blocks.push({ day: dayOf(ms), ms, id: incident.id, entries: [incident], hasTrip: false });
        }
    }
    for (const trip of trips) {
        const around = byTrip.get(trip.id) ?? [];
        const above = around.filter(i => !i.linked && i.gap?.relation === 'after');
        blocks.push({
            day: dayOf(start(trip)),
            ms: start(trip),
            id: trip.id,
            entries: [...above, trip, ...around.filter(i => i.linked), ...around.filter(i => !i.linked && !above.includes(i))],
            hasTrip: true,
        });
    }
    return blocks.sort((a, b) => b.day.localeCompare(a.day) || (a.ms === b.ms ? 0 : b.ms - a.ms) || b.id.localeCompare(a.id));
}

/**
 * Page demandée, ramenée à la dernière page existante. Une page compte `size` sorties ; les autres
 * blocs suivent la sortie qui les précède. Sans aucune sortie, une page compte `size` blocs.
 */
export function paginateBlocks(blocks: readonly Block[], page: number, size = LOGBOOK_PAGE_SIZE): { entries: LogbookEntry[]; page: number; totalPages: number } {
    const countAll = !blocks.some(b => b.hasTrip);
    const pages: LogbookEntry[][] = [[]];
    let count = 0;
    for (const block of blocks) {
        if (countAll || block.hasTrip) {
            if (count === size) {
                pages.push([]);
                count = 0;
            }
            count++;
        }
        pages[pages.length - 1].push(...block.entries);
    }
    const current = Math.min(Math.max(1, page), pages.length);
    return { entries: pages[current - 1], page: current, totalPages: pages.length };
}
