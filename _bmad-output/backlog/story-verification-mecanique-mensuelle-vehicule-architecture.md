# Architecture : Vérification mécanique mensuelle optionnelle par véhicule

- **Story** : `_bmad-output/backlog/story-verification-mecanique-mensuelle-vehicule.md`
- **Issue** : `#237`
- **Branche** : `feature/issue-237`
- **Graphe** : `graphify-out/graph.json` mis à jour sans modèle (`7 693` nœuds, `25 867` liens). `.graphifyignore` présent et conforme (limite le graphe à `src/`, exclut docs, images, JSON et fichiers de configuration).

---

## Décisions d'architecture et hypothèses

1. **Modèle de données (SQLite / Turso via `@libsql/client`)** :
   - Ajout d'une colonne `Vehicle.mechanicalCheckEnabled INTEGER NOT NULL DEFAULT 0` (désactivée par défaut sur les véhicules existants et à la création).
   - Création d'une table dédiée `"VehicleMechanicalCheck"` stockant chaque vérification réalisée (`COMPLETED`) ou esquivée (`SKIPPED`), liée au véhicule (`vehicleId`) et à la sortie (`tripId`, nullable).
   - **Stockage JSON des points figés** : les 11 points de contrôle (clé, libellé figé côté serveur, statut `'OK' | 'FIXED' | 'UNRESOLVED'`, commentaire nullable) sont stockés dans la colonne `items TEXT` (JSON), avec deux colonnes booléennes dérivées `hasIssues` et `hasUnresolvedIssues` (`INTEGER NOT NULL DEFAULT 0`) pour filtrer rapidement (carte véhicule, carnet de bord « À vérifier ») sans parser le JSON.
   - **Mois calendaire en heure de Paris** : colonne `month TEXT NOT NULL` au format `YYYY-MM`, calculée côté serveur via `parisDay(now).slice(0, 7)` (réutilise `parisDay` de `src/lib/maintenanceUtils.ts`). Une vérification est due si `mechanicalCheckEnabled = 1` et qu'aucune ligne `status = 'COMPLETED'` n'existe pour `(vehicleId, month)`. Une ligne `SKIPPED` est tracée dans l'historique mais ne valide pas le mois.
   - **Suppression de véhicule vs suppression de sortie** :
     - Sur `DELETE /api/vehicles/[id]` : supprimer explicitement les lignes `VehicleMechanicalCheck` du véhicule avant de supprimer `Vehicle` (pas de `ON DELETE CASCADE` actif sur la connexion libSQL).
     - Sur `DELETE /api/trips/[id]` : passer `tripId = NULL` sur les vérifications liées dans la même transaction afin de préserver l'historique mécanique du véhicule.
