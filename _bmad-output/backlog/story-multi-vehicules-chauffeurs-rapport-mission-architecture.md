# Note d'architecture — Plusieurs véhicules et chauffeurs (CH) sur un rapport de mission

- **Story** : [`_bmad-output/backlog/story-multi-vehicules-chauffeurs-rapport-mission.md`](./story-multi-vehicules-chauffeurs-rapport-mission.md) (issue `#211`)
- **Dépôt / Branche** : `jndev-42/CRF-Fleet-management` / `feature/issue-211`
- **Graphe** : `graphify-out/graph.json` mis à jour (`graphify update . --no-cluster`, 6 620 nœuds, 21 695 arêtes). `.graphifyignore` est présent et limite le graphe à `/src/` en excluant docs, PDF et images (`/*`, `!/src/`, `*.md`, `*.pdf`, `*.png`, `*.jpg`, `*.jpeg`, `*.webp`, `*.svg` — les extensions vidéo ne sont pas listées explicitement mais tout ce qui est hors `/src/` est exclu).

## Résumé de l'approche

Introduire deux tables de liaison dédiées — `mission_report_vehicles` et `mission_report_drivers` — sur le modèle exact de `mission_report_supplies`, `mission_report_interventions` et `mission_report_edits` (DDL partagé dans un module `src/lib/missions/`, importé par la migration prod idempotente, `scripts/setup-dev.ts` et `src/__tests__/integration/setup.ts`).

Les colonnes historiques `mission_reports.vehicle_id` et `mission_reports.driver_id` sont **conservées et synchronisées** avec le premier élément de chaque liste (`vehicle_ids[0] ?? null`, `driver_ids[0] ?? null`) à chaque écriture et suppression d'utilisateur : cela garantit une rétrocompatibilité sans rupture avec `GET /api/missions` (tableau de liste inchangé), les fixtures existantes et un déploiement sans coupure.

### Hypothèses (mode sans questions)

- **Stockage relationnel** : deux tables de liaison ordonnées (`position INTEGER NOT NULL DEFAULT 0`, clé primaire composite `(report_id, vehicle_id)` / `(report_id, driver_id)`) plutôt qu'une colonne JSON, afin de garantir l'unicité au niveau SQL, permettre la suppression propre d'un chauffeur lors de `DELETE /api/users/[email]` via un index sur `driver_id`, et rester homogène avec les autres sous-tables de `mission_reports`.
- **Clé d'historique des modifications** : les champs `vehicle_ids` (libellé `Véhicule(s)`) et `driver_ids` (libellé `Chauffeur(s)`) comparent les listes dédupliquées en préservant l'ordre ; le rendu figé joint les noms par `", "` (ou `"—"` si vide). Deux listes contenant les mêmes identifiants dans le même ordre ne génèrent aucune entrée d'historique.
- **Édition d'un chauffeur hors liste courante sous contrainte VPSP** : si un chauffeur déjà enregistré est absent de la liste courante `drivers` (ex. autre UL ou compte ayant changé de rôle), ses rôles courants ne sont pas connus côté client : il est conservé dans la sélection jusqu'à retrait explicite par l'éditeur (exigence 6). Tout chauffeur présent dans `drivers` sans le rôle `CHVPSP` est retiré dès que la sélection de véhicules devient 100 % VPSP (exigence 3).
- **Double rétrocompatibilité API (POST et PATCH)** : `vehicle_ids` / `driver_ids` sont les champs canoniques ; si un client historique ou MCP envoie uniquement `vehicle_id` / `driver_id` (sans le champ tableau correspondant), le serveur le normalise en `[id]` (ou `[]` si `null`). Si le tableau est fourni, il prime.

## Nœuds du graphe

Identifiants exacts issus de `graphify-out/graph.json` touchés par le changement :

### Schéma, persistance et logique métier
- `src_lib_missions_create_mission_report` (`src/lib/missions/create-mission-report.ts`)
  - `src_lib_missions_create_mission_report_missionreportcontentschema` (`missionReportContentSchema`)
  - `src_lib_missions_create_mission_report_refinemissionreportcontent` (`refineMissionReportContent()`)
  - `src_lib_missions_create_mission_report_createmissionreportschema` (`createMissionReportSchema`)
  - `src_lib_missions_create_mission_report_updatemissionreportschema` (`updateMissionReportSchema`)
  - `src_lib_missions_create_mission_report_insertmissionreport` (`insertMissionReport()`)
