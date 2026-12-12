---
title: "Afficher et renseigner le champ facultatif « test » sur la fiche véhicule"
type: feature
ticket: '1'
created: '2026-12-12'
status: built
baseline_revision: '1c6c8da1f73128128d79191e267789942f6e96ac'
route: oneshot
route_source: auto
risk: low
review: none
review_source: pinned
lenses_ran: []
review_loop_iteration: 0
followup_review_recommended: false
context:
  - _bmad-output/backlog/story-colonne-test-vehicule.md
  - _bmad-output/backlog/story-colonne-test-vehicule-architecture.md
warnings: []
deferred: []
---

<intent-contract>

## Intent

**Problem:** La table `Vehicle` ne possède pas de colonne texte facultative `test`, ce qui empêche les gestionnaires de stocker une information libre sur un véhicule et de la consulter sur sa fiche.

**Approach:** Ajouter la colonne nullable `Vehicle.test` (`TEXT`) via une migration additive idempotente et réutiliser le pipeline existant des métadonnées véhicule (`vehicleMetadataFields` côté API, `VehicleMetadataFields` et `VehicleIdentityCard` côté UI) afin d'exposer le champ « Test » uniquement sur la fiche véhicule et ses formulaires de création/édition.

## Boundaries & Constraints

**Always:**
- `test` est une chaîne facultative trimmée de 255 caractères maximum ; une chaîne vide ou uniquement composée d'espaces est normalisée en `null`.
- La ligne « Test » apparaît dans la carte « Identification » pour tous les types de véhicules, avec « — » si la valeur est absente ou vide.
- Seuls les utilisateurs ayant `canManageVehicles` peuvent éditer `test` (via UI et API) ; les autres le voient en lecture seule et tout `PATCH` est refusé (`403`).
- La migration `scripts/add-vehicle-test.ts` est additive, idempotente, en dry-run par défaut, et applique le changement avec `--apply`.
- Régénérer `src/lib/mcp/schemas.generated.ts` via `npm run mcp:catalog` après modification de `src/lib/vehicleMetadata.ts`.

**Never:**
- Ne pas exposer `test` dans `GET /api/vehicles`, `fleetTable`, la vue liste (cartes/tableau), la fiche QR publique (`/api/qr/[token]/vehicle`), les filtres de recherche ou la synchronisation d'inventaire.
- Ne pas modifier le comportement des autres champs d'Identification (marque, modèle, MEC, places, assurance, BAUS, VIN), le cloisonnement UL/DT, les réservations, sorties/retours ou entretiens.
- Ne pas exécuter de migration contre une base distante ; tests locaux uniquement.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Création avec valeur | `POST /api/vehicles` avec `test: "  info libre  "` | `201`, `test: "info libre"` persisté et retourné par `GET /api/vehicles/[id]` | Aucune erreur |
| Création sans valeur / espaces | `POST /api/vehicles` sans `test` ou `test: "   "` | `201`, `test: null` en base et sur `GET /api/vehicles/[id]` | Aucune erreur |
| Longueur maximale exacte | `POST` ou `PATCH` avec `test` de 255 caractères | Accepté et persisté | Aucune erreur |
| Dépassement longueur | `POST` ou `PATCH` avec `test` de 256 caractères | Refusé, base inchangée | HTTP `400` avec `Test : 255 caractères maximum` dans `details` |
| Modification et effacement | `PATCH /api/vehicles/[id]` avec `"nouveau"` puis `""` ou `null` | Mise à jour puis `null` persisté ; omit `test` préserve la valeur | Aucune erreur |
| Utilisateur non gestionnaire | `PATCH /api/vehicles/[id]` avec `test` sans `canManageVehicles` | Requête refusée, valeur en base inchangée ; pas de bouton d'édition sur la carte | HTTP `403` |
| Affichage fiche | `VehicleIdentityCard` avec `test: "ABC"` puis `test: null` / `undefined` | Ligne `Test` affiche `"ABC"` puis `"—"` | Aucune erreur |
| Migration idempotente | Table `Vehicle` sans `test` avec ligne existante, migration exécutée 2 fois | Colonne `test TEXT` ajoutée, ligne existante conservée avec `test = NULL`, 2e run no-op | Aucune erreur |

</intent-contract>

## Code Map

