/** Textes du carnet de bord, toujours en heure de Paris. */
import { NO_DESINF } from '@/lib/desinfOnReturn';
import type { LogbookImmobilisation, LogbookIncident } from '@/lib/logbook/types';

const PARIS = 'Europe/Paris';
const fmt = (options: Intl.DateTimeFormatOptions) => {
    const formatter = new Intl.DateTimeFormat('fr-FR', { timeZone: PARIS, ...options });
    return (iso: string | null): string => {
        const date = iso ? new Date(iso) : null;
        return date && !Number.isNaN(date.getTime()) ? formatter.format(date) : '—';
    };
};

/** « 12 déc. 2026 » */
export const shortDay = fmt({ day: 'numeric', month: 'short', year: 'numeric' });
/** « samedi 12 décembre 2026 » */
export const longDay = fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
/** « 07:45 » */
export const time = fmt({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const dayMonth = fmt({ day: 'numeric', month: 'short' });

/** « 07:45 → 19:20 », « 08:10 → … » en cours, avec le jour du retour s'il diffère. */
export function hours(checkOutAt: string, checkInAt: string | null): string {
    if (!checkInAt) return `${time(checkOutAt)} → …`;
    const otherDay = shortDay(checkOutAt) !== shortDay(checkInAt);
    return `${time(checkOutAt)} → ${otherDay ? `${dayMonth(checkInAt)} ` : ''}${time(checkInAt)}`;
}

/** « 11 h 35 », « 2 j 4 h », « 40 min » ; `null` pour une sortie en cours. */
export function duration(checkOutAt: string | null, checkInAt: string | null): string | null {
    if (!checkOutAt || !checkInAt) return null;
    const minutes = Math.round((Date.parse(checkInAt) - Date.parse(checkOutAt)) / 60_000);
    if (!Number.isFinite(minutes) || minutes < 0) return null;
    if (minutes < 60) return `${minutes} min`;
    const h = Math.floor(minutes / 60);
    if (h < 24) return `${h} h${minutes % 60 ? ` ${String(minutes % 60).padStart(2, '0')}` : ''}`;
    return `${Math.floor(h / 24)} j${h % 24 ? ` ${h % 24} h` : ''}`;
}

export const number = (value: number | null): string => (value === null ? '—' : value.toLocaleString('fr-FR'));

/** Libellé court du type de désinfection. */
export function desinfLabel(type: string): string {
    if (type === NO_DESINF) return 'Aucune';
    return type.charAt(0).toUpperCase() + type.slice(1);
}

export const plural = (n: number, singular: string, many = `${singular}s`): string => `${number(n)} ${n > 1 ? many : singular}`;

const INCIDENT_LABELS: Record<string, string> = { ACCIDENT: 'Accident', FLASH: 'Flash radar' };
export const incidentLabel = (type: string | null): string => INCIDENT_LABELS[type ?? ''] ?? 'Incident non défini';

/** « 37 h » : minutes sous 1 h, heures arrondies sous 48 h, jours arrondis au-delà. */
export function gapLabel(minutes: number): string {
    if (minutes < 60) return `${Math.floor(minutes)} min`;
    if (minutes < 48 * 60) return `${Math.round(minutes / 60)} h`;
    return `${Math.round(minutes / 1440)} jours`;
}

/** « 8 déc. 2026 à 11:05 », avec la mention d'une date de déclaration. */
export function incidentDate({ at, atIsDeclaration }: LogbookIncident): string {
    return `${shortDay(at)} à ${time(at)}${atIsDeclaration ? ' (date de déclaration)' : ''}`;
}

/** Lien entre l'incident et sa sortie, toujours écrit en toutes lettres. */
export function incidentMention({ linked, gap }: LogbookIncident): string {
    if (linked) return gap?.relation === 'during' ? 'pendant cette sortie' : 'lié à cette sortie';
    if (!gap) return 'Non lié · aucune sortie enregistrée';
    const day = dayMonth(gap.tripAt);
    if (gap.relation === 'during') return `Non lié · pendant la sortie du ${day}`;
    return `Non lié · ${gapLabel(gap.minutes)} ${gap.relation === 'after' ? 'après le retour' : 'avant le départ'} du ${day}`;
}

const UPKEEP_LABELS: Record<string, string> = {
    CT: 'Contrôle technique', REVISION: 'Révision', CT_REVISION: 'Contrôle technique et révision', POLLUTION: 'Contrôle pollution',
};
export const upkeepLabel = (type: string): string => UPKEEP_LABELS[type] ?? type;

/** Jour calendaire `AAAA-MM-JJ` : midi UTC tombe le même jour à Paris. */
export const calendarLabel = (day: string): string => shortDay(`${day}T12:00:00Z`);

/** « du 14 déc. 2026 au 17 déc. 2026 », « depuis le 14 déc. 2026 · en cours ». */
export function periodLabel({ day, endDay }: LogbookImmobilisation): string {
    if (!endDay) return `depuis le ${calendarLabel(day)} · en cours`;
    return endDay === day ? `le ${calendarLabel(day)}` : `du ${calendarLabel(day)} au ${calendarLabel(endDay)}`;
}
