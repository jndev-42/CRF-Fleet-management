---
title: 'Story 3 — Emprunt et retour « Révision / Contrôle technique »'
type: feature
ticket: '3'
created: '2026-12-01'
status: built
baseline_revision: '8370d03bdf8c32bab91f9ab2f7c4ed103edbbfcc'
route: full
route_source: auto
risk: medium
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/specs/spec-vehicle-fleet-metadata/domain-model.md'
  - '{project-root}/src/app/api/trips/AGENTS.md'
  - '{project-root}/src/app/api/qr/[token]/checkin/AGENTS.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Quand un conducteur amène un véhicule au garage, rien ne trace dans Martine le CT, la révision ou le contrôle pollution effectués : il faut ressaisir l'entretien à la main et les échéances restent fausses. Couvre CAP-4 de SPEC.md.

**Approach:** Ajouter le motif « Révision / Contrôle technique » aux types de mission ; au retour d'un tel trajet (fiche véhicule et QR), proposer des cases facultatives « Contrôle technique », « Révision », « Contrôle pollution » (si suivi actif) et créer les passages d'entretien correspondants dans la transaction du retour, via le helper de la story 2 qui efface les surcharges manuelles (domain-model.md § 5).

**Success signal:** Rendre un trajet « Révision / Contrôle technique » en cochant CT et pollution crée un passage `CT` et un passage `POLLUTION` datés du jour Europe/Paris au kilométrage retour, efface les surcharges associées et met à jour les échéances ; le rendre sans rien cocher réussit sans toucher l'historique.

## Boundaries & Constraints

**Always:**
- Ajouter `'Révision / Contrôle technique'` à `MISSION_TYPES` (avant `'Autre'`), proposé pour tous les types de véhicule, sur la fiche et au QR.
- Champ Zod optionnel `completedMaintenance: { ct?, revision?, pollution? }` sur `PATCH /api/trips/[id]/checkin` et `POST /api/qr/[token]/checkin` ; ignoré si le trajet n'a pas ce motif.
- Mapping exact domain-model.md § 5.3 : `ct && revision` → `CT_REVISION` ; `ct` seul → `CT` ; `revision` seule → `REVISION` ; `pollution` → `POLLUTION` seulement si `vehicle.pollutionTracking` est actif (sinon ignoré).
- Date = jour Europe/Paris (`parisDay()`), kilométrage = `finalMileageIn`. Écriture dans la transaction existante du retour (`tx`), via `insertMaintenanceRecord(tx, …)` de `src/lib/maintenanceRecords.ts` (story 2), qui efface les surcharges. Routes déjà sous `withAudit`.
- La section « Opérations effectuées » ne s'affiche que pour ce motif ; la case pollution seulement si le suivi pollution est actif.
- Lignes ajoutées sous `## [5.68.0]` de `CHANGELOG.md`.

**Never:**
- Ne pas renommer ni retirer un type de mission existant.
- N'afficher aucune métadonnée véhicule supplémentaire sur `/qr/[token]` hors ce motif et ces cases (seul `pollutionTracking` est exposé par l'API QR, pour la case).
- Pas d'attribution DT ni de règles d'emprunt de l'UL attributaire — story 4.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| CT + révision | trajet motif CT, `{ct:true, revision:true}`, km retour 45 200 | 1 passage `CT_REVISION` du jour à 45 200 ; `nextCtDateOverride` NULL | — |
| CT seul sur VPSP | `{ct:true}` | passage `CT` ; les 2 surcharges NULL | — |
| Révision seule | `{revision:true}` | passage `REVISION` ; surcharges inchangées | — |
| Pollution suivie | `{pollution:true}`, `pollutionTracking` 1 | passage `POLLUTION` ; `nextPollutionDateOverride` NULL | — |
| Pollution non suivie | `{pollution:true}`, `pollutionTracking` 0 | aucun passage | — |
| Rien coché | `{}` ou champ absent | retour 200, aucun passage | — |
| Autre motif | trajet `DPS` avec `{ct:true}` | retour 200, aucun passage | — |
| QR | mêmes cas via `POST /api/qr/[token]/checkin` | mêmes effets | — |
| Zod | `completedMaintenance: { ct: 'oui' }` | 400 | — |
| Échec d'écriture | erreur pendant l'INSERT | rollback : trajet non clos | 500 |

</frozen-after-approval>

## Code Map

