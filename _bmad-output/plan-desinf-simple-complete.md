---
title: 'Désinfection : deux types (simple / complète), complète VPSP = mission Désinfection, option « Pas de désinf »'
type: feature
ticket: ''
created: '2026-12-21'
status: built
baseline_revision: '01a6306bb9ea3b89b986c576a6a98a42f83bb268'
route: full
route_source: auto
risk: low
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Le suivi des désinfections affiche trois types : « Simple », « Complète » (saisis au retour) et « Trimestrielle » (mission Désinfection d'un VPSP). Sur un VPSP, on peut aussi déclarer une « Complète » au retour, en doublon de la mission Désinfection.

**Approach:** Il ne reste que deux types, simple et complète. La mission Désinfection d'un VPSP s'affiche « Complète » partout. Au retour d'un VPSP, seul « Simple » est proposé, et le serveur refuse « complète ». Les autres véhicules gardent le choix simple / complète. Pour tout véhicule suivi (VPSP ou non), le retour propose aussi « 🚫 Pas de désinf » : le choix est noté sur le trajet (`desinfType = 'aucune'`, sans lot ni responsable) et rien n'apparaît dans le suivi des désinfections. Les valeurs acceptées par l'API se limitent à `simple` | `complète` | `aucune`.

**Success signal:** l'historique des désinfections d'un VPSP ne montre plus que « 🧼 Simple » et « ✨ Complète », et un retour VPSP avec `desinfType: 'complète'` répond 400 ; un retour « Pas de désinf » s'affiche sur le trajet mais pas dans l'historique.

## Boundaries & Constraints

**Always:** les valeurs stockées sont `'simple'`, `'complète'` et `'aucune'` (colonne `Trip.desinfType` existante, sans migration). « aucune » n'est pas un type de désinfection : l'historique n'en compte toujours que deux. Une seule règle partagée (lib) décide des types autorisés selon le type de véhicule. Les deux formulaires de retour (fiche véhicule et QR) et les deux routes de retour (`PATCH /api/trips/[id]/checkin`, `POST /api/qr/[token]/checkin`) appliquent la même règle.

**Never:** pas de réécriture en base des anciens retours VPSP marqués « complète » : ils restent affichés tels quels. Pas de changement au calcul de `nextDesinfMaxDate` ni à la périodicité (1/2/3 mois). Pas de nouvelle colonne.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Retour non-VPSP | suivi actif, `desinfType: 'complète'` | enregistré « complète » | aucune |
| Retour VPSP | `desinfOnReturn` actif, `desinfType: 'simple'` | enregistré « simple » | aucune |
| Retour VPSP complète | `desinfOnReturn` actif, `desinfType: 'complète'` | refusé | 400 « La désinfection complète d'un VPSP se fait par la mission Désinfection » |
| Retour « Pas de désinf » | véhicule suivi (VPSP ou non), `desinfType: 'aucune'`, sans lot | trajet enregistré avec `desinfType = 'aucune'`, `desinfLotNumber` et `desinfResponsable` NULL (même si un lot est envoyé) ; absent de l'historique ; trajet affiché « 🚫 Pas de désinf. » | aucune |
| Lot manquant | `desinfType: 'simple'` ou `'complète'`, sans lot | refusé | 400 (message actuel) |
| Valeur inconnue | `desinfType: 'trimestrielle'` | refusé | 400 (Zod) |
| Historique, mission Désinfection | trajet `missionType = 'Désinfection'`, `desinfType` NULL | badge « ✨ Complète » | aucune |
| Historique, ancien retour VPSP | `desinfType = 'complète'` | badge « ✨ Complète » (inchangé) | aucune |

</frozen-after-approval>

## Code Map

- `src/lib/desinfOnReturn.ts` -- règle partagée « désinfection à chaque retour ». Y ajouter `DESINF_TYPES` (`simple`, `complète`), `NO_DESINF = 'aucune'`, `DESINF_RETURN_CHOICES` (les trois), `allowedDesinfChoicesAtReturn(vehicleType)` (VPSP → `['simple','aucune']`, sinon les trois) et `displayDesinfType(missionType, desinfType)` (mission Désinfection → `'complète'`, sinon `desinfType`).
- `src/lib/mission-types.ts` -- `DESINFECTION_MISSION_TYPE`, `isVpspVehicleType` : à réutiliser, pas à modifier.
- `src/app/api/trips/[id]/checkin/schema.ts:18` et `src/app/api/qr/[token]/checkin/route.ts:40` -- `desinfType: z.string()` → `z.enum(DESINF_RETURN_CHOICES)`.
- `src/app/api/trips/[id]/checkin/route.ts:185-198` et `src/app/api/qr/[token]/checkin/route.ts:168-180` -- garde `desinfAtReturn` : lot exigé seulement si le choix n'est pas `aucune` ; refus 400 si le choix n'est pas dans `allowedDesinfChoicesAtReturn(vehicle.type)` ; avec `aucune`, écrire `desinfLotNumber` et `desinfResponsable` à NULL.
- `src/components/vehicle/modals/CheckInModal.tsx:580-592` et `src/app/qr/[token]/CheckInForm.tsx:354-366` -- `<select>` du type : options tirées de `allowedDesinfChoicesAtReturn(vehicle.type)` (libellés « 🧼 Simple », « ✨ Complète », « 🚫 Pas de désinf ») ; sur un VPSP, ajouter une aide « La désinfection complète se fait par la mission 🧴 Désinfection. ». Avec « Pas de désinf », masquer le champ lot (et le responsable s'il existe) et ne plus l'exiger côté client. L'état initial `'simple'` reste valable.
- `src/components/vehicle/modals/DesinfHistoryModal.tsx:106-130` -- supprimer la branche « 📅 Trimestrielle » et afficher le badge via `displayDesinfType`.
- `src/components/vehicle/TripItem.tsx:44-56, 160-170` -- badges via `displayDesinfType(trip.missionType, trip.desinfType)` ; `aucune` → badge gris « 🚫 Pas de désinf. ».
- `src/app/vehicles/[id]/types.ts:47,59,61` -- mettre à jour les commentaires (plus de « Trimestrielle » ; `'aucune'` possible sur un trajet).
- `src/app/api/vehicles/[id]/desinfections/route.ts:50-77` -- les requêtes exigent déjà un lot non vide : un trajet `aucune` (lot NULL) en est exclu sans changement. Ne pas modifier.
- Tests existants à adapter : `src/__tests__/components/DesinfHistoryModal.test.tsx` (attend « Trimestrielle »), `src/__tests__/components/CheckInModal.test.tsx`, `src/__tests__/integration/desinf.test.ts`, `src/__tests__/integration/qr.test.ts`, `src/__tests__/unit/zod-schemas.test.ts`.
- `src/lib/mcp/schemas.generated.ts` -- régénérer avec `npm run mcp:catalog` (le schéma Zod change).

## Tasks & Acceptance

**Execution:**
- [x] `src/lib/desinfOnReturn.ts` -- ajouter `DESINF_TYPES`, `NO_DESINF`, `DESINF_RETURN_CHOICES`, `allowedDesinfChoicesAtReturn`, `displayDesinfType` -- une seule règle pour formulaires, routes et affichage.
- [x] `src/app/api/trips/[id]/checkin/schema.ts`, `src/app/api/qr/[token]/checkin/route.ts` -- `z.enum(DESINF_RETURN_CHOICES)`, garde VPSP 400, lot facultatif et NULL avec `aucune` -- le serveur fait foi.
- [x] `src/app/api/trips/[id]/checkin/route.ts` -- garde VPSP 400, lot facultatif et NULL avec `aucune`.
- [x] `src/components/vehicle/modals/CheckInModal.tsx`, `src/app/qr/[token]/CheckInForm.tsx` -- options filtrées, option « Pas de désinf » qui masque le lot, aide VPSP.
- [x] `src/components/vehicle/modals/DesinfHistoryModal.tsx`, `src/components/vehicle/TripItem.tsx`, `src/app/vehicles/[id]/types.ts` -- plus de « Trimestrielle » ; la mission Désinfection s'affiche « ✨ Complète » ; badge « 🚫 Pas de désinf. » sur le trajet.
- [x] Tests : unitaires du lib (VPSP / non-VPSP / null ; mission → complète ; valeur conservée), intégration sur les deux routes : 400 VPSP complète, 400 valeur inconnue, `aucune` sans lot accepté et stocké sans lot ni responsable, trajet `aucune` absent de `GET /api/vehicles/[id]/desinfections`, composant CheckInModal (VPSP : Simple + Pas de désinf ; non-VPSP : les trois ; « Pas de désinf » masque le lot), DesinfHistoryModal (mission → « ✨ Complète », plus de « Trimestrielle »).
- [x] `npm run mcp:catalog`, `package.json` + `package-lock.json` en 5.74.0, entrée `CHANGELOG.md` en français, orientée utilisateur.

**Acceptance Criteria:**
- Given un VPSP avec suivi au retour, when on ouvre le retour (fiche ou QR), then le choix propose « Simple » et « Pas de désinf », et une aide renvoie vers la mission Désinfection.
- Given un véhicule non-VPSP avec suivi, when on ouvre le retour, then « Simple », « Complète » et « Pas de désinf » sont proposés.
- Given l'historique des désinfections d'un VPSP, when on l'ouvre, then aucune ligne n'affiche « Trimestrielle » et les missions Désinfection affichent « ✨ Complète ».
- Given un retour validé avec « Pas de désinf » sans numéro de lot, when on consulte le trajet puis l'historique des désinfections, then le trajet affiche « 🚫 Pas de désinf. » et l'historique ne contient pas ce retour.

## Implementation Notes

Implémenté par sous-agent ; dans le formulaire QR, le choix du type passe au-dessus du lot pour que le masquage du lot se lise naturellement. Fichier de test `sync-vehicle-fleet-metadata.test.ts` en échec dans ce worktree : `exceljs` absent de `node_modules` (sans lien avec ce changement).

## Plan Change Log

## Review Triage Log

**Passe 1 (quick)** — high 0 · medium 1 · low 3 · false 0 · maybe-false 0 · rejeté 1

| Constat | Verdict | Route | Preuve / action |
|---|---|---|---|
| TripItem : mission Désinfection en cours déjà affichée « Désinf. complète » | medium | patch | `displayDesinfType` ignorait `checkInAt` ; badge calculé seulement si `trip.checkInAt`, test ajouté. |
| CheckInForm QR sans test de la nouvelle logique | low | patch | Règle CLAUDE.md ; 3 cas ajoutés à `QRCheckInForm.test.tsx`. |
| CHANGELOG : « Trimestrielle » n'était pas affiché sur les trajets | low | patch | Avant, seul `DesinfHistoryModal` l'affichait ; entrée reformulée. |
| Import double de `@/lib/mission-types` | low | patch | Fusionné dans les deux formulaires. |
| VPSP sans `desinfOnReturn` : « complète » accepté par appel API direct | low | rejeté | Hors matrice (scopée à l'option active), aucun formulaire n'envoie de type sans suivi ; le correctif ajouterait des branches pour un cas d'usage improbable. |

## Design Notes

L'affichage « complète » de la mission Désinfection se fait à la lecture (`displayDesinfType`), pas à l'écriture : les anciennes missions (desinfType NULL) s'affichent donc correctement sans migration, et le check-in de mission reste inchangé.

« Pas de désinf » réutilise `Trip.desinfType` (valeur `aucune`) plutôt qu'une nouvelle colonne : le trajet garde la trace, et l'historique, qui filtre déjà sur un lot non vide, l'ignore naturellement. Le serveur force lot et responsable à NULL pour qu'un lot envoyé par erreur ne fasse pas réapparaître le retour dans l'historique.

## Verification

**Commands:**
- `npx vitest run src/__tests__/unit src/__tests__/components/DesinfHistoryModal.test.tsx src/__tests__/components/CheckInModal.test.tsx src/__tests__/integration/desinf.test.ts src/__tests__/integration/qr.test.ts` -- expected: tout vert
- `npm run lint` -- expected: 0 erreur, 0 avertissement
- `npm run test` -- expected: suite complète verte (dont mcp-catalog)
