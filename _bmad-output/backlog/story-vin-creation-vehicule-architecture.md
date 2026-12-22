# Note d'architecture — Renseigner le VIN facultatif à la création d'un véhicule

- **Story** : `_bmad-output/backlog/story-vin-creation-vehicule.md`
- **Issue** : #210
- **Risque** : faible (aucune migration SQL, aucun impact sur les flux de connexion constructeur)

## Contexte et approche

La colonne `Vehicle.vin` (nullable, sans contrainte d'unicité) et le schéma de validation `vinSchema` (`optionalText(32, 'VIN')`) existent déjà. Aujourd'hui, `POST /api/vehicles` force explicitement `null` à l'insertion et omet `vin` dans la réponse `201`, tandis que `AddVehicleModal` ne propose pas le champ.

L'approche retenue est minimale et alignée sur `EditIdentityModal` + `PATCH /api/vehicles/[id]` :

1. **API (`POST /api/vehicles`)** : réutiliser `vinSchema` dans `createVehicleSchema`, persister `data.vin ?? null` lors de l'`INSERT INTO Vehicle` et exposer `vin` dans la réponse JSON `201`.
2. **UI (`AddVehicleModal`)** : ajouter le champ texte facultatif `VIN` directement dans `AddVehicleModal` (et **non** dans `VehicleMetadataFields`, afin de ne pas toucher à `EditVehicleModal`), avec normalisation en majuscules, `maxLength={32}` et réinitialisation à chaque réouverture de la modale.
3. **Catalogue MCP** : régénérer `src/lib/mcp/schemas.generated.ts` via `npm run mcp:catalog` après modification de `createVehicleSchema`.

> **Note sur `.graphifyignore`** : le fichier `.graphifyignore` est présent et restreint le graphe à `/src/` (`/*` puis `!/src/`) tout en excluant `*.md`, `*.pdf` et les images ; les extensions vidéo (`*.mp4`, `*.webm`, etc.) ne sont pas listées explicitement si un média vidéo venait à être placé sous `/src/`.

---

## Nœuds du graphe

### Nœuds à modifier

- `src/app/api/vehicles/route.ts` :
  - `src_app_api_vehicles_route` (`api/vehicles/route.ts`)
  - `src_app_api_vehicles_route_createvehicleschema` (`createVehicleSchema`)
  - `src_app_api_vehicles_route_posthandler` (`postHandler()`)
  - `src_app_api_vehicles_route_post` (`POST`)
- `src/lib/vehicleMetadata.ts` (mise à jour du commentaire JSDoc de `vinSchema` uniquement, logique inchangée) :
  - `src_lib_vehiclemetadata` (`vehicleMetadata.ts`)
  - `src_lib_vehiclemetadata_vinschema` (`vinSchema`)
  - `src_lib_vehiclemetadata_optionaltext` (`optionalText()`)
- `src/components/vehicle/modals/AddVehicleModal.tsx` :
  - `src_components_vehicle_modals_addvehiclemodal` (`AddVehicleModal.tsx`)
  - `src_components_vehicle_modals_addvehiclemodal_addvehiclemodal` (`AddVehicleModal()`)
  - `src_components_vehicle_modals_addvehiclemodal_addvehiclemodal_handlesubmit` (`handleSubmit()`)
- `src/lib/mcp/schemas.generated.ts` (régénéré automatiquement) :
  - `src_lib_mcp_schemas_generated` (`schemas.generated.ts`)
  - `src_lib_mcp_schemas_generated_mcp_route_schemas` (`MCP_ROUTE_SCHEMAS`)
- Tests à modifier :
  - `src_tests_integration_vehicles_test` (`src/__tests__/integration/vehicles.test.ts`)
  - `src_tests_components_addvehiclemodal_test` (`src/__tests__/components/AddVehicleModal.test.tsx`)

### Nœuds vérifiés (aucune modification requise)

- `src_components_vehicle_modals_editidentitymodal` / `src_components_vehicle_modals_editidentitymodal_editidentitymodal` (`EditIdentityModal.tsx`) — référence pour la saisie du VIN (majuscules, `maxLength={32}`, `trim() || null`) ; ne pas modifier.
- `src_components_vehicle_vehicleidentitycard` / `src_components_vehicle_vehicleidentitycard_vehicleidentitycard` (`VehicleIdentityCard.tsx`) — affiche déjà `['VIN', vehicle.vin || '—']`.
- `src_app_vehicles_fleettablecolumns` / `src_app_vehicles_fleettablecolumns_fleet_column_defs` (`fleetTableColumns.ts`) — colonne `vin` déjà câblée sur `v.vin`.
- `src_app_vehicles_usefleetvehicles_usefleetvehicles` (`useFleetVehicles.ts`) et `src_app_vehicles_id_usevehicledetail_usevehicledetail` (`useVehicleDetail.ts`) — déclenchent `/api/renault/:vin` uniquement si `connection?.status === 'CONNECTED'`.
- `src_tests_unit_mcp_catalog_test` (`src/__tests__/unit/mcp-catalog.test.ts`) — vérifie la synchronisation de `schemas.generated.ts`.

---

## Fichiers à créer ou modifier

Aucun nouveau fichier à créer.

| Fichier | Modification |
| --- | --- |
| `src/app/api/vehicles/route.ts` | Importer `vinSchema` depuis `@/lib/vehicleMetadata` ; ajouter `vin: vinSchema` dans `createVehicleSchema` ; remplacer `null` (commentaire historique) par `vin` (`data.vin ?? null`) dans `INSERT INTO Vehicle` ; inclure `vin` dans l'objet JSON renvoyé en `201`. |
| `src/lib/vehicleMetadata.ts` | Mettre à jour la JSDoc de `vinSchema` pour indiquer qu'il est partagé par `POST /api/vehicles` et `PATCH /api/vehicles/[id]`. |
| `src/components/vehicle/modals/AddVehicleModal.tsx` | Ajouter l'état `vin` (initialisé à `''`, réinitialisé à `''` dans le `useEffect` sur `isOpen`), afficher le champ texte facultatif `VIN` (`htmlFor="add-vehicle-vin"`, `id="add-vehicle-vin"`, `maxLength={32}`, `onChange` en `.toUpperCase()`) dans la zone d'identification (juste après `<VehicleMetadataFields />`), et envoyer `vin: vin.trim() || null` dans le corps `POST /api/vehicles`. |
| `src/lib/mcp/schemas.generated.ts` | Régénérer via `npm run mcp:catalog` afin d'exposer `vin` dans le schéma MCP de `/api/vehicles`. |
| `src/__tests__/integration/vehicles.test.ts` | Remplacer le test historique « le VIN n'est plus saisissable à la création » (lignes 224–239) par la suite de tests d'intégration du VIN à la création. |
| `src/__tests__/components/AddVehicleModal.test.tsx` | Ajouter les tests UI du champ VIN (affichage, majuscules, soumission renseignée/vide, réinitialisation à la réouverture). |

---

## Interface et contrat

### Requête `POST /api/vehicles`

- Champ ajouté au schéma `createVehicleSchema` :
  - `vin: vinSchema` — chaîne facultative ou `null`, espaces de début/fin retirés (`.trim()`), 32 caractères maximum après trim (erreur Zod HTTP 400 `VIN : 32 caractères maximum`), chaîne vide convertie en `null`, aucun checksum strict, aucune contrainte d'unicité.
- Réponse `201 Created` :
  - Inclut désormais la propriété `vin: string | null` (valeur persistée en base, `null` si absent ou vide).

### Formulaire `AddVehicleModal`

- Emplacement : zone d'identification du véhicule, dans un bloc `form-row` dédié juste après `<VehicleMetadataFields />` (ne **pas** ajouter `vin` dans `VehicleMetadataFields`, qui est aussi utilisé par `EditVehicleModal`).
- Champ : `<label className="form-label" htmlFor="add-vehicle-vin">VIN</label>` + `<input id="add-vehicle-vin" className="form-input" maxLength={32} value={vin} onChange={(e) => setVin(e.target.value.toUpperCase())} />`.
- Cycle de vie : `setVin('')` dans le `useEffect` déclenché quand `isOpen` passe à `true` (la modale restant montée entre deux ouvertures).
- Corps envoyé : `vin: vin.trim() || null`.

---

## Tests à écrire et vérifications

1. **Intégration (`src/__tests__/integration/vehicles.test.ts`)** :
   - Remplacer le bloc `POST /api/vehicles — le VIN n'est plus saisissable à la création` qui échoue désormais volontairement.
   - Création avec VIN entouré d'espaces (`'  VF1CREATION000001  '`) → `201`, `body.vin === 'VF1CREATION000001'`, persisté en DB et visible via `GET /api/vehicles/[id]`.
   - Création avec VIN atypique (≤ 32 caractères, sans checksum) → `201`, persisté tel quel.
   - Création sans `vin`, avec `vin: ''`, `vin: '   '` ou `vin: null` → `201`, `body.vin === null`, `NULL` en DB.
   - Création avec `vin` de 33 caractères (après trim) → `400`, `error === 'Données invalides'` et `details` mentionnant la limite de 32 caractères.
   - Création de deux véhicules partageant le même VIN → `201` pour les deux (absence de contrainte d'unicité).
   - Édition/effacement ultérieur via `PATCH /api/vehicles/[id]` sur un véhicule créé avec VIN manuel et sans connexion constructeur → `200`, VIN modifié puis mis à `null`.
2. **Composant (`src/__tests__/components/AddVehicleModal.test.tsx`)** :
   - Champ `VIN` présent via `getByLabelText('VIN')`, vide par défaut, `maxLength === 32`, non obligatoire.
   - Saisie en minuscules normalisée en majuscules et envoyée trimmée dans `POST /api/vehicles`.
   - Soumission sans VIN (ou espaces uniquement) envoie `vin: null`.
   - Fermeture puis réouverture de la modale réinitialise le champ `VIN` à `''` (pas de fuite vers la création suivante).
3. **Synchronisation MCP & suite complète** :
   - Exécuter `npm run mcp:catalog` puis `npx vitest run src/__tests__/integration/vehicles.test.ts src/__tests__/components/AddVehicleModal.test.tsx src/__tests__/unit/mcp-catalog.test.ts`.

---

## Risques et points d'attention

- **Test existant volontairement cassé** : `src/__tests__/integration/vehicles.test.ts` (ligne 224) vérifie aujourd'hui que `POST /api/vehicles` ignore le champ `vin`. Il doit être remplacé, pas contourné.
- **Catalogue MCP désynchronisé** : toute modification de `createVehicleSchema` fait échouer `src/__tests__/unit/mcp-catalog.test.ts` tant que `npm run mcp:catalog` n'a pas été relancé.
- **Fuite de périmètre vers `EditVehicleModal`** : `VehicleMetadataFields` est partagé avec `EditVehicleModal` ; garder `vin` dans `AddVehicleModal` évite d'exposer le VIN dans la modale « Éditer le véhicule » (hors périmètre explicite de la story).
- **Normalisation majuscules côté API** : comme pour `PATCH /api/vehicles/[id]`, la mise en majuscules est faite côté UI (`toUpperCase()`), tandis que `vinSchema` côté API effectue uniquement le `trim()` et la borne à 32 caractères (hypothèse alignée sur le comportement existant d'`EditIdentityModal`).
