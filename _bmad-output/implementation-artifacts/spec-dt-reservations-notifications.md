---
title: 'Véhicules de la DT : emprunt et réservation par tout chauffeur, validation et notifications par la DT'
type: 'feature'
created: '2026-12-01'
status: 'done'
baseline_commit: 'ff162ae4c8b11fd411c3605681b200f762009168'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/specs/spec-dt-structure/SPEC.md'
  - '{project-root}/_bmad-output/implementation-artifacts/spec-dt-tableau-de-bord.md'
  - '{project-root}/_bmad-output/implementation-artifacts/spec-dt-vue-globale.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Les véhicules propres d'une DT (portés par son UL d'appui) ne peuvent être ni réservés ni empruntés par un chauffeur d'UL (périmètre `isOutsideUl` → 404), et toute notification qui les concerne ne touche personne (aucun `UserUL` sur l'UL d'appui).

**Approach:** Un véhicule propre de DT devient réservable et empruntable par tout chauffeur éligible (mêmes règles de rôle, de papiers et de réservation qu'un véhicule de son UL), depuis la vue globale ; ses réservations sont validées par les porteurs du rôle DT de cette DT ; toute notification émise pour un véhicule dont l'UL est une UL d'appui est adressée aux porteurs du rôle DT de cette DT. Livrable 5/5 de SPEC-dt-structure (CAP-8, CAP-9).

## Boundaries & Constraints

**Always:**
- Exception de périmètre limitée aux véhicules dont l'UL est une UL d'appui (`isDtStructure = 1`) et aux seules actions d'un chauffeur : lecture de la fiche, liste des conducteurs, création de réservation (PENDING), modification/suppression de SA réservation, prise (`POST /api/trips`) et suite de SON trajet (check-in, check-out, désinfection, second conducteur, déjà exemptées pour le conducteur). Toutes les autres règles inchangées : `canBorrow` (CHVL/CHVPSP selon le type), papiers (`isLicenseBlocked`), réservation d'un autre, INACTIF.
- Validation, refus, réservation pour autrui et gestion d'un véhicule de DT : porteurs DT de cette DT uniquement (session DT active, périmètre `dtUlIds`) ; un gestionnaire d'UL n'y a aucun droit.
- Destinataires : `sendPushNotification` avec un `ulId` d'UL d'appui cible, quels que soient les rôles demandés, les porteurs du rôle DT de cette DT (CSV `UserUL.roles` d'une UL de la DT, ou rôle global DT avec un rattachement dans la DT), comptes bloqués exclus ; couvre prise, retour, incident, kilométrage, réservation, crons quotidiens. La notification in-app est rangée sous l'UL d'appui (visible en DT active).
- `notifyUsers` vers un chauffeur (réservation validée/refusée d'un véhicule de DT) : la notification in-app est rangée sous l'UL de rattachement principal du destinataire, pour qu'il la voie dans sa session UL.
- Vue globale : sur un véhicule propre de la DT, les sections d'emprunt et de réservation sont actives pour un chauffeur éligible (la levée de `DT_VIEW` ne vaut que pour ces véhicules) ; les véhicules des autres UL restent en lecture seule.

**Décision (agent, consigne JN) :** « n'importe qui » = tout chauffeur éligible de n'importe quelle UL ; les chauffeurs d'UL hors de la DT n'ont pas d'écran pour trouver ces véhicules (vue globale = DT de l'UL active), mais l'API et le QR ne les refusent pas.

**Never:** élargir l'emprunt ou la réservation aux véhicules des autres UL de la DT ; donner à un gestionnaire d'UL un droit sur les véhicules de la DT ; modifier les routes QR (déjà sans périmètre).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Réservation | CHVL d'une UL de la DT, véhicule VL de la DT | 201 PENDING ; push aux porteurs DT de la DT | véhicule VPSP → 403 (rôle) |
| Validation | porteur DT, DT active, PUT validate | 200, chauffeur notifié dans son UL | ADMIN d'UL (UL active) → 404 |
| Prise | CHVPSP éligible, véhicule VPSP de la DT disponible | 201 trajet | papiers bloqués → 403 ; réservé par un autre → 403 |
| Véhicule d'autre UL | CHVL, véhicule d'une autre UL de la DT | refus inchangé (404) | — |
| Notification | incident sur un véhicule de la DT | porteurs DT de cette DT notifiés, personne d'autre | aucun porteur → aucune notification |
| INACTIF | `['CHVL','INACTIF']` | 403 | — |

</frozen-after-approval>

## Code Map

- `src/lib/dt/backing.ts` -- helper `isDtBackingUl(db, ulId)` / lecture de `isDtStructure` + `dtId`.
- `src/app/api/vehicles/[id]/reservations/route.ts:57-66,170-450` -- création par un chauffeur sur véhicule de DT ; `canManageReservations` seul ne suffit pas pour valider/pour autrui sur un véhicule de DT (périmètre DT requis).
- `src/app/api/reservations/[id]/route.ts:33,134,264`, `src/app/api/reservations/recurrence/[groupId]/route.ts:21-27,61,170` -- propriétaire autorisé sur véhicule de DT ; validation par porteur DT.
- `src/app/api/trips/route.ts:61` -- exception de périmètre pour un véhicule de DT ; `src/app/api/vehicles/[id]/route.ts` GET et `src/app/api/vehicles/[id]/drivers/route.ts:40` -- lecture/liste ouvertes pour un véhicule de DT.
- `src/lib/push.ts:44-175` (`sendPushNotification`, `notifyUsers`, `insertNotifications`) -- résolution des destinataires DT ; rangement in-app.
- `src/lib/vehicleReservationEligibility.ts:54`, `src/lib/vehicleBorrowEligibility.ts:58-102`, `src/app/vehicles/DtVehicleResults.tsx`, `QuickBorrowSection.tsx`, `QuickReservationSection.tsx`, `src/app/vehicles/[id]/page.tsx` -- actions actives sur véhicule propre de DT en vue globale.
- Ne PAS modifier : `src/app/api/qr/**`, `isOutsideUl` pour les autres véhicules.

## Tasks & Acceptance

**Execution:**
- [x] Helper UL d'appui + exceptions de périmètre chauffeur (réservation, prise, fiche, conducteurs, propre réservation).
- [x] Validation / refus / pour autrui réservés aux porteurs DT sur véhicule de DT.
- [x] `push.ts` : destinataires DT, rangement in-app.
- [x] UI vue globale : emprunt et réservation sur véhicule propre de DT.
- [x] Tests : matrice complète, chaque site d'appel de notification sur véhicule de DT (prise, retour, incident, kilométrage, réservation, cron), notifications in-app visibles (DT active pour le porteur DT ; UL du chauffeur pour le chauffeur).
- [x] Version 5.65.0, CHANGELOG, AGENTS.md touchés.

**Acceptance Criteria:**
- Given un véhicule propre de la DT et un CHVL d'une UL de la DT, when il le réserve depuis la vue globale, then le porteur DT est notifié, valide depuis le tableau de bord DT, et le CHVL voit la notification de validation dans son UL.

## Implementation Notes

- v5.65.0. `src/lib/dt/driverScope.ts` (`resolveDriverScope`) + `driverRoles.ts` (droits d'UL retirés au chauffeur sur un véhicule de DT), `src/lib/dt/recipients.ts` branché dans `push.ts` (UL d'appui → porteurs DT ; destinataires non porteurs rangés sous leur UL principale). `isDtOwned` et `ulId` exposés par la liste et la fiche. `desinf-pre` et `checkout` (édition) laissés réservés aux gestionnaires.
- Revue : 20 constats ; patchs appliqués (checklist, responsables de désinfection, série récurrente, calendrier `view=dt` pour « réservé par un autre », rôles côté client, repli SUPER_ADMIN sans porteur DT, UL de rangement des notifications, tests des routes et du routage des notifications dont le cron). Pas de `GET /api/trips/[id]` (la route n'exporte que DELETE). 2 rejetés comme faux (QR déjà ouvert, INACTIF déjà écarté).
- Vérification finale : lint 0/0, build OK, 5987/5989 tests (2 échecs `report-pdf.test.ts` environnementaux).

## Spec Change Log

## Review Triage Log

| # | Source | Constat | Verdict | Preuve / Routage |
|---|--------|---------|---------|------------------|
| 1 | blind, verif | Suite du trajet d'un chauffeur sur véhicule de DT : `GET /api/trips/[id]` (son trajet), checklist (`checklist/route.ts:26`), `desinf-responsables` (`:41`, liste vide sur l'UL d'appui) → 404 ; retour VPSP après mission de désinfection bloqué, checklist absente des modales | medium | `isOutsideUl` strict sur ces routes → patch |
| 2 | blind | `desinf-pre`, `trips/[id]/checkout` (édition) restent réservés aux gestionnaires | false | gardés par `canManageVehicles` comme pour un véhicule d'UL ; même règle qu'un véhicule de son UL |
| 3 | blind | Second conducteur ajouté par un non-conducteur principal, historique des trajets du véhicule | low | parcours marginaux, ajout de logique → rejeté |
| 4 | blind | Parcours QR refusé hors UL | false | `qr/[token]/checkout/route.ts:60-71` : aucun cloisonnement UL, volontaire |
| 5 | blind, edge | `QuickBorrowSection` en vue globale : réservation d'un autre invisible (calendrier de l'UL de session) | medium | `/api/vehicles/calendar` filtré sur `session.user.ulId` → patch (calendrier `view=dt` en vue globale ; commentaires du hook à corriger) |
| 6 | blind | Pas de tests unitaires pour `driverScope.ts` et `recipients.ts` | gap | règle CLAUDE.md → patch |
| 7 | blind, verif | Série récurrente : DELETE propriétaire non testé, PATCH (édition de sa série) toujours 404 pour un chauffeur de DT | medium | `isOwner` non passé au PATCH → patch + tests |
| 8 | blind, verif | `media/upload` trip-photos sur véhicule de DT non testé | gap | patch |
| 9 | blind, verif | Lecture d'un véhicule de DT par un chauffeur d'une autre DT non testée ; INACTIF lirait | gap / false | `isDriverRole` est enveloppé par `denyWhenInactive` (`roles.ts:298`) : INACTIF faux ; branche non observée → patch (tests) |
| 10 | blind, edge | Requêtes répétées (`getBackingDtId`, détenteurs lus deux fois) | low | coût faible, ajout de plomberie → rejeté |
| 11 | blind | `getBackingDtId` dans `recipients.ts` au lieu de `backing.ts` | low | déplacement direct → patch |
| 12 | blind | `findDtHolderIds` : `is_home` inutilisé, parité avec `fetchUserDTs` non testée | low | patch (retirer la colonne ; test de parité via 6) |
| 13 | blind | Appel `userIds` seuls avec `ulId` d'appui : push vers ces utilisateurs | low | ciblage explicite voulu par l'appelant → rejeté |
| 14 | blind | CHANGELOG : « depuis le tableau de bord de la DT », « échéances quotidiennes » non vérifiés | low | correction de formulation + test du cron (15) → patch |
| 15 | edge, verif | Routage DT non testé pour prise, retour, kilométrage, crons | gap | patch (tests) |
| 16 | blind, edge | `isDtDriver` / `sectionRoles` côté client : SUPER_ADMIN réduit aux droits chauffeur ; pas de test | medium | serveur ne réduit pas SUPER_ADMIN → patch + tests |
| 17 | edge | `useVehicleDetail` : `drivers` appelé pour un porteur DT sans rôle chauffeur → 404 | low | condition directe → patch |
| 18 | edge | Destinataire sans UL principale : notification rangée sous l'UL d'appui | low | repli direct sur une UL du compte → patch ; plusieurs UL principales rejeté |
| 19 | edge | Comparaison d'e-mail sensible à la casse (`reservations/[id]`) | low | correction directe → patch |
| 20 | edge | DT sans aucun porteur : personne n'est notifié ni ne valide | medium | `findDtHolderIds` vide → patch (repli sur SUPER_ADMIN + `console.warn`) |

## Verification

**Commands:**
- `npm run lint` -- 0 erreur, 0 avertissement
- `npm run test` -- tout vert (hors `report-pdf.test.ts`, environnemental dans ce worktree)
- `npm run build` -- succès
