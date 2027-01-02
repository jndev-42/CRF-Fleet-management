/**
 * Textes des notifications par mail — module pur.
 *
 * Un mail passe par un compte Gmail personnel : il ne porte que le type de notification, le
 * véhicule, des dates, des articles de stock et des nombres. Jamais un nom de personne, un
 * montant, un motif, un titre de tâche, un nom de mission ni un texte saisi librement. Ce sont
 * les types ci-dessous qui le garantissent : une notification n'a de champ que pour ses données
 * autorisées, et le titre ou le message du push n'arrivent jamais ici.
 *
 * Ajouter une notification : une entrée dans `NoticeData`, une dans `NOTICES`.
 */
import { buildDesinfDigestMessage, buildStockDigestMessage, DESINF_DIGEST_TITLE, formatFrDay, type DesinfAlert, type StockDigest } from '@/lib/alerts/detect';
import { EXPENSE_WAITING_DAYS } from '@/lib/alerts/reminders';
import { buildControlsDigestMessage, CONTROLS_DIGEST_TITLE, type ControlsDigest } from '@/lib/alerts/controls';
import { CONTROL_TYPE_TASK_LABELS, type ControlType } from '@/lib/fleetTracking/controls';
import type { MailCategory } from './categories';

/** `action` : déclenchée par un utilisateur ; `scheduled` : par une tâche planifiée (`/api/cron/*`). */
export type MailOrigin = 'action' | 'scheduled';

type NoData = Record<never, never>;
interface VehicleData { vehicle: string }
interface PeriodData extends VehicleData { start: Date; end: Date }
/** Échéance au format `YYYY-MM-DD`. */
interface DueData extends VehicleData { dueDate: string }
/** Premier jour où l'emprunt est refusé, au format `YYYY-MM-DD`. */
interface BlockData { blockDate: string }

/** État d'une réservation annoncé au chauffeur ; `reopened` : validée, puis remise en attente. */
export type ReservationState = 'validated' | 'pending' | 'reopened';

/** Phrase d'état, commune au mail et au texte de l'appli. */
export const RESERVATION_STATE_TEXT: Record<ReservationState, string> = {
    validated: 'Elle est validée.',
    pending: 'Elle est en attente de validation.',
    reopened: 'Elle est repassée en attente de validation.',
};

/** Demande en attente ; `slots` : créneaux à venir d'une série, absent pour une réservation simple. */
export interface WaitingRequest { start: Date; end: Date; slots?: number }

/** Données autorisées de chaque notification (N1 à N44 du catalogue). */
interface NoticeData {
    /** N1 */ 'reservation-requested': PeriodData;
    /** N2 */ 'recurrence-requested': VehicleData & { slots: number };
    /** N3 */ 'reservation-validated': PeriodData;
    /** N4 */ 'recurrence-validated': VehicleData & { slots: number; skipped: number };
    /** N5 */ 'reservation-cancelled': PeriodData;
    /** N6 */ 'recurrence-cancelled': PeriodData & { slots: number };
    /** N7 */ 'expense-submitted': NoData;
    /** N8 */ 'expense-awaiting-president': NoData;
    /** N9 */ 'expense-to-pay': NoData;
    /** N10 */ 'expense-approved-by-manager': NoData;
    /** N11 */ 'expense-approved': { awaitingPayment: boolean };
    /** N12 */ 'expense-rejected': NoData;
    /** N13 */ 'expense-paid': NoData;
    /** N14 */ 'checkout-data-corrected': VehicleData;
    /** N15 */ 'checkout-incident': VehicleData;
    /** N16 */ 'checkin-incident': VehicleData;
    /** N17 */ 'incident-declared': VehicleData;
    /** N18 */ 'vehicle-metrics-updated': VehicleData;
    /** N19 */ 'suspicious-use': VehicleData & { distanceKm: number };
    /** N20 */ 'task-assigned': NoData;
    /** N21 */ 'desinfection-soon': DueData;
    /** N22 */ 'desinfection-overdue': DueData;
    /** N21 et N22, plusieurs véhicules d'une UL */ 'desinfection-digest': { alerts: DesinfAlert[] };
    /** N23 */ 'mission-incident': NoData;
    /** N24 */ 'stock-digest': { digest: StockDigest };
    /** N25 */ 'reservation-assigned': PeriodData & { state: ReservationState };
    /** N25, série */ 'recurrence-assigned': PeriodData & { slots: number; state: ReservationState };
    /** N26 */ 'reservation-modified': PeriodData & { state: ReservationState };
    /** N27 */ 'reservation-withdrawn': PeriodData;
    /** N28 */ 'reservation-to-revalidate': PeriodData;
    /** N29 */ 'papers-expired': BlockData;
    /** N30 */ 'papers-block-soon': BlockData & { daysLeft: number };
    /** N31 */ 'papers-blocked': BlockData;
    /** N32 */ 'papers-validated': NoData;
    /** N42 */ 'papers-revoked': BlockData;
    /** N33 et N34, un seul résumé */ 'controls-digest': { digest: ControlsDigest };
    /** N35 */ 'task-due-tomorrow': { count: number; dueDate: string };
    /** N36 */ 'appointment-tomorrow': { date: string; appointments: { vehicle: string; controlType: ControlType }[] };
    /** N37 */ 'vehicle-not-returned': VehicleData & { end: Date };
    /** N38 */ 'reservation-waiting': VehicleData & { requests: WaitingRequest[] };
    /** N39 */ 'expense-waiting': { toValidate: number; toPay: number };
    /** N40 */ 'expense-no-treasurer': NoData;
    /** N40, rappel */ 'expense-waiting-no-treasurer': { count: number };
    /** N41 */ 'mission-report-created': NoData;
    /** N43 */ 'mechanical-check-issues': VehicleData;
    /** N44 */ 'mechanical-check-skipped': VehicleData;
}