- `src_lib_missions_update_mission_report` (`src/lib/missions/update-mission-report.ts`)
  - `src_lib_missions_update_mission_report_missionreportsnapshot` (`MissionReportSnapshot`)
  - `src_lib_missions_update_mission_report_missionreportnames` (`MissionReportNames`)
  - `src_lib_missions_update_mission_report_scalarkind` (`ScalarKind`)
  - `src_lib_missions_update_mission_report_scalar_fields` (`SCALAR_FIELDS`)
  - `src_lib_missions_update_mission_report_renderscalar` (`renderScalar()`)
  - `src_lib_missions_update_mission_report_diffmissionreport` (`diffMissionReport()`)
  - `src_lib_missions_update_mission_report_snapshotfrominput` (`snapshotFromInput()`)
  - `src_lib_missions_update_mission_report_loadsnapshot` (`loadSnapshot()`)
  - `src_lib_missions_update_mission_report_resolvenames` (`resolveNames()`)
  - `src_lib_missions_update_mission_report_updatemissionreport` (`updateMissionReport()`)
- `src_lib_missions_edit_form` (`src/lib/missions/edit-form.ts`)
  - `src_lib_missions_edit_form_missionreportforedit` (`MissionReportForEdit`)
  - `src_lib_missions_edit_form_reporttowizardstate` (`reportToWizardState()`)
- `src_lib_mcp_schemas_generated` (`src/lib/mcp/schemas.generated.ts`)
  - `src_lib_mcp_schemas_generated_mcp_route_schemas` (`MCP_ROUTE_SCHEMAS`)

### Routes API
- `src_app_api_missions_id_route` (`src/app/api/missions/[id]/route.ts`)
  - `src_app_api_missions_id_route_get` (`GET()`)
  - `src_app_api_missions_id_route_patchhandler` (`patchHandler()`)
  - `src_app_api_missions_id_route_deletehandler` (`deleteHandler()`)
- `src_app_api_users_email_route` (`src/app/api/users/[email]/route.ts`)
  - `src_app_api_users_email_route_deletehandler` (`deleteHandler()`)
- Référencés sans modification nécessaire de leur contrat (délèguent à `createMissionReportSchema` / `insertMissionReport`) :
  - `src_app_api_missions_route_posthandler` (`src/app/api/missions/route.ts`)
  - `src_app_api_qr_ul_token_mission_report_route_posthandler` (`src/app/api/qr-ul/[token]/mission-report/route.ts`)

### Interface utilisateur (Wizard, Détail, Édition)
- `src_components_missions_missionwizard` (`src/components/missions/MissionWizard.tsx`)
  - `src_components_missions_missionwizard_missionformdata` (`MissionFormData`)
  - `src_components_missions_missionwizard_initial_form` (`INITIAL_FORM`)
  - `src_components_missions_missionwizard_missionwizardprops` (`MissionWizardProps`)
  - `src_components_missions_missionwizard_missionwizard` (`MissionWizard()`)
  - `src_components_missions_missionwizard_missionwizard_handlesubmit` (`handleSubmit()`)
- `src_components_missions_steps_step2vehicle` (`src/components/missions/steps/Step2Vehicle.tsx`)
  - `src_components_missions_steps_step2vehicle_storedcrewoption` (`StoredCrewOption`)
  - `src_components_missions_steps_step2vehicle_step2props` (`Step2Props`)
  - `src_components_missions_steps_step2vehicle_step2vehicle` (`Step2Vehicle()`)
- `src_app_missions_id_page` (`src/app/missions/[id]/page.tsx`)
  - `src_app_missions_id_page_missiondetail` (`MissionDetail`)
  - `src_app_missions_id_page_missiondetailpage` (`MissionDetailPage()`)
- `src_app_missions_id_edit_page` (`src/app/missions/[id]/edit/page.tsx`)
  - `src_app_missions_id_edit_page_reportforeditpage` (`ReportForEditPage`)
  - `src_app_missions_id_edit_page_editmissionpage` (`EditMissionPage()`)

### Socle de tests
- `src_tests_integration_setup` (`src/__tests__/integration/setup.ts`)
  - `src_tests_integration_setup_createtables` (`createTables()`)
  - `src_tests_integration_setup_truncatetables` (`truncateTables()`)

