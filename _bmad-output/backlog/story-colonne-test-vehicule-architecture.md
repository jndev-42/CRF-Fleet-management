# Architecture — Champ facultatif « test » sur la fiche véhicule

**Story** : [`story-colonne-test-vehicule.md`](./story-colonne-test-vehicule.md) (Issue `#209`)
**Dépôt** : `jndev-42/CRF-Fleet-management` — **Branche** : `feature/issue-209`

> **Note sur le graphe du code (`.graphifyignore`)** : `.graphifyignore` est présent et restreint `graphify` à `src/` en excluant la documentation (`*.md`), les PDF (`*.pdf`) et les images (`*.png`, `*.jpg`, `*.jpeg`, `*.webp`, `*.svg`). Les extensions vidéo ne sont pas listées explicitement, mais le dossier `videos/` à la racine est exclu par `/*`.

## Décision d'architecture

Réutiliser exactement le pipeline existant des métadonnées véhicule (`vehicleMetadataFields` côté API et `VehicleMetadataFields` côté UI) afin d'exposer la colonne SQL nullable `Vehicle.test` (`TEXT`) uniquement sur la fiche véhicule (`GET /api/vehicles/[id]`, `VehicleIdentityCard`) et ses formulaires de création/édition (`POST /api/vehicles`, `PATCH /api/vehicles/[id]`, `AddVehicleModal`, `EditVehicleModal`, `EditIdentityModal`), sans toucher à la vue liste (`GET /api/vehicles`, `FleetTable`), à la fiche QR publique ni à la synchronisation d'inventaire.

**Hypothèses (mode sans questions)** :
- La colonne est nommée `test` (`TEXT`, nullable, sans contrainte `NOT NULL` ni index).
- Elle est affichée en dernière ligne de la carte « Identification » sous le libellé `Test` (avec `—` si absente ou vide), pour tous les types de véhicules (contrairement au `N° Série BAUS` réservé aux VPSP).
- Le champ de saisie est une ligne simple (`<input id="vehicle-test" maxLength={255} />`) placé dans `VehicleMetadataFields`, afin que les trois modales (`AddVehicleModal`, `EditVehicleModal`, `EditIdentityModal`) le partagent sans duplication.

---

## Nœuds du graphe

Nœuds exacts de `graphify-out/graph.json` concernés par le changement :

- **Validation partagée (`src/lib/vehicleMetadata.ts`)** :
  - `src_lib_vehiclemetadata` (`vehicleMetadata.ts`)
  - `src_lib_vehiclemetadata_optionaltext` (`optionalText()`)
  - `src_lib_vehiclemetadata_vehiclemetadatafields` (`vehicleMetadataFields`)
- **API véhicules (`src/app/api/vehicles/route.ts`, `src/app/api/vehicles/[id]/route.ts`)** :
  - `src_app_api_vehicles_route` (`api/vehicles/route.ts`)
  - `src_app_api_vehicles_route_createvehicleschema` (`createVehicleSchema`)
  - `src_app_api_vehicles_route_posthandler` (`postHandler()`)
  - `src_app_api_vehicles_id_route` (`vehicles/[id]/route.ts`)
  - `src_app_api_vehicles_id_route_updatevehicleschema` (`updateVehicleSchema`)
  - `src_app_api_vehicles_id_route_get` (`GET()`)
  - `src_app_api_vehicles_id_route_patchhandler` (`patchHandler()`)
- **Catalogue MCP généré (`src/lib/mcp/schemas.generated.ts`)** :
  - `src_lib_mcp_schemas_generated` (`schemas.generated.ts`)
  - `src_lib_mcp_schemas_generated_mcp_route_schemas` (`MCP_ROUTE_SCHEMAS`)
