/**
 * Moteur pur de la matrice calendrier véhicules × timeline (Jour, Semaine, Mois).
 *
 * Tous les calculs sont effectués en heure LOCALE du navigateur (Europe/Paris) et restent
 * exacts aux changements d'heure (journées de 23 h ou 25 h) ainsi qu'à la frontière 00:00.
 */
import {
  type CalendarEvent,
  type CalendarVehicle,
  type CalendarViewMode,
  monthName,
  weekDays,
} from '@/lib/calendarEvents';

export interface TimelineColumn {
  key: string;
  label: string;
  dayNumber?: number;
  date: Date;
  isToday: boolean;
  isWeekend: boolean;
  clickable: boolean;
  ariaLabel?: string;
}

export interface TimelineWindow {
  view: CalendarViewMode;
  windowStart: Date;
  windowEnd: Date;
  totalDays: number;
  days: Date[];
  /** Timestamps (ms) de minuit local pour chaque jour [0..totalDays], incluant windowEnd. */
  dayStartsMs: number[];
  columns: TimelineColumn[];
}

export type MatrixBarStyle =
  | 'reservation'
  | 'tripCompleted'
  | 'tripOngoing'
  | 'maintenanceCompleted'
  | 'maintenanceOngoing';

export interface TimelineBar {
  id: string;
  vehicleId: string;
  event: CalendarEvent;
  style: MatrixBarStyle;
  effectiveStart: Date;
  effectiveEnd: Date;
  clampedStartMs: number;
  clampedEndMs: number;
  startRatio: number;
  endRatio: number;
  continuesLeft: boolean;
  continuesRight: boolean;
  lane: number;
  primaryLabel: string;
  secondaryLabel: string;
  title: string;
  ariaLabel: string;
}

export type UnassignedTimelineBar = Omit<TimelineBar, 'lane'>;

export interface MatrixVehicleRow {
  vehicle: CalendarVehicle;
  bars: TimelineBar[];
  laneCount: number;
}

export interface MatrixVehicleGroup {
  key: string;
  ulName: string | null;
  rows: MatrixVehicleRow[];
}

const SHORT_WEEKDAYS = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
const FR_COLLATOR = new Intl.Collator('fr', { sensitivity: 'base' });
const OTHER_UL_LABEL = 'Autre';
export const OTHER_UL_FILTER_VALUE = '__OTHER__';

export interface VehicleUlOption {
  value: string;
  label: string;
}
const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

/** Minuit local (00:00:00.000) du jour contenant `date`. */
function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
}

/** Minuit local du lendemain (équivalent à 24:00 du jour de `date`). */
function nextLocalDayStart(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1, 0, 0, 0, 0);
}

function isSameLocalDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function isWeekendDay(date: Date): boolean {
  const day = date.getDay();
  return day === 0 || day === 6;
}

function formatDayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function formatTime(date: Date): string {
  return date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

function formatShortDate(date: Date): string {
  return date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
}

function formatShortDateTime(date: Date): string {
  return `${formatShortDate(date)} ${formatTime(date)}`;
}

function endsOnSameVisualDay(start: Date, end: Date): boolean {
  if (end.getTime() <= start.getTime()) return isSameLocalDay(start, end);
  const lastInstant = new Date(end.getTime() - 1);
  return isSameLocalDay(start, lastInstant);
}

function formatVisualEndTime(start: Date, end: Date): string {
  if (!isSameLocalDay(start, end)) return '24:00';
  return formatTime(end);
}

function formatCompactTimeRange(start: Date, end: Date): string {
  if (endsOnSameVisualDay(start, end)) {
    return `${formatTime(start)}–${formatVisualEndTime(start, end)}`;
  }
  return `${formatShortDateTime(start)}–${formatShortDateTime(end)}`;
}

function formatFullTimeRange(start: Date, end: Date): string {
  if (endsOnSameVisualDay(start, end)) {
    return `${formatShortDate(start)} ${formatTime(start)}–${formatVisualEndTime(start, end)}`;
  }
  return `${formatShortDateTime(start)} → ${formatShortDateTime(end)}`;
}

/** Construit la fenêtre temporelle et les colonnes d'en-tête pour Jour, Semaine ou Mois. */
export function buildTimelineWindow(
  view: CalendarViewMode,
  date: Date,
  now: Date = new Date(),
): TimelineWindow {
  let days: Date[];

  if (view === 'day') {
    days = [startOfLocalDay(date)];
  } else if (view === 'week') {
    days = weekDays(date).map(startOfLocalDay);
  } else {
    const year = date.getFullYear();
    const month = date.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    days = Array.from({ length: daysInMonth }, (_, i) => new Date(year, month, i + 1, 0, 0, 0, 0));
  }

  const totalDays = days.length;
  const windowStart = days[0];
  const windowEnd = nextLocalDayStart(days[totalDays - 1]);
  const dayStartsMs = [...days.map(d => d.getTime()), windowEnd.getTime()];

  let columns: TimelineColumn[];
  if (view === 'day') {
    const day = days[0];
    const isToday = isSameLocalDay(day, now);
    const weekend = isWeekendDay(day);
    columns = Array.from({ length: 24 }, (_, hour) => ({
      key: `${formatDayKey(day)}-h${hour}`,
      label: `${String(hour).padStart(2, '0')}h`,
      date: new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, 0, 0, 0),
      isToday,
      isWeekend: weekend,
      clickable: false,
    }));
  } else {
    columns = days.map(day => ({
      key: formatDayKey(day),
      label: SHORT_WEEKDAYS[day.getDay()],
      dayNumber: day.getDate(),
      date: day,
      isToday: isSameLocalDay(day, now),
      isWeekend: isWeekendDay(day),
      clickable: true,
      ariaLabel: `Voir la journée du ${day.getDate()} ${monthName(day.getMonth()).toLowerCase()}`,
    }));
  }

  return {
    view,
    windowStart,
    windowEnd,
    totalDays,
    days,
    dayStartsMs,
    columns,
  };
}

/**
 * Projette un instant sur [0, 1] dans `window` en heure murale locale au sein de chaque jour :
 * `00:00` → `0`, `12:00` → `0.5`, `24:00` → `1` même les jours de changement d'heure (23 h / 25 h).
 * Sur un jour de passage à l'heure d'hiver (> 24 h), l'heure répétée est découpée en deux
 * demi-tranches `[h, h + 0.5)/24` puis `[h + 0.5, h + 1)/24` pour préserver la stricte monotonie.
 */
export function projectToWindow(date: Date, window: TimelineWindow): number {
  const { dayStartsMs, totalDays } = window;
  const ms = date.getTime();
  if (ms <= dayStartsMs[0]) return 0;
  if (ms >= dayStartsMs[totalDays]) return 1;

  for (let i = 0; i < totalDays; i++) {
    const startMs = dayStartsMs[i];
    const endMs = dayStartsMs[i + 1];
    if (ms >= startMs && ms < endMs) {
      const actualDayDurationMs = endMs - startMs;
      const wallMs =
        date.getHours() * HOUR_MS +
        date.getMinutes() * 60_000 +
        date.getSeconds() * 1000 +
        date.getMilliseconds();

      let adjustedWallMs = wallMs;
      if (actualDayDurationMs > DAY_MS) {
        const extraMs = actualDayDurationMs - DAY_MS;
        const startOffset = new Date(startMs).getTimezoneOffset();
        const endOffset = new Date(endMs).getTimezoneOffset();
        const currentOffset = date.getTimezoneOffset();
        const hourStartMs = date.getHours() * HOUR_MS;
        const withinHourMs = wallMs - hourStartMs;

        const isFirstRepeated =
          currentOffset === startOffset &&
          ms + extraMs < endMs &&
          new Date(ms + extraMs).getTimezoneOffset() === endOffset;
        const isSecondRepeated =
          currentOffset === endOffset &&
          ms - extraMs >= startMs &&
          new Date(ms - extraMs).getTimezoneOffset() === startOffset;

        if (isFirstRepeated) {
          adjustedWallMs = hourStartMs + withinHourMs * 0.5;
        } else if (isSecondRepeated) {
          adjustedWallMs = hourStartMs + HOUR_MS * 0.5 + withinHourMs * 0.5;
        }
      }

      return (i + adjustedWallMs / DAY_MS) / totalDays;
    }
  }

  return 1;
}