- `scripts/add-vehicle-photo.ts` -- Modèle à réutiliser pour la migration idempotente (`PRAGMA table_info("Vehicle")`, dry-run par défaut, `--apply`).
- `scripts/add-vehicle-test.ts` -- Nouveau script de migration additive pour `Vehicle.test TEXT`.
- `scripts/setup-dev.ts` -- Bloc métadonnées enrichies (~L334) : ajouter `['test', 'TEXT']`.
- `src/__tests__/integration/setup.ts` -- `createTables()` (~L64) : ajouter `test TEXT,` au `CREATE TABLE IF NOT EXISTS "Vehicle"`.
- `src/lib/vehicleMetadata.ts` -- `vehicleMetadataFields` (~L37) : ajouter `test: optionalText(255, 'Test')`.
- `src/app/api/vehicles/route.ts` -- `postHandler()` (~L440, ~L493) : inclure `test` dans l'`INSERT` et la réponse `201`. Ne pas toucher `GET()`.
- `src/app/api/vehicles/[id]/route.ts` -- `GET()` (~L180) : exposer `test: (row.test as string | null) ?? null`. `patchHandler()` couvre `test` automatiquement via `...vehicleMetadataFields`.
- `src/lib/mcp/schemas.generated.ts` -- Régénéré par `npm run mcp:catalog`.
- `src/app/vehicles/[id]/types.ts` -- Interface `Vehicle` (~L113) : ajouter `test?: string | null;`.
- `src/components/vehicle/VehicleIdentityCard.tsx` -- `VehicleIdentityCard()` (~L34) : ajouter `rows.push(['Test', vehicle.test || '—']);`.
- `src/components/vehicle/modals/VehicleMetadataFields.tsx` -- Ajouter `test` à `VehicleMetadataValues`, `EMPTY_VEHICLE_METADATA`, `metadataPayload()` et au JSX (`id="vehicle-test"`, `maxLength={255}`, tous types).
- `src/components/vehicle/modals/EditIdentityModal.tsx` -- Initialiser `test: vehicle.test ?? ''` dans `metadata`.
- `src/components/vehicle/modals/EditVehicleModal.tsx` -- Initialiser `test: vehicle.test ?? ''` dans `metadataFromVehicle()`.
- `src/__tests__/integration/vehicles.test.ts` -- Tests API, validation et migration idempotente.
- `src/__tests__/components/EditIdentityModal.test.tsx`, `AddVehicleModal.test.tsx`, `EditVehicleModal.test.tsx` -- Tests UI fiche et modales.

## Tasks & Acceptance

**Execution:**
- [x] `scripts/add-vehicle-test.ts` -- Créer le script de migration idempotent (modèle `add-vehicle-photo.ts`, dry-run par défaut, `--apply`) avec une fonction exportable testable localement -- Couvre la migration additive sur bases existantes.
- [x] `scripts/setup-dev.ts` -- Ajouter `['test', 'TEXT']` à la boucle de migration `Vehicle` -- Maintient l'initialisation locale à jour.
- [x] `src/__tests__/integration/setup.ts` -- Ajouter `test TEXT,` dans `createTables()` -- Aligne la base de test d'intégration.
- [x] `src/lib/vehicleMetadata.ts` -- Ajouter `test: optionalText(255, 'Test')` dans `vehicleMetadataFields` -- Validation partagée `POST`/`PATCH` (trim, vide → `null`, max 255).
- [x] `src/app/api/vehicles/route.ts` et `src/app/api/vehicles/[id]/route.ts` -- Persister et retourner `test` dans `POST` et `GET /api/vehicles/[id]` sans modifier `GET /api/vehicles` -- Expose `test` uniquement sur le périmètre fiche/création/édition.
- [x] `src/lib/mcp/schemas.generated.ts` -- Synchroniser les entrées `/api/vehicles` et `/api/vehicles/[id]` avec `vehicleMetadataFields` -- Aligne le catalogue MCP avec les schémas Zod (`npm run mcp:catalog` vérifié en CI).
- [x] `src/app/vehicles/[id]/types.ts`, `src/components/vehicle/VehicleIdentityCard.tsx`, `src/components/vehicle/modals/VehicleMetadataFields.tsx`, `EditIdentityModal.tsx`, `EditVehicleModal.tsx` -- Typer, afficher la ligne `Test` (`—` si vide) et ajouter le champ `id="vehicle-test"` dans les trois modales -- Couvre l'affichage et l'édition UI.
- [x] `src/__tests__/integration/vehicles.test.ts` et `src/__tests__/components/{EditIdentityModal,AddVehicleModal,EditVehicleModal}.test.tsx` -- Ajouter les tests couvrant la matrice I/O (validation, API CRUD, `400`, `403`, non-régression liste, migration idempotente, UI lecture seule et édition) -- Prouve tous les critères d'acceptation.

