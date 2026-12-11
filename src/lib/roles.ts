/**
 * Définitions centralisées des rôles utilisateurs.
 *
 * Tous les noms de rôles, labels et helpers doivent être importés depuis ce fichier
 * pour éviter les typos et assurer la cohérence.
 */

// ── Constantes de rôles ───────────────────────────────────────────────────────

export const ROLES = {
    SUPER_ADMIN: 'SUPER_ADMIN',
    ADMIN:       'ADMIN',
    PRESIDENT:   'PRESIDENT',
    TRESORIER:   'TRESORIER',
    RESPO:       'RESPO',
    CADRE:       'CADRE',
    RESP_VEHICULE: 'RESP_VEHICULE',
    RESP_UNIFORME: 'RESP_UNIFORME',
    RESP_INVENTAIRE: 'RESP_INVENTAIRE',
    RESP_MISSION: 'RESP_MISSION',
    RESP_COMMUNICATION: 'RESP_COMMUNICATION',
    DT:          'DT',
    CHVPSP:      'CHVPSP',
    CHVL:        'CHVL',
    CI_RPAPS:    'CI/RPAPS',
    INACTIF:     'INACTIF',
} as const;

export type Role = (typeof ROLES)[keyof typeof ROLES];

/** Rôles disponibles dans l'interface de gestion (dans l'ordre d'affichage) */
export const MANAGEABLE_ROLES: Role[] = [
    ROLES.SUPER_ADMIN,
    ROLES.ADMIN,
    ROLES.PRESIDENT,
    ROLES.TRESORIER,
    ROLES.RESPO,
    ROLES.CADRE,
    ROLES.RESP_VEHICULE,
    ROLES.RESP_UNIFORME,
    ROLES.RESP_INVENTAIRE,
    ROLES.RESP_MISSION,
    ROLES.RESP_COMMUNICATION,
    ROLES.DT,
    ROLES.CHVPSP,
    ROLES.CHVL,
    ROLES.CI_RPAPS,
    ROLES.INACTIF,
];

export const ROLE_LABELS: Record<Role, string> = {
    [ROLES.SUPER_ADMIN]: 'Super Administrateur',
    [ROLES.ADMIN]:       'Administrateur',
    [ROLES.PRESIDENT]:   'Président',
    [ROLES.TRESORIER]:   'Trésorier',
    [ROLES.RESPO]:       'Responsable d\'activité',
    [ROLES.CADRE]:       'Cadre',
    [ROLES.RESP_VEHICULE]: 'Responsable véhicule',
    [ROLES.RESP_UNIFORME]: 'Responsable uniforme',
    [ROLES.RESP_INVENTAIRE]: 'Responsable inventaire',
    [ROLES.RESP_MISSION]: 'Responsable mission',
    [ROLES.RESP_COMMUNICATION]: 'Responsable communication',
    [ROLES.DT]:          'Direction Territoriale (DT)',
    [ROLES.CHVPSP]:      'Chauffeur VPSP',
    [ROLES.CHVL]:        'Chauffeur VL',
    [ROLES.CI_RPAPS]:    'CI / RPAPS',
    [ROLES.INACTIF]:     'Inactif',
};

// ── Blocage d'un compte inactif ───────────────────────────────────────────────

/**
 * Cœur de la dominance d'INACTIF : un compte qui porte INACTIF (ou sa valeur
 * héritée GUEST) n'exerce AUCUNE autorisation, quels que soient ses autres rôles.
 *
 * `'GUEST'` est traité bien qu'absent de `ROLES` : `resolveRoles` le normalise à
 * l'écriture, mais la construction de session ne normalise pas — elle découpe la
 * CSV brute de `UserUL.roles`, donc un `'GUEST'` hérité arrive littéralement
 * jusqu'à l'API.
 */
function carriesInactive(roles: string[]): boolean {
    return roles.some(r => r === ROLES.INACTIF || r === 'GUEST');
}