2. **Notifications et confidentialité (N43 et N44)** :
   - `N42` étant déjà occupée par `papers-revoked` dans `src/lib/mail/notices.ts`, les deux nouvelles notifications prennent les numéros **N43** (`mechanical-check-issues`) et **N44** (`mechanical-check-skipped`), toutes deux typées `VehicleData` (`{ vehicle: string }`), catégorie `'vehicles'`, origine `'action'`.
   - Le ciblage mail réutilise la règle existante `VEHICLES` (`RESP_VEHICULE` → `PRESIDENT` → `ADMIN`/`SUPER_ADMIN`, et `DT` pour un véhicule propre d'une DT, auteur exclu).
   - Aucun envoi si tous les points sont `OK`. Envoi non bloquant (try/catch après commit).
3. **Parcours pendant la sortie** :
   - Deux endpoints dédiés (`POST /api/vehicles/[id]/mechanical-checks` pour la fiche véhicule et `POST /api/qr/[token]/mechanical-checks` pour le parcours QR) permettent de réaliser la vérification en cours d'emprunt, avec les mêmes règles d'autorisation que le retour (conducteur principal, second conducteur ou gestionnaire véhicule).
4. **Carnet de bord (`LogbookRegister`)** :
   - Le statut de vérification mécanique s'affiche sous forme de badge compact dans la cellule Checklist (ou Mission) sans ajouter de colonne au tableau principal, afin de préserver la mise en page mobile et la compatibilité des tests existants.

---

## Nœuds du graphe

Identifiants exacts issus de `graphify-out/graph.json` touchés par le changement :

### API Véhicules, Sorties et QR
- `src_app_api_vehicles_route` (`src/app/api/vehicles/route.ts`) : `src_app_api_vehicles_route_createvehicleschema`, `src_app_api_vehicles_route_posthandler`
- `src_app_api_vehicles_id_route` (`src/app/api/vehicles/[id]/route.ts`) : `src_app_api_vehicles_id_route_updatevehicleschema`, `src_app_api_vehicles_id_route_get`, `src_app_api_vehicles_id_route_patchhandler`, `src_app_api_vehicles_id_route_deletehandler`
- `src_app_api_trips_schema` (`src/app/api/trips/schema.ts`) : `src_app_api_trips_schema_checkoutschema`
- `src_app_api_trips_route` (`src/app/api/trips/route.ts`) : `src_app_api_trips_route_posthandler`
- `src_app_api_trips_id_route` (`src/app/api/trips/[id]/route.ts`) : `src_app_api_trips_id_route_deletehandler`
- `src_app_api_trips_id_checkin_schema` (`src/app/api/trips/[id]/checkin/schema.ts`) : `src_app_api_trips_id_checkin_schema_checkinschema`
- `src_app_api_trips_id_checkin_route` (`src/app/api/trips/[id]/checkin/route.ts`) : `src_app_api_trips_id_checkin_route_patchhandler`
- `src_app_api_qr_token_vehicle_route` (`src/app/api/qr/[token]/vehicle/route.ts`) : `src_app_api_qr_token_vehicle_route_get`
- `src_app_api_qr_token_checkout_route` (`src/app/api/qr/[token]/checkout/route.ts`) : `src_app_api_qr_token_checkout_route_checkoutschema`, `src_app_api_qr_token_checkout_route_posthandler`
- `src_app_api_qr_token_checkin_route` (`src/app/api/qr/[token]/checkin/route.ts`) : `src_app_api_qr_token_checkin_route_checkinschema`, `src_app_api_qr_token_checkin_route_posthandler`

### Notifications, Mail et Carnet de bord
- `src_lib_mail_notices` (`src/lib/mail/notices.ts`) : `src_lib_mail_notices_noticedata`, `src_lib_mail_notices_mailnoticekind`
- `src_lib_mail_audience` (`src/lib/mail/audience.ts`) : `src_lib_mail_audience_vehicles`, `src_lib_mail_audience_audiences`
- `src_lib_push` (`src/lib/push.ts`) : `src_lib_push_sendpushnotification`
- `src_lib_logbook_types` (`src/lib/logbook/types.ts`) : `src_lib_logbook_types_logbooktriprow`
- `src_lib_logbook_server` (`src/lib/logbook/server.ts`) : `src_lib_logbook_server_totriprow`, `src_lib_logbook_server_tripflags`
- `src_lib_logbook_view` (`src/lib/logbook/view.ts`) : `src_lib_logbook_view_filters`

### Interface Fiche véhicule, QR et Carnet de bord
- `src_app_vehicles_id_types` (`src/app/vehicles/[id]/types.ts`) : `src_app_vehicles_id_types_trip`, `src_app_vehicles_id_types_vehicle`
- `src_app_vehicles_id_page` (`src/app/vehicles/[id]/page.tsx`) : `src_app_vehicles_id_page_vehicledetailpagecontent`
- `src_app_vehicles_id_vehicledetailgrid` (`src/app/vehicles/[id]/VehicleDetailGrid.tsx`) : `src_app_vehicles_id_vehicledetailgrid_vehicledetailgrid`
- `src_app_vehicles_id_activetripbanner` (`src/app/vehicles/[id]/ActiveTripBanner.tsx`) : `src_app_vehicles_id_activetripbanner_activetripbanner`
- `src_components_vehicle_tripitem` (`src/components/vehicle/TripItem.tsx`) : `src_components_vehicle_tripitem_tripitem`
- `src_components_vehicle_modals_addvehiclemodal` (`src/components/vehicle/modals/AddVehicleModal.tsx`) : `src_components_vehicle_modals_addvehiclemodal_addvehiclemodal`
- `src_components_vehicle_modals_editvehiclemodal` (`src/components/vehicle/modals/EditVehicleModal.tsx`) : `src_components_vehicle_modals_editvehiclemodal_editvehiclemodal`
- `src_components_vehicle_modals_checkoutmodal` (`src/components/vehicle/modals/CheckOutModal.tsx`) : `src_components_vehicle_modals_checkoutmodal_checkoutmodal`
- `src_components_vehicle_modals_checkinmodal` (`src/components/vehicle/modals/CheckInModal.tsx`) : `src_components_vehicle_modals_checkinmodal_checkinmodal`
- `src_app_vehicles_id_carnet_logbookregister` (`src/app/vehicles/[id]/carnet/LogbookRegister.tsx`) : `src_app_vehicles_id_carnet_logbookregister_tripcells`
- `src_app_vehicles_id_carnet_tripdetail` (`src/app/vehicles/[id]/carnet/TripDetail.tsx`) : `src_app_vehicles_id_carnet_tripdetail_tripdetail`
- `src_app_qr_token_types` (`src/app/qr/[token]/types.ts`) : `src_app_qr_token_types_activetrip`, `src_app_qr_token_types_qrvehicle`
- `src_app_qr_token_page` (`src/app/qr/[token]/page.tsx`) : `src_app_qr_token_page_qrvehiclepage`
- `src_app_qr_token_qractions` (`src/app/qr/[token]/QRActions.tsx`) : `src_app_qr_token_qractions_qractions`
- `src_app_qr_token_checkoutform` (`src/app/qr/[token]/CheckOutForm.tsx`) : `src_app_qr_token_checkoutform_checkoutform`
- `src_app_qr_token_checkinform` (`src/app/qr/[token]/CheckInForm.tsx`) : `src_app_qr_token_checkinform_checkinform`

### Infrastructure de tests
- `src_tests_integration_setup` (`src/__tests__/integration/setup.ts`) : `src_tests_integration_setup_createtables`, `src_tests_integration_setup_truncatetables`, `src_tests_integration_setup_seedvehicle`

---

## Fichiers à créer

1. **Migration production (idempotente, dry-run / `--apply` / `--env`)** :
   - `scripts/add-vehicle-mechanical-check.ts` :
     - Ajoute `ALTER TABLE "Vehicle" ADD COLUMN "mechanicalCheckEnabled" INTEGER NOT NULL DEFAULT 0` si absente (`PRAGMA table_info("Vehicle")`).
     - Crée `"VehicleMechanicalCheck"` (`CREATE TABLE IF NOT EXISTS`) avec :
       ```sql
       CREATE TABLE IF NOT EXISTS "VehicleMechanicalCheck" (
         id TEXT PRIMARY KEY,
         vehicleId TEXT NOT NULL,
         tripId TEXT,
         month TEXT NOT NULL,
         status TEXT NOT NULL CHECK (status IN ('COMPLETED', 'SKIPPED')),
         stage TEXT NOT NULL CHECK (stage IN ('CHECKOUT', 'DURING_TRIP', 'CHECKIN')),
         performedById TEXT,
         performedByName TEXT,
         performedAt TEXT NOT NULL,
         items TEXT,
         hasIssues INTEGER NOT NULL DEFAULT 0,
         hasUnresolvedIssues INTEGER NOT NULL DEFAULT 0,
         skipReason TEXT,
         createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
       );
       CREATE INDEX IF NOT EXISTS idx_VehicleMechanicalCheck_vehicle_month
         ON "VehicleMechanicalCheck" (vehicleId, month, performedAt DESC);
       CREATE INDEX IF NOT EXISTS idx_VehicleMechanicalCheck_trip
         ON "VehicleMechanicalCheck" (tripId);
       ```
     - Vérifie après `--apply` la présence de la colonne, de la table et des deux index.

2. **Domaine métier et accès base** :
   - `src/lib/mechanicalCheck.ts` (module pur partagé client/serveur) :
     - Constante `MECHANICAL_CHECK_ITEMS` (11 points figés : carburant/batterie, huile, lave-glace, refroidissement, essuie-glaces, pneumatiques, carrosserie, vitres/rétroviseurs, feux/clignotants, radio opérationnelle, avertisseurs sonores et lumineux).
     - Types : `MechanicalCheckItemStatus`, `MechanicalCheckItemResult`, `MechanicalCheckStage`, `MechanicalCheckRecord`, `MechanicalCheckMonthStatus`.
     - Schémas Zod : `mechanicalCheckSubmissionSchema` (tous les points requis, commentaire non vide obligatoire dès que `status !== 'OK'`), `mechanicalCheckSkipSchema`, `checkInMechanicalCheckSchema`.
     - Fonctions pures : `parisMonth(date?)`, `freezeMechanicalCheckItems(input)`, `parseMechanicalCheckItems(raw)`.
   - `src/lib/mechanicalCheckServer.ts` (serveur uniquement) :
     - `isMechanicalCheckDue(client, vehicleId, enabled, now?)`
     - `getVehicleMechanicalCheckStatus(vehicleId, enabled, now?)`
     - `listVehicleMechanicalChecks(vehicleId)`
     - `getTripMechanicalCheck(tripId)` et `getTripsMechanicalChecks(tripIds)` (requête batch sans N+1)
     - `insertMechanicalCheck(tx, params)` (vérifie qu'aucune vérification `COMPLETED` n'existe déjà pour `tripId`, fige les libellés côté serveur)
     - `sendMechanicalCheckNotification(params)` (non bloquante, silencieuse si tous les points sont `OK`, sinon N43 ou N44 via `sendPushNotification`).

3. **Nouvelles routes API** :
   - `src/app/api/vehicles/[id]/mechanical-checks/route.ts` :
     - `GET` : historique complet du véhicule (tri `performedAt DESC`), gardé par `auth()` + `isOutsideUlForRead`.
     - `POST` : enregistrement pendant une sortie en cours (`stage = 'DURING_TRIP'`), gardé par `auth()`, sortie active obligatoire, autorisé au conducteur, second conducteur ou `canManageVehicles` dans le périmètre véhicule ; audité (`withAudit`).
   - `src/app/api/qr/[token]/mechanical-checks/route.ts` :
     - `POST` : équivalent QR pendant la sortie en cours (`auth()` + `!isQrBlocked`, conducteur / second conducteur / `canManageVehicles`, sans cloisonnement UL) ; audité (`withAudit`).

4. **Composants UI** :
   - `src/components/vehicle/MechanicalCheckForm.tsx` + `MechanicalCheckForm.module.css` : checklist 11 points (3 choix exclusifs par point, champ commentaire conditionnel obligatoire si `FIXED`/`UNRESOLVED`), mode optionnel d'esquive au retour (« Je ne fais pas la vérification demandée » + raison obligatoire).
   - `src/components/vehicle/MechanicalCheckDetails.tsx` + `MechanicalCheckDetails.module.css` : affichage lecture seule d'une vérification (vérificateur, date, statut global, liste des points avec statuts/commentaires, ou motif d'esquive).
   - `src/components/vehicle/MechanicalCheckCard.tsx` : carte analogue à `MaintenanceCard`, icône `ClipboardCheck` (`lucide-react`), état du mois courant + ouverture de l'historique.
   - `src/components/vehicle/modals/MechanicalCheckModal.tsx` : modale de saisie en cours d'emprunt.
   - `src/components/vehicle/modals/MechanicalCheckHistoryModal.tsx` : modale d'historique chronologique (du plus récent au plus ancien).

