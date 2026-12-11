---
title: 'Story 4 — Attribution d''un véhicule DT vers une UL'
type: feature
ticket: '4'
created: '2026-12-01'
status: built
baseline_revision: 'ca1631359895c47c84289cad39633c5388d02fee'
route: full
route_source: auto
risk: high
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/specs/spec-vehicle-fleet-metadata/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-vehicle-fleet-metadata/domain-model.md'
  - '{project-root}/src/app/api/vehicles/AGENTS.md'
  - '{project-root}/src/lib/fleetTracking/AGENTS.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Un véhicule propre d'une DT (UL d'appui `isDtStructure = 1`) confié au quotidien à une UL ne peut pas être géré par cette UL depuis son tableau de bord. Couvre CAP-6 de SPEC.md.

**Approach:** Colonne `Vehicle.assignedUlId` (créée par la story 1), route dédiée `PATCH /api/vehicles/[id]/assignment` réservée à `hasDTRole`, helper `isOutsideVehicleAccess` qui ouvre à l'UL attributaire les routes véhicule, élargissement des requêtes « véhicules de l'UL » à `ulId = ? OR assignedUlId = ?`, badges sur les cartes et contrôle d'attribution dans l'interface (domain-model.md § 6).

**Success signal:** Un véhicule DT attribué à Paris 15 apparaît dans `/vehicles`, le calendrier et le suivi technique de Paris 15 avec le badge « Attribué par la DT » (emprunt, réservation, édition, entretien, documents/photos, incidents autorisés ; suppression et réattribution en 403), reste sur le dashboard DT avec « Attribué à l'UL Paris 15 », n'apparaît qu'une fois en Vue globale, et seul `hasDTRole` modifie l'attribution.

## Boundaries & Constraints

**Always:**
- Matrice d'accès exacte de domain-model.md § 6.2, route § 6.1 (Zod `{ assignedUlId: string().min(1).nullable() }`, `hasDTRole` sinon 403, véhicule propre de DT sinon 400, même DT sauf `SUPER_ADMIN` sinon 403/404, cible réelle `isDtStructure = 0` du même `dtId` sinon 400), `withAudit`, `npm run mcp:catalog`.
- `isOutsideVehicleAccess(roles, sessionUlId, vehicleUlId, assignedUlId, dtUlIds)` dans `src/lib/apiAuth.ts` : `false` si `!isOutsideUl(...)` ou si `sessionUlId` valide (`≠ 'default'`, non vide) égale `assignedUlId`. Utilisé par toutes les routes d'écriture et de lecture d'un véhicule qui utilisent aujourd'hui `isOutsideUl`/`isOutsideUlForRead` sur `vehicle.ulId` — sauf `DELETE /api/vehicles/[id]` et la route d'attribution, qui refusent l'UL attributaire en 403.
- Requêtes « véhicules de mon UL » (liste `/vehicles`, calendrier/réservations UL, suivi technique : contrôles, tâches/dossiers/rattachements véhicule, vue d'ensemble) : `ulId = ? OR assignedUlId = ?`. Vue globale / DT : filtre inchangé sur `v.ulId IN (UL de la DT)` → jamais de doublon.
- Règles d'emprunt UL (`minFuelReturnPercent`, `checkoutPhotosRequired`) résolues depuis `assignedUlId ?? ulId` (fiche, QR, routes de prise/retour).
- Badges sur les cartes `/vehicles` uniquement : « Attribué par la DT » (session = UL attributaire) et « Attribué à l'UL <nom> » (dashboard DT, véhicule attribué).
- Contrôle « Attribution à une UL » sur `/vehicles/[id]`, dans `EditVehicleModal` et depuis la Vue globale / dashboard DT, visible seulement sur un véhicule propre de DT quand `hasDTRole` ; liste des UL réelles de la même DT + « Aucune (géré par la DT) ».
- Retrait d'attribution : `assignedUlId = NULL`, aucune suppression en cascade (dossiers, tâches, rendez-vous gardent leur `ulId`).
- Notifications d'un véhicule attribué : garder le comportement actuel (porteurs DT) ; ne pas les étendre.
- Lignes ajoutées sous `## [5.68.0]` de `CHANGELOG.md`.

**Never:**
- Ne pas changer `Vehicle.ulId` lors d'une attribution.
- Pas de nouvelle métadonnée sur les cartes `/vehicles` en dehors du badge ; rien sur `/qr/[token]`.
- Pas de script de pré-attribution prod (`VPSP 753`/`VPSP 754`) — story 5.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Attribution nominale | session DT de la DT75, véhicule de l'UL d'appui DT75, cible Paris 15 (même DT) | 200, `assignedUlId` = Paris 15 | — |
| Retrait | `{assignedUlId: null}` | 200, NULL | — |
| Sans session | — | 401 | — |
| Rôle ADMIN de l'UL attributaire | PATCH assignment | 403 | — |
| Payload invalide | `{assignedUlId: ''}` ou absent | 400 | — |
| Véhicule d'une UL réelle | véhicule de Paris 15 | 400 | — |
| Cible UL d'appui ou autre DT | cible `isDtStructure = 1` ou `dtId` différent | 400 | — |
| DT d'une autre DT | session DT92 sur véhicule DT75 | 403 ou 404 | — |
| Liste UL attributaire | GET `/api/vehicles` session Paris 15 | contient le véhicule, drapeau d'attribution par la DT | — |
| Liste DT | GET `/api/vehicles` session DT75 | contient le véhicule + nom de l'UL attributaire | — |
| Vue globale | GET `/api/vehicles?view=dt` | véhicule présent une seule fois | — |
| Gestion UL attributaire | ADMIN Paris 15 : PATCH véhicule, POST entretien, documents, photo, emprunt, réservation | autorisés | — |
| Suppression UL attributaire | ADMIN Paris 15 : DELETE véhicule | 403 | — |
| Autre UL | ADMIN Paris 7 sur le véhicule attribué à Paris 15 | 404 (lecture fiche selon règles actuelles de vue globale) | — |
| Contrôles UL attributaire | `loadUlControls(Paris 15)` | inclut le véhicule | — |
| Seuil carburant | Paris 15 `minFuelReturnPercent` 50, DT 25 | retour du véhicule attribué jugé à 50 | — |

</frozen-after-approval>

## Code Map

- `src/lib/apiAuth.ts:45` -- `isOutsideUl` ; ajouter `isOutsideVehicleAccess` juste après.
- `src/lib/dt/readScope.ts:29` -- `isOutsideUlForRead` (lecture fiche) : ajouter un paramètre `assignedUlId` optionnel ou une variante, même exception UL attributaire.
- Appelants à migrer (vérifier chacun ; tous lisent `ulId` du véhicule, y ajouter `assignedUlId` au `SELECT`) : `src/app/api/vehicles/[id]/route.ts` (GET/PATCH ; DELETE → 403 pour l'UL attributaire), `metrics`, `reservations`, `connection`, `maintenance-events` (+ `[eventId]`), `maintenance` (+ `[recordId]`), `documents` (+ `[documentId]`), `trips`, `desinfections`, `qr-token`, `photo`, `checklist`, `drivers`, `incidents` ; `src/app/api/trips/[id]/route.ts`, `desinf-pre`, `second-driver`, `checkout`, `refresh-renault`, `checkin` ; `src/app/api/trips/route.ts` (POST emprunt) ; `src/app/api/checklist/[itemId]/route.ts` ; `src/app/api/media/upload/route.ts` (si le contrôle porte sur un véhicule) ; `src/lib/dt/driverScope.ts`. Lister les appelants avec `grep -rn "isOutsideUl\b\|isOutsideUlForRead" src/app/api src/lib`.
- `src/app/api/vehicles/route.ts` GET (~l. 187) -- `WHERE v.ulId = ?` (non-DT) → `(v.ulId = ? OR v.assignedUlId = ?)` ; ajouter au `SELECT` `assignedUlId` et le nom de l'UL attributaire (`LEFT JOIN "UniteLocale" aul`) ; vue DT inchangée.
- `src/lib/fleetTracking/controlsStore.ts:40,73,79` -- jointures `v.ulId = ?` (rendez-vous, véhicules, passages) → inclure `assignedUlId`. `src/lib/fleetTracking/access.ts:40` (`ownsResource`), `tasksStore.ts` (recherche/rattachement véhicule l. ~153, 249, 439), `dossiers*`, `overviewStore.ts` -- même élargissement pour les véhicules.
- Calendrier / réservations de l'UL et tout autre `FROM "Vehicle" ... WHERE ulId = ?` : `grep -rn 'ulId = ?' src/app/api src/lib | grep -i vehicle`.
- Règles d'emprunt : `minFuelReturnPercent` / `checkoutPhotosRequired` lus dans `src/app/api/vehicles/[id]/route.ts` GET (~l. 100), `src/app/api/qr/[token]/vehicle/route.ts`, routes de prise/retour (`src/lib/checkout.ts`, `trips/route.ts`, `qr/[token]/checkout`, `checkin`) -- résoudre l'UL `assignedUlId ?? ulId`.
- `src/lib/dt/backing.ts:24` `getBackingDtId(ulId)` -- éligibilité « véhicule propre de DT ». `src/lib/roles.ts:145` `hasDTRole`. `src/lib/dt/guard.ts` -- préfixe `/api/vehicles` déjà autorisé en session DT.
- UI : `src/app/vehicles/VehicleCard.tsx` (badges), `src/app/vehicles/types.ts` (`DashboardVehicle`), `src/app/vehicles/[id]/*` (contrôle d'attribution + affichage), `src/components/vehicle/modals/EditVehicleModal.tsx`, `src/app/vehicles/DtVehicleResults.tsx` (Vue globale). Liste des UL : réutiliser `GET /api/ul` si elle expose `dtId`/`isDtStructure`, sinon renvoyer les UL éligibles depuis la route d'attribution (`GET /api/vehicles/[id]/assignment`).
- Nouvelle route : `src/app/api/vehicles/[id]/assignment/route.ts` (invoquer `/api-route-template`).

## Tasks & Acceptance

**Execution:**
- [x] `src/lib/apiAuth.ts`, `src/lib/dt/readScope.ts` -- helpers d'accès véhicule.
- [x] `src/app/api/vehicles/[id]/assignment/route.ts` -- PATCH (+ GET des UL éligibles si nécessaire).
- [x] Routes véhicule/trajet listées -- migration vers `isOutsideVehicleAccess` ; DELETE 403 pour l'UL attributaire.
- [x] Requêtes de liste UL (vehicles, calendrier/réservations, fleetTracking) -- `ulId OR assignedUlId`.
- [x] Règles d'emprunt -- UL `assignedUlId ?? ulId`.
- [x] UI -- badges, contrôle d'attribution (fiche, modale d'édition, Vue globale/DT).
- [x] Tests : unitaires `isOutsideVehicleAccess` ; intégration de la route d'attribution (toutes les lignes de la matrice) ; intégration de l'accès UL attributaire (liste, PATCH véhicule, entretien, DELETE 403, autre UL 404, vue DT sans doublon, contrôles) ; composant `VehicleCard` (deux badges).
- [x] `npm run mcp:catalog`, `CHANGELOG.md`, mettre à jour `src/app/api/vehicles/AGENTS.md` et `src/lib/fleetTracking/AGENTS.md` (règle d'accès UL attributaire).

**Acceptance Criteria:**
- Given un porteur DT sur la fiche d'un véhicule propre de la DT, when il choisit « Paris 15 » dans « Attribution à une UL », then la carte du véhicule porte « Attribué à l'UL Paris 15 » sur son dashboard et « Attribué par la DT » sur celui de Paris 15.
- Given un ADMIN de Paris 15, when il ouvre la fiche du véhicule attribué, then il ne voit ni le contrôle d'attribution ni la suppression.

## Implementation Notes

## Plan Change Log

## Review Triage Log

### Pass 1 (quick) — medium 4 / low 2 patchés ; low 1 différé ; 3 rejetés
| Verdict | Route | Finding | Evidence |
|---|---|---|---|
| false | reject | Connexion constructeur non ouverte à l'UL attributaire | la matrice § 6.2 ne cite pas la connexion ; ses identifiants sont stockés sous l'UL propriétaire, l'ouvrir rangerait ceux de l'UL attributaire sous la DT |
| medium | patch | Dossier d'incident d'un véhicule attribué créé sous l'UL d'appui | `incidentDossiers.ts:58-92` écrit `ulId = v.ulId` ; invisible dans le suivi technique de l'UL attributaire |
| medium | patch | `isNeighbour` ignore `assignedUlId` | `useVehicleDetail.ts:77-81` : un ADMIN non chauffeur de l'UL attributaire ne charge pas les seconds conducteurs ni le rafraîchissement Renault |
| medium | patch | Pas de test de composant pour `VehicleAssignmentControl` / `VehicleAssignmentCard` | règle CLAUDE.md : composant avec état → test RTL |
| medium | patch | Matrice « Gestion UL attributaire » non testée pour documents, photo, emprunt | tâche du plan : chaque ligne de la matrice testée |
| low | patch | Sélecteur d'attribution figé après une modification dans la modale | `VehicleAssignmentControl.tsx:36` initialise `value` une seule fois |
| low | patch | Responsables de désinfection QR lus sur `ulId` seul | `qr/[token]/desinf-responsables/route.ts:36` diverge de la route de la fiche |
| low | reject | Collision de nom dans la route d'attribution | `POST`/`PATCH /api/vehicles` refusent un nom déjà pris (insensible à la casse, toutes UL) |
| low | reject | Styles inline et couleurs en dur du badge | cosmétique, sans défaut utilisateur |
| low | defer | `AGENTS.md` périmés (`api/vehicles`, `api/fleet-tracking`) | fichiers de contexte agent |

## Design Notes

Préférer un helper SQL partagé pour l'élargissement (ex. `vehicleUlScope(alias)` renvoyant `(${alias}.ulId = ? OR ${alias}.assignedUlId = ?)` et ses args) plutôt que de recopier la condition dans chaque requête : les requêtes « véhicules de l'UL » sont nombreuses et une copie oubliée ferait disparaître le véhicule d'un écran.

## Verification

**Commands:**
- `npx vitest run src/__tests__/integration src/__tests__/unit src/__tests__/components` -- expected: vert
- `npm run test` -- expected: suite complète verte
- `npm run lint` -- expected: 0 erreur, 0 warning