/**
 * Enveloppe un prédicat d'autorisation d'un refus inconditionnel pour tout compte
 * portant INACTIF.
 *
 * **Pourquoi une enveloppe, et pas une condition recopiée dans chaque prédicat.**
 * Le blocage doit tenir à un seul endroit : la porte est `carriesInactive`, et
 * `denyWhenInactive` est la seule façon de la franchir. Une condition
 * `!carriesInactive(roles) && …` répétée dix fois se serait dégradée au onzième
 * prédicat — c'est exactement ce qui a produit la faille que ce correctif ferme :
 * le blocage n'était tiré que par `isInactive`/`isQrBlocked`, que les gardes d'API
 * n'appellent pas, et les autorisations passaient à côté.
 *
 * **Le filet qui rend la règle structurelle** : `src/__tests__/unit/roles.test.ts`
 * énumère les exports de CE fichier et exige de chaque prédicat booléen qu'il
 * refuse `['<RÔLE>','INACTIF']`. Un prédicat ajouté ici sans enveloppe fait échouer
 * la suite — la protection ne repose donc pas sur la vigilance du prochain
 * contributeur. Les deux seules exemptions (`isInactive`, `isQrBlocked`, qui
 * DÉTECTENT l'inactivité au lieu de l'autoriser) y sont nommées explicitement.
 */
function denyWhenInactive(predicate: (roles: string[]) => boolean): (roles: string[]) => boolean {
    return (roles: string[]) => !carriesInactive(roles) && predicate(roles);
}

// ── Helpers de vérification ───────────────────────────────────────────────────
//
// Tous refusent un compte portant INACTIF. Les prédicats composés
// (`isAdminOrAbove`, `canAccessAdminPanel`, `canAssignRole`) en héritent par
// composition et n'ont pas besoin de leur propre enveloppe — mais le test
// d'énumération les couvre quand même.

/** Super Admin : accès complet à toutes les ULs, peut gérer les modules et attribuer SUPER_ADMIN */
export const isSuperAdmin = denyWhenInactive(roles => roles.includes(ROLES.SUPER_ADMIN));

/** Admin : accès complet dans son UL seulement */
export const isAdmin = denyWhenInactive(roles => roles.includes(ROLES.ADMIN));

/** Super Admin ou Admin : peut tout faire dans son périmètre */
export function isAdminOrAbove(roles: string[]): boolean {
    return isSuperAdmin(roles) || isAdmin(roles);
}

/** Trésorier : accès aux notes de frais en attente de paiement */
export const isTresorier = denyWhenInactive(roles => roles.includes(ROLES.TRESORIER));

/**
 * Peut créer, renommer et archiver les budgets analytiques de son UL.
 *
 * Composé explicitement sur ses rôles, et NON sur `isReadOnlyManager` : dériver
 * une autorisation d'écriture d'un helper « read only » serait un contresens, et
 * sa clause `&& !isAdminOrAbove` exclurait à tort les administrateurs.
 * `canAccessAdminPanel` n'est pas réutilisable non plus : il omet TRESORIER, et
 * l'étendre élargirait silencieusement l'accès au panneau d'administration.
 */
export const canManageExpenseBudgets = denyWhenInactive(roles =>
    isAdminOrAbove(roles)
    || isTresorier(roles)
    || roles.includes(ROLES.PRESIDENT)
    || roles.includes(ROLES.CADRE));

/** Rôle DT : gestion des véhicules de la DT et vue globale */
export const hasDTRole = denyWhenInactive(roles => roles.includes(ROLES.DT) || isSuperAdmin(roles));

/**
 * Président ou Cadre : accès en lecture seule dans leur UL (sans rôle d'administration supérieur).
 *
 * L'enveloppe est INDISPENSABLE ici et ne peut pas être héritée : la clause
 * `&& !isAdminOrAbove(roles)` s'inverse sous blocage — un `['ADMIN','INACTIF']`
 * verrait `isAdminOrAbove` rendre `false` et serait promu « lecteur », donc
 * `canAccessAdminPanel`. Le durcissement d'un prédicat en relâchait un autre.
 */
export const isReadOnlyManager = denyWhenInactive(roles =>
    (roles.includes(ROLES.PRESIDENT) || roles.includes(ROLES.CADRE)) && !isAdminOrAbove(roles));

/** Super Admin, Admin, Président ou Cadre : peut accéder au panneau d'administration */
export function canAccessAdminPanel(roles: string[]): boolean {
    return isAdminOrAbove(roles) || isReadOnlyManager(roles);
}

