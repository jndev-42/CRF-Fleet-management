/**
 * Tests unitaires du moteur pur de la matrice calendrier véhicules × timeline.
 *
 * Fichier testé : src/lib/calendarMatrix.ts
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { buildCalendarEvents, type CalendarVehicle } from '@/lib/calendarEvents';
import {
  assignLanes,
  buildMatrixGroups,
  buildTimelineWindow,
  filterVehicles,
  formatBarLabels,
  getAvailableVehicleTypes,
  getAvailableVehicleUls,
  getNowRatio,
  mergeVehiclesWithOrphans,
  OTHER_UL_FILTER_VALUE,
  projectToWindow,
  resolveEventBar,
} from '@/lib/calendarMatrix';

let previousTz: string | undefined;
beforeAll(() => {
  previousTz = process.env.TZ;
  process.env.TZ = 'Europe/Paris';
});
afterAll(() => {
  if (previousTz === undefined) {
    delete process.env.TZ;
  } else {
    process.env.TZ = previousTz;
  }
});

/** Date locale (mois 1-indexé). */
function at(day: number, hour = 0, minute = 0, month = 10, year = 2026): Date {
  return new Date(year, month - 1, day, hour, minute, 0, 0);
}

function makeReservation(
  id: string,
  vehicleId: string,
  start: Date,
  end: Date,
  overrides: Partial<{ userName: string; userEmail: string; reason: string | null }> = {},
) {
  return buildCalendarEvents({
    reservations: [
      {
        id,
        vehicleId,
        vehicleName: 'VSAV 01',
        vehiclePlate: 'AB-123-CD',
        userEmail: overrides.userEmail ?? 'jean@croix-rouge.fr',
        userName: overrides.userName ?? 'Jean Dupont',
        startTime: start.toISOString(),
        endTime: end.toISOString(),
        reason: overrides.reason ?? null,
        status: 'VALIDATED',
      },
    ],
    trips: [],
    maintenances: [],
  })[0];
}

function makeTrip(
  id: string,
  vehicleId: string,
  checkOut: Date,
  checkIn: Date | null,
  overrides: Partial<{ driverName: string; secondDriverName: string | null }> = {},
) {
  return buildCalendarEvents({
    reservations: [],
    trips: [
      {
        id,
        vehicleId,
        vehicleName: 'VSAV 01',
        vehiclePlate: 'AB-123-CD',
        driverName: overrides.driverName ?? 'Marie Curie',
        secondDriverName: overrides.secondDriverName ?? null,
        missionType: 'Poste de secours',
        missionName: null,
        checkOutAt: checkOut.toISOString(),
        checkInAt: checkIn ? checkIn.toISOString() : null,
        isOngoing: !checkIn,
      },
    ],
    maintenances: [],
  })[0];
}

function makeMaintenance(
  id: string,
  vehicleId: string,
  startDate: string,
  endDate: string | null,
  reason = 'Révision annuelle',
) {
  return buildCalendarEvents({
    reservations: [],
    trips: [],
    maintenances: [
      {
        id,
        vehicleId,
        vehicleName: 'VSAV 01',
        vehiclePlate: 'AB-123-CD',
        startDate,
        endDate,
        reason,
        isEndDateUnknown: !endDate,
      },
    ],
  })[0];
}

describe('buildTimelineWindow', () => {
  it('vue Jour : 00:00 → 24:00 et 24 tranches horaires non cliquables', () => {
    const win = buildTimelineWindow('day', at(30, 15, 30), at(30, 12));
    expect(win.totalDays).toBe(1);
    expect(win.windowStart).toEqual(at(30, 0, 0));
    expect(win.windowEnd).toEqual(at(31, 0, 0));
    expect(win.columns).toHaveLength(24);
    expect(win.columns[0].label).toBe('00h');
    expect(win.columns[23].label).toBe('23h');
    expect(win.columns.every(c => !c.clickable)).toBe(true);
    expect(win.columns[0].isToday).toBe(true);
  });

  it('vue Semaine : lundi 00:00 → dimanche 24:00, 7 colonnes cliquables', () => {
    // Mercredi 28 oct. 2026 → semaine du lundi 26 oct. au dimanche 1 nov.
    const win = buildTimelineWindow('week', at(28, 10), at(30, 9));
    expect(win.totalDays).toBe(7);
    expect(win.windowStart).toEqual(at(26, 0, 0, 10));
    expect(win.windowEnd).toEqual(at(2, 0, 0, 11));
    expect(win.columns).toHaveLength(7);
    expect(win.columns[0].label).toBe('Lun');
    expect(win.columns[0].dayNumber).toBe(26);
    expect(win.columns[6].label).toBe('Dim');
    expect(win.columns[6].dayNumber).toBe(1);
    expect(win.columns[5].isWeekend).toBe(true);
    expect(win.columns[6].isWeekend).toBe(true);
    expect(win.columns[4].isToday).toBe(true);
    expect(win.columns.every(c => c.clickable && c.ariaLabel?.startsWith('Voir la journée du '))).toBe(true);
  });

  it('vue Mois : tous les jours du mois avec colonnes cliquables', () => {
    const win = buildTimelineWindow('month', at(15, 0, 0, 10), at(10, 8, 0, 10));
    expect(win.totalDays).toBe(31);
    expect(win.windowStart).toEqual(at(1, 0, 0, 10));
    expect(win.windowEnd).toEqual(at(1, 0, 0, 11));
    expect(win.columns).toHaveLength(31);
    expect(win.columns[9].isToday).toBe(true);
  });
});

