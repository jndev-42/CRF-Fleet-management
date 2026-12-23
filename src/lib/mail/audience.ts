/**
 * Qui reçoit le mail d'une notification adressée à des rôles — module pur.
 *
 * L'appli et le push préviennent tous les rôles concernés ; le mail ne part qu'au responsable de la
 * fonction. Si l'UL n'en a pas, il part au rang suivant.
 * Une notification absente d'ici part par mail aux mêmes personnes que dans l'appli.
 */
import { ROLES, type Role } from '@/lib/roles';
import type { MailNoticeKind } from './notices';

export interface MailAudience {
    /** Du responsable désigné au dernier recours ; `ADMIN` couvre aussi SUPER_ADMIN, sauf `withoutSuperAdmins`. */
    ranks: readonly Role[][];
    /** Un super admin qui n'est pas aussi admin n'est jamais remplaçant. */
    withoutSuperAdmins?: true;
    /** L'auteur ne peut pas traiter sa propre demande : seul responsable, il laisse la place au rang suivant. */
    authorCannotAct?: true;
}

const VEHICLES: MailAudience = { ranks: [[ROLES.RESP_VEHICULE], [ROLES.PRESIDENT], [ROLES.ADMIN]] };
/**
 * Notes de frais : le remplaçant est le président, sinon l'admin, jamais le super admin (choix de JN).
 * Il relaie l'alerte sans pouvoir toujours agir : un admin ne valide ni ne paie, un président ne paie pas.
 */
const EXPENSE_BACKUPS: Role[][] = [[ROLES.PRESIDENT], [ROLES.ADMIN]];

const AUDIENCES: Partial<Record<MailNoticeKind, MailAudience>> = {
    'reservation-requested': VEHICLES,
    'recurrence-requested': VEHICLES,
    'reservation-to-revalidate': VEHICLES,
    'reservation-waiting': VEHICLES,
    'vehicle-not-returned': VEHICLES,
    'checkout-data-corrected': VEHICLES,
    'checkout-incident': VEHICLES,
    'checkin-incident': VEHICLES,
    'incident-declared': VEHICLES,
    'vehicle-metrics-updated': VEHICLES,
    'suspicious-use': VEHICLES,
    'desinfection-soon': VEHICLES,
    'desinfection-overdue': VEHICLES,
    'desinfection-digest': VEHICLES,
    'controls-digest': VEHICLES,
    'appointment-tomorrow': VEHICLES,
    'mission-incident': { ranks: [[ROLES.RESP_MISSION], [ROLES.ADMIN]] },
    'stock-digest': { ranks: [[ROLES.RESP_INVENTAIRE], [ROLES.ADMIN]] },
    'expense-submitted': { ranks: [[ROLES.RESPO], ...EXPENSE_BACKUPS], authorCannotAct: true, withoutSuperAdmins: true },
    'expense-awaiting-president': { ranks: EXPENSE_BACKUPS, withoutSuperAdmins: true },
    'expense-to-pay': { ranks: [[ROLES.TRESORIER], ...EXPENSE_BACKUPS], withoutSuperAdmins: true },
};

export const mailAudience = (kind: MailNoticeKind): MailAudience | undefined => AUDIENCES[kind];
