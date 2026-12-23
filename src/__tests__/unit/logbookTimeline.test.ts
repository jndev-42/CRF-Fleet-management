/** Règles de la chronologie du carnet de bord (`timeline-rules.md`). */
import { describe, it, expect } from 'vitest';
import { calendarDay, parseParisLocal, parseUtc } from '@/lib/logbook/time';
import { buildBlocks, paginateBlocks, placeIncidents, type RawIncident } from '@/lib/logbook/timeline';
import type { LogbookTripRow, LogbookUpkeep } from '@/lib/logbook/types';
import { gapLabel, incidentMention } from '@/app/vehicles/[id]/carnet/format';

const NOW = Date.parse('2026-12-23T12:00:00Z');
const paris = (local: string) => new Date(parseParisLocal(local)!).toISOString();
const trip = (id: string, out: string, back: string | null): LogbookTripRow => ({
  kind: 'trip', id, checkOutAt: paris(out), checkInAt: back && paris(back), driverName: null, secondDriverName: null,
  missionType: null, missionName: null, distanceKm: null, checklist: null, desinfType: null,
});
const incident = (id: string, at: string, tripId: string | null = null): RawIncident => ({
  kind: 'incident', id, tripId, at: paris(at), type: 'FLASH', status: 'SUBMITTED', atIsDeclaration: false, location: null, authorName: null,
});
const order = (trips: LogbookTripRow[], incidents: RawIncident[]) =>
  buildBlocks(trips, placeIncidents(trips, incidents, NOW)).flatMap(b => b.entries.map(e => e.id));
const mention = (trips: LogbookTripRow[], i: RawIncident) => incidentMention(placeIncidents(trips, [i], NOW)[0]);

const DEC6 = trip('d6', '2026-12-06T13:00', '2026-12-06T22:15');
const DEC12 = trip('d12', '2026-12-12T07:45', '2026-12-12T19:20');
const BOTH = [DEC6, DEC12];

describe('exemples de timeline-rules.md', () => {
  it.each([
    ['2026-12-08T11:05', ['d12', 'i', 'd6'], 'Non lié · 37 h après le retour du 6 déc.'],
    ['2026-12-11T20:00', ['d12', 'i', 'd6'], 'Non lié · 12 h avant le départ du 12 déc.'],
    ['2026-12-12T10:00', ['d12', 'i', 'd6'], 'Non lié · pendant la sortie du 12 déc.'],
  ])('incident du %s', (at, expected, text) => {
    expect(order(BOTH, [incident('i', at)])).toEqual(expected);
    expect(mention(BOTH, incident('i', at))).toBe(text);
  });

  it('au-dessus après la sortie, au-dessous avant ou pendant', () => {
    expect(order([DEC6], [incident('i', '2026-12-08T11:05')])).toEqual(['i', 'd6']);
    expect(order([DEC12], [incident('i', '2026-12-11T20:00')])).toEqual(['d12', 'i']);
    expect(order([DEC12], [incident('i', '2026-12-12T10:00')])).toEqual(['d12', 'i']);
  });

  it('aucune sortie', () => {
    expect(order([], [incident('i', '2026-12-08T11:05')])).toEqual(['i']);
    expect(mention([], incident('i', '2026-12-08T11:05'))).toBe('Non lié · aucune sortie enregistrée');
  });
});

describe('placement', () => {
  it('à égalité, la sortie commencée en premier l\'emporte', () => {
    const early = trip('early', '2026-12-01T08:00', '2026-12-01T10:00');
    const late = trip('late', '2026-12-01T14:00', '2026-12-01T16:00');
    const [placed] = placeIncidents([late, early], [incident('i', '2026-12-01T12:00')], NOW);
    expect(placed.gap).toMatchObject({ tripId: 'early', relation: 'after', minutes: 120 });
  });

  it('sortie en cours : court jusqu\'à maintenant', () => {
    const [placed] = placeIncidents([DEC12, trip('open', '2026-12-20T08:00', null)], [incident('i', '2026-12-22T08:00')], NOW);
    expect(placed.gap).toMatchObject({ tripId: 'open', relation: 'during' });
  });

  it('lié : sous sa sortie même hors de ses heures ; lien vers une sortie absente : non lié', () => {
    expect(order(BOTH, [incident('i', '2026-12-20T10:00', 'd6')])).toEqual(['d12', 'd6', 'i']);
    expect(placeIncidents(BOTH, [incident('i', '2026-12-08T11:05', 'supprimee')], NOW)[0]).toMatchObject({ linked: false, gap: { tripId: 'd6' } });
  });

  it('écart : minutes, heures arrondies, jours arrondis', () => {
    expect([12, 59.9, 60, 36.83 * 60, 47 * 60, 48 * 60, 60 * 60].map(gapLabel)).toEqual(['12 min', '59 min', '1 h', '37 h', '47 h', '2 jours', '3 jours']);
  });
});

