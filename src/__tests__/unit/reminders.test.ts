import { describe, it, expect } from 'vitest';
import {
    appointmentKey, buildTasksMessage, expenseStep, notReturnedKey, overdueReturn, parseDbDate, taskDueKey, toPendingRequests,
    type PendingReservation,
} from '@/lib/alerts/reminders';

const NOW = new Date('2027-01-10T06:00:00Z');
const at = (hours: number) => new Date(NOW.getTime() + hours * 3_600_000);

describe('parseDbDate', () => {
    it('lit un ISO, et CURRENT_TIMESTAMP comme de l\'UTC', () => {
        expect(parseDbDate('2027-01-10T06:00:00.000Z')).toEqual(NOW);
        expect(parseDbDate('2027-01-10 06:00:00')).toEqual(NOW);
        for (const bad of [null, undefined, '', 'demain', 12]) expect(parseDbDate(bad)).toBeNull();
    });
});

describe('clés et texte des tâches', () => {
    it('portent ce qui identifie l\'échéance', () => {
        expect(taskDueKey('t', '2027-01-11', 'u')).toBe('task-due:t:2027-01-11:u');
        expect(appointmentKey('v', 'CT', '2027-01-11')).toBe('appointment-tomorrow:v:CT:2027-01-11');
        expect(notReturnedKey('s', NOW)).toBe('vehicle-not-returned:s:2027-01-10T06:00:00.000Z');
    });

    it('nomme une tâche, puis trois au plus', () => {
        expect(buildTasksMessage(['A'], '2027-01-11')).toBe('La tâche « A » est à faire pour demain, le 11/01/2027.');
        expect(buildTasksMessage(['A', 'B', 'C', 'D', 'E'], '2027-01-11'))
            .toBe('5 tâches sont à faire pour demain, le 11/01/2027 : « A », « B », « C » et 2 autres.');
    });
});

describe('overdueReturn', () => {
    it('rien sans réservation connue', () => expect(overdueReturn([], [], NOW)).toBeNull());
    it('la dernière fin dépassée', () => expect(overdueReturn([at(-9), at(-5)], [], NOW)).toEqual(at(-5)));
    it('rien si une fin est à venir', () => expect(overdueReturn([at(-5), at(1)], [], NOW)).toBeNull());
    it('une réservation plus tard dans la journée repousse, une du lendemain non', () => {
        expect(overdueReturn([at(-5)], [{ start: at(2), end: at(4) }], NOW)).toBeNull();
        expect(overdueReturn([at(-5)], [{ start: at(30), end: at(34) }], NOW)).toEqual(at(-5));
    });
});

describe('toPendingRequests', () => {
    const row = (over: Partial<PendingReservation> = {}): PendingReservation =>
        ({ id: 'r', groupId: null, createdAt: at(-1), start: at(200), end: at(202), ...over });
    const one = (over: Partial<PendingReservation>, reopened = new Map<string, Date>()) => toPendingRequests([row(over)], reopened, NOW)[0];

    it('48 heures d\'attente, à l\'heure près', () => {
        expect(one({ createdAt: at(-47.9) }).due).toBe(false);
        expect(one({ createdAt: at(-48) })).toMatchObject({ due: true, urgent: false, key: 'reservation-waiting:r:created' });
    });

    it('imminente jusqu\'à demain minuit, heure de Paris', () => {
        expect(one({ start: new Date('2027-01-11T22:59:00Z') })).toMatchObject({ due: true, urgent: true });
        expect(one({ start: new Date('2027-01-11T23:00:00Z') })).toMatchObject({ due: false, urgent: false });
    });

    it('un changement de dates relance l\'attente et la clé', () => {
        const request = one({ createdAt: at(-500) }, new Map([['r', at(-10)]]));
        expect(request.due).toBe(false);
        expect(request.key).toBe(`reservation-waiting:r:${at(-10).toISOString()}`);
    });

    it('une série fait une demande ; un créneau modifié se suit seul', () => {
        const rows = [row({ id: 'a', groupId: 'g', createdAt: at(-50) }), row({ id: 'b', groupId: 'g', end: at(300) }), row({ id: 'c', groupId: 'g' })];
        const requests = toPendingRequests(rows, new Map([['c', at(-1)]]), NOW);
        expect(requests).toHaveLength(2);
        expect(requests[0]).toMatchObject({ slots: 2, end: at(300), due: true, target: { column: 'recurrenceGroupId', value: 'g' } });
        expect(requests[1]).toMatchObject({ due: false, target: { column: 'id', value: 'c' } });
        expect(requests[1].slots).toBeUndefined();
    });
});

describe('expenseStep', () => {
    const base = { id: 'n', workflowVersion: 2, submittedAt: '2027-01-03T10:00:00Z', respoValidatedAt: '2027-01-05T10:00:00Z', validatedAt: '2027-01-06T10:00:00Z' };

    it.each([
        ['soumis', 2, ['RESPO', 'PRESIDENT'], 'toValidate', '2027-01-03'],
        ['soumis', 1, ['PRESIDENT'], 'toValidate', '2027-01-03'],
        ['valide_respo', 2, ['PRESIDENT'], 'toValidate', '2027-01-05'],
        ['en_attente_paiement', 2, ['TRESORIER'], 'toPay', '2027-01-06'],
    ])('%s (v%i) : acteurs et date d\'entrée', (status, workflowVersion, roles, action, since) => {
        const step = expenseStep({ ...base, status, workflowVersion }, '2027-01-10');
        expect(step).toMatchObject({ roles, action, since: new Date(`${since}T10:00:00Z`) });
        expect(step?.due).toBe(since === '2027-01-03');
    });

    it('sept jours de Paris', () => {
        const late = { ...base, status: 'soumis', submittedAt: '2027-01-03T23:30:00Z' };
        expect(expenseStep(late, '2027-01-10')?.due).toBe(false);
        expect(expenseStep(late, '2027-01-11')?.due).toBe(true);
    });

    it('rien pour une note close, ou sans date d\'entrée connue', () => {
        expect(expenseStep({ ...base, status: 'traité' }, '2027-01-10')).toBeNull();
        expect(expenseStep({ ...base, status: 'en_attente_paiement', validatedAt: null }, '2027-01-10')).toBeNull();
    });
});