---

## Fichiers à modifier

### Backend & Schéma
- `scripts/setup-dev.ts` et `src/__tests__/integration/setup.ts` : ajouter `mechanicalCheckEnabled` sur `Vehicle`, créer/vider `"VehicleMechanicalCheck"`, exposer `mechanicalCheckEnabled` dans `seedVehicle`.
- `CLAUDE.md` : documenter `npx tsx scripts/add-vehicle-mechanical-check.ts` dans la liste des migrations prod (à exécuter avant déploiement).
- `src/app/api/vehicles/route.ts` : accepter `mechanicalCheckEnabled?: boolean` (défaut `false`) dans `createVehicleSchema` et `INSERT INTO Vehicle`.
- `src/app/api/vehicles/[id]/route.ts` :
  - `GET` : exposer `mechanicalCheckEnabled`, `mechanicalCheckStatus`, et `mechanicalCheck` sur chaque sortie de `trips` (via `getTripsMechanicalChecks`).
  - `PATCH` : ajouter `mechanicalCheckEnabled: z.boolean().optional()` dans `updateVehicleSchema`.
  - `DELETE` : exécuter `DELETE FROM "VehicleMechanicalCheck" WHERE vehicleId = ?` avant la suppression du véhicule.
- `src/app/api/trips/schema.ts` et `src/app/api/trips/route.ts` : accepter `mechanicalCheck?: mechanicalCheckSubmissionSchema`, insérer dans la transaction (`stage = 'CHECKOUT'`), notifier après commit.
- `src/app/api/trips/[id]/checkin/schema.ts` et `src/app/api/trips/[id]/checkin/route.ts` : accepter `mechanicalCheck?: checkInMechanicalCheckSchema`, refuser `400` si la vérification est encore due et absente, insérer (`COMPLETED` ou `SKIPPED`, `stage = 'CHECKIN'`) dans la transaction, notifier après commit.
- `src/app/api/trips/[id]/route.ts` : `UPDATE "VehicleMechanicalCheck" SET tripId = NULL WHERE tripId = ?` avant `DELETE FROM Trip`.
- `src/app/api/qr/[token]/vehicle/route.ts` : exposer `mechanicalCheckEnabled`, `mechanicalCheckStatus`, et `activeTrip.mechanicalCheck`.
- `src/app/api/qr/[token]/checkout/route.ts` et `src/app/api/qr/[token]/checkin/route.ts` : même logique de validation, d'enregistrement transactionnel et de notification que `POST /api/trips` et `PATCH /api/trips/[id]/checkin`.
- `src/lib/mail/notices.ts` et `src/lib/mail/audience.ts` : ajouter `mechanical-check-issues` (N43) et `mechanical-check-skipped` (N44) typées `VehicleData`, catégorie `vehicles`, audience `VEHICLES`.
- `_bmad-output/specs/spec-email-notifications/notification-catalog.md` : ajouter N43 et N44 au tableau et à la ligne « Véhicules et réservations ».
- `src/lib/logbook/types.ts` et `src/lib/logbook/server.ts` :
  - Ajouter `mechanicalCheck` résumé sur `LogbookTripRow` et complet sur `LogbookTripDetail`.
  - Dans `tripFlags`, inclure dans `toCheck` toute sortie rendue ayant une vérification mécanique `SKIPPED` ou `hasUnresolvedIssues === true`.