/** Position [0, 1) du repère « maintenant » dans la fenêtre, ou `null` s'il est hors période. */
export function getNowRatio(window: TimelineWindow, now: Date = new Date()): number | null {
  const ms = now.getTime();
  if (ms < window.windowStart.getTime() || ms >= window.windowEnd.getTime()) {
    return null;
  }
  return projectToWindow(now, window);
}

/** Libellés d'affichage, infobulle `title` et `aria-label` complet d'un événement. */
export function formatBarLabels(event: CalendarEvent): {
  primaryLabel: string;
  secondaryLabel: string;
  title: string;
  ariaLabel: string;
} {
  if (event.type === 'RESERVATION') {
    const res = event.data;
    const driver = res.userName || res.userEmail.split('@')[0];
    const secondaryLabel = formatCompactTimeRange(event.startTime, event.endTime);
    const fullRange = formatFullTimeRange(event.startTime, event.endTime);
    const reasonSuffix = res.reason ? ` — ${res.reason}` : '';
    const ariaReason = res.reason ? `, ${res.reason}` : '';
    return {
      primaryLabel: driver,
      secondaryLabel,
      title: `${res.vehicleName} · Réservation — ${driver} (${fullRange})${reasonSuffix}`,
      ariaLabel: `${res.vehicleName}, Réservation, ${driver}, ${fullRange}${ariaReason}`,
    };
  }

  if (event.type === 'TRIP') {
    const trip = event.data;
    const drivers = trip.secondDriverName
      ? `${trip.driverName} & ${trip.secondDriverName}`
      : trip.driverName;

    if (event.isOngoing) {
      const fullRange = `depuis le ${formatShortDateTime(event.startTime)} (en cours)`;
      return {
        primaryLabel: '⏳ En cours',
        secondaryLabel: drivers,
        title: `${trip.vehicleName} · Emprunt en cours — ${drivers} (${fullRange})`,
        ariaLabel: `${trip.vehicleName}, Emprunt en cours, ${drivers}, ${fullRange}`,
      };
    }

    const end = event.endTime ?? event.startTime;
    const secondaryLabel = formatCompactTimeRange(event.startTime, end);
    const fullRange = formatFullTimeRange(event.startTime, end);
    return {
      primaryLabel: drivers,
      secondaryLabel,
      title: `${trip.vehicleName} · Emprunt — ${drivers} (${fullRange})`,
      ariaLabel: `${trip.vehicleName}, Emprunt terminé, ${drivers}, ${fullRange}`,
    };
  }

  const maint = event.data;
  const startDay = startOfLocalDay(event.startTime);
  if (event.isEndDateUnknown) {
    const fullRange = `depuis le ${formatShortDate(startDay)} (date de fin inconnue)`;
    return {
      primaryLabel: `🔧 ${maint.reason}`,
      secondaryLabel: '',
      title: `${maint.vehicleName} · Maintenance (fin inconnue) — ${maint.reason} (${fullRange})`,
      ariaLabel: `${maint.vehicleName}, Maintenance fin inconnue, ${maint.reason}, ${fullRange}`,
    };
  }

  const endDay = startOfLocalDay(event.endTime!);
  const fullRange = isSameLocalDay(startDay, endDay)
    ? `le ${formatShortDate(startDay)}`
    : `du ${formatShortDate(startDay)} au ${formatShortDate(endDay)}`;
  return {
    primaryLabel: `🔧 ${maint.reason}`,
    secondaryLabel: '',
    title: `${maint.vehicleName} · Maintenance — ${maint.reason} (${fullRange})`,
    ariaLabel: `${maint.vehicleName}, Maintenance, ${maint.reason}, ${fullRange}`,
  };
}

/**
 * Résout un `CalendarEvent` en barre positionnée et bornée sur `window`, ou `null`
 * s'il n'intersecte pas la fenêtre affichée.
 */
