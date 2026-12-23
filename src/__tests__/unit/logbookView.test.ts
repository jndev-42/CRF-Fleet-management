/** Période et filtres du carnet de bord (`timeline-rules.md`, « Plage de dates »). */
import { describe, it, expect } from 'vitest';
import { isDay, periodRange, selectEntries, type DayRange, type Filter, type Timeline } from '@/lib/logbook/view';
import { buildBlocks, placeIncidents, type RawIncident } from '@/lib/logbook/timeline';
import type { LogbookTripRow, LogbookUpkeep } from '@/lib/logbook/types';

const NOW = Date.parse('2026-12-23T12:00:00Z');
const trip = (id: string, checkOutAt: string, checkInAt: string | null): LogbookTripRow => ({
  kind: 'trip', id, checkOutAt, checkInAt, driverName: null, secondDriverName: null,
  missionType: null, missionName: null, distanceKm: null, checklist: null, desinfType: null,
});
const incident = (id: string, at: string, tripId: string | null = null): RawIncident => ({
  kind: 'incident', id, tripId, at, type: 'FLASH', status: 'SUBMITTED', atIsDeclaration: false, location: null, authorName: null,
});
const show = (trips: LogbookTripRow[], raw: RawIncident[], upkeep: LogbookUpkeep[], range: DayRange, filter: Filter = 'all') => {
  const all: Timeline = { trips, incidents: placeIncidents(trips, raw, NOW), upkeep };
  const s = selectEntries(all, new Map(), range, filter, NOW);
  return buildBlocks(s.trips, s.incidents, s.upkeep).flatMap(b => b.entries);
};
const ids = (...args: Parameters<typeof show>) => show(...args).map(e => e.id);
const DEC: DayRange = { from: '2026-12-01', to: '2026-12-15' };

describe('plage de dates', () => {
  it('sortie à cheval sur une borne : retenue ; bornes incluses en heure de Paris', () => {
    const trips = [
      trip('avant', '2026-11-29T10:00:00.000Z', '2026-11-30T22:59:00.000Z'), // rendue à 23 h 59 le 30
      trip('minuit', '2026-11-30T10:00:00.000Z', '2026-11-30T23:00:00.000Z'), // rendue à 0 h le 1er
      trip('fin', '2026-12-15T22:59:00.000Z', '2026-12-17T10:00:00.000Z'), // partie à 23 h 59 le 15
      trip('apres', '2026-12-15T23:00:00.000Z', '2026-12-17T10:00:00.000Z'), // partie à 0 h le 16
    ];
    expect(ids(trips, [], [], DEC)).toEqual(['fin', 'minuit']);
  });

  it('borne vide : ce côté est ouvert ; sortie en cours : jusqu\'à maintenant', () => {
    const trips = [trip('a', '2026-10-01T10:00:00.000Z', '2026-10-01T12:00:00.000Z'), trip('open', '2026-12-20T10:00:00.000Z', null)];
    expect(ids(trips, [], [], { from: null, to: '2026-11-01' })).toEqual(['a']);
    expect(ids(trips, [], [], { from: '2026-12-23', to: null })).toEqual(['open']);
    expect(ids(trips, [], [], { from: '2026-12-24', to: null })).toEqual([]);
    expect(ids(trips, [], [], { from: null, to: null })).toEqual(['open', 'a']);
  });

  it('incident lié daté dans la plage : sa sortie le suit ; hors plage, il suit sa sortie', () => {
    const trips = [trip('nov', '2026-11-10T10:00:00.000Z', '2026-11-10T12:00:00.000Z'), trip('dec', '2026-12-10T10:00:00.000Z', '2026-12-10T12:00:00.000Z')];
    const raw = [incident('i', '2026-12-05T10:00:00.000Z', 'nov'), incident('tardif', '2026-12-20T10:00:00.000Z', 'dec')];
    expect(ids(trips, raw, [], DEC)).toEqual(['dec', 'tardif', 'nov', 'i']);
  });

  it('incident non lié dont la sortie est hors plage : seul à sa date, avec sa mention ; hors plage, absent', () => {
    const trips = [trip('nov', '2026-11-30T10:00:00.000Z', '2026-11-30T12:00:00.000Z'), trip('dec', '2026-12-14T10:00:00.000Z', '2026-12-14T12:00:00.000Z')];
    const shown = show(trips, [incident('i', '2026-12-02T10:00:00.000Z'), incident('hors', '2026-12-16T10:00:00.000Z')], [], DEC);
    expect(shown.map(e => e.id)).toEqual(['dec', 'i']);
    expect(shown[1]).toMatchObject({ linked: false, gap: { tripId: 'nov', relation: 'after' } });
  });

  it('entretien à son jour, immobilisation si elle chevauche, sans fin si en cours', () => {
    const upkeep: LogbookUpkeep[] = [
      { kind: 'maintenance', id: 'ct', type: 'CT', day: '2026-12-15', mileage: null },
      { kind: 'maintenance', id: 'tard', type: 'CT', day: '2026-12-16', mileage: null },
      { kind: 'immobilisation', id: 'ouverte', reason: 'x', day: '2026-11-01', endDay: null },
      { kind: 'immobilisation', id: 'finie', reason: 'x', day: '2026-11-02', endDay: '2026-11-30' },
    ];
    expect(ids([], [], upkeep, DEC)).toEqual(['ct', 'ouverte']);
    expect(ids([], [], upkeep, DEC, 'incident')).toEqual([]);
  });
});

describe('raccourcis et jours', () => {
  it('30 jours, 3 mois, 12 mois, tout ; fin de mois ramenée au dernier jour', () => {
    expect(periodRange('30d', '2026-12-23')).toEqual({ from: '2026-11-23', to: null });
    expect(periodRange('3m', '2026-12-23')).toEqual({ from: '2026-09-23', to: null });
    expect(periodRange('3m', '2026-05-31').from).toBe('2026-02-28');
    expect(periodRange('3m', '2026-01-15').from).toBe('2025-10-15');
    expect(periodRange('12m', '2028-02-29').from).toBe('2027-02-28');
    expect(periodRange('all', '2026-12-23')).toEqual({ from: null, to: null });
  });

  it('isDay refuse un jour inexistant et une année en cours de frappe', () => {
    expect(['2026-12-23', '2026-02-30', '0202-12-01', '2026-12', '', null].map(isDay)).toEqual([true, false, false, false, false, false]);
  });
});