## Fichiers à créer ou modifier

### À créer
1. **`src/lib/missions/crew-schema.ts`** — DDL partagé pour les tables `mission_report_vehicles` et `mission_report_drivers`, leurs index (`mission_report_vehicles_report_id_idx`, `mission_report_drivers_report_id_idx`, `mission_report_drivers_driver_id_idx`), et les requêtes de backfill SQL idempotentes (`INSERT OR IGNORE`) depuis `mission_reports.vehicle_id` / `driver_id`.
2. **`scripts/add-mission-report-crew.ts`** — Script de migration production idempotent (mode dry-run par défaut, `--apply`, `--env`), sur le modèle exact de `scripts/add-mission-report-edits.ts` : crée les 2 tables + index, exécute le backfill depuis `mission_reports`, puis vérifie leur présence via `sqlite_master`. **À exécuter avant déploiement.**

### À modifier
1. **`scripts/setup-dev.ts`** — Exécuter les DDL et index de `src/lib/missions/crew-schema.ts` (et backfill idempotent pour les bases dev existantes).
2. **`src/__tests__/integration/setup.ts`** — Créer `mission_report_vehicles` et `mission_report_drivers` (+ index) dans `createTables()`, et les vider avant `mission_reports` dans `truncateTables()`.
3. **`src/lib/missions/create-mission-report.ts`** — Étendre `missionReportContentSchema` et `updateMissionReportSchema` avec `vehicle_ids` et `driver_ids` ; normaliser et dédupliquer dans `insertMissionReport()` ; insérer dans `mission_report_vehicles` et `mission_report_drivers` dans la même transaction tout en synchronisant `vehicle_id` / `driver_id`.
4. **`src/lib/missions/update-mission-report.ts`** — Passer `MissionReportSnapshot` aux tableaux `vehicle_ids: string[]` et `driver_ids: string[]` ; charger depuis les tables de liaison (avec repli sur `row.vehicle_id` / `row.driver_id` si aucune ligne n'existe dans la table de liaison) ; comparer les listes dans `diffMissionReport()` ; remplacer les lignes des tables de liaison + synchroniser `vehicle_id`/`driver_id` dans `updateMissionReport()`.
5. **`src/app/api/missions/[id]/route.ts`** :
   - `GET` : charger `mission_report_vehicles` (LEFT JOIN `Vehicle` + repli `EXTERNAL_VEHICLES`) et `mission_report_drivers` (LEFT JOIN `User`), avec repli sur `mr.vehicle_id` / `mr.driver_id` pour les lignes antérieures non backfillées ; exposer `vehicles`, `drivers`, `vehicle_ids`, `driver_ids` tout en conservant `vehicle_id`, `vehicle_name`, `vehicle_type`, `driver_id`, `driver_name`, `driver_email` (premier élément ou `null`).
   - `DELETE` : ajouter `DELETE FROM "mission_report_vehicles" WHERE report_id = ?` et `DELETE FROM "mission_report_drivers" WHERE report_id = ?` dans le `db.batch` (car les FK ne sont pas activées sur la connexion libSQL).
6. **`src/app/api/users/[email]/route.ts`** — Dans `deleteHandler`, supprimer les lignes `mission_report_drivers WHERE driver_id = ?`, puis resynchroniser `mission_reports.driver_id` sur le premier chauffeur restant (ou `NULL`) pour les rapports dont `driver_id = ?`. Ne jamais toucher à `mission_report_edits`.
7. **`src/lib/mcp/schemas.generated.ts`** — Régénérer via `npm run mcp:catalog` après modification de `create-mission-report.ts`.
8. **`src/lib/missions/edit-form.ts`** — Mettre à jour `MissionReportForEdit` et `reportToWizardState()` pour peupler `vehicle_ids` et `driver_ids` (avec repli sur `vehicle_id` / `driver_id` si les tableaux manquent).
9. **`src/components/missions/MissionWizard.tsx`** — Remplacer `vehicle_id`/`driver_id` par `vehicle_ids: string[]` et `driver_ids: string[]` dans `MissionFormData` et `INITIAL_FORM` ; migrer les anciens brouillons `localStorage` au chargement (`vehicle_id` → `[vehicle_id]`, `driver_id` → `[driver_id]`) ; mettre à jour la condition `isExternalVehicle` → `allVehiclesExternal = formData.vehicle_ids.length > 0 && formData.vehicle_ids.every(id => id.startsWith('EXTERNAL_'))` ; passer `storedVehicles` / `storedDrivers` en édition ; envoyer `vehicle_ids` et `driver_ids` dans `handleSubmit()`.
10. **`src/components/missions/steps/Step2Vehicle.tsx`** (+ styles dans **`src/components/missions/MissionWizard.module.css`**) — Sélecteur multi-véhicules et multi-chauffeurs (ajout via le `<select>` et `UserCombobox` existants, affichage en liste/puces avec bouton de retrait individuel, filtrage des options déjà sélectionnées pour interdire les doublons, règle VPSP sur l'ensemble des véhicules sélectionnés avec retrait automatique des chauffeurs non-`CHVPSP` connus, préservation des éléments `stored` hors liste courante).
11. **`src/app/missions/[id]/page.tsx`** — Afficher la liste des véhicules (libellé `Véhicule` si 1, `Véhicules` si ≥ 2) et des chauffeurs (`Chauffeur` si 1, `Chauffeurs` si ≥ 2) dans « Informations mission », masqués si vides.
12. **`src/app/missions/[id]/edit/page.tsx`** — Passer `storedVehicles` (incluant `type` pour la règle VPSP) et `storedDrivers` à `MissionWizard`.

> **Hors périmètre (Boundaries)** : ne pas modifier `src/app/missions/MissionsTable.tsx`, `src/lib/missions/report-pdf.ts`, `src/lib/missions/access.ts`, ni les trajets (`Trip`).

## Interfaces et contrats à ajouter / adapter

### 1. Schéma SQL (`src/lib/missions/crew-schema.ts`)

```sql
CREATE TABLE IF NOT EXISTS "mission_report_vehicles" (
    "report_id"  TEXT NOT NULL REFERENCES "mission_reports"(id) ON DELETE CASCADE,
    "vehicle_id" TEXT NOT NULL,
    "position"   INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY ("report_id", "vehicle_id")
);
CREATE INDEX IF NOT EXISTS "mission_report_vehicles_report_id_idx"
    ON "mission_report_vehicles"("report_id");

CREATE TABLE IF NOT EXISTS "mission_report_drivers" (
    "report_id" TEXT NOT NULL REFERENCES "mission_reports"(id) ON DELETE CASCADE,
    "driver_id" TEXT NOT NULL REFERENCES "User"(id),
    "position"  INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY ("report_id", "driver_id")
);
CREATE INDEX IF NOT EXISTS "mission_report_drivers_report_id_idx"
    ON "mission_report_drivers"("report_id");
CREATE INDEX IF NOT EXISTS "mission_report_drivers_driver_id_idx"
    ON "mission_report_drivers"("driver_id");
```

Backfill idempotent :
```sql
INSERT OR IGNORE INTO "mission_report_vehicles" (report_id, vehicle_id, position)
SELECT id, vehicle_id, 0 FROM "mission_reports"
WHERE vehicle_id IS NOT NULL AND TRIM(vehicle_id) != '';

INSERT OR IGNORE INTO "mission_report_drivers" (report_id, driver_id, position)
SELECT id, driver_id, 0 FROM "mission_reports"
WHERE driver_id IS NOT NULL AND TRIM(driver_id) != '';
```

### 2. Validation Zod (`src/lib/missions/create-mission-report.ts`)

- Identifiant non vide : `const crewIdSchema = z.string().trim().min(1, 'Identifiant invalide').max(200);`
- Dans `missionReportContentSchema` :
  - `vehicle_ids: z.array(crewIdSchema).optional()`
  - `driver_ids: z.array(crewIdSchema).optional()`
  - Conserver `vehicle_id: crewIdSchema.nullable().optional()` et `driver_id: crewIdSchema.nullable().optional()` (rejet en `400` sur chaîne vide `""` ou uniquement espaces).
- Helper partagé `resolveCrewIds(list: string[] | undefined, single: string | null | undefined): string[]` :
  - Si `list !== undefined`, retourne la liste dédupliquée en préservant l'ordre.
  - Sinon, si `single` est non nul, retourne `[single]`.
  - Sinon, retourne `[]`.
- Pour `driver_ids` : normaliser chaque entrée égale à `sessionUserId` vers `submittedBy` / `editorId` **avant** déduplication (évite un doublon si `session.user.id` en dev et le vrai UUID figuraient tous deux).
- Dans `updateMissionReportSchema` : ne pas rendre `vehicle_id`/`driver_id` obligatoires si `vehicle_ids`/`driver_ids` sont fournis (et inversement) ; les deux restent optionnels dans le `.extend(...)` après `.required()` ou via un `superRefine` vérifiant qu'aucun identifiant vide/mal formé ne passe.

### 3. Réponse `GET /api/missions/[id]`

Ajouter les champs structurés tout en conservant les champs scalaires historiques alignés sur le premier élément :
```ts
vehicles: Array<{ id: string; name: string; type: string | null }>;
drivers: Array<{ id: string; name: string | null; email: string | null }>;
vehicle_ids: string[];
driver_ids: string[];
// Rétrocompatibilité (premier élément ou null) :
vehicle_id: string | null;
vehicle_name: string | null;
vehicle_type: string | null;
driver_id: string | null;
driver_name: string | null;
driver_email: string | null;
```

### 4. Historique des modifications (`src/lib/missions/update-mission-report.ts`)

- Dans `MissionReportSnapshot` : remplacer `vehicle_id` / `driver_id` par `vehicle_ids: string[]` et `driver_ids: string[]`.
- Dans `resolveNames()` : collecter l'union de tous les `vehicle_ids` et `driver_ids` de `before` et `after`.
- Dans `diffMissionReport()` : comparer les tableaux élément par élément (longueur + valeurs à chaque indice) ; si différent, émettre une entrée `{ field: 'vehicle_ids', label: 'Véhicule(s)', old, new }` (ou `'driver_ids'`, `'Chauffeur(s)'`) où chaque côté vaut `ids.map(render).join(', ')` ou `'—'` si vide.

### 5. Wizard et `Step2Vehicle` (`MissionWizard.tsx` / `Step2Vehicle.tsx`)

- `MissionFormData` : `vehicle_ids: string[]` et `driver_ids: string[]` (initialisés à `[]`).
- Restauration de brouillon local (`MissionWizard.tsx`) : helper pur (exportable pour test unitaire) normalisant un ancien brouillon contenant `vehicle_id?: string | null` / `driver_id?: string | null` sans `vehicle_ids` / `driver_ids` vers `vehicle_ids: legacy.vehicle_id ? [legacy.vehicle_id] : []` et `driver_ids: legacy.driver_id ? [legacy.driver_id] : []`.
- `StoredCrewOption` : `{ id: string; name: string; type?: string | null }` ; `edit` reçoit `storedVehicles?: StoredCrewOption[]` et `storedDrivers?: StoredCrewOption[]`.
- Règle VPSP dans `Step2Vehicle` :
  - `isVehicleVpsp(id)`: `id === 'EXTERNAL_VPSP'` ou `type?.toUpperCase() === 'VPSP'` (lookup dans `vehicles` puis `stored.vehicles`).
  - `allSelectedAreVpsp = data.vehicle_ids.length > 0 && data.vehicle_ids.every(isVehicleVpsp)`.
  - Lors d'un ajout ou retrait de véhicule qui fait passer `allSelectedAreVpsp` à `true` : filtrer `data.driver_ids` en retirant tout chauffeur présent dans `drivers` (ou `currentUserId`) qui ne détient pas `CHVPSP` ; conserver ceux absents de `drivers` (enregistrés hors UL).
- `activeSteps` dans `MissionWizard.tsx` :
  - `const allExternalVehicles = formData.vehicle_ids.length > 0 && formData.vehicle_ids.every(id => id.startsWith('EXTERNAL_'));`
  - Masquer `Matériel` et `Oxygène` uniquement si `allExternalVehicles` est vrai.

## Tests à écrire

1. **Unitaires** (`src/__tests__/unit/missionReportEdits.test.ts` + `src/__tests__/unit/missionDraft.test.ts`) :
   - `diffMissionReport` : ajout, retrait, remplacement de véhicules/chauffeurs multiples, passage à vide (`—`), absence de changement → tableau vide, résolution des libellés `EXTERNAL_VL` / `EXTERNAL_VPSP` et véhicules/chauffeurs de la base.
   - Normalisation d'un brouillon local antérieur (`vehicle_id` / `driver_id` scalaires) vers `vehicle_ids` / `driver_ids`.
2. **Intégration** (`src/__tests__/integration/missions.test.ts`, `mission-report-edits.test.ts`, `qr-ul-mission-report.test.ts`, et un test dédié à la migration `add-mission-report-crew.test.ts` si suivi du pattern `add-mission-report-edits.test.ts`) :
   - `POST /api/missions` et `POST /api/qr-ul/[token]/mission-report` : 0, 1, plusieurs véhicules (flotte + externes) et chauffeurs, déduplication, normalisation `session.user.id` → UUID, rejet `400` sur identifiant vide (`""`, `"   "`) ou mal formé, rétrocompatibilité payload simple (`vehicle_id` / `driver_id`).
   - `GET /api/missions/[id]` : retour `vehicles` / `drivers` ordonnés + repli sur un rapport pré-migration (inséré directement dans `mission_reports` avec `vehicle_id`/`driver_id` sans ligne dans les tables de liaison).
   - `PATCH /api/missions/[id]` : modification des listes + entrée d'historique avec libellés figés, enregistrement sans changement → `changed: false` et aucune nouvelle entrée d'historique.
   - `DELETE /api/users/[email]` : suppression d'un utilisateur chauffeur dans un rapport multi-chauffeurs → retiré de `mission_report_drivers`, `mission_reports.driver_id` mis à jour sur le chauffeur restant (ou `NULL`), rapport et `mission_report_edits` intacts.
   - `DELETE /api/missions/[id]` : suppression explicite des lignes `mission_report_vehicles` et `mission_report_drivers`.
3. **Composants** (`src/__tests__/components/MissionWizard.test.tsx`, `MissionReportEdits.test.tsx` + fiche détail si pertinent) :
   - Ajout / retrait individuel de plusieurs véhicules et chauffeurs, impossibilité d'ajouter un doublon (y compris `EXTERNAL_VL` / `EXTERNAL_VPSP`).
   - Règle VPSP : tous VPSP → liste filtrée `CHVPSP` et retrait automatique des chauffeurs non-`CHVPSP` déjà sélectionnés ; ajout d'une VL ou retrait de tous les véhicules → tous les chauffeurs à nouveau proposables.
   - Étapes `Matériel` et `Oxygène` : masquées uniquement si ≥ 1 véhicule et tous `EXTERNAL_*` ; affichées si 0 véhicule ou mixte interne + externe.
   - Mode édition : conservation d'un véhicule ou chauffeur stocké absent des listes courantes jusqu'au retrait explicite.
   - Fiche détail : singulier (`Véhicule` / `Chauffeur`) pour 1 élément, pluriel (`Véhicules` / `Chauffeurs`) à partir de 2, masqué si 0.

## Risques et points d'attention

- **Ordre de déploiement (migration prod obligatoire avant mise en ligne)** : `GET /api/missions/[id]`, `POST`, `PATCH`, `DELETE /api/missions/[id]` et `DELETE /api/users/[email]` interrogent `mission_report_vehicles` et `mission_report_drivers`. Tant que `scripts/add-mission-report-crew.ts --apply` n'a pas été exécuté en production, ces routes renverront `500`.
- **Clés étrangères désactivées sur libSQL** : `ON DELETE CASCADE` ne s'exécute pas automatiquement en SQLite/Turso sans `PRAGMA foreign_keys = ON`. La suppression dans `DELETE /api/missions/[id]` doit impérativement supprimer `mission_report_vehicles` et `mission_report_drivers` dans le même `db.batch` que `mission_report_edits` et `mission_reports`.
- **Désynchronisation du catalogue MCP** : modifier `createMissionReportSchema` / `updateMissionReportSchema` sans relancer `npm run mcp:catalog` ferait échouer le test de fraîcheur du catalogue MCP (`src/__tests__/unit/mcp-schema-extract.test.ts`).
- **Chargement asynchrone de `Step2Vehicle` en mode édition** : tant que `GET /api/vehicles` et `GET /api/missions/drivers` n'ont pas répondu, ne pas purger `data.driver_ids` sur un faux positif VPSP ; déclencher le filtrage uniquement lors d'une action utilisateur sur la liste des véhicules (ajout/retrait), ou avec `stored.vehicles` fournissant déjà `type`.
