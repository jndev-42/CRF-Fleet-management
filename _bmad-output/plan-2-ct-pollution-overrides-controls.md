---
title: 'Story 2 — Calcul CT et Contrôle Pollution, surcharges manuelles et Suivi technique'
type: feature
ticket: '2'
created: '2026-12-01'
status: built
baseline_revision: 'b1250d29945eb813e18c047730d473ff41528792'
route: full
route_source: auto
risk: medium
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/specs/spec-vehicle-fleet-metadata/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-vehicle-fleet-metadata/domain-model.md'
  - '{project-root}/src/lib/fleetTracking/AGENTS.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Le prochain CT ignore les périodicités `Remorque`/`Quad`/`Moto`, le contrôle pollution n'est ni calculé ni suivi, et un gestionnaire ne peut pas corriger une échéance calculée. Couvre CAP-3 et CAP-5 de SPEC.md.

**Approach:** Implémenter domain-model.md § 3 (CT par type, `defaultPollutionTracking`, contrôle pollution, surcharges manuelles et leur effacement automatique) dans des fonctions pures de `src/lib/maintenanceUtils.ts`, et domain-model.md § 4 (type `POLLUTION` dans `VehicleMaintenanceRecord` et dans Suivi technique › Contrôles), consommés à l'identique par la carte Entretien et par les Contrôles.

**Success signal:** Un VPSP thermique affiche une échéance « Contrôle pollution » sur sa carte Entretien et dans Suivi technique › Contrôles (compteurs, rendez-vous et tâche liée comme le CT) ; une date CT saisie par un gestionnaire prévaut jusqu'à l'enregistrement d'un nouveau CT, qui l'efface.

## Boundaries & Constraints

**Always:**
- Règles exactes de domain-model.md § 3.1, 3.2, 3.3, 3.4 (dont : `Remorque` → aucun CT ni pollution ; électrique / non applicable → pas de pollution par défaut ; surcharge ISO valide prioritaire avec `isManualOverride`).
- Jours `YYYY-MM-DD`, calendrier Europe/Paris ; réutiliser `addYears`/`parisDay` existants plutôt que de dupliquer l'arithmétique de dates.
- Effacement automatique des surcharges au même endroit pour tout ajout de passage (helper serveur partagé, réutilisé par la story 3).
- Surcharges et `pollutionTracking` modifiables seulement par `canManageVehicles` via `PATCH /api/vehicles/[id]` ; Zod `YYYY-MM-DD` ou `null`.
- À la création, `pollutionTracking` absent → `defaultPollutionTracking(type, fuelType)`.
- `npm run mcp:catalog` régénéré ; lignes ajoutées sous `## [5.68.0]` de `CHANGELOG.md` (sans changer la version).

**Never:**
- Pas de notification, cron ni alerte d'échéance pollution.
- Pas d'inclusion des véhicules attribués (`assignedUlId`) dans les Contrôles — story 4.
- Pas de motif d'emprunt ni de cases au retour — story 3.
- Ne pas stocker d'échéance calculée en base (seules les surcharges sont stockées).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| CT Remorque | type `Remorque`, MEC 2020-05-01 | `null` | — |
| CT Quad sans historique | MEC 2022-03-10 | 2027-03-10 | — |
| CT Moto avec CT 2024-06-01 | — | 2027-06-01 | — |
| CT VL avec CT 2025-01-15 | — | 2027-01-15 | — |
| CT surcharge | override 2026-12-20 | 2026-12-20, `isManualOverride` | — |
| Pollution désactivée | `pollutionTracking` false | `null` | — |
| Pollution VPSP | dernier CT 2025-04-01, POLLUTION 2025-06-01 | 2026-06-01 | — |
| Pollution Utilitaire cycle fait | lastCt 2025-01-10, lastPoll 2026-01-20 | 2028-01-10 | — |
| Pollution Utilitaire à faire | lastCt 2025-01-10, aucun POLLUTION | 2026-01-10 | — |
| Pollution sans CT | lastPoll 2025-03-01 | 2027-03-01 ; sans rien, MEC 2021-02-01 → 2026-02-01 | — |
| Défaut pollution | (`PCM`, null) / (`Utilitaire`,`Électrique`) / (`VL`,`Diesel`) / (`Remorque`,null) | true / false / false / false | — |
| Ajout CT efface surcharge | VPSP avec 2 surcharges, POST record `CT` | `nextCtDateOverride` et `nextPollutionDateOverride` NULL | — |
| Ajout POLLUTION | VL avec surcharge pollution | seule `nextPollutionDateOverride` NULL | — |
| PATCH surcharge non gestionnaire | rôle `CHVL` | 403 | — |
| PATCH surcharge mal formée | `'20/12/2026'` | 400 | — |
| Contrôles pollution | VPSP thermique, `pollutionTracking` 1 | ligne `<id>:POLLUTION` comptée dans « À dater », « Sous 30 jours » ou « Dépassées » ; rendez-vous `controlType: 'POLLUTION'` accepté avec tâche liée | — |