- **Types et UI fiche véhicule (`src/app/vehicles/[id]/types.ts`, `src/components/vehicle/...`)** :
  - `src_app_vehicles_id_types` (`[id]/types.ts`)
  - `src_app_vehicles_id_types_vehicle` (`Vehicle`)
  - `src_components_vehicle_vehicleidentitycard` (`VehicleIdentityCard.tsx`)
  - `src_components_vehicle_vehicleidentitycard_vehicleidentitycard` (`VehicleIdentityCard()`)
  - `src_components_vehicle_modals_vehiclemetadatafields` (`VehicleMetadataFields.tsx`)
  - `src_components_vehicle_modals_vehiclemetadatafields_vehiclemetadatavalues` (`VehicleMetadataValues`)
  - `src_components_vehicle_modals_vehiclemetadatafields_empty_vehicle_metadata` (`EMPTY_VEHICLE_METADATA`)
  - `src_components_vehicle_modals_vehiclemetadatafields_metadatapayload` (`metadataPayload()`)
  - `src_components_vehicle_modals_vehiclemetadatafields_vehiclemetadatafields` (`VehicleMetadataFields()`)
  - `src_components_vehicle_modals_editidentitymodal` (`EditIdentityModal.tsx`)
  - `src_components_vehicle_modals_editidentitymodal_editidentitymodal` (`EditIdentityModal()`)
  - `src_components_vehicle_modals_editvehiclemodal` (`EditVehicleModal.tsx`)
  - `src_components_vehicle_modals_editvehiclemodal_metadatafromvehicle` (`metadataFromVehicle()`)
  - `src_components_vehicle_modals_editvehiclemodal_editvehiclemodal` (`EditVehicleModal()`)
  - `src_components_vehicle_modals_addvehiclemodal` (`AddVehicleModal.tsx`) *(hérite du champ via `VehicleMetadataFields` sans modification directe)*
  - `src_app_vehicles_id_vehicledetailgrid` (`VehicleDetailGrid.tsx`) *(passe déjà `vehicle` et `onEdit={canManageVehicles(userRoles) ? onEditIdentity : undefined}` sans modification directe)*
- **Tests (`src/__tests__/...`)** :
  - `src_tests_integration_setup` (`integration/setup.ts`) — `src_tests_integration_setup_createtables` (`createTables()`)
  - `src_tests_integration_vehicles_test` (`vehicles.test.ts`)
  - `src_tests_components_editidentitymodal_test` (`EditIdentityModal.test.tsx`)
  - `src_tests_components_editvehiclemodal_test` (`EditVehicleModal.test.tsx`)
  - `src_tests_components_addvehiclemodal_test` (`AddVehicleModal.test.tsx`)

*(Les fichiers sous `scripts/` sont volontairement exclus de `graphify-out/graph.json` par `.graphifyignore`.)*

---

## Fichiers à créer ou modifier

### À créer
1. **`scripts/add-vehicle-test.ts`** : script de migration idempotent pour les bases existantes (modèle `scripts/add-vehicle-photo.ts`, dry-run par défaut, `--apply` pour appliquer et vérifier via `PRAGMA table_info("Vehicle")` puis `ALTER TABLE "Vehicle" ADD COLUMN "test" TEXT`).

### À modifier
1. **`scripts/setup-dev.ts`** : ajouter `['test', 'TEXT']` à la boucle d'initialisation/migration des colonnes `Vehicle` (bloc métadonnées enrichies, autour de la ligne 334).
2. **`src/__tests__/integration/setup.ts`** : ajouter `test TEXT,` dans le `CREATE TABLE IF NOT EXISTS "Vehicle"` de `createTables()`.
3. **`src/lib/vehicleMetadata.ts`** : ajouter `test: optionalText(255, 'Test')` dans `vehicleMetadataFields`.
4. **`src/app/api/vehicles/route.ts`** :
   - Dans `postHandler()`, inclure la colonne `test` dans `INSERT INTO Vehicle (...) VALUES (...)` avec `data.test ?? null`, et renvoyer `test: data.test ?? null` dans la réponse JSON `201`.
   - Ne pas modifier `GET()` ni `attachFleetTableData()` (hors périmètre liste/tableau).
