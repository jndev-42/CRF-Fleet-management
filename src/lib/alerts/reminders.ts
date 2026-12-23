/**
 * Rappels et retards (N35 à N39 du catalogue) — module pur : seuils, clés et choix de ce qui part.
 *
 * Chaque clé porte ce qui identifie l'échéance (date, sortie, attente, étape) : une date déplacée ou
 * une nouvelle étape ouvre un nouveau cycle.
 */
import type { WaitingRequest } from '@/lib/mail/notices';
import { validationStage } from '@/lib/expenses/workflow';
import { parisDay } from '@/lib/maintenanceUtils';
import { ROLES } from '@/lib/roles';
import { addDays, formatFrDay } from './detect';

export const RESERVATION_WAITING_HOURS = 48;
export const EXPENSE_WAITING_DAYS = 7;

/** Date d'une colonne : ISO, ou `YYYY-MM-DD HH:MM:SS` en UTC (`CURRENT_TIMESTAMP`). `null` si illisible. */
export function parseDbDate(value: unknown): Date | null {
    if (typeof value !== 'string' || !value) return null;
    const date = new Date(/^\d{4}-\d{2}-\d{2} \d/.test(value) ? `${value.replace(' ', 'T')}Z` : value);
    return Number.isNaN(date.getTime()) ? null : date;
}

// ── N35 et N36 ───────────────────────────────────────────────────

/** Par assigné : l'échec d'un envoi ne concerne que lui. */
export const taskDueKey = (taskId: string, dueDate: string, userId: string) => `task-due:${taskId}:${dueDate}:${userId}`;
/** Un seul rendez-vous par véhicule et par contrôle. */
export const appointmentKey = (vehicleId: string, controlType: string, date: string) =>
    `appointment-tomorrow:${vehicleId}:${controlType}:${date}`;

const MAX_LISTED_TASKS = 3;

/** Texte de l'appli et du push, qui nomme les tâches comme à leur attribution (N20). Le mail ne les nomme pas. */
export function buildTasksMessage(titles: string[], dueDate: string): string {
    const day = formatFrDay(dueDate);
    if (titles.length === 1) return `La tâche « ${titles[0]} » est à faire pour demain, le ${day}.`;
    const rest = titles.length - MAX_LISTED_TASKS;
    const listed = titles.slice(0, MAX_LISTED_TASKS).map(title => `« ${title} »`).join(', ');
    return `${titles.length} tâches sont à faire pour demain, le ${day} : ${listed}${rest > 0 ? ` et ${rest} autre${rest > 1 ? 's' : ''}` : ''}.`;
}

// ── N37 ──────────────────────────────────────────────────────────

export const notReturnedPrefix = (tripId: string) => `vehicle-not-returned:${tripId}:`;
export const notReturnedKey = (tripId: string, end: Date) => `${notReturnedPrefix(tripId)}${end.toISOString()}`;

/**
 * Fin de réservation qu'une sortie a dépassée, ou `null`. `ends` : fins retenues des réservations du
 * conducteur ; `slots` : ses réservations validées encore en base. Une réservation en cours, ou qui
 * commence plus tard dans la journée, repousse le rappel à sa propre fin.
 */
export function overdueReturn(ends: Date[], slots: { start: Date; end: Date }[], now: Date): Date | null {
    const today = parisDay(now);
    const started = [...ends, ...slots.filter(slot => parisDay(slot.start) <= today).map(slot => slot.end)];
    if (started.length === 0) return null;
    const last = new Date(Math.max(...started.map(end => end.getTime())));
    return last <= now ? last : null;
}

// ── N38 ──────────────────────────────────────────────────────────

export interface PendingReservation {
    id: string;
    groupId: string | null;
    createdAt: Date | null;
    start: Date;
    end: Date;
}

/** Demande sans réponse : une réservation, ou les créneaux à venir d'une série. */
export interface PendingRequest extends WaitingRequest {
    key: string;
    /** Réservation ou série désignée. */
    target: { column: 'id' | 'recurrenceGroupId'; value: string };
    /** Attend depuis 48 heures, ou commence au plus tard demain. */
    due: boolean;
    /** Commence au plus tard demain : ne peut pas attendre le contrôle suivant. */
    urgent: boolean;
}

/**
 * Regroupe les réservations en attente non commencées, triées par début. `reopened` : dernier changement
 * de dates connu par réservation ; l'attente repart de là, et un créneau de série modifié se suit alors seul.
 */
export function toPendingRequests(rows: PendingReservation[], reopened: ReadonlyMap<string, Date>, now: Date): PendingRequest[] {
    const groups = new Map<string, { request: PendingRequest; since: number }>();
    for (const row of rows) {
        const since = reopened.get(row.id);
        const series = !since && row.groupId;
        const target: PendingRequest['target'] = series
            ? { column: 'recurrenceGroupId', value: series }
            : { column: 'id', value: row.id };
        const key = `reservation-waiting:${target.value}:${since?.toISOString() ?? 'created'}`;
        const waitingSince = (since ?? row.createdAt ?? now).getTime();
        const group = groups.get(key);
        if (group) {
            group.request.slots = (group.request.slots ?? 0) + 1;
            group.request.end = row.end;
            group.since = Math.min(group.since, waitingSince);
        } else {
            groups.set(key, {
                request: { key, target, start: row.start, end: row.end, ...(series ? { slots: 1 } : {}), due: false, urgent: false },
                since: waitingSince,
            });
        }
    }
    const tomorrow = addDays(parisDay(now), 1);
    return Array.from(groups.values(), ({ request, since }) => {
        const urgent = parisDay(request.start) <= tomorrow;
        return { ...request, urgent, due: urgent || now.getTime() - since >= RESERVATION_WAITING_HOURS * 3_600_000 };
    });
}

// ── N39 ──────────────────────────────────────────────────────────

export interface ExpenseStep {
    key: string;
    /** Rôles qui peuvent agir à cette étape. */
    roles: string[];
    /** Notification d'origine de l'étape : le rappel part par mail aux mêmes personnes. */
    step: 'expense-submitted' | 'expense-awaiting-president' | 'expense-to-pay';
    action: 'toValidate' | 'toPay';
    /** À cette étape depuis au moins 7 jours. */
    due: boolean;
    since: Date;
}

/**
 * Étape en cours d'une note, ou `null` si elle n'attend personne ou si sa date d'entrée est inconnue.
 * Une note de l'ancien circuit (v1) n'a pas d'étape « responsable d'activité » : seul le président la valide.
 */
export function expenseStep(row: Record<string, unknown>, today: string): ExpenseStep | null {
    const paying = row.status === 'en_attente_paiement';
    const stage = validationStage(row.status, row.workflowVersion);
    if (!paying && !stage) return null;
    const since = parseDbDate(paying ? row.validatedAt : stage === 'president' ? row.respoValidatedAt : row.submittedAt);
    if (!since) return null;
    return {
        key: `expense-waiting:${row.id}:${row.status}:${since.toISOString()}`,
        roles: paying ? [ROLES.TRESORIER] : stage === 'respo' ? [ROLES.RESPO, ROLES.PRESIDENT] : [ROLES.PRESIDENT],
        step: paying ? 'expense-to-pay' : stage === 'respo' ? 'expense-submitted' : 'expense-awaiting-president',
        action: paying ? 'toPay' : 'toValidate',
        due: addDays(parisDay(since), EXPENSE_WAITING_DAYS) <= today,
        since,
    };
}
