---
title: 'Story 1 — Schéma véhicule, nouveaux types et métadonnées enrichies'
type: feature
ticket: '1'
created: '2026-12-01'
status: built
baseline_revision: '9419c9e32490ed66282e662fe12c9e3ef1bccfeb'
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
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Martine ne stocke ni marque, modèle, places, assurance ni N° BAUS des véhicules, ne connaît que 4 types (`VL`, `VPSP`, `Utilitaire`, `Moto`) et nomme « Nom du véhicule » ce que la flotte appelle l'« Indicatif ». Couvre CAP-1 et CAP-2 de SPEC.md.

**Approach:** Ajouter toutes les nouvelles colonnes `Vehicle` de domain-model.md § 1 au schéma dev/test (les colonnes des stories 2–4 incluses, pour n'avoir qu'une évolution de schéma), une liste canonique `VEHICLE_TYPES` à 8 types partagée par formulaires, API et filtres, les nouveaux champs dans les routes POST/PATCH/GET et dans `/vehicles/[id]` + modales Ajouter/Éditer, et renommer le libellé « Nom du véhicule » en « Indicatif » avec synchronisation `InvLocation`.

**Success signal:** Créer ou modifier un VPSP avec Marque, Modèle, Date de MEC, Places, Assurance, N° Série BAUS les persiste et les affiche sur `/vehicles/[id]` ; un VL n'affiche jamais le champ BAUS ; un véhicule `Minibus`/`Remorque`/`PCM`/`Quad` se crée, s'édite, se filtre sur `/vehicles` et dans la Vue globale.

## Boundaries & Constraints

**Always:**
- Colonnes ajoutées par `ALTER TABLE ... ADD COLUMN` idempotent (`PRAGMA table_info`) dans `scripts/setup-dev.ts`, et déclarées dans le `CREATE TABLE "Vehicle"` de `src/__tests__/integration/setup.ts` : `brand`, `model`, `seats`, `insurance`, `bausSerialNumber`, `pollutionTracking INTEGER NOT NULL DEFAULT 0`, `nextCtDateOverride`, `nextPollutionDateOverride`, `assignedUlId` (+ index `idx_Vehicle_assignedUlId`). Pas de `CHECK` SQL.
- Validation Zod selon domain-model.md § 1 (marque ≤ 80, modèle ≤ 120, places 0–99 entier, assurance `Tous risques`|`Tiers`, BAUS ≤ 64, `vin` ≤ 32). `type` validé contre `VEHICLE_TYPES`. Dates `YYYY-MM-DD` ou `null`.
- `bausSerialNumber` forcé à `null` côté API quand le type (final, après PATCH) n'est pas `VPSP` ; jamais affiché ni éditable hors VPSP.
- `canBorrow` inchangé : seul `VPSP` exige `CHVPSP`.
- Renommage `name` via PATCH : met à jour dans le même flux `InvLocation.name` où `type = 'VEHICLE' AND vehicleId = <id> AND name = <ancien nom>`, uniquement si la table `InvLocation` existe.
- SQL paramétré uniquement ; écritures via `withAudit` (déjà en place sur ces routes).
- `npm run mcp:catalog` régénéré (schémas Zod modifiés). Version `5.68.0` dans `package.json` + `package-lock.json`, entrée `## [5.68.0]` dans `CHANGELOG.md` en français, orientée utilisateur (les stories suivantes y ajouteront leurs lignes).

**Never:**
- Ne pas renommer la colonne `name` ni changer le routage `/vehicles/[id]` par `name`.
- Ne pas ajouter ces métadonnées aux cartes `/vehicles` (`VehicleCard`) ni à `/qr/[token]`.
- Pas de calcul CT/pollution, de surcharge ni d'UI `pollutionTracking`/overrides (story 2), pas de motif d'emprunt (story 3), pas d'API d'attribution ni de badge (story 4), pas de script prod (story 5) — seules les colonnes existent.
- Pas d'index `UNIQUE` sur `bausSerialNumber`, pas de checksum VIN.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Création VPSP complète | POST type `VPSP` + brand, model, seats 9, insurance `Tous risques`, bausSerialNumber, firstRegistrationDate | 201, colonnes persistées, GET `/api/vehicles/[name]` les renvoie | — |
| BAUS sur non-VPSP | POST/PATCH type `VL` avec `bausSerialNumber` | Persisté `NULL` | — |
| PATCH VPSP → VL | Véhicule VPSP avec BAUS, PATCH `{type:'VL'}` | `bausSerialNumber` passe à `NULL` | — |
| Type inconnu | POST `type: 'Tracteur'` | 400 Zod | message français |
| Assurance invalide | `insurance: 'Collision'` | 400 | — |
| Places hors bornes | `seats: 120` ou `-1` | 400 | — |
| Remorque 0 place | type `Remorque`, `seats: 0` | 201 | — |
| Renommage avec InvLocation | PATCH `{name:'VPSP 753'}` sur véhicule lié à une `InvLocation` VEHICLE | `InvLocation.name` = `VPSP 753` | sans table InvLocation : pas d'erreur |
| Nouveaux types filtrés | véhicules `Minibus`, `Quad` | puces de type canoniques (`Minibus`, pas `MINIBUS`) dans filtres `/vehicles` et Vue globale | — |
| Conduite | `canBorrow(['CHVL'], 'Quad')` / `('PCM')` / `('VPSP')` | true / true / false | — |

