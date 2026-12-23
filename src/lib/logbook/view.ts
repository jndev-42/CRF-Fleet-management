/**
 * Période et filtre du carnet de bord (module pur, sans import serveur, partagé avec le navigateur).
 * Règles : `timeline-rules.md`, « Plage de dates » et « Filtres ».
 */
import { dayOf } from './time';
import type { LogbookIncident, LogbookTripRow, LogbookUpkeep } from './types';

export const PERIODS = ['30d', '3m', '12m', 'all'] as const;
export type Period = (typeof PERIODS)[number];
export const DEFAULT_PERIOD: Period = '3m';

export const FILTERS = ['all', 'incident', 'check', 'desinf', 'upkeep'] as const;
export type Filter = (typeof FILTERS)[number];

/** Jours `AAAA-MM-JJ` inclus ; `null` : pas de limite de ce côté. */
export interface DayRange {
    from: string | null;
    to: string | null;
}

/** `AAAA-MM-JJ` réel, à partir de l'an 2000 (une année en cours de frappe n'en est pas une). */
export function isDay(value: string | null | undefined): value is string {
    if (!value || !/^[2-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function monthsBefore(day: string, months: number): string {
    const date = new Date(`${day}T00:00:00Z`);
    const dayOfMonth = date.getUTCDate();
    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth() - months);
    const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
    date.setUTCDate(Math.min(dayOfMonth, last));
    return date.toISOString().slice(0, 10);
}

/** Plage d'un raccourci, à partir d'aujourd'hui (jour de Paris). */
export function periodRange(period: Period, today: string): DayRange {
    if (period === 'all') return { from: null, to: null };
    if (period === '30d') return { from: new Date(Date.parse(`${today}T00:00:00Z`) - 30 * 86_400_000).toISOString().slice(0, 10), to: null };
    return { from: monthsBefore(today, period === '3m' ? 3 : 12), to: null };
}

/** Ce qu'un filtre a besoin de savoir d'une sortie, sans l'envoyer au navigateur. */
export interface TripFlags {
    hasIncidentText: boolean;
    toCheck: boolean;
    disinfected: boolean;
}

export interface Timeline {
    trips: LogbookTripRow[];
    incidents: LogbookIncident[];
    upkeep: LogbookUpkeep[];
}

const overlaps = (start: string, end: string | null, { from, to }: DayRange): boolean =>
    (to === null || start <= to) && (from === null || end === null || end >= from);

/** Entrées retenues par la plage et le filtre. Les incidents sont déjà placés sur tout l'historique. */
export function selectEntries(all: Timeline, flags: ReadonlyMap<string, TripFlags>, range: DayRange, filter: Filter, now: number): Timeline {
    const inRange = (incident: LogbookIncident): boolean => {
        const day = dayOf(Date.parse(incident.at));
        return overlaps(day, day, range);
    };
    const linkedTo = new Set(all.incidents.flatMap(i => (i.linked && i.gap ? [i.gap.tripId] : [])));
    // Un incident daté dans la plage y fait entrer sa sortie.
    const pulled = new Set(all.incidents.flatMap(i => (i.linked && i.gap && inRange(i) ? [i.gap.tripId] : [])));

    const matches = (trip: LogbookTripRow): boolean => {
        const flag = flags.get(trip.id);
        switch (filter) {
            case 'all': return true;
            case 'incident': return linkedTo.has(trip.id) || Boolean(flag?.hasIncidentText);
            case 'check': return Boolean(flag?.toCheck);
            case 'desinf': return Boolean(flag?.disinfected);
            case 'upkeep': return false;
        }
    };
    const trips = all.trips.filter(trip => matches(trip) && (
        pulled.has(trip.id)
        || overlaps(dayOf(Date.parse(trip.checkOutAt)), dayOf(trip.checkInAt ? Date.parse(trip.checkInAt) : now), range)
    ));
    const kept = new Set(trips.map(t => t.id));

    return {
        trips,
        incidents: all.incidents.filter(i => (i.linked && i.gap
            ? kept.has(i.gap.tripId)
            : (filter === 'all' || filter === 'incident') && inRange(i))),
        upkeep: filter === 'all' || filter === 'upkeep'
            ? all.upkeep.filter(u => overlaps(u.day, u.kind === 'immobilisation' ? u.endDay : u.day, range))
            : [],
    };
}