/**
 * Gestion complète des véhicules de l'UL : édition, suppression, maintenance,
 * checklist, guide, connexion constructeur, clôture des trajets. Admin (ou plus)
 * ou Responsable véhicule.
 *
 * RESP_VEHICULE n'est PAS ajouté à `isAdminOrAbove` ni à `canAccessAdminPanel` :
 * il n'a aucun autre droit d'administration (utilisateurs, frais, stock, missions…).
 * Le rôle DT a les mêmes droits véhicule : sur les UL de sa DT quand elle est active
 * (périmètre `session.user.dtUlIds`, cf. `isOutsideUl`), sur son UL sinon.
 * Le cloisonnement par UL reste à la charge de l'appelant, comme pour l'ADMIN.
 */
export const canManageVehicles = denyWhenInactive(roles =>
    isAdminOrAbove(roles) || roles.includes(ROLES.RESP_VEHICULE) || roles.includes(ROLES.DT));

/**
 * Gestion complète des uniformes de l'UL : historique, gestion du catalogue
 * (articles, tailles, quantités, archivage), onglet Emprunts et QR. Admin (ou
 * plus) ou Responsable uniforme.
 *
 * RESP_UNIFORME n'est PAS ajouté à `isAdminOrAbove` ni à `canAccessAdminPanel` :
 * il n'a aucun droit hors uniformes. Le cloisonnement par UL reste à la charge
 * de l'appelant, comme pour l'ADMIN.
 */
export const canManageUniforms = denyWhenInactive(roles =>
    isAdminOrAbove(roles) || roles.includes(ROLES.RESP_UNIFORME));

/**
 * Gestion complète de l'inventaire de l'UL : articles, lots, mouvements de
 * quantité, stocks (création, renommage, duplication, suppression), import CSV
 * et régénération du QR d'un stock. Admin (ou plus) ou Responsable inventaire.
 *
 * RESP_INVENTAIRE n'est PAS ajouté à `isAdminOrAbove`, `canAccessAdminPanel` ni
 * `isReadOnlyManager` : il n'a aucun droit hors inventaire. Le cloisonnement par
 * UL reste à la charge de l'appelant, comme pour l'ADMIN.
 */
export const canManageInventory = denyWhenInactive(roles =>
    isAdminOrAbove(roles) || roles.includes(ROLES.RESP_INVENTAIRE));

/**
 * Gestion des comptes rendus de mission de l'UL : lecture de tous les rapports de
 * l'UL, modification après envoi, alertes d'incident. Admin (ou plus) ou
 * Responsable mission.
 *
 * RESP_MISSION n'est PAS ajouté à `isAdminOrAbove` ni à `canAccessAdminPanel` :
 * il n'a aucun droit hors comptes rendus (pas de création, pas de suppression).
 * Le cloisonnement par UL reste à la charge de l'appelant, comme pour l'ADMIN.
 */
export const canManageMissionReports = denyWhenInactive(roles =>
    isAdminOrAbove(roles) || roles.includes(ROLES.RESP_MISSION));

/**
 * Écran Missions › Photos : liste des postes de secours de l'UL active et
 * téléchargement de leurs photos de communication. Admin (ou plus), Président,
 * Cadre, Responsable mission ou Responsable communication.
 *
 * RESP_COMMUNICATION n'a AUCUN autre droit : ni lecture des comptes rendus
 * (`canReadMissionReport` ne le connaît pas), ni rapport signé. Le cloisonnement
 * par UL reste à la charge de l'appelant.
 */
export const canViewMissionPhotos = denyWhenInactive(roles =>
    canManageMissionReports(roles)
    || roles.includes(ROLES.PRESIDENT)
    || roles.includes(ROLES.CADRE)
    || roles.includes(ROLES.RESP_COMMUNICATION));

/**
 * Supervision de la flotte : métriques (km, carburant) et QR véhicule.
 * `canManageVehicles` ou Président. Le CADRE en est exclu.
 */
export const canSuperviseVehicles = denyWhenInactive(roles =>
    canManageVehicles(roles) || roles.includes(ROLES.PRESIDENT));

/**
 * Gestion des réservations : validation, annulation, suppression, réassignation
 * du conducteur, récurrences. `canSuperviseVehicles` ou Cadre — le cadre garde
 * ses droits sur les réservations sans en avoir sur les véhicules.
 */