</frozen-after-approval>

## Code Map

- `src/lib/vehicleTypes.ts` (nouveau) -- `VEHICLE_TYPES` (ordre : `VPSP`, `VL`, `Utilitaire`, `Moto`, `Minibus`, `Remorque`, `PCM`, `Quad`), type `VehicleType`, `INSURANCE_OPTIONS`.
- `src/lib/dtAvailability.ts:169` -- `KNOWN_TYPES` local à 4 types : le remplacer par `VEHICLE_TYPES` (normalisation + ordre des puces, utilisés par `src/app/vehicles/dtFilters.ts` pour `/vehicles` et la Vue globale).
- `src/app/api/vehicles/route.ts:11` -- `createVehicleSchema` ; INSERT ligne ~339 (liste de colonnes explicite) et objet de retour qui suit. `vin` y est forcé à `null` (« écrit uniquement par le flux de connexion ») : le laisser tel quel (VIN saisi seulement via édition si déjà exposé ; ne pas ajouter de saisie VIN, hors périmètre).
- `src/app/api/vehicles/[id]/route.ts:15` -- `updateVehicleSchema` ; `patchHandler` (~l. 255) construit le `SET` dynamiquement depuis toutes les clés Zod → les nouveaux champs passent automatiquement ; ajouter la règle BAUS (lire `type` courant dans le `SELECT` initial) et la synchro `InvLocation`. GET (~l. 140–170) construit l'objet `vehicle` champ par champ : y ajouter les nouveaux champs (y compris `pollutionTracking` booléen, overrides, `assignedUlId`, lus mais non exploités ici).
- `src/app/vehicles/[id]/types.ts` -- type `Vehicle` côté client : ajouter les champs.
- `src/app/vehicles/[id]/VehicleDetailGrid.tsx` -- grille de `DetailCard` : ajouter une carte « Identification » (ou cartes simples) Marque / Modèle / Date de MEC (1ère immatriculation) / Nombre de places / Assurance / N° Série BAUS (VPSP seulement). Garder le fichier lisible ; extraire un petit composant si > ~200 lignes.
- `src/components/vehicle/modals/AddVehicleModal.tsx` (l. ~159 `<option>` en dur) et `EditVehicleModal.tsx` (l. ~187) -- libellé « Nom du véhicule » → « Indicatif » ; options de type générées depuis `VEHICLE_TYPES` ; nouveaux champs ; champ BAUS rendu seulement si type `VPSP` ; libellé « Date de MEC (1ère immatriculation) ».
- `scripts/setup-dev.ts:223` (CREATE) et `:296` (migrations idempotentes Vehicle) -- suivre le motif de la boucle `for (const [col, type] of ...)` l. 327.
- `src/__tests__/integration/setup.ts:34` -- `CREATE TABLE "Vehicle"` de test.
- `src/lib/roles.ts` -- `canBorrow` : ne pas modifier, seulement tester.
- Tests existants à mettre à jour si libellé cherché : `src/__tests__/components/AddVehicleModal.test.tsx` (« Nom du véhicule »), `src/__tests__/integration/vehicles.test.ts`.
- `InvLocation` (schéma `scripts/setup-dev.ts:548`, colonnes `type`, `name`, `vehicleId`) : aucune route ne l'utilise aujourd'hui ; vérifier l'existence via `sqlite_master` avant l'UPDATE.

## Tasks & Acceptance