describe('heures', () => {
  it('heure de Paris saisie sans fuseau, hiver, été et jours de changement', () => {
    expect(paris('2026-12-08T11:05')).toBe('2026-12-08T10:05:00.000Z');
    expect(paris('2026-07-08T11:05')).toBe('2026-07-08T09:05:00.000Z');
    // Passage à l'heure d'été : 29 mars 2026 à 2 h.
    expect(paris('2026-03-29T01:30')).toBe('2026-03-29T00:30:00.000Z');
    expect(paris('2026-03-29T03:30')).toBe('2026-03-29T01:30:00.000Z');
    // Passage à l'heure d'hiver : 25 octobre 2026 à 3 h ; 2 h 30 existe deux fois.
    expect(paris('2026-10-25T01:30')).toBe('2026-10-24T23:30:00.000Z');
    expect(paris('2026-10-25T02:30')).toBe('2026-10-25T00:30:00.000Z');
    expect(paris('2026-10-25T03:30')).toBe('2026-10-25T02:30:00.000Z');
    // Fuseau explicite : lu tel quel.
    expect(paris('2026-12-08T10:05:00.000Z')).toBe('2026-12-08T10:05:00.000Z');
  });

  it('valeurs illisibles', () => {
    expect(parseParisLocal('hier')).toBeNull();
    expect(parseParisLocal(null)).toBeNull();
    expect(parseUtc('')).toBeNull();
    expect(parseUtc('2026-12-08 10:05:00')).toBe(Date.parse('2026-12-08T10:05:00Z'));
  });
});

describe('pagination', () => {
  it('compte les sorties, garde les incidents avec la leur ; sans sortie, compte les blocs', () => {
    const blocks = buildBlocks(BOTH, placeIncidents(BOTH, [incident('i', '2026-12-08T11:05'), incident('j', '2026-12-12T10:00')], NOW));
    expect(paginateBlocks(blocks, 1, 1)).toMatchObject({ page: 1, totalPages: 2, entries: [{ id: 'd12' }, { id: 'j' }] });
    expect(paginateBlocks(blocks, 9, 1)).toMatchObject({ page: 2, entries: [{ id: 'i' }, { id: 'd6' }] });
    const alone = buildBlocks([], placeIncidents([], [incident('i', '2026-12-08T11:05'), incident('j', '2026-12-12T10:00')], NOW));
    expect(paginateBlocks(alone, 2, 1)).toMatchObject({ totalPages: 2, entries: [{ id: 'i' }] });
    expect(paginateBlocks([], 1)).toEqual({ entries: [], page: 1, totalPages: 1 });
  });
});

describe('entretiens', () => {
  const upkeep = (id: string, day: string): LogbookUpkeep => ({ kind: 'maintenance', id, type: 'CT', day, mileage: null });

  it('au-dessus des sorties du même jour, jamais entre un incident non lié et sa sortie, sur une seule page', () => {
    const placed = placeIncidents(BOTH, [incident('i', '2026-12-08T11:05')], NOW);
    const blocks = buildBlocks(BOTH, placed, [upkeep('u6', '2026-12-06'), upkeep('u7', '2026-12-07'), upkeep('u12', '2026-12-12')]);
    expect(blocks.flatMap(b => b.entries.map(e => e.id))).toEqual(['u12', 'd12', 'u7', 'u6', 'i', 'd6']);
    const pages = [1, 2].flatMap(p => paginateBlocks(blocks, p, 1).entries.map(e => e.id));
    expect(pages).toEqual(['u12', 'd12', 'u7', 'u6', 'i', 'd6']);
  });

  it('jour calendaire : un jour saisi n\'est pas décalé, un instant donne son jour à Paris', () => {
    expect(['2026-07-14', '2026-07-14T00:00:00.000Z', '2026-07-14T23:59:59.999Z', '2026-07-14T22:30:12.345Z'].map(calendarDay))
      .toEqual(['2026-07-14', '2026-07-14', '2026-07-14', '2026-07-15']);
    expect(calendarDay(null)).toBeNull();
    expect(calendarDay('bientôt')).toBeNull();
  });
});