**Acceptance Criteria:**
- Given une base existante sans colonne `test`, when la migration est appliquée une puis deux fois, then la colonne `test TEXT` est créée sans erreur, les véhicules existants conservent `test = NULL` et sont consultables.
- Given un utilisateur autorisé ouvrant la fiche véhicule, when `test` vaut `"Contrôle OK"` puis `null`, then la carte « Identification » affiche `Test` avec `"Contrôle OK"` puis `"—"` sans contrôle d'édition pour un non-gestionnaire.
- Given un gestionnaire dans les formulaires d'ajout ou d'édition, when il crée, modifie ou vide « Test », then la valeur trimmée (ou `null`) est persistée et rechargée ; une valeur > 255 caractères est refusée (`400`) sans altérer la base.

## Implementation Notes

- Route `oneshot` retenue pour l'implémentation directe : propagation mécanique d'un seul champ texte facultatif (`test`) sur le pipeline existant (`vehicleMetadataFields` / `VehicleMetadataFields` / `VehicleIdentityCard`), entièrement balisée par la note d'architecture.
- Exécutant CI `scripts/ob-migrate.ts` + script `"ob:migrate"` dans `package.json` ajoutés suite à la question `ob-ci-init` sur l'absence d'outil de migration reconnu (table de journal `_ob_migrations`, application stricte des fichiers passés en arguments ou `OB_MIGRATION_FILES` avec `--apply`, sans repli `.env`).
- `.github/workflows/ci.yml` complété (retrait de `branches: [main]` sur `push` et ajout du job agrégateur `ci` avec `needs: [lint, test, build]`) pour satisfaire `ob-ci-check: PASS (ci seul, sans deploy.toml)`.
- **Questions bloquantes `ob-ci-init` (code 3) pour le rapport de PR** (aucun `deploy.toml` écrit) :
  - `ob-ci-init: question : [db] env_url : plusieurs noms lus par le code (TURSO_DATABASE_URL, TURSO_DEMO_DATABASE_URL) : lequel porte l'URL de la base que lit l'app ? (à écrire dans [db] de deploy.toml)`
  - `ob-ci-init: question : [db] env_token : plusieurs noms lus par le code (TURSO_AUTH_TOKEN, TURSO_DEMO_AUTH_TOKEN) : lequel porte le jeton de la base ? (à écrire dans [db] de deploy.toml)`

## Plan Change Log

- 2026-12-12 : Reprise suite au rapport de revue (`_bmad-output/backlog/story-colonne-test-vehicule-review.md`). Application des correctifs `F2`–`F10`, `F12` et `F13` ; conservation des 2 questions bloquantes `ob-ci-init` (`[db] env_url`, `[db] env_token`) sans création manuelle de `deploy.toml` (`F1`) et conservation de `.github/workflows/ci.yml` (`F11`).

## Review Triage Log

- **F1 (Bloquant, `decision-needed`)** : Non résolu sans décision humaine ; les 2 questions `ob-ci-init --migrations 'scripts/add-*.ts'` (`[db] env_url` et `[db] env_token`) restent recopiées dans `## Implementation Notes` pour le rapport de PR.
- **F2–F10, F12 (`patch`)** : Corrigés dans `scripts/ob-migrate.ts` et `scripts/add-vehicle-test.ts`, et couverts par `src/__tests__/integration/ob-migrate.test.ts` et `src/__tests__/integration/add-vehicle-test.test.ts`.
- **F11 (`low`, `decision-needed`)** : Option 1 recommandée conservée (`.github/workflows/ci.yml` inchangé, `ob-ci-check: PASS`).
- **F13 (`low`, `patch`)** : `vehicle.test?.trim() || '—'` dans `VehicleIdentityCard.tsx` et cas limites ajoutés dans `vehicles.test.ts`, `EditIdentityModal.test.tsx`, `AddVehicleModal.test.tsx`, `EditVehicleModal.test.tsx`.
- **F14 (`low`, `defer`)** : Reporté (hors périmètre de la story).