export function resolveEventBar(
  event: CalendarEvent,
  window: TimelineWindow,
  now: Date = new Date(),
): UnassignedTimelineBar | null {
  const windowStartMs = window.windowStart.getTime();
  const windowEndMs = window.windowEnd.getTime();

  let style: MatrixBarStyle;
  let effectiveStart: Date;
  let effectiveEnd: Date;
  let continuesLeft: boolean;
  let continuesRight: boolean;

  if (event.type === 'RESERVATION') {
    style = 'reservation';
    effectiveStart = event.startTime;
    effectiveEnd = event.endTime;
    if (effectiveStart.getTime() >= windowEndMs || effectiveEnd.getTime() <= windowStartMs) {
      return null;
    }
    if (effectiveEnd.getTime() < effectiveStart.getTime()) {
      return null;
    }
    continuesLeft = effectiveStart.getTime() < windowStartMs;
    continuesRight = effectiveEnd.getTime() > windowEndMs;
  } else if (event.type === 'TRIP') {
    if (event.isOngoing) {
      style = 'tripOngoing';
      const nowMs = now.getTime();
      if (nowMs <= windowStartMs) return null;
      if (event.startTime.getTime() >= windowEndMs) return null;

      effectiveStart = event.startTime;
      if (effectiveStart.getTime() >= nowMs) {
        // Horloge décalée : checkOutAt >= now → ancré sur checkOutAt avec largeur min cliquable.
        effectiveEnd = effectiveStart;
        continuesLeft = false;
        continuesRight = false;
      } else {
        effectiveEnd = now;
        continuesLeft = effectiveStart.getTime() < windowStartMs;
        continuesRight = effectiveEnd.getTime() > windowEndMs;
      }
    } else {
      style = 'tripCompleted';
      effectiveStart = event.startTime;
      effectiveEnd = event.endTime ?? event.startTime;
      if (effectiveStart.getTime() >= windowEndMs || effectiveEnd.getTime() <= windowStartMs) {
        return null;
      }
      if (effectiveEnd.getTime() < effectiveStart.getTime()) {
        return null;
      }
      continuesLeft = effectiveStart.getTime() < windowStartMs;
      continuesRight = effectiveEnd.getTime() > windowEndMs;
    }
  } else {
    effectiveStart = startOfLocalDay(event.startTime);
    if (event.isEndDateUnknown) {
      style = 'maintenanceOngoing';
      if (effectiveStart.getTime() >= windowEndMs) return null;
      effectiveEnd = window.windowEnd;
      continuesLeft = effectiveStart.getTime() < windowStartMs;
      continuesRight = true;
    } else {
      style = 'maintenanceCompleted';
      effectiveEnd = nextLocalDayStart(event.endTime!);
      if (effectiveStart.getTime() >= windowEndMs || effectiveEnd.getTime() <= windowStartMs) {
        return null;
      }
      if (effectiveEnd.getTime() <= effectiveStart.getTime()) {
        return null;
      }
      continuesLeft = effectiveStart.getTime() < windowStartMs;
      continuesRight = effectiveEnd.getTime() > windowEndMs;
    }
  }

  const clampedStartMs = Math.max(effectiveStart.getTime(), windowStartMs);
  const clampedEndMs = Math.max(clampedStartMs, Math.min(effectiveEnd.getTime(), windowEndMs));

  const startRatio = projectToWindow(new Date(clampedStartMs), window);
  const endRatio = Math.max(startRatio, projectToWindow(new Date(clampedEndMs), window));

  const labels = formatBarLabels(event);

  return {
    id: `${event.type}-${event.data.id}`,
    vehicleId: event.data.vehicleId,
    event,
    style,
    effectiveStart,
    effectiveEnd,
    clampedStartMs,
    clampedEndMs,
    startRatio,
    endRatio,
    continuesLeft,
    continuesRight,
    ...labels,
  };
}

/**
 * Affecte de manière gloutonne chaque barre d'un véhicule à la première sous-piste libre
 * (`prev.clampedEndMs <= next.clampedStartMs`), triée par début croissant puis durée décroissante.
 */
