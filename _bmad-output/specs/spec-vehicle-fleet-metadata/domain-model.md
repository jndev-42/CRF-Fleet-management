# Modèle métier, schéma et règles applicatives

Référence technique associée à `SPEC.md` (`SPEC-vehicle-fleet-metadata`).

---

## 1. Évolution du schéma `Vehicle`

Ajouts idempotents par `ALTER TABLE "Vehicle" ADD COLUMN` (vérifiés via `PRAGMA table_info("Vehicle")`, sans recréation de table). Les colonnes existantes `name`, `firstRegistrationDate`, `vin`, `notes`, `parkingSpot`, `fuelType` sont réutilisées.

| Colonne SQL | État | Type SQL | Défaut | Validation Zod | Affichage UI |
|---|---|---|---|---|---|
| `name` | Existante | `TEXT NOT NULL` | — | `string().min(1)` (unicité insensible à la casse côté API) | Libellé renommé « Nom du véhicule » → **« Indicatif »** partout (modales, fiche, formulaires). Reste le slug URL de `/vehicles/[id]`. |
| `firstRegistrationDate` | Existante | `TEXT` (`YYYY-MM-DD`) | `NULL` | Date ISO `YYYY-MM-DD` ou `null` | Libellé harmonisé : **« Date de MEC (1ère immatriculation) »**. |
| `vin` | Existante | `TEXT` | `NULL` | `string().max(32)` ou `null` (sans checksum strict) | Fiche détail `/vehicles/[id]` et modales Ajouter/Éditer. |
| `brand` | Nouvelle | `TEXT` | `NULL` | `string().trim().max(80)` ou `null` | **« Marque »** — `/vehicles/[id]` + Ajouter/Éditer. |
| `model` | Nouvelle | `TEXT` | `NULL` | `string().trim().max(120)` ou `null` | **« Modèle »** — `/vehicles/[id]` + Ajouter/Éditer. |
| `seats` | Nouvelle | `INTEGER` | `NULL` | `number().int().min(0).max(99)` ou `null` | **« Nombre de places »** (`0` autorisé pour `Remorque`) — `/vehicles/[id]` + Ajouter/Éditer. |
| `insurance` | Nouvelle | `TEXT` | `NULL` | `enum(['Tous risques', 'Tiers'])` ou `null` | **« Assurance »** — `/vehicles/[id]` + Ajouter/Éditer. |
| `bausSerialNumber` | Nouvelle | `TEXT` | `NULL` | `string().trim().max(64)` ou `null` (forcé à `null` si `type !== 'VPSP'`) | **« N° Série BAUS »** — affiché et éditable **uniquement quand `type === 'VPSP'`**. Pas d'index `UNIQUE`. |
| `pollutionTracking` | Nouvelle | `INTEGER NOT NULL` | `0` | `boolean()` (stocké `0`/`1`) | Carte Entretien + modales Ajouter/Éditer (case à cocher / interrupteur). |
| `nextCtDateOverride` | Nouvelle | `TEXT` (`YYYY-MM-DD`) | `NULL` | Date ISO `YYYY-MM-DD` ou `null` | Surcharge manuelle du prochain CT par `canManageVehicles`. |
| `nextPollutionDateOverride` | Nouvelle | `TEXT` (`YYYY-MM-DD`) | `NULL` | Date ISO `YYYY-MM-DD` ou `null` | Surcharge manuelle du prochain Contrôle Pollution par `canManageVehicles`. |
| `assignedUlId` | Nouvelle | `TEXT` | `NULL` | ID `UniteLocale` réelle (`isDtStructure = 0`, même `dtId`) ou `null` | Attribution DT → UL (cf. § 6). Index `idx_Vehicle_assignedUlId`. |

### Synchronisation au renommage de `name`

Lorsque `Vehicle.name` est renommé (en UI via `PATCH /api/vehicles/[id]` ou via le script de migration), si une ligne `InvLocation` (`type = 'VEHICLE'`) porte l'ancien nom pour l'UL du véhicule, son champ `name` est mis à jour dans le même flux afin de préserver le lien inventaire. Les clés R2 existantes restent lisibles sans déplacement immédiat.

### Surface UI bornée