describe('projectToWindow & changement d’heure (DST Europe/Paris)', () => {
  it('projette exactement 00:00, 12:00 et 24:00 sur une journée normale', () => {
    const win = buildTimelineWindow('day', at(30));
    expect(projectToWindow(at(30, 0), win)).toBe(0);
    expect(projectToWindow(at(30, 12), win)).toBeCloseTo(0.5, 10);
    expect(projectToWindow(at(31, 0), win)).toBe(1);
  });

  it('reste exact le jour du passage à l’heure d’hiver (25/10/2026 — 25 h)', () => {
    const dayWin = buildTimelineWindow('day', at(25, 0, 0, 10));
    expect(dayWin.windowEnd.getTime() - dayWin.windowStart.getTime()).toBe(25 * 3600_000);
    expect(projectToWindow(at(25, 0, 0, 10), dayWin)).toBe(0);
    expect(projectToWindow(at(25, 3, 0, 10), dayWin)).toBeCloseTo(3 / 24, 10);
    expect(projectToWindow(at(25, 12, 0, 10), dayWin)).toBeCloseTo(0.5, 10);
    expect(projectToWindow(at(26, 0, 0, 10), dayWin)).toBe(1);

    // En vue Mois, le 25/10 s'aligne pile sur [24/31, 25/31] et le 26/10 ne dérive pas.
    const monthWin = buildTimelineWindow('month', at(25, 0, 0, 10));
    expect(projectToWindow(at(25, 0, 0, 10), monthWin)).toBeCloseTo(24 / 31, 10);
    expect(projectToWindow(at(25, 12, 0, 10), monthWin)).toBeCloseTo((24 + 0.5) / 31, 10);
    expect(projectToWindow(at(26, 0, 0, 10), monthWin)).toBeCloseTo(25 / 31, 10);
    expect(projectToWindow(at(26, 12, 0, 10), monthWin)).toBeCloseTo((25 + 0.5) / 31, 10);

    // Monotonie stricte pendant l'heure répétée 02:00 CEST → 02:00 CET (UTC+2 puis UTC+1)
    const first0230 = new Date('2026-10-25T00:30:00.000Z'); // 02:30 CEST → [2, 2.5)/24
    const second0230 = new Date('2026-10-25T01:30:00.000Z'); // 02:30 CET → [2.5, 3)/24
    const firstRatio = projectToWindow(first0230, dayWin);
    const secondRatio = projectToWindow(second0230, dayWin);
    expect(firstRatio).toBeCloseTo(2.25 / 24, 10);
    expect(secondRatio).toBeCloseTo(2.75 / 24, 10);
    expect(firstRatio).toBeLessThan(secondRatio);
    expect(secondRatio).toBeLessThan(projectToWindow(at(25, 3, 0, 10), dayWin));
  });

  it('reste exact le jour du passage à l’heure d’été (29/03/2026 — 23 h)', () => {
    const dayWin = buildTimelineWindow('day', at(29, 0, 0, 3));
    expect(dayWin.windowEnd.getTime() - dayWin.windowStart.getTime()).toBe(23 * 3600_000);
    expect(projectToWindow(at(29, 0, 0, 3), dayWin)).toBe(0);
    expect(projectToWindow(at(29, 3, 0, 3), dayWin)).toBeCloseTo(3 / 24, 10);
    expect(projectToWindow(at(29, 12, 0, 3), dayWin)).toBeCloseTo(0.5, 10);
    expect(projectToWindow(at(30, 0, 0, 3), dayWin)).toBe(1);

    const monthWin = buildTimelineWindow('month', at(29, 0, 0, 3));
    expect(projectToWindow(at(29, 0, 0, 3), monthWin)).toBeCloseTo(28 / 31, 10);
    expect(projectToWindow(at(29, 12, 0, 3), monthWin)).toBeCloseTo((28 + 0.5) / 31, 10);
    expect(projectToWindow(at(30, 0, 0, 3), monthWin)).toBeCloseTo(29 / 31, 10);
    expect(projectToWindow(at(30, 12, 0, 3), monthWin)).toBeCloseTo((29 + 0.5) / 31, 10);
  });

  it('getNowRatio retourne la position dans la fenêtre ou null hors période', () => {
    const win = buildTimelineWindow('day', at(30));
    expect(getNowRatio(win, at(30, 6))).toBeCloseTo(0.25, 10);
    expect(getNowRatio(win, at(29, 23, 59))).toBeNull();
    expect(getNowRatio(win, at(31, 0, 0))).toBeNull();
  });
});

