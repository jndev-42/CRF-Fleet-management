/**
 * Catégories des notifications par mail — module pur, partagé par le serveur et les réglages.
 *
 * `roles` : qui voit la catégorie dans ses réglages (tableau « Catégories de mail » du catalogue des
 * notifications) ; `all` pour tout compte. L'ordre est celui de l'affichage.
 */
import { ROLES, type Role } from '@/lib/roles';

export const MAIL_CATEGORIES = ['reservations', 'expenses', 'papers', 'vehicles', 'missions', 'inventory'] as const;
export type MailCategory = (typeof MAIL_CATEGORIES)[number];

const DEFINITIONS: Record<MailCategory, { label: string; roles: readonly Role[] | 'all' }> = {
    reservations: { label: 'Réservations', roles: 'all' },
    expenses: { label: 'Notes de frais', roles: 'all' },
    papers: { label: 'Papiers', roles: [ROLES.CHVL, ROLES.CHVPSP] },
    vehicles: {
        label: 'Véhicules',
        roles: [ROLES.ADMIN, ROLES.SUPER_ADMIN, ROLES.PRESIDENT, ROLES.RESP_VEHICULE, ROLES.DT],
    },
    missions: { label: 'Missions', roles: [ROLES.ADMIN, ROLES.SUPER_ADMIN, ROLES.RESP_MISSION] },
    inventory: { label: 'Inventaire', roles: [ROLES.ADMIN, ROLES.SUPER_ADMIN, ROLES.RESP_INVENTAIRE] },
};

export const mailCategoryLabel = (category: MailCategory): string => DEFINITIONS[category].label;

/** Catégories proposées à un compte, d'après les rôles qu'il porte dans l'ensemble de ses UL. */
export function visibleMailCategories(heldRoles: readonly string[]): MailCategory[] {
    return MAIL_CATEGORIES.filter(category => {
        const { roles } = DEFINITIONS[category];
        return roles === 'all' || roles.some(role => heldRoles.includes(role));
    });
}
