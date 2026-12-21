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
- CI et déploiement générés par `ob-ci-init <worktree> --migrations 'scripts/add-*.ts'` (code 0) puis validés par `ob-ci-check <worktree>` (`ob-ci-check: PASS (gabarit, avec deploy.toml)`) : écriture de `.openbot/deploy.toml`, `.openbot/migrate.sh`, `.github/workflows/ci.yml`, `.github/workflows/prod.yml` et `vercel.json`.
- **Hypothèses et écarts `ob-ci-init`** (à relire dans le rapport de PR) :
  - `hypothèse : env_url = "TURSO_DATABASE_URL" : choisi parmi TURSO_DATABASE_URL, TURSO_DEMO_DATABASE_URL (les autres sont des noms de démo ou de test : DEMO, TEST, LOCAL, E2E, EXAMPLE), à relire dans la PR`
  - `hypothèse : env_migrate_url = "TURSO_DATABASE_URL" (env_url) : aucun nom lu dans le code, à relire dans la PR`
  - `hypothèse : env_token = "TURSO_AUTH_TOKEN" : choisi parmi TURSO_AUTH_TOKEN, TURSO_DEMO_AUTH_TOKEN (les autres sont des noms de démo ou de test : DEMO, TEST, LOCAL, E2E, EXAMPLE), à relire dans la PR`
  - `hypothèse : env_url = "TURSO_DATABASE_URL" : nom lu dans le code, la CI y pose la base (mêmes valeurs que DATABASE_URL)`
  - `hypothèse : env_token = "TURSO_AUTH_TOKEN" : nom lu dans le code, la CI y pose la base (mêmes valeurs que DATABASE_URL, DATABASE_AUTH_TOKEN)`
  - `hypothèse : node = "22" : aucune version dans engines.node ni .nvmrc`
  - `hypothèse : migrations = "scripts/add-*.ts", tool = "files" : la CI n'applique que les fichiers de ce glob ajoutés ou modifiés par le changement, à relire dans la PR`
  - `hypothèse : prod = "crf-fleet-management-prod" : convention <dépôt>-prod, à relire dans la PR`
  - `écart : ci.yml : déclencheur push différent du gabarit : remis du gabarit`
  - `écart : ci.yml : déclencheur pull_request différent du gabarit : remis du gabarit`
  - `écart : ci.yml : déclencheur schedule absent : remis du gabarit`
  - `écart : ci.yml : déclencheur workflow_dispatch absent : remis du gabarit`
  - `écart : ci.yml : concurrency différent du gabarit : remis du gabarit`
  - `écart : ci.yml : job ci différent du gabarit (ci.if (absent)) : remis du gabarit`
  - `écart : ci.yml : job preview-db absent : ajouté du gabarit`
  - `écart : ci.yml : job preview absent : ajouté du gabarit`
  - `écart : ci.yml : job preview-cleanup absent : ajouté du gabarit`
  - `écart : ci.yml : job test remplacé par ci (même commande npm run test, dans deploy.toml) : les tests ne tournent qu'une fois`
  - `écart : ci.yml : name différent du gabarit : perdu à la réécriture`
  - `écart : ci.yml : lint, build gardé(s) tel(s) quel(s), à la fin de jobs:`
  - `écart : prod.yml absent : copié du gabarit`
  - `écart : .openbot/migrate.sh absent : copié du gabarit (la CI n'applique que les migrations du changement)`
  - `écart : vercel.json : git.deploymentEnabled = false (déploiement de Vercel à chaque push coupé, les autres clés gardées) : seule la CI déploie`

## Plan Change Log

- 2026-12-12 : Reprise suite au rapport de revue (`_bmad-output/backlog/story-colonne-test-vehicule-review.md`). Application des correctifs `F2`–`F10`, `F12` et `F13`.
- 2026-12-21 : Résolution du blocage CI (`F1`) via `ob-ci-init <worktree> --migrations 'scripts/add-*.ts'` (`.openbot/deploy.toml`, `.openbot/migrate.sh`, `.github/workflows/ci.yml`, `.github/workflows/prod.yml`, `vercel.json`), validation `ob-ci-check: PASS (gabarit, avec deploy.toml)`, et exécution des tests unitaires via `ob-verdict`.

## Review Triage Log

- **F1 (Bloquant, résolu)** : Résolu par `ob-ci-init <worktree> --migrations 'scripts/add-*.ts'` (qui écarte les variables `TURSO_DEMO_*` et retient `TURSO_DATABASE_URL` / `TURSO_AUTH_TOKEN`, `migrations = "scripts/add-*.ts"`, `tool = "files"`), générant `.openbot/deploy.toml`, `.openbot/migrate.sh`, `.github/workflows/ci.yml`, `.github/workflows/prod.yml` et `vercel.json` (`ob-ci-check: PASS (gabarit, avec deploy.toml)`).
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

