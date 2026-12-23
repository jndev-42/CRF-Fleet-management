/**
 * Qui reçoit le mail d'une notification adressée à des rôles — module pur.
 *
 * L'appli et le push préviennent tous les rôles concernés ; le mail ne part qu'au responsable de la
 * fonction. Si l'UL n'en a pas, il part au rang suivant : quelqu'un qui peut agir, ou décider.
 * Une notification absente d'ici part par mail aux mêmes personnes que dans l'appli.
 */
import { ROLES, type Role } from '@/lib/roles';
import type { MailNoticeKind } from './notices';

export interface MailAudience {
    /** Du responsable désigné au dernier recours ; `ADMIN` couvre aussi SUPER_ADMIN. */
    ranks: readonly Role[][];
    /** L'auteur ne peut pas traiter sa propre demande : seul responsable, il laisse la place au rang suivant. */
    authorCannotAct?: true;
}

const VEHICLES: MailAudience = { ranks: [[ROLES.RESP_VEHICULE], [ROLES.PRESIDENT], [ROLES.ADMIN]] };
const PRESIDENT_STEP: MailAudience = { ranks: [[ROLES.PRESIDENT], [ROLES.SUPER_ADMIN]] };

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
    // Seuls le président et le super admin peuvent valider à la place du responsable d'activité.
    'expense-submitted': { ranks: [[ROLES.RESPO], ...PRESIDENT_STEP.ranks], authorCannotAct: true },
    'expense-awaiting-president': PRESIDENT_STEP,
    // Seul le super admin peut payer à la place du trésorier.
    'expense-to-pay': { ranks: [[ROLES.TRESORIER], [ROLES.SUPER_ADMIN]] },
};

export const mailAudience = (kind: MailNoticeKind): MailAudience | undefined => AUDIENCES[kind];