5. **`src/app/api/vehicles/[id]/route.ts`** :
   - Dans `GET()`, exposer `test: (row.test as string | null) ?? null` sur l'objet `vehicle` renvoyé.
   - `patchHandler()` bénéficie automatiquement de `...vehicleMetadataFields` dans `updateVehicleSchema` et de la boucle dynamique `Object.entries(data)` (qui génère `test = ?`, en conservant le contrôle d'accès `canManageVehicles` et `isOutsideVehicleAccess`).
6. **`src/lib/mcp/schemas.generated.ts`** : régénérer via `npm run mcp:catalog` (ne pas éditer à la main).
7. **`src/app/vehicles/[id]/types.ts`** : ajouter `test?: string | null;` dans l'interface `Vehicle`.
8. **`src/components/vehicle/VehicleIdentityCard.tsx`** : ajouter `rows.push(['Test', vehicle.test || '—']);` dans `VehicleIdentityCard()`.
9. **`src/components/vehicle/modals/VehicleMetadataFields.tsx`** :
   - Ajouter `test: string` à `VehicleMetadataValues` et `test: ''` à `EMPTY_VEHICLE_METADATA`.
   - Dans `metadataPayload()`, ajouter `test: values.test.trim() || null`.
   - Dans le JSX de `VehicleMetadataFields()`, ajouter une ligne `<div className="form-row">` avec `<label className="form-label" htmlFor="vehicle-test">Test</label>` et `<input id="vehicle-test" className="form-input" maxLength={255} value={values.test} onChange={(e) => onChange({ test: e.target.value })} />` (affiché pour tous les types).
10. **`src/components/vehicle/modals/EditIdentityModal.tsx`** : initialiser `test: vehicle.test ?? ''` dans l'état `metadata`.
11. **`src/components/vehicle/modals/EditVehicleModal.tsx`** : initialiser `test: vehicle.test ?? ''` dans `metadataFromVehicle()`.
12. **`CLAUDE.md`** *(optionnel selon `scripts/AGENTS.md`)* : référencer la commande `npx tsx scripts/add-vehicle-test.ts --apply` si la convention d'équipe demande de lister chaque script de migration prod.

---

## Interfaces ajoutées ou étendues

- **Base de données (`Vehicle`)** :
  - Colonne `test TEXT` (nullable, défaut `NULL`).
- **Schéma Zod (`src/lib/vehicleMetadata.ts`)** :
  - `vehicleMetadataFields.test = optionalText(255, 'Test')` : `string | null | undefined`, `.trim()`, max `255` caractères (message `'Test : 255 caractères maximum'`), chaîne vide `""` normalisée en `null`.
- **API HTTP** :
  - `POST /api/vehicles` : accepte `test?: string | null` ; persiste `null` si absent/vide/espaces, renvoie `test: string | null` dans le `201` ; renvoie `400` (`{ error: 'Données invalides', details }`) si > 255 caractères ; `403` sans droit `canManageVehicles`.
  - `GET /api/vehicles/[id]` : renvoie `test: string | null` dans le JSON du véhicule.
  - `PATCH /api/vehicles/[id]` : accepte `test?: string | null` ; met à jour ou efface (`null`) la colonne `test` ; renvoie `400` si > 255 caractères (sans altérer la base) ; `403` sans droit `canManageVehicles`.
- **Types & UI** :
  - `Vehicle.test?: string | null` (`src/app/vehicles/[id]/types.ts`).
  - `VehicleMetadataValues.test: string` et `metadataPayload(...).test: string | null` (`src/components/vehicle/modals/VehicleMetadataFields.tsx`).
  - Champ accessible par libellé `Test` (`id="vehicle-test"`, `maxLength={255}`) dans les formulaires d'ajout et d'édition, et ligne `Test` dans `VehicleIdentityCard`.

---

## Tests à écrire

1. **Validation Zod (unitaire ou intégré à `src/__tests__/integration/vehicles.test.ts`)** :
   - Valeur valide (`"  info libre  "` → `"info libre"`), valeur à exactement 255 caractères acceptée, chaîne vide / espaces seuls (`"   "` → `null`), `null` et `undefined` acceptés, valeur de 256 caractères rejetée avec le message explicite `'Test : 255 caractères maximum'`.
2. **Intégration API (`src/__tests__/integration/vehicles.test.ts`)** :
   - `POST /api/vehicles` avec `test` renseigné (espaces en bordure retirés) et sans `test` (ou chaîne blanche → `null`), vérifié en base et via `GET /api/vehicles/[id]`.
   - `PATCH /api/vehicles/[id]` : modification de `test`, effacement (`""` et `null` → `null` en base), et préservation lorsque `test` est omis du payload.
   - `POST` et `PATCH` avec `test` > 255 caractères → HTTP `400` avec `details` contenant le message de validation, et aucune donnée existante modifiée.
   - Contrôle d'accès : utilisateur authentifié sans droit `canManageVehicles` → `PATCH` sur `test` refusé (`403`) et valeur en base inchangée.
   - Vérification de non-régression : `GET /api/vehicles` n'expose pas `test` si non souhaité / n'altère pas la vue liste ni `fleetTable`.
3. **Migration idempotente (test d'intégration dédié ou dans `src/__tests__/integration/vehicles.test.ts`)** :
   - Sur une table `Vehicle` créée sans la colonne `test` et contenant une ligne existante, exécuter la logique d'ajout deux fois de suite : la colonne est ajoutée sans erreur, la ligne existante est préservée avec `test = NULL`, la seconde exécution est un no-op.
4. **Composants UI** :
   - `src/__tests__/components/EditIdentityModal.test.tsx` :
     - `VehicleIdentityCard` affiche `Test` avec la valeur lorsqu'elle est renseignée, et `—` lorsqu'elle est `null` ou absente ; aucun bouton d'édition n'est rendu sans `onEdit` (utilisateur non gestionnaire).
     - `EditIdentityModal` pré-remplit `Test`, envoie la valeur trimmée (ou `null` après effacement) au `PATCH` et appelle `onSuccess`.
   - `src/__tests__/components/AddVehicleModal.test.tsx` : saisie du champ `Test` (et cas vide → `null`) transmise dans le `POST /api/vehicles`.
   - `src/__tests__/components/EditVehicleModal.test.tsx` : pré-remplissage, modification et effacement du champ `Test` transmis dans le `PATCH /api/vehicles/[id]`.
5. **Catalogue MCP** : exécuter la suite incluant le test `mcp-catalog` après `npm run mcp:catalog`.

---

## Risques et points d'attention

- **Ordre migration / déploiement (critique)** : `POST /api/vehicles` et `PATCH /api/vehicles/[id]` référencent explicitement la colonne `test` dans leurs requêtes SQL (`INSERT` / `UPDATE`). Le script `npx tsx scripts/add-vehicle-test.ts --apply` **doit** être exécuté sur la base avant le déploiement en production, sinon toute création ou édition de véhicule échouera en `500` (`no such column: test`).
- **Synchronisation du catalogue MCP** : toute modification de `src/lib/vehicleMetadata.ts` change les schémas Zod des routes `/api/vehicles` et `/api/vehicles/[id]`. Oublier `npm run mcp:catalog` fait échouer le test `mcp-catalog` en CI.
- **Cloisonnement du périmètre** : ne pas ajouter `test` à `GET /api/vehicles`, `fleetTable`, `fleetTableColumns.ts`, ni à la route QR publique `/api/qr/[token]/vehicle` (explicitement exclus par les *Boundaries* de la story).
- **Tests existants utilisant `metadataPayload`** : `EditIdentityModal`, `EditVehicleModal` et `AddVehicleModal` enverront désormais `test: null` par défaut dans leurs payloads ; les assertions existantes utilisant `toMatchObject` restent compatibles, mais toute assertion stricte (`toEqual`) devra inclure `test: null`.