export const canManageReservations = denyWhenInactive(roles =>
    canSuperviseVehicles(roles) || roles.includes(ROLES.CADRE));

/**
 * Accès à la page /stats (onglet véhicules) : chauffeurs, gestionnaires de la flotte
 * et des réservations, président, trésorier. L'onglet et les API des notes de frais
 * ont leurs propres gardes (`isExpenseManager`, `isTresorier`).
 */
export const canViewStatsPage = denyWhenInactive(roles =>
    // Le rôle DT ouvre les droits véhicule (`canManageVehicles`) mais pas encore les stats
    // (livrable « stats DT ») : on l'écarte du calcul.
    canManageReservations(roles.filter(r => r !== ROLES.DT))
    || isDriverRole(roles)
    || roles.includes(ROLES.TRESORIER));

/**
 * Statistiques véhicules de la DT active : porteurs du rôle DT (INACTIF dominant).
 * Hors DT active, `canViewStatsPage` reste le prédicat d'accès.
 */
export const canViewDtStats = denyWhenInactive(roles => hasDTRole(roles));

/** Président ou Super Admin : gestionnaire des notes de frais (voit et arbitre celles d'autrui). */
export const isExpenseManager = denyWhenInactive(roles =>
    roles.includes(ROLES.SUPER_ADMIN) || roles.includes(ROLES.PRESIDENT));

/** Président : sert notamment à lui interdire de créer une note de frais à son propre nom. */
export const isPresident = denyWhenInactive(roles => roles.includes(ROLES.PRESIDENT));

/**
 * Peut signer l'étape « responsable d'activité » d'une note de frais : RESPO,
 * Président ou Super Admin. Le président peut agir à cette étape comme à la
 * sienne ; le RESPO, lui, n'a AUCUN droit à l'étape président (`isExpenseManager`).
 */
export const canValidateExpenseAsRespo = denyWhenInactive(roles =>
    roles.includes(ROLES.RESPO) || roles.includes(ROLES.PRESIDENT) || roles.includes(ROLES.SUPER_ADMIN));

/** Trésorier ou Super Admin : peut marquer une note de frais comme payée (acte comptable). */
export const canPayExpense = denyWhenInactive(roles =>
    roles.includes(ROLES.TRESORIER) || roles.includes(ROLES.SUPER_ADMIN));

/**
 * CI/RPAPS, CHVL ou CHVPSP : contributeur d'un rapport de mission.
 * Sert à décider si l'auteur d'un rapport peut le relire.
 */
export const isMissionContributor = denyWhenInactive(roles =>
    roles.includes(ROLES.CI_RPAPS) || roles.includes(ROLES.CHVL) || roles.includes(ROLES.CHVPSP));

/**
 * Chauffeur VL / chauffeur VPSP, pris séparément.
 *
 * `isDriverRole` ne distingue pas les deux, or l'éligibilité à l'emprunt en dépend :
 * un VPSP exige CHVPSP, un VL exige CHVL. Exportés plutôt que recalculés en ligne
 * dans les routes, pour que le blocage INACTIF les couvre comme les autres.
 */
export const isChvlDriver = denyWhenInactive(roles => roles.includes(ROLES.CHVL));
export const isChvpspDriver = denyWhenInactive(roles => roles.includes(ROLES.CHVPSP));

/** Vérifie si l'utilisateur est un rôle chauffeur */
export const isDriverRole = denyWhenInactive(roles =>
    roles.includes(ROLES.CHVL) || roles.includes(ROLES.CHVPSP));

/**
 * Vue globale des véhicules de la DT (`/vehicles?vue=dt`, ex-« Vue DT »), en lecture
 * seule : chauffeurs CHVL / CHVPSP et porteurs DT (SUPER_ADMIN compris). Ne donne aucun
 * droit d'écriture. Un ADMIN ou RESP_VEHICULE sans rôle chauffeur ni DT n'y a pas accès.
 * Le périmètre (DT de l'UL active) est contrôlé par les routes, pas par ce prédicat.
 */
export const canViewGlobalFleet = denyWhenInactive(roles => isDriverRole(roles) || hasDTRole(roles));