- Régénérer le catalogue MCP (`npm run mcp:catalog` → `src/lib/mcp/catalog.generated.ts`, `src/lib/mcp/schemas.generated.ts`).

### Frontend
- `src/app/vehicles/[id]/types.ts` et `src/app/qr/[token]/types.ts` : ajouter `mechanicalCheckEnabled`, `mechanicalCheckStatus` et `mechanicalCheck` sur `Vehicle`, `QRVehicle`, `Trip`, `ActiveTrip`.
- `src/components/vehicle/modals/AddVehicleModal.tsx` et `EditVehicleModal.tsx` : case à cocher « Vérification mécanique mensuelle » (défaut non coché).
- `src/components/vehicle/modals/CheckOutModal.tsx` et `src/app/qr/[token]/CheckOutForm.tsx` : bandeau d'information quand `mechanicalCheckStatus?.due` + section dépliable optionnelle `MechanicalCheckForm`.
- `src/app/vehicles/[id]/ActiveTripBanner.tsx`, `src/app/vehicles/[id]/page.tsx`, `src/app/qr/[token]/QRActions.tsx` et `src/app/qr/[token]/page.tsx` : bouton d'accès à `MechanicalCheckModal` pendant la sortie quand la vérification est due, ou badge « Vérif. mécanique effectuée » si déjà réalisée.
- `src/components/vehicle/modals/CheckInModal.tsx` et `src/app/qr/[token]/CheckInForm.tsx` : si déjà réalisée sur la sortie → mention de confirmation ; sinon si due → `MechanicalCheckForm` avec `allowSkip={true}` bloquant la soumission tant que ni complétée ni esquivée avec motif.
- `src/app/vehicles/[id]/VehicleDetailGrid.tsx` : afficher `MechanicalCheckCard` si `vehicle.mechanicalCheckEnabled || (vehicle.mechanicalCheckStatus?.totalCount ?? 0) > 0`.
- `src/components/vehicle/TripItem.tsx` : badge de statut + bouton dépliable affichant `MechanicalCheckDetails`.
- `src/app/vehicles/[id]/carnet/LogbookRegister.tsx` et `src/app/vehicles/[id]/carnet/TripDetail.tsx` : badge de statut sur la ligne de sortie et section dédiée « Vérification mécanique » dans le détail.