- **Modifiés :** `/vehicles/[id]` (`VehicleDetailGrid`, `MaintenanceCard`), `AddVehicleModal`, `EditVehicleModal`, filtres de type de `/vehicles` et Vue DT, onglet **Suivi technique › Contrôles**, modales emprunt/retour (`CheckOutModal`, `CheckInModal`, QR `CheckOutForm` / `CheckInForm`), badge d'attribution DT/UL sur les cartes `/vehicles`.
- **Non modifiés :** métadonnées affichées sur les cartes de la liste `/vehicles` (hors badge d'attribution), affichage des métadonnées véhicule sur `/qr/[token]`.

---

## 2. Types de véhicules et règles de conduite

Liste canonique des 8 types (`VEHICLE_TYPES`, partagée entre formulaires, API, filtres `/vehicles`, et `KNOWN_TYPES` dans `src/lib/dtAvailability.ts`) :

| Type | Statut | Rôle requis (`canBorrow`) | CT | Pollution par défaut | Particularités |
|---|---|---|---|---|---|
| `VL` | Existant | `CHVL` | 4 ans puis 2 ans | Non (activable) | — |
| `VPSP` | Existant | `CHVPSP` | Annuel (1 an) | Oui si thermique | Seul type affichant `N° Série BAUS` et `desinfTracking` |
| `Utilitaire` | Existant | `CHVL` | 4 ans puis 2 ans | Oui si thermique | — |
| `Moto` | Existant | `CHVL` | 5 ans puis 3 ans | Non (activable) | Catégorie L |
| `Minibus` | Nouveau | `CHVL` | 4 ans puis 2 ans | Non (activable) | — |
| `Remorque` | Nouveau | `CHVL` | Aucun (`null`) | Non (`false`) | `seats = 0`, `fuelType = 'Non applicable'`, `transmission = null` |
| `PCM` | Nouveau | `CHVL` | 4 ans puis 2 ans | Oui si thermique | Poste de Commandement Mobile |
| `Quad` | Nouveau | `CHVL` | 5 ans puis 3 ans | Non (activable) | Catégorie L |

La fonction `canBorrow(roles, vehicleType)` dans `src/lib/roles.ts` reste inchangée : seul `vehicleType === 'VPSP'` requiert `CHVPSP`.

---

## 3. Calcul automatique CT, Contrôle Pollution et surcharges manuelles

Toute la logique vit dans des fonctions pures de `src/lib/maintenanceUtils.ts`, consommées à l'identique par `MaintenanceCard` et par **Suivi technique › Contrôles** (`src/lib/fleetTracking/controls.ts`). Les comparaisons de jours utilisent le calendrier `Europe/Paris` (`YYYY-MM-DD`).

### 3.1 Contrôle Technique (`getNextCtDate`)

Entrées : `vehicleType`, `firstRegistrationDate`, `records` (`VehicleMaintenanceRecord[]`), `overrideDate?: string | null`.

1. Si `vehicleType === 'Remorque'` → retourne `null` (aucun CT, même si `firstRegistrationDate` est renseignée).
2. Si `overrideDate` est une date ISO valide → retourne `overrideDate` avec `isManualOverride = true`.
3. Sinon, recherche du passage le plus récent de type `CT` ou `CT_REVISION` :
   - **Avec historique CT :**
     - `VPSP` → `lastCt + 1 an`
     - `Moto` ou `Quad` → `lastCt + 3 ans`
     - Autres (`VL`, `Utilitaire`, `Minibus`, `PCM`) → `lastCt + 2 ans`
   - **Sans historique CT (basé sur `firstRegistrationDate`) :**
     - Si `firstRegistrationDate` est absente → `null`
     - `VPSP` → `firstRegistrationDate + 1 an`
     - `Moto` ou `Quad` → `firstRegistrationDate + 5 ans`
     - Autres → `firstRegistrationDate + 4 ans`

### 3.2 Activation par défaut de `pollutionTracking`

Fonction pure `defaultPollutionTracking(vehicleType, fuelType)` :
- Retourne `false` si `fuelType === 'Électrique'` ou `fuelType === 'Non applicable'`, ou si `vehicleType === 'Remorque'`.
- Retourne `true` si `vehicleType` ∈ `{'Utilitaire', 'PCM', 'VPSP'}` et `fuelType` n'est ni `'Électrique'` ni `'Non applicable'` (un `fuelType` `null` est considéré thermique par défaut).
- Retourne `false` pour les autres types (`VL`, `Minibus`, `Moto`, `Quad`), mais le gestionnaire peut activer `pollutionTracking = true` manuellement par véhicule (ex. `UL 16 / 75 16 VTA`, Boxer classé `VL`).
- À la création (`POST /api/vehicles`) : si `pollutionTracking` n'est pas fourni explicitement, initialisé via `defaultPollutionTracking(type, fuelType)`. En UI (`AddVehicleModal`), la case se pré-coche/dé-coche automatiquement lors du changement de `type` ou `fuelType` tant que l'utilisateur ne l'a pas modifiée manuellement.

### 3.3 Contrôle Pollution (`getNextPollutionDate`)

Entrées : `vehicleType`, `pollutionTracking`, `firstRegistrationDate`, `records`, `overrideDate?: string | null`.

1. Si `!pollutionTracking` ou `vehicleType === 'Remorque'` → retourne `null`.
2. Si `overrideDate` est une date ISO valide → retourne `overrideDate` avec `isManualOverride = true`.
3. Sinon :
   - **Cas `VPSP` (contrôle annuel aligné sur le CT / pollution) :**
     - Dernier événement parmi `POLLUTION`, `CT`, `CT_REVISION` → `lastEvent + 1 an`.
     - Sans historique → `firstRegistrationDate + 1 an` (ou `null` si `firstRegistrationDate` absente).
   - **Cas hors `VPSP` (`Utilitaire`, `PCM`, ou `VL` avec `pollutionTracking` actif — visite complémentaire antipollution entre deux CT biennaux) :**
     - Recherche du dernier `CT`/`CT_REVISION` (`lastCt`) et du dernier `POLLUTION` (`lastPoll`) :
     - Si `lastCt` existe :
       - Si `lastPoll` existe et `lastPoll > lastCt` (contrôle pollution du cycle courant déjà effectué) → prochain contrôle pollution après le prochain CT : `lastCt + 3 ans` (soit `prochain CT + 1 an`).
       - Sinon → `lastCt + 1 an`.
     - Si aucun `lastCt` n'existe :
       - Si `lastPoll` existe → `lastPoll + 2 ans`.
       - Sinon si `firstRegistrationDate` existe → `firstRegistrationDate + 5 ans` (1 an après le 1er CT à 4 ans).
       - Sinon → `null`.

### 3.4 Surcharges manuelles (`nextCtDateOverride`, `nextPollutionDateOverride`)

- Modifiables et effaçables (`null`) par `canManageVehicles` via `PATCH /api/vehicles/[id]` (et depuis la carte Entretien sur `/vehicles/[id]`).
- Lorsque la date affichée provient d'une surcharge, l'UI indique discrètement qu'elle a été ajustée manuellement et propose de revenir au calcul automatique.
- **Effacement automatique :**
  - L'ajout d'un `VehicleMaintenanceRecord` de type `CT` ou `CT_REVISION` (via carte Entretien ou retour d'emprunt) remet `nextCtDateOverride = NULL` ; si le véhicule est un `VPSP`, il remet aussi `nextPollutionDateOverride = NULL`.
  - L'ajout d'un `VehicleMaintenanceRecord` de type `POLLUTION` remet `nextPollutionDateOverride = NULL`.

---

## 4. Intégration dans `VehicleMaintenanceRecord` et Suivi technique › Contrôles

Aucune contrainte SQL `CHECK` n'existe sur `VehicleMaintenanceRecord.type` ni sur `FleetControlAppointment.controlType` : aucune recréation de table n'est requise.

- **`VehicleMaintenanceRecord.type` :** `'CT' | 'REVISION' | 'CT_REVISION' | 'POLLUTION'` (étendre le schéma Zod de `POST /api/vehicles/[id]/maintenance-records` et l'affichage dans `MaintenanceCard`).
- **`FleetControlAppointment.controlType` (`src/lib/fleetTracking/controls.ts`) :**
  - `CONTROL_TYPES = ['CT', 'REVISION', 'DESINFECTION', 'POLLUTION'] as const`
  - `CONTROL_TYPE_LABELS.POLLUTION = 'Contrôle pollution'`
  - `CONTROL_TYPE_TASK_LABELS.POLLUTION = 'contrôle pollution'`
- **`ControlVehicle` (`controls.ts` & `controlsStore.ts`) :** charger `pollutionTracking`, `nextCtDateOverride`, `nextPollutionDateOverride` depuis `Vehicle` et inclure les véhicules attribués (`WHERE ulId = ? OR assignedUlId = ?`).
- **`buildControlRows` :**
  - Lit le CT via `getNextCtDate(..., nextCtDateOverride)` (ignore `Remorque`).
  - Lit la pollution via `getNextPollutionDate(..., pollutionTracking, ..., nextPollutionDateOverride)` ; si non `null`, produit une ligne `ControlRow` (`key: "${vehicle.id}:POLLUTION"`) soumise aux mêmes états (`SCHEDULED`, `OVERDUE`, `TO_SCHEDULE`), au même seuil `CONTROL_SOON_DAYS = 30`, aux mêmes compteurs (« Contrôles à dater », « Sous 30 jours », « Dépassées ») et au même workflow de rendez-vous + tâche liée.

---

## 5. Workflow emprunt / retour « Révision / Contrôle technique »

1. **Emprunt (fiche véhicule et QR) :**
   - Ajouter `'Révision / Contrôle technique'` dans `MISSION_TYPES` (`src/lib/mission-types.ts`).
   - Accessible sans distinction dans la modale de départ sur `/vehicles/[id]` et sur `/qr/[token]`.
2. **Retour (`CheckInModal` et QR `CheckInForm`) :**
   - Quand `trip.missionType === 'Révision / Contrôle technique'`, afficher une section **« Opérations effectuées »** avec des cases à cocher facultatives :
     - `Contrôle technique` (`ct`)
     - `Révision` (`revision`)
     - `Contrôle pollution` (`pollution`, affichée uniquement si `vehicle.pollutionTracking` est actif)
   - Laisser toutes les cases décochées est valide (ex. rendez-vous reporté ou simple dépôt).
3. **API (`PATCH /api/trips/[id]/checkin` et `POST /api/qr/[token]/checkin`) :**
   - Nouveau champ Zod optionnel : `completedMaintenance: z.object({ ct: z.boolean().optional(), revision: z.boolean().optional(), pollution: z.boolean().optional() }).optional()`.
   - Traité uniquement si le trajet clos porte `missionType === 'Révision / Contrôle technique'` (sinon ignoré).
   - Date du passage : jour courant en `Europe/Paris` (`YYYY-MM-DD`). Kilométrage : `finalMileageIn`. Auteur : identité du conducteur / utilisateur qui effectue le retour.
   - Création des `VehicleMaintenanceRecord` :
     - `ct && revision` → 1 ligne `type = 'CT_REVISION'`
     - `ct && !revision` → 1 ligne `type = 'CT'`
     - `!ct && revision` → 1 ligne `type = 'REVISION'`
     - `pollution` (et `vehicle.pollutionTracking` actif) → 1 ligne `type = 'POLLUTION'`
   - Remise à `NULL` de `nextCtDateOverride` si `ct`, et de `nextPollutionDateOverride` si `pollution` (ou si `ct` sur `VPSP`).
   - Écriture tracée via `withAudit`.

---

## 6. Attribution DT → UL (`assignedUlId`) et matrice d'accès

S'appuie directement sur la structure DT existante (`DirectionTerritoriale`, `UniteLocale.dtId` et UL d'appui cachée `UniteLocale.isDtStructure = 1`, `src/lib/dt/backing.ts`).

### 6.1 Modèle et route dédiée

- Colonne `Vehicle.assignedUlId TEXT NULL REFERENCES "UniteLocale"("id") ON DELETE SET NULL` + index `CREATE INDEX IF NOT EXISTS "idx_Vehicle_assignedUlId" ON "Vehicle" ("assignedUlId")`.
- Endpoint dédié `PATCH /api/vehicles/[id]/assignment` (ajouté au catalogue MCP via `npm run mcp:catalog`, tracé via `withAudit`, déjà couvert par le préfixe `/api/vehicles` dans `src/lib/dt/guard.ts`) :
  - Payload Zod : `{ assignedUlId: z.string().min(1).nullable() }`.
  - Autorisation : `hasDTRole(roles)` (`ROLES.DT` ou `SUPER_ADMIN`, bloqué si `INACTIF`) → sinon `403`.
  - Éligibilité du véhicule : le véhicule doit être un véhicule propre d'une DT (`UniteLocale` de `vehicle.ulId` porte `isDtStructure = 1` et un `dtId` non nul) → sinon `400`.
  - Périmètre DT : sauf `SUPER_ADMIN`, la session doit appartenir à la même DT (`dtId` de l'UL active ou présence de `vehicle.ulId` dans `session.user.dtUlIds`) → sinon `404` / `403`.
  - Validation cible : si `assignedUlId !== null`, vérifier que la cible existe dans `UniteLocale`, porte le même `dtId` que `vehicle.ulId` et n'est pas une UL d'appui (`isDtStructure = 0`) → sinon `400`.
- Action UI : contrôle « Attribution à une UL » sur `/vehicles/[id]`, dans `EditVehicleModal` et depuis le tableau de bord DT / Vue globale, visible uniquement sur un véhicule propre de la DT quand `hasDTRole(roles)`, listant les UL réelles (`isDtStructure = 0`) du même `dtId` + option « Aucune (géré par la DT) ».

### 6.2 Helper de cloisonnement et matrice d'accès

`isOutsideUl(roles, sessionUlId, resourceUlId, dtUlIds)` (`src/lib/apiAuth.ts`) prend déjà `dtUlIds` en 4e paramètre. Introduire un helper dédié `isOutsideVehicleAccess(roles, sessionUlId, vehicleUlId, assignedUlId, dtUlIds)` qui retourne `false` si `!isOutsideUl(roles, sessionUlId, vehicleUlId, dtUlIds)` **ou** si `sessionUlId` (valide, `≠ 'default'`) égale `assignedUlId`.

| Opération / Route | DT propriétaire (`ulId`, `isDtStructure = 1`) | UL attributaire (`assignedUlId`) | Rôle `DT` même `dtId` (session DT active via `dtUlIds`) | Autre UL / autre DT |
|---|---|---|---|---|
| Liste `/vehicles` (dashboard UL / DT) | Oui (reste visible sur le dashboard DT avec le badge « Attribué à l'UL \<UL\> » si attribué) | Oui (badge « Attribué par la DT ») | Oui (vue « Véhicules de la DT ») | Non |
| Vue globale (`?view=dt`) & calendrier DT | Oui (une seule ligne, mention attribution) | Oui (une seule ligne) | Oui (une seule ligne) | `403` / hors DT |
| Lecture fiche `/vehicles/[id]` | Oui | Oui | Oui (via `dtUlIds`) | `404` (hors lecture seule Vue globale chauffeurs) |
| Emprunt / Retour / Réservation / Calendrier UL | Oui (selon `canBorrow`) | Oui (selon `canBorrow`) | Oui (véhicule propre DT) | `404` |
| Édition métadonnées, entretien, contrôles, documents, photos, checklists, incidents | `hasDTRole` / `canManageVehicles` | `canManageVehicles` (incidents : tout utilisateur UL) | Oui (session DT active) | `404` / `403` |
| Suivi technique (dossiers, tâches, contrôles, historique) | `hasDTRole` / `canManageVehicles` | `canManageVehicles` | Oui (session DT active) | `404` / `403` |
| Attribution / Réattribution / Retrait (`PATCH .../assignment`) | Oui si `hasDTRole` | **`403`** (même `ADMIN`/`RESP_VEHICULE` UL) | Oui si `hasDTRole` et même `dtId` | `403` |
| Suppression véhicule (`DELETE /api/vehicles/[id]`) | `hasDTRole` / `canManageVehicles` sur `ulId` | **`403`** | Oui sur véhicule de sa DT (`dtUlIds`) | `404` / `403` |

### 6.3 Règles annexes sur véhicule attribué

- **Aucun doublon en Vue globale / Vue DT :** les requêtes multi-UL filtrent sur `v.ulId IN (SELECT id FROM "UniteLocale" WHERE dtId = ?)`. Comme un véhicule n'a qu'un seul `ulId` (l'UL d'appui de la DT), il n'apparaît jamais deux fois.
- **Règles d'emprunt UL :** `minFuelReturnPercent` et `checkoutPhotosRequired` résolus depuis `assignedUlId ?? ulId`.
- **Retrait d'attribution :** `assignedUlId` repasse à `NULL`. Les dossiers, tâches et rendez-vous créés par l'ancienne UL attributaire conservent leur `ulId` et restent dans l'historique de cette UL sans suppression en cascade ; le véhicule sort de son dashboard et de ses futurs contrôles.
- **Conventions projet :** toute écriture API passe par `withAudit` ; toute nouvelle route est déclarée dans `npm run mcp:catalog` ; tests unitaires et d'intégration couvrent `401`, `403`, `400` (Zod), cas nominal et refus inter-UL / UL attributaire, avec `npm run lint` à 0 erreur et 0 warning.
