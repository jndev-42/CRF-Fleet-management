import { NextResponse } from 'next/server';
import { isSuperAdmin } from '@/lib/roles';

/**
 * Réponse 401 générique (pas de session active).
 * Corps canonique repris de src/app/api/CLAUDE.md — passer un message
 * uniquement pour les cas déjà spécifiques (ex. session invalide après impersonation).
 */
export function unauthorizedResponse(message = 'Non authentifié'): NextResponse {
    return NextResponse.json({ error: message }, { status: 401 });
}

/**
 * Réponse 403 générique (rôle insuffisant).
 * Corps canonique repris de src/app/api/CLAUDE.md — passer un message
 * pour les refus avec une raison métier précise (ex. "Seul un responsable peut...").
 */
export function forbiddenResponse(message = 'Interdit'): NextResponse {
    return NextResponse.json({ error: message }, { status: 403 });
}

/**
 * Cloisonnement UL : `true` si la session n'a PAS le droit d'agir sur une ressource
 * rattachée à `resourceUlId`.
 *
 * **Pourquoi un helper et non `session.user.ulId !== row.ulId` en ligne.** L'égalité
 * brute fait matcher deux sentinelles identiques : une session dont l'`ulId` est vide
 * ou épinglé au placeholder `'default'` « appartiendrait » à toute ressource portant la
 * même valeur. Le refus doit donc précéder la comparaison, et tenir à un seul endroit —
 * la version recopiée s'était déjà dégradée sur trois routes de maintenance.
 * Précédent : `api/vehicles/route.ts` refuse la même valeur avant de filtrer la liste.
 *
 * SUPER_ADMIN est exempté : son périmètre est multi-UL par définition.
 *
 * **DT active.** Une session de DT porte `dtUlIds` (ids des UL de la DT, UL d'appui comprise,
 * `session.user.dtUlIds`, vide hors DT) : une ressource dont l'UL y figure est dans le
 * périmètre. Hors DT (liste absente ou vide) le comportement est strictement inchangé.
 * Le périmètre ne dépasse jamais la DT de la session : une UL d'une autre DT reste dehors.
 *
 * Le code de refus reste au choix de l'appelant : 403 quand l'existence de la ressource
 * est déjà connue de l'appelant (routes de maintenance, gardées par `isAdminOrAbove`),
 * 404 quand le refus doit être indiscernable d'un identifiant inconnu (`POST /api/trips`,
 * ouvert à tout compte authentifié — un 403 y serait un oracle d'état de flotte).
 */
export function isOutsideUl(
    roles: string[],
    sessionUlId: unknown,
    resourceUlId: unknown,
    dtUlIds?: readonly string[] | null,
): boolean {
    if (isSuperAdmin(roles)) return false;
    if (!sessionUlId || sessionUlId === 'default') return true;
    if (dtUlIds && dtUlIds.length > 0) {
        return typeof resourceUlId !== 'string' || !dtUlIds.includes(resourceUlId);
    }
    return sessionUlId !== resourceUlId;
}

/**
 * Cloisonnement d'un VÉHICULE : comme `isOutsideUl` sur `vehicle.ulId`, plus l'UL
 * attributaire (`Vehicle.assignedUlId`, véhicule propre d'une DT confié à une UL) qui
 * gère le véhicule au quotidien. `true` si la session n'a PAS le droit d'agir.
 *
 * Une session sans UL exploitable (vide ou `'default'`) ne correspond jamais à
 * l'attribution, même si `assignedUlId` portait la même sentinelle.
 *
 * Ne pas utiliser pour `DELETE /api/vehicles/[id]` ni `PATCH /api/vehicles/[id]/assignment` :
 * ces deux routes refusent l'UL attributaire (403).
 */
export function isOutsideVehicleAccess(
    roles: string[],
    sessionUlId: unknown,
    vehicleUlId: unknown,
    assignedUlId: unknown,
    dtUlIds?: readonly string[] | null,
): boolean {
    if (!isOutsideUl(roles, sessionUlId, vehicleUlId, dtUlIds)) return false;
    return !isAssignedUlSession(sessionUlId, assignedUlId);
}

/** La session est-elle l'UL attributaire du véhicule ? (UL de session valide et égale à `assignedUlId`). */
export function isAssignedUlSession(sessionUlId: unknown, assignedUlId: unknown): boolean {
    return typeof sessionUlId === 'string' && sessionUlId !== '' && sessionUlId !== 'default'
        && typeof assignedUlId === 'string' && sessionUlId === assignedUlId;
}

/**
 * Condition SQL « véhicule de l'UL » : propre à l'UL ou attribué à l'UL par sa DT.
 * Une seule copie de la condition pour toutes les requêtes « véhicules de mon UL » :
 * un oubli ferait disparaître un véhicule attribué d'un écran. Les vues multi-UL (DT)
 * gardent leur filtre sur `ulId` seul (jamais de doublon).
 */
export function vehicleUlScope(alias: string | null, ulId: string): { sql: string; args: string[] } {
    const p = alias ? `${alias}.` : '';
    return { sql: `(${p}ulId = ? OR ${p}assignedUlId = ?)`, args: [ulId, ulId] };
}