/**
 * Vue tableau de la flotte (`/vehicles`) et champs de pilotage de `GET /api/vehicles`
 * (métadonnées, échéances) : gestionnaires véhicules et porteurs du rôle DT.
 */
export const canUseFleetTable = denyWhenInactive(roles => canManageVehicles(roles) || hasDTRole(roles));

/**
 * Vérifie si l'utilisateur est inactif.
 *
 * INACTIF est DOMINANT : il suffit de le porter pour être inactif, même en cumul
 * avec des rôles actifs (`['INACTIF','CHVL']` → `true`). La branche `length === 0`
 * est conservée : le deny-by-default du reste de l'application ne change pas.
 *
 * `'GUEST'` est traité bien qu'absent de `ROLES` : c'est une valeur héritée que
 * `resolveRoles` normalise à l'écriture, mais que la construction de session ne
 * normalise pas — elle découpe la CSV brute de `UserUL.roles`.
 */
export function isInactive(roles: string[]): boolean {
    return roles.length === 0 || carriesInactive(roles);
}

/**
 * Accès QR : tout compte connecté, avec ou sans rôle attribué, SAUF un compte
 * portant INACTIF (ou GUEST, valeur héritée équivalente).
 *
 * INACTIF est DOMINANT : un compte qui le porte est refusé même s'il cumule des
 * rôles actifs (`['INACTIF','CHVL']` → refusé).
 *
 * Diffère d'`isInactive()` sur un seul point, délibérément : une liste de rôles
 * VIDE est autorisée ici. Un bénévole pas encore qualifié doit pouvoir déclarer un
 * mouvement ou rendre un véhicule. C'est la seule divergence entre les deux
 * prédicats, et elle est voulue — ne pas les fusionner.
 */
export function isQrBlocked(roles: string[]): boolean {
    return carriesInactive(roles);
}

/**
 * Le rôle DT (attribution ET retrait) n'est géré que par un SUPER_ADMIN ou par un
 * ADMIN qui porte lui-même le rôle DT. Un ADMIN sans DT n'y touche pas.
 */
export function canManageDtRole(actorRoles: string[]): boolean {
    return isSuperAdmin(actorRoles) || (isAdmin(actorRoles) && actorRoles.includes(ROLES.DT));
}

/**
 * Empêche un non-SUPER_ADMIN d'attribuer le rôle SUPER_ADMIN.
 * Retourne true si l'attribution est autorisée.
 */
export function canAssignRole(actorRoles: string[], targetRole: string): boolean {
    if (targetRole === ROLES.SUPER_ADMIN) {
        return isSuperAdmin(actorRoles);
    }
    if (targetRole === ROLES.DT) {
        return canManageDtRole(actorRoles);
    }
    return isAdminOrAbove(actorRoles);
}

/**
 * Normalise la liste de rôles destinée au STOCKAGE.
 *
 * Séparation des responsabilités : le stockage enregistre ce que l'administrateur a
 * coché, le runtime en tire la décision d'accès. Bloquer un compte et détruire ses
 * attributions sont deux choses distinctes — décocher INACTIF doit restituer le CHVL
 * sans avoir à le re-saisir. INACTIF est donc CONSERVÉ aux côtés des rôles actifs ;
 * c'est `isInactive()` / `isQrBlocked()` qui en tirent le blocage.
 *
 * - Normalise GUEST → INACTIF (valeur héritée).
 * - Si uniquement INACTIF/GUEST, retourne ['INACTIF'].
 * - Sinon, retourne l'ensemble normalisé dédupliqué, dans l'ordre reçu.
 */
export function resolveRoles(roles: string[]): string[] {
    // Normalize GUEST → INACTIF
    const normalized = roles.map(r => r === 'GUEST' ? ROLES.INACTIF : r);

    const isInactiveRole = (r: string) => r === ROLES.INACTIF;
    // Ne sert plus à construire la valeur de retour : c'est le test « existe-t-il au
    // moins un rôle actif ? » qui gouverne la branche ci-dessous.
    const activeRoles = normalized.filter(r => !isInactiveRole(r));

    if (activeRoles.length === 0) {
        return normalized.some(isInactiveRole) ? [ROLES.INACTIF] : [];
    }
    // Dédupliqué : un payload ['GUEST','INACTIF',…] normalise en deux 'INACTIF'.
    return [...new Set(normalized)];
}
