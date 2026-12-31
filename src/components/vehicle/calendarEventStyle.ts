import { CalendarDays, CircleCheck, Hourglass, Route, Wrench, type LucideIcon } from 'lucide-react';
import type { StatusTone } from '@/components/ui/StatusBadge';
import type { CalendarEvent } from '@/lib/calendarEvents';

/** Présentation d'un événement du planning : un ton de statut, une icône et un mot (jamais la couleur seule). */
export type CalendarEventKind =
  | 'reservation'
  | 'reservationPending'
  | 'tripCompleted'
  | 'tripOngoing'
  | 'maintenance'
  | 'maintenanceOpen';

export function eventKind(event: CalendarEvent): CalendarEventKind {
  if (event.type === 'RESERVATION') return event.data.status === 'PENDING' ? 'reservationPending' : 'reservation';
  if (event.type === 'TRIP') return event.isOngoing ? 'tripOngoing' : 'tripCompleted';
  return event.isEndDateUnknown ? 'maintenanceOpen' : 'maintenance';
}

/** Fin pas encore connue : bord droit en pointillés. */
export function isOpenEnded(kind: CalendarEventKind): boolean {
  return kind === 'tripOngoing' || kind === 'maintenanceOpen';
}

export const EVENT_TONES: Record<CalendarEventKind, StatusTone> = {
  reservation: 'info',
  reservationPending: 'attente',
  tripCompleted: 'succes',
  tripOngoing: 'attente',
  maintenance: 'danger',
  maintenanceOpen: 'danger',
};

export const EVENT_ICONS: Record<CalendarEventKind, LucideIcon> = {
  reservation: CalendarDays,
  reservationPending: Hourglass,
  tripCompleted: CircleCheck,
  tripOngoing: Route,
  maintenance: Wrench,
  maintenanceOpen: Wrench,
};

export const CALENDAR_LEGEND: { kind: CalendarEventKind; label: string }[] = [
  { kind: 'reservation', label: 'Réservation' },
  { kind: 'reservationPending', label: 'Réservation en attente' },
  { kind: 'tripCompleted', label: 'Emprunt effectué' },
  { kind: 'tripOngoing', label: 'Emprunt en cours' },
  { kind: 'maintenance', label: 'Maintenance' },
  { kind: 'maintenanceOpen', label: 'Maintenance fin inconnue' },
];
