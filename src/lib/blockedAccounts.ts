/**
 * Exclut un compte bloqué par ses rôles globaux (`UserRole`) : INACTIF, ou GUEST
 * (valeur héritée équivalente). Même dominance que `isInactive` (`roles.ts`) — un
 * compte qui le porte ne reçoit rien, quels que soient ses autres rôles.
 * Suppose l'alias `u` sur la table "User".
 */
export const NOT_GLOBALLY_INACTIVE_SQL = `NOT EXISTS (
    SELECT 1 FROM "UserRole" uri
    JOIN "Role" ri ON uri.roleId = ri.id
    WHERE uri.userId = u.id AND ri.name IN ('INACTIF', 'GUEST')
)`;