export function assignLanes(bars: UnassignedTimelineBar[]): {
  bars: TimelineBar[];
  laneCount: number;
} {
  if (bars.length === 0) {
    return { bars: [], laneCount: 1 };
  }

  const sorted = [...bars].sort((a, b) => {
    if (a.clampedStartMs !== b.clampedStartMs) {
      return a.clampedStartMs - b.clampedStartMs;
    }
    const durA = a.clampedEndMs - a.clampedStartMs;
    const durB = b.clampedEndMs - b.clampedStartMs;
    if (durA !== durB) {
      return durB - durA;
    }
    if (a.effectiveStart.getTime() !== b.effectiveStart.getTime()) {
      return a.effectiveStart.getTime() - b.effectiveStart.getTime();
    }
    return a.id.localeCompare(b.id);
  });

  const laneEnds: { endMs: number; nonZero: boolean }[] = [];
  const assigned: TimelineBar[] = [];

  for (const bar of sorted) {
    const barNonZero = bar.clampedEndMs > bar.clampedStartMs;
    let laneIndex = -1;

    for (let i = 0; i < laneEnds.length; i++) {
      const slot = laneEnds[i];
      const canShare =
        slot.endMs < bar.clampedStartMs ||
        (slot.endMs === bar.clampedStartMs && slot.nonZero && barNonZero);
      if (canShare) {
        laneIndex = i;
        break;
      }
    }

    if (laneIndex === -1) {
      laneIndex = laneEnds.length;
      laneEnds.push({ endMs: bar.clampedEndMs, nonZero: barNonZero });
    } else {
      laneEnds[laneIndex] = { endMs: bar.clampedEndMs, nonZero: barNonZero };
    }

    assigned.push({ ...bar, lane: laneIndex });
  }

  return {
    bars: assigned,
    laneCount: Math.max(1, laneEnds.length),
  };
}

/**
 * Fusionne la flotte connue avec d'éventuelles lignes de secours pour les événements
 * référençant un `vehicleId` absent de `vehicles`, puis trie par nom.
 */
export function mergeVehiclesWithOrphans(
  vehicles: CalendarVehicle[],
  events: CalendarEvent[],
): CalendarVehicle[] {
  const byId = new Map<string, CalendarVehicle>();
  for (const v of vehicles) {
    if (!byId.has(v.id)) {
      byId.set(v.id, v);
    }
  }
  for (const event of events) {
    const id = event.data.vehicleId;
    if (id && !byId.has(id)) {
      byId.set(id, {
        id,
        name: event.data.vehicleName || 'Véhicule inconnu',
        plate: event.data.vehiclePlate || '',
        type: '',
        status: 'AVAILABLE',
        ulName: null,
      });
    }
  }
  return Array.from(byId.values()).sort((a, b) => FR_COLLATOR.compare(a.name, b.name));
}

/** ULs distinctes présentes dans la flotte (vue globale DT), triées alphabétiquement (« Autre » en fin si présent). */
export function getAvailableVehicleUls(vehicles: CalendarVehicle[]): VehicleUlOption[] {
  const names = new Set<string>();
  let hasUnnamed = false;
  for (const v of vehicles) {
    const trimmed = v.ulName?.trim();
    if (trimmed) {
      names.add(trimmed);
    } else {
      hasUnnamed = true;
    }
  }
  const options: VehicleUlOption[] = Array.from(names)
    .sort((a, b) => FR_COLLATOR.compare(a, b))
    .map(name => ({ value: name, label: name }));
  if (hasUnnamed) {
    options.push({ value: OTHER_UL_FILTER_VALUE, label: OTHER_UL_LABEL });
  }
  return options;
}

/** Types distincts non vides présents dans la flotte, triés par ordre alphabétique. */
export function getAvailableVehicleTypes(vehicles: CalendarVehicle[]): string[] {
  const types = new Set<string>();
  for (const v of vehicles) {
    const trimmed = v.type?.trim();
    if (trimmed) types.add(trimmed);
  }
  return Array.from(types).sort((a, b) => FR_COLLATOR.compare(a, b));
}