## Verification

**Commands:**
- `npm run mcp:catalog` -- expected: code 0, `src/lib/mcp/schemas.generated.ts` à jour
- `npx vitest run src/__tests__/integration/vehicles.test.ts src/__tests__/components/EditIdentityModal.test.tsx src/__tests__/components/AddVehicleModal.test.tsx src/__tests__/components/EditVehicleModal.test.tsx` -- expected: tous les tests passent
- `npm test` -- expected: suite complète (incluant `mcp-catalog`) au vert, code 0
- `npm run lint` -- expected: 0 erreur, code 0

## Auto Run Result

- Status: built
- Summary: Ajout de la colonne texte facultative `Vehicle.test` (migration additive idempotente, schéma Zod, API `POST /api/vehicles` et `GET`/`PATCH /api/vehicles/[id]`, synchronisation MCP, affichage et formulaires sur la fiche véhicule, tests d'intégration et composants, exécutant `ob:migrate` et mise en conformité CI).
- Files changed:
  - `scripts/add-vehicle-test.ts` : migration additive idempotente (`Vehicle.test TEXT`, dry-run par défaut, `--apply`).
  - `scripts/ob-migrate.ts` et `package.json` : exécutant ciblé `ob:migrate` journalisé dans `_ob_migrations`.
  - `scripts/setup-dev.ts` : ajout de `['test', 'TEXT']` dans l'initialisation locale.
  - `src/__tests__/integration/setup.ts` : ajout de `test TEXT` dans `createTables()`.
  - `src/lib/vehicleMetadata.ts` : ajout de `test: optionalText(255, 'Test')`.
  - `src/app/api/vehicles/route.ts` : persistance et retour de `test` dans `POST` (sans toucher `GET`).
  - `src/app/api/vehicles/[id]/route.ts` : exposition de `test` dans `GET` (`PATCH` couvert via `vehicleMetadataFields`).
  - `src/lib/mcp/schemas.generated.ts` : mise à jour des schémas `/api/vehicles` et `/api/vehicles/[id]`.
  - `src/app/vehicles/[id]/types.ts` : ajout de `test?: string | null` sur `Vehicle`.
  - `src/components/vehicle/VehicleIdentityCard.tsx` : affichage de la ligne `Test` (`—` si vide).
  - `src/components/vehicle/modals/VehicleMetadataFields.tsx`, `EditIdentityModal.tsx`, `EditVehicleModal.tsx` : champ `id="vehicle-test"` (max 255) partagé entre création et édition.
  - `src/__tests__/integration/vehicles.test.ts` et `src/__tests__/components/{EditIdentityModal,AddVehicleModal,EditVehicleModal}.test.tsx` : couverture complète de la matrice I/O.
  - `.github/workflows/ci.yml` : ajout du job `ci` et déclenchement `push` sur toutes les branches.
- Review: none, no lenses launched
- Verification:
  - `ob-ci-init <worktree> --migrations 'scripts/add-*.ts'` → code 3 (2 questions bloquantes `[db] env_url` et `[db] env_token` recopiées dans `## Implementation Notes`).
  - `ob-ci-check <worktree>` → `ob-ci-check: PASS (ci seul, sans deploy.toml)` (code 0).
  - `npm run mcp:catalog` → code 0 (`src/lib/mcp/schemas.generated.ts` synchronisé).
  - `npx vitest run src/__tests__/integration/ob-migrate.test.ts src/__tests__/integration/add-vehicle-test.test.ts src/__tests__/integration/vehicles.test.ts src/__tests__/components/EditIdentityModal.test.tsx src/__tests__/components/AddVehicleModal.test.tsx src/__tests__/components/EditVehicleModal.test.tsx` → 125/125 tests passés (code 0).
  - `npx eslint --max-warnings=0` sur les fichiers modifiés/ajoutés → code 0.
- Residual risks:
  - Tant que les 2 questions bloquantes `ob-ci-init` (`env_url`, `env_token`) ne sont pas tranchées pour créer `.openbot/deploy.toml`, la migration `scripts/add-vehicle-test.ts --apply` doit être appliquée avant le déploiement en production.
