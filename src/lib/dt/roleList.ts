import { ROLES } from '@/lib/roles';

/**
 * Présence BRUTE du rôle DT dans une liste de rôles STOCKÉE (CSV `UserUL.roles`, rôles
 * globaux). Donnée, pas décision d'accès : n'exempte pas INACTIF et n'autorise rien. À
 * n'utiliser que pour comparer des attributions (diff avant/après) ou construire le
 * sélecteur de DT ; les droits passent par `canManageDtRole` / `hasDTRole` (`@/lib/roles`).
 */
export function listsDtRole(roles: string[]): boolean {
    // eslint-disable-next-line no-restricted-syntax -- manipulation de donnée de rôles, pas d'autorisation
    return roles.includes(ROLES.DT);
}
