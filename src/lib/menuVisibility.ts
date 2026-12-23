import { canManageInventory, canManageMissionReports, canManageUniforms, isAdminOrAbove, isSuperAdmin } from './roles';
import type { UlOptionalFeature } from './ul-features';

/**
 * Visibilités possibles d'un menu (table `MenuSetting`).
 *
 * Source unique : la route PATCH, l'onglet d'administration et le contrôle
 * d'affichage lisent cette liste — une valeur ajoutée ici sans migration de la
 * contrainte CHECK de `MenuSetting` ferait échouer l'écriture en base
 * (cf. `scripts/update-menu-settings.ts`).
 */
export const MENU_VISIBILITIES = ['available', 'admin_only', 'super_admin_only', 'disabled'] as const;

export type MenuVisibility = (typeof MENU_VISIBILITIES)[number];

/** Menus dont la visibilité est réglable depuis Administration → Menus. */
export const MENU_KEYS = ['expenses', 'stats', 'inventory', 'missions', 'uniforms'] as const;

export type MenuKey = (typeof MENU_KEYS)[number];

/**
 * Le réglage de visibilité autorise-t-il ce compte à voir le menu ?
 *
 * Ne remplace pas les conditions de rôle propres à chaque menu (ex. Inventaire
 * réservé aux gestionnaires) : il s'y ajoute. Les prédicats de `roles.ts`
 * refusent déjà tout compte INACTIF.
 */
export function canSeeMenu(visibility: MenuVisibility, roles: string[]): boolean {
    switch (visibility) {
        case 'disabled': return false;
        case 'super_admin_only': return isSuperAdmin(roles);
        case 'admin_only': return isAdminOrAbove(roles);
        default: return true;
    }
}

/**
 * Menu Uniformes : comme `canSeeMenu`, mais « Admin uniquement » accepte aussi le
 * responsable uniforme (`canManageUniforms`), qui a sur ce module les droits d'un
 * admin. Les autres menus ne sont pas concernés.
 */
export function canSeeUniformsMenu(visibility: MenuVisibility, roles: string[]): boolean {
    if (visibility === 'admin_only') return canManageUniforms(roles);
    return canSeeMenu(visibility, roles);
}

/**
 * Menu Inventaire : comme `canSeeMenu`, mais « Admin uniquement » accepte aussi le
 * responsable inventaire (`canManageInventory`), qui a sur ce module les droits d'un
 * admin. Les autres menus ne sont pas concernés.
 */
export function canSeeInventoryMenu(visibility: MenuVisibility, roles: string[]): boolean {
    if (visibility === 'admin_only') return canManageInventory(roles);
    return canSeeMenu(visibility, roles);
}

/**
 * Menu Missions : comme `canSeeMenu`, mais « Admin uniquement » accepte aussi le
 * responsable mission (`canManageMissionReports`), qui a sur les comptes rendus
 * les droits d'un admin.
 */
export function canSeeMissionsMenu(visibility: MenuVisibility, roles: string[]): boolean {
    if (visibility === 'admin_only') return canManageMissionReports(roles);
    return canSeeMenu(visibility, roles);
}

/** Aiguille une fonctionnalité optionnelle vers sa règle de visibilité globale `MenuSetting`. */
export function canSeeFeatureMenu(
    feature: UlOptionalFeature,
    visibility: MenuVisibility,
    roles: string[],
): boolean {
    switch (feature) {
        case 'expenses': return canSeeMenu(visibility, roles);
        case 'missions': return canSeeMissionsMenu(visibility, roles);
        case 'inventory': return canSeeInventoryMenu(visibility, roles);
        case 'uniforms': return canSeeUniformsMenu(visibility, roles);
    }
}