describe('resolveEventBar — 5 états et cas limites', () => {
  it('multi-jour exact : 30/10 07:00 → 31/10 07:00 forme une seule barre continue', () => {
    // Semaine du lundi 26/10 au dimanche 01/11 : 30/10 = index 4, 31/10 = index 5
    const weekWin = buildTimelineWindow('week', at(30));
    const bar = resolveEventBar(makeReservation('r1', 'v-1', at(30, 7), at(31, 7)), weekWin);
    expect(bar).not.toBeNull();
    expect(bar!.style).toBe('reservation');
    expect(bar!.startRatio).toBeCloseTo((4 + 7 / 24) / 7, 10);
    expect(bar!.endRatio).toBeCloseTo((5 + 7 / 24) / 7, 10);
    expect(bar!.continuesLeft).toBe(false);
    expect(bar!.continuesRight).toBe(false);
  });

  it('fin pile à 00:00 : 30/10 07:00 → 31/10 00:00 s’arrête au bord droit du 30, formaté en 24:00, et est absent du 31', () => {
    const res = makeReservation('r-mid', 'v-1', at(30, 7), at(31, 0));

    const day30 = buildTimelineWindow('day', at(30));
    const bar30 = resolveEventBar(res, day30);
    expect(bar30).not.toBeNull();
    expect(bar30!.startRatio).toBeCloseTo(7 / 24, 10);
    expect(bar30!.endRatio).toBe(1);
    expect(bar30!.continuesRight).toBe(false);
    expect(bar30!.secondaryLabel).toBe('07:00–24:00');
    expect(bar30!.title).toContain('30/10 07:00–24:00');
    expect(bar30!.ariaLabel).toContain('30/10 07:00–24:00');

    const fullDayRes = makeReservation('r-fullday', 'v-1', at(30, 0), at(31, 0));
    const barFullDay = resolveEventBar(fullDayRes, day30);
    expect(barFullDay!.secondaryLabel).toBe('00:00–24:00');
    expect(barFullDay!.title).toContain('30/10 00:00–24:00');

    const day31 = buildTimelineWindow('day', at(31));
    expect(resolveEventBar(res, day31)).toBeNull();

    const weekWin = buildTimelineWindow('week', at(30));
    const barWeek = resolveEventBar(res, weekWin);
    expect(barWeek!.endRatio).toBeCloseTo(5 / 7, 10);
  });

  it('débordement période : borné à [0, 1] avec continuesLeft et continuesRight', () => {
    const day30 = buildTimelineWindow('day', at(30));
    const bar = resolveEventBar(makeReservation('r-span', 'v-1', at(29, 10), at(31, 14)), day30);
    expect(bar).not.toBeNull();
    expect(bar!.startRatio).toBe(0);
    expect(bar!.endRatio).toBe(1);
    expect(bar!.continuesLeft).toBe(true);
    expect(bar!.continuesRight).toBe(true);
  });

  it('emprunt terminé : style tripCompleted et second conducteur inclus dans le libellé', () => {
    const day30 = buildTimelineWindow('day', at(30));
    const trip = makeTrip('t-done', 'v-1', at(30, 8), at(30, 12), {
      driverName: 'Marie Curie',
      secondDriverName: 'Pierre Curie',
    });
    const bar = resolveEventBar(trip, day30);
    expect(bar).not.toBeNull();
    expect(bar!.style).toBe('tripCompleted');
    expect(bar!.primaryLabel).toBe('Marie Curie & Pierre Curie');
    expect(bar!.startRatio).toBeCloseTo(8 / 24, 10);
    expect(bar!.endRatio).toBeCloseTo(12 / 24, 10);
  });

  it('emprunt en cours : de checkOutAt à now, absent si now <= windowStart, ancré si checkOutAt >= now', () => {
    const trip = makeTrip('t-live', 'v-1', at(30, 8), null);

    // Fenêtre du 30/10 avec now = 30/10 14:00
    const day30 = buildTimelineWindow('day', at(30), at(30, 14));
    const bar30 = resolveEventBar(trip, day30, at(30, 14));
    expect(bar30).not.toBeNull();
    expect(bar30!.style).toBe('tripOngoing');
    expect(bar30!.startRatio).toBeCloseTo(8 / 24, 10);
    expect(bar30!.endRatio).toBeCloseTo(14 / 24, 10);
    expect(bar30!.continuesLeft).toBe(false);
    expect(bar30!.continuesRight).toBe(false);

    // Fenêtre future (31/10) avec now = 30/10 14:00 → absent
    const day31 = buildTimelineWindow('day', at(31), at(30, 14));
    expect(resolveEventBar(trip, day31, at(30, 14))).toBeNull();

    // Exactement now === windowStart → absent
    expect(resolveEventBar(trip, day31, at(31, 0))).toBeNull();

    // Horloge décalée : checkOutAt (30/10 08:05) >= now (30/10 08:00) dans la fenêtre du 30/10
    const futureCheckOutTrip = makeTrip('t-skew', 'v-1', at(30, 8, 5), null);
    const barSkew = resolveEventBar(futureCheckOutTrip, day30, at(30, 8, 0));
    expect(barSkew).not.toBeNull();
    expect(barSkew!.startRatio).toBeCloseTo((8 + 5 / 60) / 24, 10);
    expect(barSkew!.endRatio).toBe(barSkew!.startRatio);
  });

  it('maintenance bornée : 00:00 du startDate à 24:00 du endDate inclus', () => {
    const weekWin = buildTimelineWindow('week', at(30)); // Lun 26/10 → Dim 01/11
    const maint = makeMaintenance('m1', 'v-1', '2026-10-28', '2026-10-29', 'Changement pneus');
    const bar = resolveEventBar(maint, weekWin);
    expect(bar).not.toBeNull();
    expect(bar!.style).toBe('maintenanceCompleted');
    expect(bar!.startRatio).toBeCloseTo(2 / 7, 10);
    expect(bar!.endRatio).toBeCloseTo(4 / 7, 10);
    expect(bar!.continuesLeft).toBe(false);
    expect(bar!.continuesRight).toBe(false);
  });

  it('maintenance fin inconnue : s’étend jusqu’à windowEnd avec continuesRight=true, y compris sur les périodes futures', () => {
    const maint = makeMaintenance('m-open', 'v-1', '2026-10-28', null, 'Panne embrayage');

    // Semaine contenant le début
    const weekWin = buildTimelineWindow('week', at(30));
    const barWeek = resolveEventBar(maint, weekWin);
    expect(barWeek).not.toBeNull();
    expect(barWeek!.style).toBe('maintenanceOngoing');
    expect(barWeek!.startRatio).toBeCloseTo(2 / 7, 10);
    expect(barWeek!.endRatio).toBe(1);
    expect(barWeek!.continuesLeft).toBe(false);
    expect(barWeek!.continuesRight).toBe(true);

    // Mois futur (novembre 2026) → couvre tout le mois avec ← et →
    const novWin = buildTimelineWindow('month', at(15, 0, 0, 11));
    const barNov = resolveEventBar(maint, novWin);
    expect(barNov).not.toBeNull();
    expect(barNov!.startRatio).toBe(0);
    expect(barNov!.endRatio).toBe(1);
    expect(barNov!.continuesLeft).toBe(true);
    expect(barNov!.continuesRight).toBe(true);

    // Semaine strictement antérieure (se termine le 25/10 24:00) → absent
    const prevWeek = buildTimelineWindow('week', at(20));
    expect(resolveEventBar(maint, prevWeek)).toBeNull();
  });

  it('créneau très court (15 min en vue Mois) : ancré sur l’heure réelle, horaire complet en title et ariaLabel', () => {
    const monthWin = buildTimelineWindow('month', at(15));
    const bar = resolveEventBar(
      makeReservation('r-short', 'v-1', at(10, 9, 0), at(10, 9, 15), { reason: 'Contrôle rapide' }),
      monthWin,
    );
    expect(bar).not.toBeNull();
    expect(bar!.startRatio).toBeCloseTo((9 + 9 / 24) / 31, 10);
    expect(bar!.endRatio).toBeCloseTo((9 + 9.25 / 24) / 31, 10);
    expect(bar!.title).toContain('09:00–09:15');
    expect(bar!.ariaLabel).toContain('09:00–09:15');
    expect(bar!.ariaLabel).toContain('VSAV 01');
    expect(bar!.ariaLabel).toContain('Jean Dupont');
  });
});

