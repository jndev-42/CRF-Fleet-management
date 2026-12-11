import { isOutsideUl, isAssignedUlSession } from '@/lib/apiAuth';
import { getBackingDtId } from '@/lib/dt/backing';
import { ROLES } from '@/lib/roles';
import { driverOnlyRoles } from '@/lib/dt/driverRoles';

export interface DriverScope {
    /** `true` : la session n'a aucun droit sur cette ressource. */
    outside: boolean;
    /**
     * Rôles à utiliser pour toute décision métier sur cette ressource : ceux de la session,
     * ou seulement ceux de chauffeur quand l'accès ne vient que de l'exception DT.
     */
    roles: string[];
    /** `true` quand l'accès ne repose que sur l'exception « chauffeur / véhicule de DT ». */
    viaDtDriver: boolean;
}

/**
 * Périmètre d'un chauffeur éligible face à un véhicule d'UL d'appui (véhicule propre d'une
 * DT, CAP-8) : tout chauffeur CHVL / CHVPSP, de n'importe quelle UL, y est dans le périmètre
 * pour ses propres actions (fiche, réservation, prise). Pour tout autre véhicule, le
 * comportement d'`isOutsideUl` est inchangé.
 *
 * `assignedUlId` (facultatif) : l'UL attributaire d'un véhicule propre de DT y agit comme
 * sur un véhicule de son UL (rôles complets).
 */
export async function resolveDriverScope(
    roles: string[],
    sessionUlId: unknown,
    resourceUlId: unknown,
    dtUlIds?: readonly string[] | null,
    assignedUlId?: unknown,
): Promise<DriverScope> {
    if (!isOutsideUl(roles, sessionUlId, resourceUlId, dtUlIds) || isAssignedUlSession(sessionUlId, assignedUlId)) {
        return { outside: false, roles, viaDtDriver: false };
    }
    // Session sans UL exploitable : dehors, comme dans `isOutsideUl`.
    if (typeof sessionUlId !== 'string' || !sessionUlId || sessionUlId === 'default') {
        return { outside: true, roles, viaDtDriver: false };
    }
    // Porteur d'un rôle de chauffeur, INACTIF compris : un compte bloqué entre dans le périmètre et
    // se fait refuser (403) par les gardes de rôle, comme sur un véhicule de son UL.
    const carriesDriverRole = roles.some(r => r === ROLES.CHVL || r === ROLES.CHVPSP);
    if (carriesDriverRole && (await getBackingDtId(resourceUlId))) {
        return { outside: false, roles: driverOnlyRoles(roles), viaDtDriver: true };
    }
    return { outside: true, roles, viaDtDriver: false };
}