## Tests

- **Commande** : `ob-verdict -- npx vitest run src/__tests__/integration/ob-migrate.test.ts src/__tests__/integration/add-vehicle-test.test.ts src/__tests__/integration/vehicles.test.ts src/__tests__/components/EditIdentityModal.test.tsx src/__tests__/components/AddVehicleModal.test.tsx src/__tests__/components/EditVehicleModal.test.tsx src/__tests__/components/OverviewTab.test.tsx`
- **Verdict** :
VERDICT: PASS (exit 0)
- **Note environnement local** : la suite complète `npm test` (441 fichiers) échoue localement sur 9 fichiers préexistants non liés à la story (`localStorage.clear()` sous Node 26 sur ce serveur ; la CI exécute la suite complète sous Node 22).
- **Tests ajoutés** :
  - `src/__tests__/integration/vehicles.test.ts` : critères 1, 2, 3, 4, 5, 6 et limites (validation Zod `test` ≤ 255 / > 255, `POST` / `GET /api/vehicles/[id]` / `PATCH` avec trim, vide → `null`, effacement, conservation si omis, refus `400` sans altération, refus `403` sans droit `canManageVehicles`, non-exposition dans `GET /api/vehicles`).
  - `src/__tests__/integration/add-vehicle-test.test.ts` : critère 7 (migration additive idempotente dry-run et `--apply` sur base SQLite locale, conservation des véhicules existants avec `test = NULL`).
  - `src/__tests__/integration/ob-migrate.test.ts` : critère 7 / CI (exécutant `ob:migrate`, journal `_ob_migrations`, no-op sans argument, rejet modification `sha256`, absence de repli `.env`).
  - `src/__tests__/components/EditIdentityModal.test.tsx` : critères 1, 2, 4, 6 (affichage `Test` avec valeur ou « — », lecture seule sans `onEdit`, pré-remplissage / modification / effacement dans `EditIdentityModal`).
  - `src/__tests__/components/AddVehicleModal.test.tsx` : critère 3 (saisie et cas vide → `null` dans `POST /api/vehicles`).
  - `src/__tests__/components/EditVehicleModal.test.tsx` : critère 4 (pré-remplissage, modification et effacement dans `PATCH /api/vehicles/[id]`).

## Auto Run Result

- Status: built
- Summary: Ajout de la colonne texte facultative `Vehicle.test` (migration additive idempotente, schéma Zod, API `POST /api/vehicles` et `GET`/`PATCH /api/vehicles/[id]`, synchronisation MCP, affichage et formulaires sur la fiche véhicule, tests d'intégration et composants, exécutant `ob:migrate` et mise en conformité CI avec `.openbot/deploy.toml`).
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
  - `src/__tests__/integration/{vehicles,add-vehicle-test,ob-migrate}.test.ts` et `src/__tests__/components/{EditIdentityModal,AddVehicleModal,EditVehicleModal,OverviewTab}.test.tsx` : couverture complète de la matrice I/O et stabilisation CI.
  - `.openbot/deploy.toml`, `.openbot/migrate.sh`, `.github/workflows/ci.yml`, `.github/workflows/prod.yml`, `vercel.json` : configuration CI/CD et migration ciblée générées par `ob-ci-init --migrations 'scripts/add-*.ts'`.
- Review: none, no lenses launched
- Verification:
  - `ob-ci-init <worktree> --migrations 'scripts/add-*.ts'` → code 0 (`.openbot/deploy.toml`, `.openbot/migrate.sh`, `.github/workflows/ci.yml`, `.github/workflows/prod.yml`, `vercel.json` générés).
  - `ob-ci-check <worktree>` → `ob-ci-check: PASS (gabarit, avec deploy.toml)` (code 0).
  - `ob-verdict -- npx vitest run src/__tests__/integration/ob-migrate.test.ts src/__tests__/integration/add-vehicle-test.test.ts src/__tests__/integration/vehicles.test.ts src/__tests__/components/EditIdentityModal.test.tsx src/__tests__/components/AddVehicleModal.test.tsx src/__tests__/components/EditVehicleModal.test.tsx src/__tests__/components/OverviewTab.test.tsx` → `VERDICT: PASS (exit 0)` (7/7 fichiers, 138/138 tests).
- Residual risks:
  - Les hypothèses `ob-ci-init` (`prod = "crf-fleet-management-prod"`, `node = "22"`, `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `migrations = "scripts/add-*.ts"`) sont à confirmer lors de la relecture de la PR.