describe('assignLanes', () => {
  it('empile deux événements qui se chevauchent sur deux sous-pistes distinctes', () => {
    const win = buildTimelineWindow('day', at(30));
    const b1 = resolveEventBar(makeReservation('r1', 'v-1', at(30, 8), at(30, 12)), win)!;
    const b2 = resolveEventBar(makeTrip('t1', 'v-1', at(30, 10), at(30, 14)), win)!;

    const { bars, laneCount } = assignLanes([b2, b1]);
    expect(laneCount).toBe(2);
    expect(bars.find(b => b.id === 'RESERVATION-r1')!.lane).toBe(0);
    expect(bars.find(b => b.id === 'TRIP-t1')!.lane).toBe(1);
  });

  it('réutilise la même sous-piste pour des événements contigus (prev.end <= next.start)', () => {
    const win = buildTimelineWindow('day', at(30));
    const b1 = resolveEventBar(makeReservation('r1', 'v-1', at(30, 8), at(30, 12)), win)!;
    const b2 = resolveEventBar(makeReservation('r2', 'v-1', at(30, 12), at(30, 16)), win)!;

    const { bars, laneCount } = assignLanes([b1, b2]);
    expect(laneCount).toBe(1);
    expect(bars.every(b => b.lane === 0)).toBe(true);
  });

  it('réutilise une sous-piste libérée après un chevauchement partiel', () => {
    const win = buildTimelineWindow('day', at(30));
    const b1 = resolveEventBar(makeReservation('r1', 'v-1', at(30, 8), at(30, 12)), win)!;
    const b2 = resolveEventBar(makeReservation('r2', 'v-1', at(30, 9), at(30, 11)), win)!;
    const b3 = resolveEventBar(makeReservation('r3', 'v-1', at(30, 11), at(30, 14)), win)!;

    const { bars, laneCount } = assignLanes([b1, b2, b3]);
    expect(laneCount).toBe(2);
    expect(bars.find(b => b.id === 'RESERVATION-r3')!.lane).toBe(1);
  });

  it('garantit laneCount = 1 pour un véhicule libre', () => {
    expect(assignLanes([])).toEqual({ bars: [], laneCount: 1 });
  });
});