export type MailNoticeKind = keyof NoticeData;

/** Notification à envoyer par mail : son type et ses seules données autorisées. */
export type MailNotice = { [K in MailNoticeKind]: { kind: K } & NoticeData[K] }[MailNoticeKind];

export interface MailText {
    subject: string;
    sentence: string;
}

interface NoticeDefinition<K extends MailNoticeKind> {
    category: MailCategory;
    origin: MailOrigin;
    text: (data: NoticeData[K]) => MailText;
}

const frDate = (date: Date) => date.toLocaleDateString('fr-FR', {
    timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', year: 'numeric',
});
const period = ({ start, end }: { start: Date; end: Date }) => `du ${frDate(start)} au ${frDate(end)}`;
const PAPERS_WHERE = 'Présentez-les à votre DLUS/DLAS ou à votre bureau local.';
const NO_TREASURER = "mais aucun trésorier n'est défini dans l'unité locale. Il faut en définir un dans la gestion des utilisateurs.";
const slotCount = (count: number) => `${count} créneau${count > 1 ? 'x' : ''}`;

/** Éléments nommés dans un message ; au-delà, leur nombre. */
const MAX_LISTED = 4;
export function shortList(items: string[]): string {
    const rest = items.length - MAX_LISTED;
    return `${items.slice(0, MAX_LISTED).join(', ')}${rest > 0 ? ` et ${rest} autre${rest > 1 ? 's' : ''}` : ''}`;
}

