import { Check, CircleCheck, CircleX, Hourglass, Pencil, type LucideIcon } from 'lucide-react';
import StatusBadge, { type StatusTone } from '@/components/ui/StatusBadge';
import { validationStage, canSignStage, signsBothSteps, type ValidationStage } from '@/lib/expenses/workflow';
import { isPresident, isSuperAdmin } from '@/lib/roles';
import type { ExpenseReport } from './types';

/**
 * Action de validation proposée à l'utilisateur sur une note, ou `null`.
 *
 * Mêmes règles que la route PATCH : étape en attente, rôle à cette étape, et
 * jamais sur sa propre note (décision D2). `combined` : le président signe à la
 * place du responsable d'activité, et valide les deux étapes d'un coup.
 */
export function signingActionFor(
    report: Pick<ExpenseReport, 'status' | 'workflowVersion' | 'userId'>,
    userRoles: string[],
    currentUserId: string | undefined,
): { stage: ValidationStage; combined: boolean } | null {
    if (!currentUserId || report.userId === currentUserId) return null;
    const stage = validationStage(report.status, report.workflowVersion);
    if (!stage || !canSignStage(userRoles, stage)) return null;
    return { stage, combined: signsBothSteps(userRoles, stage) };
}

/**
 * Peut créer une note de frais à son nom. Un président ne le peut pas (il valide
 * celles de son UL) ; le super admin n'est jamais bloqué. Même règle que POST /api/expenses.
 */
export function canCreateExpense(userRoles: string[]): boolean {
    return !(isPresident(userRoles) && !isSuperAdmin(userRoles));
}

/** Libellé du bouton de validation selon l'action proposée. */
export function validateLabel(action: { combined: boolean }): string {
    return action.combined ? 'Signer pour le responsable et valider' : 'Valider';
}

export function formatDate(isoString: string) {
    try {
        return new Date(isoString).toLocaleDateString('fr-FR', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    } catch {
        return isoString;
    }
}

/** Étape d'une note de frais : violet tant qu'elle attend quelqu'un, vert une fois validée ou payée. */
const STATUS_BADGES: Record<ExpenseReport['status'], { tone: StatusTone; icon: LucideIcon; label: string }> = {
    brouillon: { tone: 'neutre', icon: Pencil, label: 'Brouillon' },
    soumis: { tone: 'attente', icon: Hourglass, label: 'Soumis' },
    valide_respo: { tone: 'succes', icon: Check, label: 'Validée par le responsable' },
    en_attente_paiement: { tone: 'attente', icon: Hourglass, label: 'En attente de paiement' },
    traité: { tone: 'succes', icon: CircleCheck, label: 'Traitée' },
    refusé: { tone: 'danger', icon: CircleX, label: 'Refusé' },
};

export function getStatusBadge(status: ExpenseReport['status']) {
    const { tone, icon, label } = STATUS_BADGES[status];
    return <StatusBadge tone={tone} icon={icon}>{label}</StatusBadge>;
}