- `src/lib/mission-types.ts:10` -- `MISSION_TYPES` ; exporter aussi `MAINTENANCE_MISSION_TYPE`. `missionTypesForVehicle` filtre seulement « Désinfection » : le nouveau type passe partout (fiche `CheckOutModal.tsx:355`, QR `CheckOutForm.tsx:95`, `EditCheckOutModal.tsx:40`, Zod `src/app/api/trips/schema.ts:10`, stats).
- `src/app/api/trips/[id]/checkin/schema.ts` -- `checkInSchema` partagé (route fiche) : ajouter `completedMaintenance`.
- `src/app/api/trips/[id]/checkin/route.ts:188-260` -- transaction `tx` ; `finalMileageIn` ; motif « Désinfection » traité l. 250 : ajouter le bloc entretien au même endroit. Le `SELECT` du véhicule doit lire `type` et `pollutionTracking`.
- `src/app/api/qr/[token]/checkin/route.ts:25` -- schéma Zod local (pas partagé) : y ajouter le même champ (réutiliser un sous-schéma exporté depuis `src/lib/maintenanceRecords.ts` ou `schema.ts`, une seule définition) ; transaction l. 171–215.
- `src/lib/maintenanceRecords.ts` -- livré par la story 2 ; ajouter ici `recordsFromCompletedMaintenance(completed, pollutionTracking)` (pur) et le sous-schéma Zod, pour que les deux routes partagent le mapping.
- `src/components/vehicle/modals/CheckInModal.tsx:141` et `src/app/qr/[token]/CheckInForm.tsx:30` -- motif lu sur le trajet (`isDesinf` comme modèle) ; ajouter la section de cases et l'envoyer dans le corps.
- `src/app/api/qr/[token]/vehicle/route.ts:115` -- exposer `pollutionTracking` (comme `desinfTracking`) ; type client du QR correspondant.
- Type client `Vehicle` de la fiche (`src/app/vehicles/[id]/types.ts`) -- `pollutionTracking` déjà ajouté par la story 1.

## Tasks & Acceptance

**Execution:**
- [x] `src/lib/mission-types.ts` -- nouveau motif.
- [x] `src/lib/maintenanceRecords.ts` -- sous-schéma Zod + mapping pur.
- [x] `src/app/api/trips/[id]/checkin/schema.ts`, `route.ts` -- passages dans la transaction.
- [x] `src/app/api/qr/[token]/checkin/route.ts`, `src/app/api/qr/[token]/vehicle/route.ts` -- idem QR + `pollutionTracking`.
- [x] `CheckInModal.tsx`, `CheckInForm.tsx` -- section « Opérations effectuées ».
- [x] Tests : unitaire du mapping (toutes les combinaisons) ; intégration des deux routes de retour (lignes de la matrice dont 400 Zod, autre motif ignoré, rien coché) ; composants `CheckInModal` / `CheckInForm` (section visible seulement pour ce motif, case pollution conditionnelle) ; mettre à jour les tests qui figent la liste `MISSION_TYPES`.
- [x] `npm run mcp:catalog`, `CHANGELOG.md`.

**Acceptance Criteria:**
- Given un conducteur sur `/qr/[token]` d'un véhicule disponible, when il choisit le motif « Révision / Contrôle technique », then l'emprunt est accepté comme tout autre motif.
- Given un retour de ce motif coché « Contrôle technique », when on ouvre la carte Entretien de la fiche, then le dernier CT est daté du jour et la prochaine échéance est recalculée.

## Implementation Notes

## Plan Change Log

## Review Triage Log

### Pass 1 (quick) — medium 1 patché / low 2 différés / low 1 rejeté
| Verdict | Route | Finding | Evidence |
|---|---|---|---|
| medium | patch | Carte Entretien périmée après un retour depuis la fiche | `onSuccess` de `CheckInModal` (`page.tsx:374-386`) n'appelle pas `bumpMaintenanceRefresh` ; les passages ne sont rechargés que sur changement de `vehicle.id` ou de la clé |
| low | defer | `src/app/api/trips/[id]/checkin/AGENTS.md` ne décrit pas `completedMaintenance` | correction dans un fichier de contexte agent → différé |
| low | defer | `src/app/api/qr/[token]/checkin/AGENTS.md` : numérotation 6 avant 5, entrée et détails DB incomplets | idem |
| low | reject | `date('now')` UTC de la désinfection vs `parisDay()` | code antérieur, hors intention de la story |

## Verification

**Commands:**
- `npx vitest run src/__tests__/integration src/__tests__/unit` -- expected: vert
- `npm run test` -- expected: suite complète verte
- `npm run lint` -- expected: 0 erreur, 0 warning