---

## Interface et contrats clés

```ts
// src/lib/mechanicalCheck.ts
export type MechanicalCheckItemStatus = 'OK' | 'FIXED' | 'UNRESOLVED';
export type MechanicalCheckStage = 'CHECKOUT' | 'DURING_TRIP' | 'CHECKIN';

export interface MechanicalCheckItemResult {
  key: string;
  label: string; // Figé côté serveur depuis MECHANICAL_CHECK_ITEMS
  status: MechanicalCheckItemStatus;
  comment: string | null;
}

export interface MechanicalCheckRecord {
  id: string;
  vehicleId: string;
  tripId: string | null;
  month: string; // 'YYYY-MM' (Europe/Paris)
  status: 'COMPLETED' | 'SKIPPED';
  stage: MechanicalCheckStage;
  performedByName: string | null;
  performedAt: string;
  items: MechanicalCheckItemResult[];
  hasIssues: boolean;
  hasUnresolvedIssues: boolean;
  skipReason: string | null;
}

export interface MechanicalCheckMonthStatus {
  enabled: boolean;
  month: string;
  due: boolean;
  completedAt: string | null;
  hasIssues: boolean;
  hasUnresolvedIssues: boolean;
  totalCount: number;
}
```

- **Payloads API** :
  - `POST /api/trips` & `POST /api/qr/[token]/checkout` : champ optionnel `mechanicalCheck?: { items: Array<{ key: string; status: MechanicalCheckItemStatus; comment?: string }> }`.
  - `POST /api/vehicles/[id]/mechanical-checks` & `POST /api/qr/[token]/mechanical-checks` : `{ items: [...] }` → `201 { check: MechanicalCheckRecord }`.
  - `PATCH /api/trips/[id]/checkin` & `POST /api/qr/[token]/checkin` : champ optionnel `mechanicalCheck?: { mode: 'COMPLETED'; items: [...] } | { mode: 'SKIPPED'; reason: string }` (requis si `due === true`, sinon `400`).