**Execution:**
- [x] `src/lib/vehicleTypes.ts` -- créer `VEHICLE_TYPES`, `VehicleType`, `INSURANCE_OPTIONS` -- source unique des types.
- [x] `src/lib/dtAvailability.ts` -- `KNOWN_TYPES` ← `VEHICLE_TYPES` -- filtres et Vue globale connaissent les 8 types.
- [x] `scripts/setup-dev.ts`, `src/__tests__/integration/setup.ts` -- nouvelles colonnes + index -- schéma dev/test.
- [x] `src/app/api/vehicles/route.ts` -- Zod + INSERT + retour -- création avec métadonnées ; BAUS null hors VPSP.
- [x] `src/app/api/vehicles/[id]/route.ts` -- Zod, règle BAUS sur type final, synchro InvLocation, GET enrichi.
- [x] `src/app/vehicles/[id]/types.ts`, `VehicleDetailGrid.tsx` -- affichage des métadonnées.
- [x] `AddVehicleModal.tsx`, `EditVehicleModal.tsx` -- « Indicatif », 8 types, nouveaux champs, BAUS conditionnel.
- [x] Tests : `src/__tests__/unit/vehicleTypes.test.ts` (types, `canBorrow` sur les 8 types, normalisation des nouveaux types dans `dtAvailability`), intégration `vehicles.test.ts` (lignes de la matrice : 201, 400 type/assurance/places, BAUS null, PATCH VPSP→VL, renommage InvLocation), composants Add/Edit (libellé Indicatif, BAUS visible seulement en VPSP).
- [x] `npm run mcp:catalog`, `package.json`/`package-lock.json` 5.68.0, `CHANGELOG.md` entrée 5.68.0.

**Acceptance Criteria:**
- Given un gestionnaire sur `/vehicles/[id]` d'un VPSP, when il ouvre Éditer et saisit les 6 métadonnées, then après enregistrement la fiche les affiche toutes.
- Given un VL, when on ouvre sa fiche ou sa modale d'édition, then aucun champ « N° Série BAUS » n'est visible.
- Given la page `/qr/[token]` et les cartes `/vehicles`, when on les compare avant/après, then aucune nouvelle métadonnée n'y apparaît.

## Implementation Notes

- `canBorrow` n'existe pas dans `src/lib/roles.ts` : la règle vit dans `getBorrowEligibility` (`src/lib/vehicleBorrowEligibility.ts`) et la garde de `POST /api/trips` ; testée via `getBorrowEligibility`, rien modifié.
- `vin` laissé hors des schémas POST/PATCH (un test existant exige que le PATCH l'ignore ; hors périmètre selon la Code Map).
- Schémas partagés dans `src/lib/vehicleMetadata.ts` ; type accepté sans casse et stocké en graphie canonique. Les types hors liste (ex. `VPSP (Ambulance)`) sont désormais refusés (400) ; la modale d'édition force le choix d'un type pour un véhicule hérité.
- BAUS : forcé à `null` quand le type final n'est pas VPSP et que `type` ou `bausSerialNumber` figure dans le PATCH ; GET ne l'expose que pour un VPSP.
- Renommage + `InvLocation` dans un même `db.batch(..., 'write')`.

## Plan Change Log

## Review Triage Log

### Pass 1 (quick) — high 0 / medium 2 / low 2 patched / low 3 rejected / false 1
| Verdict | Route | Finding | Evidence |
|---|---|---|---|
| medium | patch | VPSP jugé par égalité canonique (GET, règle BAUS, VehicleIdentityCard) alors que le reste de l'app teste `includes('VPSP')` | un type stocké `VPSP (Ambulance)` exige CHVPSP mais perd son BAUS sur un PATCH partiel (`finalType` null) |
| medium | patch | Date de MEC stockée hors `YYYY-MM-DD` renvoyée telle quelle par la modale d'édition → 400 sur toute sauvegarde | `optionalIsoDateSchema` strict, aucune normalisation à la lecture |
| low | patch | Libellé « Date de première immatriculation » restant dans `EditRevisionIntervalsModal.tsx:67` | domain-model § 1 : libellé harmonisé partout ; correction directe |
| low | patch | `assignedUlId` sans FK dans le schéma de test, avec FK en dev | divergence qui masquerait un `ON DELETE SET NULL` en story 4 ; correction directe |
| false | reject | InvLocation renommée par `vehicleId` seulement | règle exacte du plan ; une location sans `vehicleId` n'est pas liée au véhicule |
| low | reject | `name` non trimé | antérieur au diff, rare |
| low | reject | taille des modales / gabarit composant / style inline `display: contents` | aucun défaut visible pour l'utilisateur, refonte hors périmètre |
| low | reject | test qui renomme `InvLocation` | fragile seulement si le test échoue entre deux renommages ; `finally` le restaure |

## Design Notes

Le PATCH générique écrit toute clé Zod présente : la règle BAUS se fait donc en normalisant `data` avant la boucle — si le type final (`data.type ?? current.type`) n'est pas `VPSP`, forcer `data.bausSerialNumber = null` (et l'écrire même s'il n'était pas fourni quand le type change). Les nouvelles colonnes des stories 2–4 sont créées ici mais n'apparaissent dans aucun schéma Zod de cette story, sauf lecture dans GET.

## Verification

**Commands:**
- `npx vitest run src/__tests__/unit/vehicleTypes.test.ts src/__tests__/integration/vehicles.test.ts src/__tests__/components/AddVehicleModal.test.tsx` -- expected: tout vert
- `npm run test` -- expected: suite complète verte
- `npm run lint` -- expected: 0 erreur, 0 warning
