import { describe, it, expect, vi } from 'vitest';

vi.mock('@/lib/db', () => ({ db: { execute: vi.fn() } }));

import { planReservationUpdate, type ReservationSnapshot } from '@/lib/reservationNotifications';
import { UNASSIGNED_DRIVER_NAME } from '@/lib/reservationDriver';

const now = new Date('2027-01-01T00:00:00Z');
const base: ReservationSnapshot = {
    start: new Date('2027-01-05T08:00:00Z'), end: new Date('2027-01-05T17:00:00Z'),
    reason: 'Poste', userEmail: 'a@x.fr', userName: 'A', status: 'VALIDATED',
};
const later = { start: new Date('2027-01-06T08:00:00Z'), end: new Date('2027-01-06T17:00:00Z'), status: 'PENDING' };
const past = { start: new Date('2026-12-05T08:00:00Z'), end: new Date('2026-12-05T17:00:00Z') };
const toB = { userEmail: 'b@x.fr', userName: 'B' };
const unassigned = { userEmail: 'boss@x.fr', userName: UNASSIGNED_DRIVER_NAME };
const NOTHING = { assigned: null, modified: null, withdrawn: null, revalidate: false };

const plan = (before: Partial<ReservationSnapshot>, after: Partial<ReservationSnapshot>, actor = 'boss@x.fr') =>
    planReservationUpdate({ ...base, ...before }, { ...base, ...before, ...after }, actor, now);

describe('planReservationUpdate', () => {
    it.each<[string, Partial<ReservationSnapshot>, Partial<ReservationSnapshot>, string, Partial<typeof NOTHING> | object]>([
        ['rien ne change', {}, {}, 'boss@x.fr', {}],
        ['motif vide et motif absent sont équivalents', { reason: null }, { reason: '' }, 'boss@x.fr', {}],
        ['même chauffeur, casse différente', {}, { userEmail: 'A@X.fr' }, 'boss@x.fr', {}],
        ['dates', {}, later, 'boss@x.fr', { modified: 'a@x.fr', revalidate: true }],
        ['dates, déjà en attente', { status: 'PENDING' }, later, 'boss@x.fr', { modified: 'a@x.fr' }],
        ['motif', {}, { reason: 'Autre' }, 'boss@x.fr', { modified: 'a@x.fr' }],
        ['chauffeur remplacé', {}, toB, 'boss@x.fr', { assigned: 'b@x.fr', withdrawn: 'a@x.fr' }],
        ['chauffeur remplacé, dates et motif', {}, { ...toB, ...later, reason: 'Autre' }, 'boss@x.fr', { assigned: 'b@x.fr', withdrawn: 'a@x.fr', revalidate: true }],
        ['chauffeur retiré', {}, unassigned, 'boss@x.fr', { withdrawn: 'a@x.fr' }],
        ['chauffeur retiré et dates', {}, { ...unassigned, ...later }, 'boss@x.fr', { withdrawn: 'a@x.fr', revalidate: true }],
        ['chauffeur désigné', unassigned, toB, 'boss@x.fr', { assigned: 'b@x.fr' }],
        ['sans chauffeur : motif', unassigned, { reason: 'Autre' }, 'autre@x.fr', {}],
        ['sans chauffeur : dates', unassigned, later, 'autre@x.fr', { revalidate: true }],
        ['par le chauffeur : motif', {}, { reason: 'Autre' }, 'A@x.fr', {}],
        ['par le chauffeur : dates', {}, later, 'a@x.fr', { revalidate: true }],
        ['le chauffeur cède sa réservation', {}, toB, 'a@x.fr', { assigned: 'b@x.fr' }],
        ['un responsable la prend pour lui', {}, toB, 'b@x.fr', { withdrawn: 'a@x.fr' }],
        ['réservation terminée', past, { ...toB, reason: 'Autre' }, 'boss@x.fr', {}],
        ['déplacée dans le passé', {}, { ...past, status: 'PENDING' }, 'boss@x.fr', {}],
        ['terminée puis déplacée dans le futur', past, later, 'boss@x.fr', { modified: 'a@x.fr', revalidate: true }],
    ])('%s', (_label, before, after, actor, expected) => {
        expect(plan(before, after, actor)).toMatchObject({ ...NOTHING, ...expected });
    });
});
