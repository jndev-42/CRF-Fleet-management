import type { User } from './types';

/** Périmètre affiché dans le tableau des utilisateurs. Confort d'affichage, pas un droit d'accès. */
export type UserScope = 'all' | 'mine' | 'none';

export const USER_SCOPES: { value: UserScope; label: string }[] = [
    { value: 'all', label: 'Tous les utilisateurs' },
    { value: 'mine', label: 'Seulement mon UL' },
    { value: 'none', label: 'Utilisateurs sans UL' },
];

/** `'default'` est un placeholder de session, pas une UL. */
export function realUlId(ulId: string | undefined): string | null {
    return ulId && ulId !== 'default' ? ulId : null;
}

/**
 * - `mine` : UL de rattachement seulement, pas les UL secondaires ;
 * - `none` : aucune UL, ni de rattachement ni secondaire.
 *
 * @param homeUlId  UL de rattachement affichée, qui peut être plus récente que `user`
 */
export function matchesScope(user: Pick<User, 'ulIds'>, homeUlId: string | undefined, scope: UserScope, activeUlId: string | null): boolean {
    if (scope === 'mine') return activeUlId !== null && homeUlId === activeUlId;
    if (scope === 'none') return !homeUlId && (user.ulIds ?? []).length === 0;
    return true;
}

/** Miroir de la règle serveur (`DELETE …/validate-papers`), hors rôle chauffeur et état des papiers. */
export function canRevokePapersOf(user: Pick<User, 'id' | 'ulIds'>, actor: { id: string | undefined; isSuperAdmin: boolean; activeUlId: string | null }): boolean {
    if (user.id === actor.id) return false;
    return actor.isSuperAdmin || (actor.activeUlId !== null && (user.ulIds ?? []).includes(actor.activeUlId));
}