const NOTICES: { [K in MailNoticeKind]: NoticeDefinition<K> } = {
    'reservation-requested': {
        category: 'reservations', origin: 'action',
        text: d => ({
            subject: 'Demande de réservation à valider',
            sentence: `Une demande de réservation de ${d.vehicle}, ${period(d)}, attend une validation.`,
        }),
    },
    'recurrence-requested': {
        category: 'reservations', origin: 'action',
        text: d => ({
            subject: 'Demande de réservation récurrente à valider',
            sentence: `Une demande de réservation récurrente de ${d.vehicle} (${slotCount(d.slots)}) attend une validation.`,
        }),
    },
    'reservation-validated': {
        category: 'reservations', origin: 'action',
        text: d => ({
            subject: 'Réservation validée',
            sentence: `Votre réservation de ${d.vehicle}, ${period(d)}, a été validée.`,
        }),
    },
    'recurrence-validated': {
        category: 'reservations', origin: 'action',
        text: d => {
            const validated = `${slotCount(d.slots)} de votre réservation récurrente de ${d.vehicle} ${d.slots > 1 ? 'ont été validés' : 'a été validé'}.`;
            const skipped = `${slotCount(d.skipped)} en conflit ${d.skipped > 1 ? 'ont été ignorés' : 'a été ignoré'}.`;
            return {
                subject: 'Réservations récurrentes validées',
                sentence: d.skipped > 0 ? `${validated} ${skipped}` : validated,
            };
        },
    },
    'reservation-cancelled': {
        category: 'reservations', origin: 'action',
        text: d => ({
            subject: 'Réservation annulée',
            sentence: `Votre réservation de ${d.vehicle}, ${period(d)}, a été annulée.`,
        }),
    },
    'recurrence-cancelled': {
        category: 'reservations', origin: 'action',
        text: d => ({
            subject: 'Réservation récurrente annulée',
            sentence: `${slotCount(d.slots)} de votre réservation récurrente de ${d.vehicle}, ${period(d)}, ${d.slots > 1 ? 'ont été annulés' : 'a été annulé'}.`,
        }),
    },
    'expense-submitted': {
        category: 'expenses', origin: 'action',
        text: () => ({
            subject: 'Note de frais à valider',
            sentence: 'Une note de frais attend votre validation.',
        }),
    },
    'expense-awaiting-president': {
        category: 'expenses', origin: 'action',
        text: () => ({
            subject: 'Note de frais à valider',
            sentence: "Une note de frais validée par le responsable d'activité attend votre validation.",
        }),
    },
    'expense-to-pay': {
        category: 'expenses', origin: 'action',
        text: () => ({
            subject: 'Note de frais à payer',
            sentence: 'Une note de frais validée attend son paiement.',
        }),
    },
    'expense-approved-by-manager': {
        category: 'expenses', origin: 'action',
        text: () => ({
            subject: 'Note de frais validée par le responsable',
            sentence: "Votre note de frais a été validée par le responsable d'activité. Elle attend la validation du président.",
        }),
    },
    'expense-approved': {
        category: 'expenses', origin: 'action',
        text: d => ({
            subject: 'Note de frais validée',
            sentence: `Votre note de frais a été validée.${d.awaitingPayment ? ' Elle attend son paiement.' : ''}`,
        }),
    },
    'expense-rejected': {
        category: 'expenses', origin: 'action',
        text: () => ({
            subject: 'Note de frais refusée',
            sentence: "Votre note de frais a été refusée. Le motif est dans l'appli.",
        }),
    },
    'expense-paid': {
        category: 'expenses', origin: 'action',
        text: () => ({
            subject: 'Note de frais payée',
            sentence: 'Votre note de frais a été payée.',
        }),
    },
    'checkout-data-corrected': {
        category: 'vehicles', origin: 'action',
        text: d => ({
            subject: `Données à vérifier : ${d.vehicle}`,
            sentence: `Le kilométrage ou le niveau de ${d.vehicle} a été corrigé à la prise du véhicule.`,
        }),
    },
    'checkout-incident': {
        category: 'vehicles', origin: 'action',
        text: d => ({
            subject: `Incident signalé : ${d.vehicle}`,
            sentence: `Un incident a été signalé à la prise de ${d.vehicle}.`,
        }),
    },
    'checkin-incident': {
        category: 'vehicles', origin: 'action',
        text: d => ({
            subject: `Incident signalé : ${d.vehicle}`,
            sentence: `Un incident a été signalé au retour de ${d.vehicle}.`,
        }),
    },
    // Ni accident ni amende : avec la date et le véhicule, la nature désignerait parfois le chauffeur.
    'incident-declared': {
        category: 'vehicles', origin: 'action',
        text: d => ({
            subject: `Déclaration d'incident : ${d.vehicle}`,
            sentence: `Une déclaration d'incident a été envoyée pour ${d.vehicle}.`,
        }),
    },
    'vehicle-metrics-updated': {
        category: 'vehicles', origin: 'action',
        text: d => ({
            subject: `Mise à jour de ${d.vehicle}`,
            sentence: `Le kilométrage ou le niveau de ${d.vehicle} a été modifié à la main.`,
        }),
    },
    'suspicious-use': {
        category: 'vehicles', origin: 'scheduled',
        text: d => ({
            subject: `Utilisation à vérifier : ${d.vehicle}`,
            sentence: `${d.vehicle} a parcouru ${Math.round(d.distanceKm)} km sans emprunt déclaré.`,
        }),
    },
    'task-assigned': {
        category: 'vehicles', origin: 'action',
        text: () => ({
            subject: 'Nouvelle tâche attribuée',
            sentence: 'Une tâche du suivi technique vous a été attribuée.',
        }),
    },
    'desinfection-soon': {
        category: 'vehicles', origin: 'scheduled',
        text: d => ({
            subject: `Désinfection bientôt due : ${d.vehicle}`,
            sentence: `La prochaine désinfection de ${d.vehicle} est à faire avant le ${formatFrDay(d.dueDate)}.`,
        }),
    },
    'desinfection-overdue': {
        category: 'vehicles', origin: 'scheduled',
        text: d => ({
            subject: `Désinfection dépassée : ${d.vehicle}`,
            sentence: `La désinfection de ${d.vehicle} devait être faite avant le ${formatFrDay(d.dueDate)}.`,
        }),
    },
    'desinfection-digest': {
        category: 'vehicles', origin: 'scheduled',
        text: d => ({
            subject: DESINF_DIGEST_TITLE,
            sentence: buildDesinfDigestMessage(d.alerts),
        }),
    },
    'mission-incident': {
        category: 'missions', origin: 'action',
        text: () => ({
            subject: 'Incident de mission déclaré',
            sentence: "Un incident de mission a été déclaré. Le détail est dans l'appli.",
        }),
    },
    'mission-report-created': {
        category: 'missions', origin: 'action',
        text: () => ({
            subject: 'Nouveau rapport de mission',
            sentence: "Un nouveau rapport de mission a été enregistré. Le détail est dans l'appli.",
        }),
    },
    'stock-digest': {
        category: 'inventory', origin: 'scheduled',
        text: d => ({
            subject: 'Inventaire : alertes du jour',
            sentence: buildStockDigestMessage(d.digest),
        }),
    },
    'reservation-assigned': {
        category: 'reservations', origin: 'action',
        text: d => ({
            subject: 'Réservation faite à votre nom',
            sentence: `Une réservation de ${d.vehicle}, ${period(d)}, a été faite à votre nom. ${RESERVATION_STATE_TEXT[d.state]}`,
        }),
    },
    'recurrence-assigned': {
        category: 'reservations', origin: 'action',
        text: d => ({
            subject: 'Réservation récurrente faite à votre nom',
            sentence: `Une réservation récurrente de ${d.vehicle} (${slotCount(d.slots)}), ${period(d)}, a été faite à votre nom. ${RESERVATION_STATE_TEXT[d.state]}`,
        }),
    },
    'reservation-modified': {
        category: 'reservations', origin: 'action',
        text: d => ({
            subject: 'Réservation modifiée',
            sentence: `Votre réservation de ${d.vehicle}, ${period(d)}, a été modifiée. ${RESERVATION_STATE_TEXT[d.state]}`,
        }),
    },
    'reservation-withdrawn': {
        category: 'reservations', origin: 'action',
        text: d => ({
            subject: 'Réservation retirée',
            sentence: `Vous n'êtes plus le chauffeur de la réservation de ${d.vehicle}, ${period(d)}.`,
        }),
    },
    'reservation-to-revalidate': {
        category: 'reservations', origin: 'action',
        text: d => ({
            subject: 'Réservation à revalider',
            sentence: `Les dates d'une réservation de ${d.vehicle} ont été modifiées. Elle va désormais ${period(d)} et attend une nouvelle validation.`,
        }),
    },
    'papers-expired': {
        category: 'papers', origin: 'scheduled',
        text: d => ({
            subject: 'Papiers à faire revalider',
            sentence: `Vos papiers doivent être revalidés. ${PAPERS_WHERE} Sans validation, vous ne pourrez plus emprunter de véhicule à partir du ${formatFrDay(d.blockDate)}.`,
        }),
    },
    'papers-block-soon': {
        category: 'papers', origin: 'scheduled',
        text: d => {
            const delay = `dans ${d.daysLeft} jour${d.daysLeft > 1 ? 's' : ''}`;
            return {
                subject: `Papiers : blocage ${delay}`,
                sentence: `Vos papiers ne sont toujours pas validés. ${PAPERS_WHERE} Sans validation, vous ne pourrez plus emprunter de véhicule ${delay}, à partir du ${formatFrDay(d.blockDate)}.`,
            };
        },
    },
    'papers-blocked': {
        category: 'papers', origin: 'scheduled',
        text: d => ({
            subject: 'Emprunt bloqué',
            sentence: `Vos papiers n'ont pas été validés à temps : vous ne pouvez plus emprunter de véhicule depuis le ${formatFrDay(d.blockDate)}. ${PAPERS_WHERE}`,
        }),
    },
    'papers-validated': {
        category: 'papers', origin: 'action',
        text: () => ({
            subject: 'Papiers validés',
            sentence: 'Vos papiers ont été validés. Vous pouvez emprunter un véhicule.',
        }),
    },
    'papers-revoked': {
        category: 'papers', origin: 'action',
        text: d => ({
            subject: 'Papiers à faire revalider',
            sentence: `La vérification de vos papiers a été annulée. ${PAPERS_WHERE} Sans validation, vous ne pourrez plus emprunter de véhicule à partir du ${formatFrDay(d.blockDate)}.`,
        }),
    },
    'controls-digest': {
        category: 'vehicles', origin: 'scheduled',
        text: d => ({
            subject: CONTROLS_DIGEST_TITLE,
            sentence: buildControlsDigestMessage(d.digest),
        }),
    },
    'task-due-tomorrow': {
        category: 'vehicles', origin: 'scheduled',
        text: d => (d.count > 1
            ? {
                subject: `${d.count} tâches pour demain`,
                sentence: `${d.count} tâches du suivi technique qui vous sont attribuées sont à faire pour demain, le ${formatFrDay(d.dueDate)}.`,
            }
            : {
                subject: 'Tâche pour demain',
                sentence: `Une tâche du suivi technique qui vous est attribuée est à faire pour demain, le ${formatFrDay(d.dueDate)}.`,
            }),
    },
    'appointment-tomorrow': {
        category: 'vehicles', origin: 'scheduled',
        text: d => ({
            subject: 'Rendez-vous garage demain',
            sentence: `Rendez-vous demain, le ${formatFrDay(d.date)} : ${shortList(d.appointments.map(a => `${a.vehicle} (${CONTROL_TYPE_TASK_LABELS[a.controlType]})`))}.`,
        }),
    },
    'vehicle-not-returned': {
        category: 'reservations', origin: 'scheduled',
        text: d => ({
            subject: `Véhicule non rendu : ${d.vehicle}`,
            sentence: `La réservation de ${d.vehicle} s'est terminée le ${frDate(d.end)}, mais le retour du véhicule n'est pas enregistré dans l'appli.`,
        }),
    },
    'reservation-waiting': {
        category: 'reservations', origin: 'scheduled',
        text: d => {
            if (d.requests.length > 1) {
                const requests = d.requests.map(r => `${period(r)}${r.slots === undefined ? '' : ` (${slotCount(r.slots)})`}`);
                return {
                    subject: 'Demandes de réservation sans réponse',
                    sentence: `${d.requests.length} demandes de réservation de ${d.vehicle} attendent toujours une validation : ${shortList(requests)}.`,
                };
            }
            const [request] = d.requests;
            const what = request.slots === undefined
                ? `La demande de réservation de ${d.vehicle}`
                : `La demande de réservation récurrente de ${d.vehicle} (${slotCount(request.slots)})`;
            return {
                subject: 'Demande de réservation sans réponse',
                sentence: `${what}, ${period(request)}, attend toujours une validation.`,
            };
        },
    },
    'expense-waiting': {
        category: 'expenses', origin: 'scheduled',
        text: d => {
            const line = (count: number, what: string) => (count === 0 ? [] : [
                `${count > 1 ? `${count} notes de frais attendent` : 'Une note de frais attend'} ${what} depuis au moins ${EXPENSE_WAITING_DAYS} jours.`,
            ]);
            return {
                subject: d.toValidate + d.toPay > 1 ? 'Notes de frais en attente' : 'Note de frais en attente',
                sentence: [
                    ...line(d.toValidate, 'votre validation'),
                    ...line(d.toPay, d.toPay > 1 ? 'leur paiement' : 'son paiement'),
                ].join(' '),
            };
        },
    },
    'expense-no-treasurer': {
        category: 'expenses', origin: 'action',
        text: () => ({
            subject: 'Note de frais en attente : trésorier à définir',
            sentence: `Une note de frais validée attend son paiement, ${NO_TREASURER}`,
        }),
    },
    'expense-waiting-no-treasurer': {
        category: 'expenses', origin: 'scheduled',
        text: d => ({
            subject: `${d.count > 1 ? 'Notes' : 'Note'} de frais en attente : trésorier à définir`,
            sentence: `${d.count > 1 ? `${d.count} notes de frais attendent leur` : 'Une note de frais attend son'} paiement depuis au moins ${EXPENSE_WAITING_DAYS} jours, ${NO_TREASURER}`,
        }),
    },
    'mechanical-check-issues': {
        category: 'vehicles', origin: 'action',
        text: d => ({
            subject: `Vérification mécanique : problème signalé (${d.vehicle})`,
            sentence: `La vérification mécanique mensuelle de ${d.vehicle} signale un ou plusieurs problèmes. Le détail est dans l'appli.`,
        }),
    },
    'mechanical-check-skipped': {
        category: 'vehicles', origin: 'action',
        text: d => ({
            subject: `Vérification mécanique non effectuée : ${d.vehicle}`,
            sentence: `La vérification mécanique mensuelle de ${d.vehicle} n'a pas été effectuée au retour.`,
        }),
    },
};

export const MAIL_NOTICE_KINDS = Object.keys(NOTICES) as MailNoticeKind[];

export interface ResolvedNotice extends MailText {
    category: MailCategory;
    origin: MailOrigin;
}

/** Catégorie, origine et texte d'une notification. */
export function resolveNotice<K extends MailNoticeKind>(notice: { kind: K } & NoticeData[K]): ResolvedNotice {
    const { category, origin, text } = NOTICES[notice.kind];
    return { category, origin, ...text(notice) };
}
