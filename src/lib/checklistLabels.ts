/**
 * Libellés de checklist figés avec chaque sortie (`Trip.checklistOutLabels` / `checklistInLabels`).
 *
 * `Trip.checklistOut` / `checklistIn` ne portent que `{ <id du point>: <coché> }`. Le libellé lu en
 * base au moment de l'enregistrement est conservé à côté, `{ <id du point>: <libellé> }`, pour que
 * renommer ou supprimer un point ne change rien à ce que l'on relit d'une sortie passée.
 */
import type { Transaction } from '@libsql/client';

export const DELETED_CHECKLIST_ITEM_LABEL = 'Point supprimé';

export interface ChecklistEntry {
    id: string;
    label: string;
    checked: boolean;
}

/**
 * Libellés à enregistrer avec une réponse, lus dans la transaction qui écrit la sortie et limités
 * aux points du véhicule. Un point inconnu (supprimé pendant la saisie, autre véhicule) est omis,
 * sans jamais refuser la sortie. `null` quand il n'y a aucun libellé à conserver.
 */
export async function freezeChecklistLabels(
    tx: Pick<Transaction, 'execute'>,
    vehicleId: string,
    answers: Record<string, boolean> | null | undefined,
): Promise<string | null> {
    if (!answers || Object.keys(answers).length === 0) return null;

    const { rows } = await tx.execute({
        sql: `SELECT id, label FROM "VehicleChecklistItem" WHERE vehicleId = ? ORDER BY "order" ASC, createdAt ASC`,
        args: [vehicleId],
    });
    const labels = rows
        .filter(r => Object.hasOwn(answers, String(r.id)))
        .map(r => [String(r.id), String(r.label)] as const);

    return labels.length > 0 ? JSON.stringify(Object.fromEntries(labels)) : null;
}

function parseRecord(json: string | null | undefined): Record<string, unknown> | null {
    if (!json) return null;
    try {
        const value: unknown = JSON.parse(json);
        return value !== null && typeof value === 'object' && !Array.isArray(value)
            ? value as Record<string, unknown>
            : null;
    } catch {
        return null;
    }
}

function labelIn(labels: Record<string, unknown> | null, id: string): string | null {
    const label = labels && Object.hasOwn(labels, id) ? labels[id] : null;
    return typeof label === 'string' ? label : null;
}

/**
 * Checklist d'une sortie telle qu'on la relit : seuls les points de la réponse enregistrée, chacun
 * avec son libellé figé, à défaut le libellé actuel, à défaut « Point supprimé ».
 * `null` = pas de checklist enregistrée (réponse absente, vide ou illisible).
 *
 * @param answersJson `Trip.checklistOut` ou `Trip.checklistIn`
 * @param frozenLabelsJson `Trip.checklistOutLabels` ou `Trip.checklistInLabels`
 * @param currentLabels libellés actuels des points du véhicule, par identifiant
 */
export function readChecklist(
    answersJson: string | null | undefined,
    frozenLabelsJson: string | null | undefined,
    currentLabels: Record<string, string>,
): ChecklistEntry[] | null {
    const answers = parseRecord(answersJson);
    if (!answers || Object.keys(answers).length === 0) return null;

    const frozen = parseRecord(frozenLabelsJson);
    return Object.entries(answers).map(([id, checked]) => ({
        id,
        label: labelIn(frozen, id) ?? labelIn(currentLabels, id) ?? DELETED_CHECKLIST_ITEM_LABEL,
        checked: checked === true,
    }));
}