</frozen-after-approval>

## Code Map

- `src/lib/maintenanceUtils.ts:24` -- `getNextCtDate(vehicle, records): Date | null`, appelé par `MaintenanceCard.tsx:54` et `fleetTracking/controls.ts:177`. Garder sa signature (retourne `getCtSchedule(...).date`) ; ajouter `getCtSchedule`, `defaultPollutionTracking`, `getPollutionSchedule`, `getNextPollutionDate`. `VehicleForCt` gagne `nextCtDateOverride?`, `pollutionTracking?`, `nextPollutionDateOverride?`.
- `src/app/vehicles/[id]/types.ts:120` -- `MaintenanceRecord.type` : ajouter `'POLLUTION'` ; type `Vehicle` (champs ajoutés par la story 1 : `pollutionTracking`, overrides).
- `src/app/api/vehicles/[id]/maintenance/route.ts:13` -- enum Zod ; INSERT l. 113 : passer par le nouveau helper serveur `src/lib/maintenanceRecords.ts` (`insertMaintenanceRecord(exec, { vehicleId, vehicleType, date, type, mileage })` : insère puis efface les surcharges selon § 3.4 ; `exec` est `db` ou une transaction `db.transaction('write')` — la story 3 l'appellera depuis la transaction des routes de retour). `[recordId]/route.ts` (suppression) inchangé.
- `src/app/api/vehicles/[id]/route.ts` -- `updateVehicleSchema` + `createVehicleSchema` dans `src/app/api/vehicles/route.ts` (INSERT explicite : ajouter `pollutionTracking`). PATCH écrit génériquement toute clé Zod présente.
- `src/components/vehicle/MaintenanceCard.tsx` -- lignes « Contrôle technique » et nouvelle « Contrôle pollution » ; mention discrète « ajustée manuellement » ; la valeur principale reste l'échéance la plus proche (inclure la pollution).
- `src/app/vehicles/[id]/VehicleDetailGrid.tsx` -- `MaintenanceCard` n'est rendue que si `firstRegistrationDate` : la rendre aussi quand une surcharge ou le suivi pollution existe (sinon un gestionnaire ne peut pas saisir de surcharge).
- `src/components/vehicle/modals/EditRevisionIntervalsModal.tsx` -- ouvert par le crayon de la carte Entretien : ajouter les deux dates de surcharge (avec « Revenir au calcul automatique » = `null`) et l'interrupteur `pollutionTracking`.
- `src/components/vehicle/modals/AddVehicleModal.tsx` / `EditVehicleModal.tsx` -- case « Suivi du contrôle pollution » ; dans Add, pré-cochée via `defaultPollutionTracking` au changement de type/carburant tant que l'utilisateur n'y a pas touché.
- `src/components/vehicle/modals/MaintenanceHistoryModal.tsx:18,186` -- libellé et option `POLLUTION` (« Contrôle pollution »).
- `src/lib/fleetTracking/controls.ts` -- `CONTROL_TYPES`, `CONTROL_TYPE_LABELS`, `CONTROL_TYPE_TASK_LABELS` (§ 4), `TYPE_ORDER` (ajouter `POLLUTION: 3`), `ControlVehicle` (3 champs), `vehicleDues` (CT via schedule avec override, ligne POLLUTION). Les états, seuils et compteurs existants s'appliquent tels quels.
- `src/lib/fleetTracking/controlsStore.ts:71` -- `SELECT` du véhicule : ajouter `pollutionTracking`, `nextCtDateOverride`, `nextPollutionDateOverride` ; mapping l. 84.
- `src/app/api/fleet-tracking/controls/appointments/route.ts:87` -- refuse un type sans échéance : rien à changer si `vehicleDues` produit la ligne.
- `src/components/fleetTracking/ControlsTable.tsx`, `AppointmentModal.tsx` -- consomment `CONTROL_TYPE_LABELS` : vérifier qu'aucune liste de types n'y est codée en dur.
- `src/lib/fleetTracking/AGENTS.md` -- mentionne l'interdiction de modifier `getNextCtDate` « from here » : la logique change dans `maintenanceUtils.ts`, pas dans `controls.ts` ; mettre à jour la ligne `controls.ts` du tableau (pollution).

## Tasks & Acceptance

**Execution:**
- [x] `src/lib/maintenanceUtils.ts` -- schedules CT/pollution, défaut pollution, surcharges -- source unique du calcul.
- [x] `src/lib/maintenanceRecords.ts` (nouveau, serveur) -- insertion d'un passage + effacement des surcharges -- partagé avec la story 3.
- [x] `src/app/api/vehicles/[id]/maintenance/route.ts` -- enum `POLLUTION`, helper.
- [x] `src/app/api/vehicles/route.ts`, `src/app/api/vehicles/[id]/route.ts` -- `pollutionTracking` (+ défaut à la création) et surcharges (PATCH), GET les renvoie.
- [x] `types.ts`, `MaintenanceCard.tsx`, `VehicleDetailGrid.tsx`, `EditRevisionIntervalsModal.tsx`, `AddVehicleModal.tsx`, `EditVehicleModal.tsx`, `MaintenanceHistoryModal.tsx` -- UI.
- [x] `src/lib/fleetTracking/controls.ts`, `controlsStore.ts`, `AGENTS.md` -- type POLLUTION.
- [x] Tests : unitaires `maintenanceUtils` (toutes les lignes de calcul de la matrice), `controls` (ligne POLLUTION, états, compteurs, ordre) ; intégration POST maintenance (`POLLUTION` 201, effacement des surcharges), PATCH surcharges (401/403/400/200), POST rendez-vous `POLLUTION` (201 avec tâche) ; composant `MaintenanceCard` (ligne pollution, mention de surcharge).
- [x] `npm run mcp:catalog`, `CHANGELOG.md`.

**Acceptance Criteria:**
- Given un gestionnaire sur la carte Entretien d'un VL, when il saisit une date de prochain CT puis enregistre, then la carte affiche cette date marquée comme ajustée, et « Revenir au calcul automatique » rétablit la date calculée.
- Given Suivi technique › Contrôles d'une UL avec un VPSP thermique, when la page se charge, then une ligne « Contrôle pollution » apparaît et un rendez-vous garage avec tâche liée peut y être pris comme pour le CT.

## Implementation Notes

- `parisDay` / `addYears` moved from `fleetTracking/controls.ts` to `maintenanceUtils.ts` (controls re-exports them) to avoid a circular import while reusing them.
- `POST /api/vehicles/[id]/maintenance` writes through `insertMaintenanceRecord` inside `db.transaction('write')`.
- `EditRevisionIntervalsModal` (title now « Entretien et échéances ») always sends `pollutionTracking` and both overrides (empty = `null`); hides them for a `Remorque`.
- `PUT /api/fleet-tracking/controls/appointments` answers 200 (existing contract), not 201: the POLLUTION appointment test asserts 200 + linked task.
- `MaintenanceCard` is still hidden when the vehicle has neither MEC, override nor pollution tracking (plan scope).

## Plan Change Log

## Review Triage Log

### Pass 1 (quick) — high 0 / medium 3 / low 2 — tous patchés
| Verdict | Route | Finding | Evidence |
|---|---|---|---|
| medium | patch | Historique d'entretien non chargé sans date de MEC alors que la carte s'affiche | `useVehicleDetail.ts:108` retourne tôt sur `!firstRegistrationDate` ; carte et Contrôles divergent |
| medium | patch | Surcharge effacée côté serveur toujours affichée après ajout d'un passage | `page.tsx:507-515` ne rafraîchit que les passages, pas le véhicule ; la surcharge reste prioritaire à l'écran |
| medium | patch | Suivi pollution activable sur une `Remorque` | `PollutionTrackingField` affiché pour tout type ; POST/PATCH acceptent le drapeau ; contraire à § 3.2 |
| low | patch | Choix manuel de la case pollution conservé à la réouverture de la modale d'ajout | `pollutionChoice` jamais réinitialisé dans l'effet `isOpen` |
| low | patch | Commentaire de `fleetTracking/schema.ts:231` sans `POLLUTION` | doc périmée, correction directe |

## Design Notes

```ts
export interface DueSchedule { date: Date | null; isManualOverride: boolean }
export function getCtSchedule(v: VehicleForCt, records: MaintenanceRecord[]): DueSchedule
export function getNextCtDate(v, records) { return getCtSchedule(v, records).date }
```
Les `Date` retournées restent construites comme aujourd'hui (minuit UTC d'un `YYYY-MM-DD`), pour que `parisDay(date)` et `diffDays` de la carte donnent le même jour. Une surcharge invalide (non ISO) est ignorée et le calcul automatique s'applique.

## Verification

**Commands:**
- `npx vitest run src/__tests__/unit src/__tests__/integration/vehicles.test.ts` -- expected: vert (ajouter les fichiers d'intégration maintenance / contrôles créés)
- `npm run test` -- expected: suite complète verte
- `npm run lint` -- expected: 0 erreur, 0 warning