---

## Tests à écrire

1. **Tests unitaires** (`src/__tests__/unit/mechanicalCheck.test.ts`) :
   - Validation Zod : refus si un point manque, refus si `FIXED` ou `UNRESOLVED` sans commentaire (ou espaces seuls), acceptation si `OK` sans commentaire (nettoyage `comment → null`), refus d'esquive sans motif.
   - `freezeMechanicalCheckItems` : les libellés proviennent toujours du catalogue serveur, `hasIssues` / `hasUnresolvedIssues` exacts.
   - `parisMonth` : bascule au changement de mois en heure de Paris (ex. `2026-03-31T22:30:00Z` → `'2026-04'`).
   - `notices.ts` & `audience.ts` : N43 et N44 en français, neutres (nom du véhicule seulement, aucun nom de personne ni texte libre), catégorie `vehicles`, audience `VEHICLES`.
2. **Tests d'intégration API** (`src/__tests__/integration/mechanical-check.test.ts`) :
   - Activation/désactivation de `mechanicalCheckEnabled` (`POST /api/vehicles`, `PATCH /api/vehicles/[id]`), refus `403` pour `CHVL`.
   - Cycle complet fiche véhicule et QR : `due = true` au 1er emprunt du mois, soumission au départ (`CHECKOUT`), pendant la sortie (`DURING_TRIP`), ou au retour (`CHECKIN`) ; `due = false` sur les emprunts suivants du même mois.
   - Retour bloqué `400` si vérification due et ni complétée ni esquivée ; esquive avec motif enregistrée (`SKIPPED`) mais `due` reste `true` au prochain emprunt du mois.
   - `GET /api/vehicles/[id]/mechanical-checks` : historique décroissant, cloisonnement UL (`404` hors périmètre).
   - Carnet de bord : `listTrips` / `getTripDetail` incluent `mechanicalCheck`, et le filtre `check` (« À vérifier ») inclut les sorties avec `hasUnresolvedIssues` ou `SKIPPED`, et exclut les vérifications `OK` ou uniquement `FIXED`.
   - Notifications : envoi N43 si `FIXED` ou `UNRESOLVED`, N44 si `SKIPPED`, aucun envoi si tout `OK`, non bloquant si `sendPushNotification` échoue.
   - Migration `scripts/add-vehicle-mechanical-check.ts` : test d'idempotence (dry-run, `--apply`, second `--apply` sans erreur).