/**
 * Filtre la flotte côté client : d'abord par UL (vue globale DT), puis par type
 * (qui alimente aussi le sélecteur véhicule), puis par véhicule sélectionné.
 */
export function filterVehicles(
  vehicles: CalendarVehicle[],
  selectedType: string,
  selectedVehicleId: string,
  selectedUl = 'ALL',
): {
  vehiclesInUl: CalendarVehicle[];
  vehiclesForSelect: CalendarVehicle[];
  visibleVehicles: CalendarVehicle[];
} {
  const normalizedUl = selectedUl.trim();
  const vehiclesInUl =
    normalizedUl === 'ALL'
      ? vehicles
      : normalizedUl === OTHER_UL_FILTER_VALUE
      ? vehicles.filter(v => !(v.ulName?.trim()))
      : vehicles.filter(v => (v.ulName?.trim() ?? '') === normalizedUl);

  const normalizedType = selectedType.trim();
  const vehiclesForSelect =
    normalizedType === 'ALL'
      ? vehiclesInUl
      : vehiclesInUl.filter(v => (v.type?.trim() ?? '') === normalizedType);

  const visibleVehicles =
    selectedVehicleId === 'ALL'
      ? vehiclesForSelect
      : vehiclesForSelect.filter(v => v.id === selectedVehicleId);

  return { vehiclesInUl, vehiclesForSelect, visibleVehicles };
}

/**
 * Construit les groupes et lignes véhicules de la matrice pour la fenêtre affichée.
 * En vue DT, regroupe par `ulName` alphabétique (« Autre » en fin) et masque les groupes vides.
 */
export function buildMatrixGroups(params: {
  vehicles: CalendarVehicle[];
  events: CalendarEvent[];
  window: TimelineWindow;
  dtView: boolean;
  now?: Date;
}): MatrixVehicleGroup[] {
  const { vehicles, events, window, dtView, now = new Date() } = params;
  if (vehicles.length === 0) return [];

  const visibleIds = new Set(vehicles.map(v => v.id));
  const barsByVehicle = new Map<string, UnassignedTimelineBar[]>();

  for (const event of events) {
    if (!visibleIds.has(event.data.vehicleId)) continue;
    const bar = resolveEventBar(event, window, now);
    if (!bar) continue;
    const list = barsByVehicle.get(bar.vehicleId);
    if (list) {
      list.push(bar);
    } else {
      barsByVehicle.set(bar.vehicleId, [bar]);
    }
  }

  const makeRow = (vehicle: CalendarVehicle): MatrixVehicleRow => {
    const { bars, laneCount } = assignLanes(barsByVehicle.get(vehicle.id) ?? []);
    return { vehicle, bars, laneCount };
  };

  if (!dtView) {
    const sorted = [...vehicles].sort((a, b) => FR_COLLATOR.compare(a.name, b.name));
    return [
      {
        key: 'all',
        ulName: null,
        rows: sorted.map(makeRow),
      },
    ];
  }

  const namedGroups = new Map<string, CalendarVehicle[]>();
  const unnamedVehicles: CalendarVehicle[] = [];

  for (const v of vehicles) {
    const label = v.ulName?.trim();
    if (label) {
      const list = namedGroups.get(label);
      if (list) {
        list.push(v);
      } else {
        namedGroups.set(label, [v]);
      }
    } else {
      unnamedVehicles.push(v);
    }
  }

  const groups: MatrixVehicleGroup[] = Array.from(namedGroups.entries())
    .sort(([nameA], [nameB]) => FR_COLLATOR.compare(nameA, nameB))
    .map(([ulName, list]) => ({
      key: `ul:${ulName}`,
      ulName,
      rows: [...list].sort((a, b) => FR_COLLATOR.compare(a.name, b.name)).map(makeRow),
    }));

  if (unnamedVehicles.length > 0) {
    groups.push({
      key: 'ul:__other__',
      ulName: OTHER_UL_LABEL,
      rows: [...unnamedVehicles].sort((a, b) => FR_COLLATOR.compare(a.name, b.name)).map(makeRow),
    });
  }

  return groups;
}