describe('filtres, orphelins et regroupement DT', () => {
  const fleet: CalendarVehicle[] = [
    { id: 'v-3', name: 'VL 02', plate: 'CC-333-CC', type: 'VL', status: 'AVAILABLE', ulName: 'UL Lyon' },
    { id: 'v-1', name: 'VPSP 01', plate: 'AA-111-AA', type: 'VPSP', status: 'AVAILABLE', ulName: 'UL Paris' },
    { id: 'v-2', name: 'VL 01', plate: 'BB-222-BB', type: 'VL', status: 'AVAILABLE', ulName: null },
    { id: 'v-4', name: 'VPSP 02', plate: 'DD-444-DD', type: 'VPSP', status: 'AVAILABLE', ulName: 'UL Lyon' },
  ];

  it('extrait les types distincts triés et filtre type + véhicule côté client', () => {
    expect(getAvailableVehicleTypes(fleet)).toEqual(['VL', 'VPSP']);

    const byType = filterVehicles(fleet, 'VPSP', 'ALL');
    expect(byType.vehiclesForSelect.map(v => v.id)).toEqual(['v-1', 'v-4']);
    expect(byType.visibleVehicles.map(v => v.id)).toEqual(['v-1', 'v-4']);

    const byBoth = filterVehicles(fleet, 'VPSP', 'v-1');
    expect(byBoth.vehiclesForSelect.map(v => v.id)).toEqual(['v-1', 'v-4']);
    expect(byBoth.visibleVehicles.map(v => v.id)).toEqual(['v-1']);

    const noMatch = filterVehicles(fleet, 'VL', 'v-1');
    expect(noMatch.visibleVehicles).toHaveLength(0);

    // Normalisation trim cohérente entre getAvailableVehicleTypes et filterVehicles
    const spacedFleet: CalendarVehicle[] = [
      { id: 'v-sp', name: 'VPSP Trim', plate: 'ZZ-999-ZZ', type: ' VPSP ', status: 'AVAILABLE' },
    ];
    expect(getAvailableVehicleTypes(spacedFleet)).toEqual(['VPSP']);
    expect(filterVehicles(spacedFleet, 'VPSP', 'ALL').visibleVehicles.map(v => v.id)).toEqual(['v-sp']);
  });

  it('extrait les ULs triées (avec « Autre » en fin) et filtre par UL combiné avec type et véhicule', () => {
    expect(getAvailableVehicleUls(fleet)).toEqual([
      { value: 'UL Lyon', label: 'UL Lyon' },
      { value: 'UL Paris', label: 'UL Paris' },
      { value: OTHER_UL_FILTER_VALUE, label: 'Autre' },
    ]);

    const onlyLyon = filterVehicles(fleet, 'ALL', 'ALL', 'UL Lyon');
    expect(onlyLyon.vehiclesInUl.map(v => v.id)).toEqual(['v-3', 'v-4']);
    expect(onlyLyon.visibleVehicles.map(v => v.id)).toEqual(['v-3', 'v-4']);

    const lyonVpsp = filterVehicles(fleet, 'VPSP', 'ALL', 'UL Lyon');
    expect(lyonVpsp.vehiclesForSelect.map(v => v.id)).toEqual(['v-4']);
    expect(lyonVpsp.visibleVehicles.map(v => v.id)).toEqual(['v-4']);

    const unnamedOnly = filterVehicles(fleet, 'ALL', 'ALL', OTHER_UL_FILTER_VALUE);
    expect(unnamedOnly.visibleVehicles.map(v => v.id)).toEqual(['v-2']);
  });

  it('synthétise une ligne de secours pour un événement orphelin', () => {
    const orphanEvent = makeReservation('r-orph', 'v-missing', at(30, 8), at(30, 10));
    const merged = mergeVehiclesWithOrphans([fleet[0]], [orphanEvent]);
    expect(merged.map(v => v.id)).toEqual(['v-3', 'v-missing']);
    expect(merged.find(v => v.id === 'v-missing')!.name).toBe('VSAV 01');
  });

  it('regroupe par ulName alphabétique en vue DT avec « Autre » en fin et masque les groupes vides', () => {
    const win = buildTimelineWindow('day', at(30));
    const groups = buildMatrixGroups({
      vehicles: fleet,
      events: [makeReservation('r1', 'v-1', at(30, 8), at(30, 12))],
      window: win,
      dtView: true,
    });

    expect(groups.map(g => g.ulName)).toEqual(['UL Lyon', 'UL Paris', 'Autre']);
    expect(groups[0].rows.map(r => r.vehicle.name)).toEqual(['VL 02', 'VPSP 02']);
    expect(groups[0].rows[0].bars).toHaveLength(0); // véhicule libre conservé
    expect(groups[0].rows[0].laneCount).toBe(1);
    expect(groups[1].rows[0].bars).toHaveLength(1);
    expect(groups[2].rows.map(r => r.vehicle.name)).toEqual(['VL 01']);

    // Après filtrage sur VPSP, le groupe « Autre » (qui n'avait qu'un VL) disparaît
    const { visibleVehicles } = filterVehicles(fleet, 'VPSP', 'ALL');
    const filteredGroups = buildMatrixGroups({
      vehicles: visibleVehicles,
      events: [],
      window: win,
      dtView: true,
    });
    expect(filteredGroups.map(g => g.ulName)).toEqual(['UL Lyon', 'UL Paris']);
  });

  it('formatBarLabels utilise le préfixe email si userName est vide', () => {
    const ev = makeReservation('r-empty', 'v-1', at(30, 9), at(30, 11), {
      userName: '',
      userEmail: 'alice.martin@croix-rouge.fr',
    });
    const labels = formatBarLabels(ev);
    expect(labels.primaryLabel).toBe('alice.martin');
    expect(labels.ariaLabel).toContain('alice.martin');
  });
});