3. **Tests composants** :
   - `MechanicalCheckForm.test.tsx` : sélection 3 états, commentaire obligatoire en cas de problème, bascule d'esquive + motif obligatoire.
   - `AddVehicleModal.test.tsx` / `EditVehicleModal.test.tsx` : case `mechanicalCheckEnabled`.
   - `CheckOutModal.test.tsx` / `CheckInModal.test.tsx` / `QRCheckInForm.test.tsx` : bandeau d'info au départ, blocage au retour, esquive, déjà effectuée pendant la sortie.
   - `TripItem.test.tsx` / `MechanicalCheckCard.test.tsx` : affichage des badges et ouverture du détail/historique.
4. **Vérifications transverses existantes** :
   - `npm run lint`, `npm run test` (dont `no-emoji.test.ts` et `mcp-catalog.test.ts`).

---

## Risques et points d'attention

- **Migration pré-déploiement obligatoire** : sans `npx tsx scripts/add-vehicle-mechanical-check.ts --apply`, les requêtes sur `Vehicle.mechanicalCheckEnabled` et `VehicleMechanicalCheck` répondront `500` sur la fiche véhicule, le QR, les emprunts/retours et le carnet de bord.
- **Course conditionnelle sur une même sortie** : si deux requêtes soumettent une vérification en parallèle (ex. double-clic ou deux onglets), `insertMechanicalCheck` doit vérifier dans la transaction qu'aucune vérification `COMPLETED` n'existe déjà pour ce `tripId` (ou `vehicleId + month`) avant d'insérer.
- **Parité fiche véhicule / QR code** : ne pas réintroduire de cloisonnement UL sur `/api/qr/[token]/mechanical-checks` (un bénévole en renfort qui scanne le QR doit pouvoir faire la vérification pendant sa sortie, conformément au contrat QR).
- **Confidentialité des mails** : ne jamais passer de nom de conducteur, de commentaire de point ou de `skipReason` dans `mail: { kind, vehicle }`. Les types `VehicleData` dans `notices.ts` servent de garde-fou à la compilation.
- **Charte UI & tests globaux** : aucun emoji dans les libellés, notifications, mails ou textes d'aide (`no-emoji.test.ts`), utiliser exclusivement les jetons CSS (`--encre`, `--fond`, `--succes-*`, `--attention-*`, `--danger-*`) et `lucide-react`, et régénérer le catalogue MCP (`npm run mcp:catalog`).
