/**
 * Contrôles proches ou dépassés (N33 et N34 du catalogue) — module pur.
 *
 * Échéances, seuil de 30 jours et rendez-vous viennent de l'onglet Contrôles
 * (`fleetTracking/controls.ts`) : ici, seulement ce qui se signale, ses clés et son texte.
 * La désinfection a ses propres alertes (N21 et N22).
 */
import { CONTROL_SOON_DAYS, CONTROL_TYPE_TASK_LABELS, isControlOverdue, type ControlRow, type ControlType } from '@/lib/fleetTracking/controls';
import { formatFrDay } from './detect';

/** `soon` : N33 ; `overdue` : N34. */
export type ControlStage = 'soon' | 'overdue';

/** Contrôle cité dans un résumé. */
export interface ControlDue {
    vehicle: string;
    controlType: ControlType;
    /** `YYYY-MM-DD` ; `null` : révision atteinte au kilométrage avant sa date. */
    dueDate: string | null;
}

export interface ControlsDigest {
    overdue: ControlDue[];
    soon: ControlDue[];
}

export interface ControlAlert extends ControlDue {
    key: string;
    stage: ControlStage;
}

/**
 * Une clé par contrôle, étape et échéance : une nouvelle échéance relance le cycle. L'échéance d'une
 * révision est toujours sa date, même atteinte au kilométrage : elle ne bouge pas quand le véhicule roule.
 */
const controlKey = (stage: ControlStage, row: Pick<ControlRow, 'key' | 'dueDate'>) =>
    `control-${stage}:${row.key}:${row.dueDate}`;

/** Clés de l'échéance en cours d'un contrôle. */
export const controlCycleKeys = (row: Pick<ControlRow, 'key' | 'dueDate'>): string[] =>
    [controlKey('soon', row), controlKey('overdue', row)];

/** Contrôles suivis par ces alertes. */
export const isAlertedControl = (row: Pick<ControlRow, 'controlType'>): boolean => row.controlType !== 'DESINFECTION';

/**
 * Ce qui est vrai aujourd'hui et pas encore envoyé, dans l'ordre des lignes. Un rendez-vous à venir
 * tait « à prévoir », jamais « dépassé ».
 */
export function detectControlAlerts(rows: ControlRow[], today: string, sentKeys: ReadonlySet<string>): ControlAlert[] {
    return rows.filter(isAlertedControl).flatMap(row => {
        const overdue = isControlOverdue(row, today);
        if (!overdue && !(row.soon && row.state === 'TO_SCHEDULE')) return [];
        const stage: ControlStage = overdue ? 'overdue' : 'soon';
        const key = controlKey(stage, row);
        if (sentKeys.has(key)) return [];
        const byMileage = overdue && row.dueDate >= today;
        return [{ key, stage, vehicle: row.vehicle.name, controlType: row.controlType, dueDate: byMileage ? null : row.dueDate }];
    });
}

/**
 * Clés « dépassé » d'une révision qui ne l'est plus, à échéance égale : le kilométrage a été corrigé.
 * Sans les libérer, le vrai dépassement passerait sous silence.
 */
export function staleOverdueKeys(rows: ControlRow[], today: string, sentKeys: ReadonlySet<string>): string[] {
    return rows.filter(row => isAlertedControl(row) && !isControlOverdue(row, today))
        .map(row => controlKey('overdue', row))
        .filter(key => sentKeys.has(key));
}

export function toControlsDigest(alerts: ControlAlert[]): ControlsDigest {
    const pick = (stage: ControlStage): ControlDue[] => alerts.filter(a => a.stage === stage)
        .map(({ vehicle, controlType, dueDate }) => ({ vehicle, controlType, dueDate }));
    return { overdue: pick('overdue'), soon: pick('soon') };
}

/** Contrôles nommés par étape ; au-delà, leur nombre. Les deux listes tiennent ainsi dans un push. */
const MAX_LISTED_CONTROLS = 4;

function section(dues: ControlDue[], singular: string, plural: string): string[] {
    if (dues.length === 0) return [];
    const listed = dues.slice(0, MAX_LISTED_CONTROLS).map(d =>
        `${d.vehicle} (${CONTROL_TYPE_TASK_LABELS[d.controlType]}, ${d.dueDate ? formatFrDay(d.dueDate) : 'kilométrage atteint'})`);
    const rest = dues.length - listed.length;
    return [`${dues.length} ${dues.length > 1 ? plural : singular} : ${listed.join(', ')}${rest > 0 ? ` et ${rest} autre${rest > 1 ? 's' : ''}` : ''}.`];
}

/** Texte du résumé, commun à l'appli, au push et au mail. */
export function buildControlsDigestMessage({ overdue, soon }: ControlsDigest): string {
    return [
        ...section(overdue, 'contrôle dépassé', 'contrôles dépassés'),
        ...section(soon, `contrôle à prévoir sous ${CONTROL_SOON_DAYS} jours`, `contrôles à prévoir sous ${CONTROL_SOON_DAYS} jours`),
    ].join(' ');
}

export const CONTROLS_DIGEST_TITLE = 'Contrôles des véhicules : alertes du jour';
