import { ROLES } from '@/lib/roles';

/**
 * Rôles « chauffeur » d'une session (CHVL, CHVPSP) plus les marqueurs de blocage : ce que
 * garde un chauffeur d'UL face à un véhicule propre d'une DT. Les droits de gestion de son
 * UL (ADMIN, RESP_VEHICULE, CADRE, PRESIDENT, DT…) n'y valent rien : valider, réserver pour
 * autrui, passer outre la réservation d'un tiers reviennent aux porteurs DT de cette DT.
 * Module pur (sans base) : utilisable côté client comme côté serveur.
 */
export function driverOnlyRoles(roles: string[]): string[] {
    return roles.filter(r => r === ROLES.CHVL || r === ROLES.CHVPSP || r === ROLES.INACTIF || r === 'GUEST');
}
