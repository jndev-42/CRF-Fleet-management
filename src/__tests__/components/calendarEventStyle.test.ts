import { describe, expect, it } from 'vitest';
import { CALENDAR_LEGEND, EVENT_TONES, eventKind, isOpenEnded } from '@/components/vehicle/calendarEventStyle';
import { deadlineTone } from '@/components/vehicle/DetailCard';
import { fuelTone, isFuelLow } from '@/components/vehicle/FuelBar';
import type { CalendarEvent } from '@/lib/calendarEvents';

const event = (e: object) => e as unknown as CalendarEvent;

describe('présentation des événements du planning', () => {
    it('distingue les six états', () => {
        expect(eventKind(event({ type: 'RESERVATION', data: { status: 'VALIDATED' } }))).toBe('reservation');
        expect(eventKind(event({ type: 'RESERVATION', data: { status: 'PENDING' } }))).toBe('reservationPending');
        expect(eventKind(event({ type: 'TRIP', isOngoing: true }))).toBe('tripOngoing');
        expect(eventKind(event({ type: 'TRIP', isOngoing: false }))).toBe('tripCompleted');
        expect(eventKind(event({ type: 'MAINTENANCE', isEndDateUnknown: true }))).toBe('maintenanceOpen');
        expect(eventKind(event({ type: 'MAINTENANCE', isEndDateUnknown: false }))).toBe('maintenance');
    });

    it('la légende couvre chaque état', () => {
        expect(CALENDAR_LEGEND.map(l => l.kind).sort()).toEqual(Object.keys(EVENT_TONES).sort());
    });

    it('fin ouverte : emprunt en cours et maintenance sans date de fin', () => {
        expect(CALENDAR_LEGEND.map(l => l.kind).filter(isOpenEnded)).toEqual(['tripOngoing', 'maintenanceOpen']);
    });
});

describe('seuils des cartes de la fiche', () => {
    it('deadlineTone : dépassée, proche, lointaine', () => {
        expect([-1, 0, 14, 15].map(d => deadlineTone(d, 14))).toEqual(['danger', 'attention', 'attention', 'succes']);
    });

    it('fuelTone : rouge sous le quart, orange sous la moitié, vert au-delà', () => {
        expect([0, 24, 25, 49, 50, 100].map(fuelTone)).toEqual(['low', 'low', 'mid', 'mid', 'high', 'high']);
    });

    it('isFuelLow : strictement sous 25 %', () => {
        expect([24, 25].map(isFuelLow)).toEqual([true, false]);
    });
});
