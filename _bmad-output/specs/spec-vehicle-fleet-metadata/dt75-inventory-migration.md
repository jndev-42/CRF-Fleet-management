# Migration schéma & synchronisation depuis l'inventaire Excel DT75

Référence de migration associée à `SPEC.md` (`SPEC-vehicle-fleet-metadata`, CAP-7).

---

## 1. Source et périmètre d'extraction

- **Source :** classeur `Annuaire_DT_&_UL.xlsx`, **uniquement** l'onglet **`Véhicules`** (titre interne « Inventaire des véhicules », en-têtes en ligne 4, colonnes `B` à `U`).
- **Onglets exclus (confidentialité) :** les 29 autres onglets (annuaire DT/UL, bénévoles, contacts) ne sont ni ouverts ni lus par le script et ne doivent jamais être copiés dans le dépôt.
- **Volume de l'onglet `Véhicules` :** **91 lignes** véhicules :
  - **24 véhicules actifs `DT75`** → mis à jour s'ils existent, **importés automatiquement** sinon.
  - **60 véhicules actifs d'UL** (`UL 01-02` à `UL 20`) → **mis à jour uniquement s'ils existent déjà en base** par défaut ; importables à la demande via flag CLI (`--import-ul`).
  - **7 lignes exclues** (`1 NAT` + `6 Sorti du parc auto`) → jamais importées ni modifiées.

---

## 2. Contrat CLI du script de migration

Script TypeScript exécuté via `npx tsx scripts/<nom-script>.ts` (ex. `scripts/sync-vehicle-fleet-metadata.ts`), documenté dans `CLAUDE.md` (convention des scripts prod).

| Option | Comportement |
|---|---|
| *(aucun flag d'écriture)* | **Dry-run par défaut** : vérifie le schéma, parse l'Excel, calcule et affiche le diff complet (colonnes manquantes, véhicules à renommer/mettre à jour, véhicules DT75 à créer, pré-attributions, passages CT/pollution à amorcer, avertissements/anomalies) sans aucune écriture. |
| `--apply` | Applique les modifications en base de manière idempotente (une 2e exécution `--apply` produit 0 écriture). |
| `--env <chemin>` | Charge les variables d'environnement (`TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`) depuis le fichier spécifié (ex. `.env.production`). |
| `--file <chemin.xlsx>` | Chemin vers le fichier Excel source à lire (onglet `Véhicules`). |
| `--import-ul <liste\|all>` | **Opt-in** (désactivé par défaut) : importe aussi les véhicules actifs manquants des UL demandées (ex. `--import-ul "UL 16"` ou `--import-ul "UL 07,UL 15"` ou `--import-ul all`). |

### Séquence d'exécution

1. **Migration schéma idempotente** (`PRAGMA table_info("Vehicle")`) : ajoute les colonnes manquantes (`brand`, `model`, `seats`, `insurance`, `bausSerialNumber`, `pollutionTracking`, `nextCtDateOverride`, `nextPollutionDateOverride`, `assignedUlId`) et l'index `idx_Vehicle_assignedUlId`.
2. **Résolution de la DT et des `UniteLocale`** : résout `DT75` via l'UL d'appui cachée (`UniteLocale` où `isDtStructure = 1` rattachée à la `DirectionTerritoriale` Paris / DT 75 via `dtId` / `backingUlId(dtId)`, créée en amont par `scripts/add-dt-backing-ul.ts`), et associe chaque code UL Excel (`UL 01-02`, `UL 03-10`, `UL 04`..`UL 20`) à la ligne `UniteLocale` (`isDtStructure = 0`) existante en base par slug/nom normalisé. Si l'UL d'appui `DT75` est absente en base, le script s'arrête avec un message explicite invitant à exécuter `scripts/add-dt-backing-ul.ts` au préalable. Pour `--import-ul`, une UL introuvable en base bloque l'import de cette UL avec un avertissement explicite.
3. **Appariement des véhicules existants** : par plaque d'immatriculation normalisée (`plate.replace(/[\s-]/g, '').toUpperCase()`), en incluant l'alias connu **`HM-954-GS` ↔ `791-RND-75`** (`UL 15 / 75 158`, changement de plaque SIV). En cas de correspondance par ancien numéro `791-RND-75`, la plaque est actualisée vers `HM-954-GS`.
4. **Mise à jour des véhicules appariés** + **création des véhicules DT75 manquants** (et des UL demandées si `--import-ul`).
5. **Pré-attributions DT → UL** : sur `VPSP 753` (`FV-107-FA`) → `assignedUlId = UL Paris 15` ; sur `VPSP 754` (`GX-236-BL`) → `assignedUlId = UL Paris 7` (uniquement si le véhicule appartient à `DT75` et si `assignedUlId` est actuellement `NULL`, afin de ne pas écraser une réattribution ultérieure faite dans Martine).
6. **Rapport final** : compteurs de créations, mises à jour, renommages (+ `InvLocation`), amorçages CT/pollution, surcharges manuelles posées, **données Martine plus récentes conservées sans écrasement (avec détail véhicule / date base vs date Excel)**, lignes ignorées et avertissements.

---

## 3. Correspondance des 20 colonnes de l'onglet `Véhicules`

| Col. | En-tête Excel | Destination Martine | Règle de normalisation / fusion |
|---|---|---|---|
| B | `DT 75 / UL` | `Vehicle.ulId` (création) | Résolution vers `UniteLocale.id`. `NAT` exclu. |
| C | `Immat` | `Vehicle.plate` | Clé d'appariement normalisée (sans espaces/tirets, majuscules). Format conservé tel quel (`XX-123-XX`). |
| D | `Indicatif` | `Vehicle.name` | Trim. Remplace l'ancien `name` si différent (vérifier absence de collision dans `Vehicle`). Si renommé, mettre à jour `InvLocation.name` (`type = 'VEHICLE'`, même `ulId`). |
| E | `Opérationnel Mécanique` | *(ignorée)* | Sert uniquement au filtrage d'exclusion : toute ligne contenant `Sorti du parc auto` est exclue. |
| F | `Raison Indispo` | *(ignorée)* | Hors périmètre. |
| G | `Prochain Controle Technique` | Amorçage `VehicleMaintenanceRecord` (`CT`) ou `nextCtDateOverride` | Cf. § 4. |
| H | `Prochain Controle Pollution` | `pollutionTracking = 1` + vérif / `nextPollutionDateOverride` | Cf. § 4. |
| I | `Marque` | `Vehicle.brand` | Trim ; vide → `null`. |
| J | `Modèle` | `Vehicle.model` | Trim ; vide → `null`. |
| K | `Type` | `Vehicle.type` | Valeur parmi les 8 types canoniques (`VL`, `VPSP`, `Utilitaire`, `Moto`, `Minibus`, `Remorque`, `PCM`, `Quad`). |
| L | `Date de MEC` | `Vehicle.firstRegistrationDate` | Format ISO `YYYY-MM-DD` ; vide → `null`. |
| M | `Nom Syntéthique` | *(ignorée)* | Hors périmètre (redondant). |
| N | `Carte Grise` | *(ignorée)* | Hors périmètre. |
| O | `# de Place` | `Vehicle.seats` | Entier `>= 0` ; vide → `null`. |
| P | `Commentaires` | `Vehicle.notes` | **Ajouté à la suite** des notes existantes (séparateur `\n\n`) uniquement si la chaîne exacte n'est pas déjà présente dans `notes` (idempotent, n'écrase jamais). |
| Q | `Lieu de Stationnement` | `Vehicle.parkingSpot` | Renseigné **uniquement si `parkingSpot` est `NULL` ou vide (`trim() === ''`) en base**. |
| R | `Instructions pour récuperer le véhicule (lien vers google docs)` | *(ignorée)* | Hors périmètre. |
| S | `Assurance` | `Vehicle.insurance` | `Tous Risque` → `'Tous risques'`, `Tiers` → `'Tiers'`, `N/A` ou vide → `null`. |
| T | `N° Serie BAUS` | `Vehicle.bausSerialNumber` | Renseigné uniquement si `type === 'VPSP'` ; sinon `null`. Pas d'unicité forcée. |
| U | `VIN` | `Vehicle.vin` | Trim ; vide → `null`. Conservé sans checksum strict. |

### Valeurs par défaut à la création d'un véhicule non présent en base

- `status = 'AVAILABLE'`, `mileage = 0`, `fuelLevel = 100`, `hasDSA = 0`, `desinfTracking = 0`.
- `fuelType` :
  - `'Électrique'` si modèle identifié électrique (`PEUGEOT E 2008`, `RENAULT 4 E-TECH`, `GOUPIL G4`) ;
  - `'Non applicable'` si `type === 'Remorque'` ;
  - `null` sinon (à compléter en UI).
- `transmission = null`.
- `pollutionTracking` : `1` si `defaultPollutionTracking(type, fuelType)` est vrai **OU** si l'Excel contient une date `Prochain Controle Pollution` ; `0` sinon.

---

## 4. Règles d'amorçage CT et Contrôle Pollution

### Amorçage Contrôle Technique

1. Si `type === 'Remorque'` ou `Prochain Controle Technique` vide → ne rien faire.
2. **Protection des données Martine plus récentes :** évaluer l'échéance CT déjà calculée en base (`getNextCtDate` incluant un éventuel `nextCtDateOverride` existant) et les passages `CT`/`CT_REVISION` déjà enregistrés. Si la base possède un passage plus récent que la date rétrocalculée **ou** une prochaine échéance strictement postérieure à la date Excel → **ne rien insérer et ne pas écraser** (aucun `VehicleMaintenanceRecord` ni `nextCtDateOverride`), et **signaler explicitement l'écart dans le rapport** (indicatif, plaque, date Martine conservée vs date Excel ignorée). Si la date calculée en base est déjà égale à la date Excel → aucune écriture (idempotent).
3. Calcul du cycle courant : `1 an` (`VPSP`), `3 ans` (`Moto`/`Quad`), `2 ans` (`VL`, `Utilitaire`, `Minibus`, `PCM`) ; premier cycle depuis MEC : `1 an` (`VPSP`), `5 ans` (`Moto`/`Quad`), `4 ans` (autres).
4. **Véhicule neuf avant son 1er CT :** si `firstRegistrationDate` est renseignée et que `dateExcel - cycle <= firstRegistrationDate` (le véhicule n'a pas encore passé de CT) → ne créer aucun `VehicleMaintenanceRecord` fictif ; si `dateExcel` diffère de la date calculée depuis `MEC`, stocker `nextCtDateOverride = dateExcel`.
5. **Véhicule ayant déjà passé au moins un CT :** calculer `lastCtDate = dateExcel - cycle` :
   - Si `lastCtDate <= today` (date valide dans le passé ou aujourd'hui) → insérer 1 `VehicleMaintenanceRecord` (`type = 'CT'`, `date = lastCtDate`, `mileage = null`, `notes = 'Amorçage depuis inventaire DT75'`, `recordedBy = 'migration:dt75-inventory'`) si aucun passage identique n'existe déjà.
   - Si `lastCtDate > today` (date aberrante dans l'Excel) → journaliser un `WARN` et stocker `nextCtDateOverride = dateExcel` sans insérer de passage futur.

### Amorçage Contrôle Pollution

1. Si `Prochain Controle Pollution` est renseigné → forcer `pollutionTracking = 1`.
2. **Protection des données Martine plus récentes :** si la base possède déjà un `VehicleMaintenanceRecord` de type `POLLUTION` (ou `CT`/`CT_REVISION` sur `VPSP`) plus récent, **ou** une prochaine échéance pollution (calculée ou en surcharge existante) strictement postérieure à la date Excel → **ne rien insérer et ne pas écraser**, et **signaler explicitement l'écart dans le rapport** (indicatif, plaque, date Martine conservée vs date Excel ignorée).
3. Après application de l'amorçage CT ci-dessus, évaluer `getNextPollutionDate(...)` :
   - Si la date calculée égale déjà la date Excel (cas des 4 lignes présentes dans le classeur : `LOG 751`, `PCM 75`, `EQUESTRE`, `75 16 VTA`, où `pollution = lastCt + 1 an`) → aucune écriture supplémentaire nécessaire.
   - Si elle est antérieure à la date Excel (ou absente) → stocker `nextPollutionDateOverride = dateExcel` et journaliser une notice.

---

## 5. Anomalies connues dans le classeur source

| Ligne | Entité / Véhicule | Anomalie constatée | Traitement par le script |
|---|---|---|---|
| R72 | `UL 15` / `75 158` (`HM-954-GS`) | Commentaire `anciennement 791-RND-75` (changement de plaque) | Appariement sur `HM954GS` **ou** `791RND75` ; mise à jour de la plaque vers `HM-954-GS`. |
| R51 | `UL 08` / `75 088` (`EG-488-GF`) | VL MEC `2016-10-25` avec CT `2030-01-16` (`lastCtDate = 2028-01-16 > today`) | `WARN` + pose `nextCtDateOverride = '2030-01-16'`, aucun `VehicleMaintenanceRecord` futur inséré. |
| R33, R36, R79, R82, R90 | `75 102`, `75 044`, `75 168`, `75 166`, `75 186` | Véhicules neufs (MEC 2026) avant leur 1er CT (2027 ou 2030) | Aucun `VehicleMaintenanceRecord` fictif ; `nextCtDateOverride` uniquement si date Excel ≠ date calculée depuis MEC (ex. `75 168` : MEC `2026-05-28`, CT `2030-07-26`). |
| R73 | `UL 16` / `75 16 VTA` (`FS-871-LG`) | Boxer `LOG 12m3` classé `VL` mais avec date pollution `2027-09-06` | `pollutionTracking = 1` forcé grâce à la présence de la date pollution. |
| R33 & R36 | `UL 03-10 / 75 102` & `UL 04 / 75 044` | Même N° Série BAUS `P04371-06` sur deux VPSP différents | Toléré (pas de contrainte `UNIQUE`), `WARN` journalisé pour vérification humaine. |
| R8 | `DT75` / `VL 753` (`GP-413-FC`) | VIN `VR3UKZKXZPJ6S9944` contient un `S` (probable faute de frappe pour `5`, voisin de `VL 754` `...659943`) | Conservé tel quel sans erreur, `WARN` informatif. |
| R95 | `UL 20` / `75 206` (`CQ-779-KV`) | Adresse `60 rue des Couronnes 75020 Paris` saisie dans `Commentaires` au lieu de `Lieu de Stationnement` | Suit la règle générique (`Commentaires` → `notes`) ; mentionné dans le rapport de migration. |

---

## 6. Données de référence de l'onglet `Véhicules`

### 6.1 Lignes exclues (7)

| Ligne | Entité | Immat | Indicatif | Motif d'exclusion |
|---|---|---|---|---|
| R5 | `NAT` | `GR-319-XF` | *(vide)* | Entité `NAT` (hors périmètre DT75/UL) |
| R19 | `DT75` | `DC-466-QV` | `Ancien VPSP 3/10` | `Sorti du parc auto` |
| R38 | `UL 04` | `BG-713-YW` | `75 046` | `Sorti du parc auto` |
| R43 | `UL 06` | `BR-303-WD` | `75 068` | `Sorti du parc auto` |
| R49 | `UL 07` | `BZ-610-YD` | `75 476` | `Sorti du parc auto` |
| R62 | `UL 12` | `503-REY-75` | `75 128` | `Sorti du parc auto` |
| R91 | `UL 18` | `BZ-020-HZ` | `75 186` | `Sorti du parc auto` |

### 6.2 Véhicules actifs `DT75` — 24 véhicules (importés par défaut)

| # | Immat | Indicatif | Type | Marque / Modèle | MEC | Places | Prochain CT | Prochain Poll. | Assurance | BAUS | VIN | Pré-attribution / Notes clés |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `FH-660-FA` | `VL 751` | `VL` | DACIA Duster | 2019-06-24 | 5 | 2027-10-06 | — | Tous risques | — | `VF1HJD40X63351943` | — |
| 2 | `FK-416-HN` | `VL 752` | `VL` | DACIA Duster | 2019-09-24 | 5 | 2027-08-25 | — | Tous risques | — | `VF1HJD40463817656` | — |
| 3 | `GP-413-FC` | `VL 753` | `VL` | PEUGEOT E 2008 | 2023-05-31 | 5 | 2027-05-31 | — | Tous risques | — | `VR3UKZKXZPJ6S9944` | Électrique ; VIN avec `S` |
| 4 | `GP-838-WV` | `VL 754` | `VL` | PEUGEOT E 2008 | 2023-06-28 | 5 | 2027-06-28 | — | Tous risques | — | `VR3UKZKXZPJ659943` | Électrique |
| 5 | `GE-476-VD` | `VL 755` | `VL` | PEUGEOT Rifter | 2022-02-22 | 5 | 2028-03-09 | — | Tous risques | — | `VR3ERHNP2MJ964494` | `Extincteur manquant` |
| 6 | `CV-826-DM` | `VL 756` | `VL` | KIA Picanto | 2013-05-28 | 4 | 2027-08-25 | — | Tous risques | — | `KNABX312ADT387340` | `Extincteur manquant` |
| 7 | `EV-356-CN` | `VL 757` | `VL` | DACIA Duster | 2017-12-28 | 5 | 2028-08-31 | — | Tous risques | — | `UU1HSDCUN59146374` | — |
| 8 | `EV-075-XK` | `VL PC` | `VL` | PEUGEOT Partner | 2018-03-20 | 4 | 2027-03-10 | — | Tous risques | — | `VF37JHNZ6JJ601950` | — |
| 9 | `FD-757-CD` | `Minibus 750` | `Minibus` | PEUGEOT Expert | 2019-01-14 | 8 | 2028-03-05 | — | Tous risques | — | `VF3VAYHVKJZ135137` | — |
| 10 | `GP-672-CM` | `VPSP 751` | `VPSP` | PEUGEOT Boxer | 2023-05-25 | 5 | 2027-09-29 | *(auto)* | Tous risques | `P03667-21` | `VF3YCCPFB12W03581` | `pollutionTracking = 1` |
| 11 | `DL-107-XP` | `VPSP 752` | `VPSP` | RENAULT Master | 2014-11-20 | 5 | 2027-03-19 | *(auto)* | Tous risques | — | `VF1MAF4VR50942249` | Parking `12, rue Chardin - Paris 16` ; `pollutionTracking = 1` ; note VPSP Salam |
| 12 | `FV-107-FA` | `VPSP 753` | `VPSP` | PEUGEOT Boxer | 2020-11-19 | 5 | 2027-10-21 | *(auto)* | Tous risques | `P03124-13` | `VF3YCCNFB12N79181` | **Pré-attribué → UL Paris 15** (`Affecté au 15eme`) |
| 13 | `GX-236-BL` | `VPSP 754` | `VPSP` | PEUGEOT Boxer | 2024-05-23 | 5 | 2027-05-28 | *(auto)* | Tous risques | `P03884-01` | `VF3YCCPFB12Y53881` | **Pré-attribué → UL Paris 7** (`Affecté au 7eme`) ; parking Citadines Grenelle |
| 14 | `CP-434-XA` | `Remorque-1` | `Remorque` | SUN WAY | 2013-01-16 | 0 | — | — | Tous risques | — | `VP7G1340M00120013` | `de Oceanos 752` |
| 15 | `DW-362-AT` | `Remorque-2` | `Remorque` | SUN WAY | 2015-09-25 | 0 | — | — | Tiers | — | `VN51P105M20150078` | `remorque Oceanos 753` |
| 16 | `EX-851-QM` | `Remorque-3` | `Remorque` | SUN WAY | — | 0 | — | — | `null` (`N/A`) | — | `VJSA1DC1LJBCK0508` | `remorque fun yak` |
| 17 | `FK-026-PC` | `Remorque-4` | `Remorque` | SUN WAY | — | 0 | — | — | `null` (`N/A`) | — | — | `remorque OCEANOS 754 OCEANOS 755 (3D Tender)` |
| 18 | `FC-833-ZN` | `LOG 750` | `VL` | PEUGEOT Expert | 2019-01-07 | 3 | 2026-12-11 | — | Tous risques | — | `VF3VFAHKHJZ130777` | Parking `Astreinte logistique` |
| 19 | `CX-313-AR` | `LOG 751` | `Utilitaire` | RENAULT Master | 2013-07-18 | 3 | 2027-11-24 | 2026-11-24 | Tous risques | — | `VF1MB14F249107416` | `LOG 20m3` ; parking `20, rue Escoffier - Paris 12` |
| 20 | `GM-378-YC` | `LOG 752` | `Utilitaire` | RENAULT Master | 2023-03-24 | 3 | 2027-03-24 | *(auto)* | Tous risques | — | `VF1VB000369893056` | `LOG 20m3` ; parking `20, rue Escoffier - Paris 12` |
| 21 | `DH-910-LJ` | `PCM 75` | `PCM` | RENAULT Master | 2014-07-08 | 2 | 2026-11-19 | 2025-11-19 | Tous risques | — | `VF1VAE4VR50484051` | Parking Citadines Grenelle |
| 22 | `BM-566-QP` | `NAUTIC 750` | `Utilitaire` | PEUGEOT Boxer | 2011-04-28 | 3 | — | *(auto)* | Tiers | — | `VF3YBBMFB11883025` | `LOG 12m3` ; parking `14, rue de l'Est - Boulogne Billancourt` |
| 23 | `AZ-549-WY` | `EQUESTRE` | `Utilitaire` | RENAULT Master | 2010-09-13 | 3 | 2027-05-26 | 2026-05-26 | Tiers | — | `VF1MAF4CC43988373` | `pollutionTracking = 1` |
| 24 | `FP-742-QY` | `FRIGO 751` | `Utilitaire` | PEUGEOT Expert | 2020-04-30 | 3 | 2028-03-04 | *(auto)* | Tous risques | — | `VF3VBYHVKKZ092900` | `pollutionTracking = 1` |

### 6.3 Véhicules actifs des 18 UL de Paris — 60 véhicules (mise à jour si existants ; import opt-in via `--import-ul`)

| UL | Immat | Indicatif | Type | Marque / Modèle | MEC | Pl. | CT | Poll. | Assur. | BAUS | VIN |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `UL 01-02` | `GV-144-TZ` | `75 016` | `VL` | DACIA Jogger | 2024-03-19 | 7 | 2028-03-19 | — | Tous risques | — | `UU1DJF00272448013` |
| `UL 01-02` | `FA-472-NS` | `75 012` | `VPSP` | RENAULT Master | 2018-09-24 | 5 | 2027-01-01 | — | Tous risques | — | `VF1MA000061132482` |
| `UL 03-10` | `HM-794-HF` | `75 102` | `VPSP` | PEUGEOT Boxer | 2026-08-10 | 5 | 2027-08-09 | — | Tous risques | `P04371-06` | `VF3YCG6F0SMB93382` |
| `UL 03-10` | `CD-055-CJ` | `75 106` | `VL` | PEUGEOT Expert | 2012-03-23 | 5 | 2026-12-02 | — | Tous risques | — | `VF3XCAHZ8CZ006514` |
| `UL 04` | `HB-451-PE` | `75 042` | `VPSP` | PEUGEOT Boxer | 2023-01-05 | 5 | 2027-01-25 | — | Tous risques | `P03667-12` | `VF3YCCPFB12V87229` |
| `UL 04` | `HM-780-HF` | `75 044` | `VPSP` | PEUGEOT Boxer | 2026-08-10 | 5 | 2027-08-09 | — | Tous risques | `P04371-06` | `VF3YCG6F6SMB93211` |
| `UL 04` | `HG-532-JW` | `75 046` | `VL` | PEUGEOT Expert | 2025-10-30 | 9 | 2029-10-30 | — | Tous risques | — | `VF3VSZKU0SZ090419` |
| `UL 05` | `GE-282-QY` | `75 052` | `VPSP` | PEUGEOT Boxer | 2022-02-14 | 5 | 2026-12-02 | — | Tous risques | `P03414-03` | `VF3YCCNFB12T54930` |
| `UL 05` | `CY-439-KH` | `75 056` | `VL` | PEUGEOT Expert | 2013-09-09 | 9 | 2028-03-26 | — | Tous risques | — | `VF3XDAHZ4DZ037308` |
| `UL 06` | `HB-451-RP` | `75 066` | `VL` | DACIA Jogger | 2025-01-31 | 5 | — | — | Tous risques | — | `UU1DJF00773955290` |
| `UL 06` | `GH-497-XM` | `75 062` | `VPSP` | PEUGEOT Boxer | 2022-08-05 | 5 | 2026-12-29 | — | Tous risques | `P03529-16` | `VF3YCCNFB12U57245` |
| `UL 07` | `HB-455-HM` | `75 076` | `VL` | CITROEN Berlingo M | 2025-01-10 | 5 | 2029-01-10 | — | Tous risques | — | `VR7EBYHZ2RJ983334` |
| `UL 07` | `GZ-437-TA` | `75 378` | `Utilitaire` | CITROEN Berlingo Approfondie | 2024-10-17 | 5 | 2028-10-17 | — | Tous risques | — | `VR7EDYHT0RJ888339` |
| `UL 07` | `GR-311-YX` | `75 376` | `Utilitaire` | CITROEN JUMPY | 2023-10-23 | 6 | 2027-10-23 | — | Tous risques | — | `VF7VBYHVMPZ075217` |
| `UL 07` | `GQ-168-RC` | `75 072` | `VPSP` | PEUGEOT Boxer | 2023-08-09 | 5 | 2027-07-15 | — | Tous risques | `P03667-20` | `VF3YCCNFB12X18406` |
| `UL 07` | `CA-622-AT` | `75 078` | `VL` | PEUGEOT Bipper | 2012-01-09 | 5 | 2028-04-09 | — | Tous risques | — | `VF3AJFHZ0B8191980` |
| `UL 08` | `ET-585-PB` | `75 082` | `VPSP` | RENAULT Master | 2018-01-25 | 5 | 2026-11-29 | — | Tous risques | — | `VF1VA000958224538` |
| `UL 08` | `EG-488-GF` | `75 088` | `VL` | RENAULT Mégane | 2016-10-25 | 5 | 2030-01-16* | — | Tous risques | — | — |
| `UL 09` | `GB-020-EP` | `75 092` | `VPSP` | PEUGEOT Boxer | 2021-08-10 | 5 | — | — | Tous risques | `P03259-04` | `VF3YCCNFB12S45351` |
| `UL 09` | `DH-923-AK` | `75 096` | `VL` | RENAULT Kangoo | 2014-06-25 | 5 | 2027-06-30 | — | Tiers | — | `VF1KWX7B551086594` |
| `UL 09` | `AK-146-LC` | `75 098` | `VL` | PEUGEOT Expert Tepee | 2010-01-25 | 9 | 2027-07-01 | — | Tiers | — | `VF3XC9HUC9Z044366` |
| `UL 11` | `GF-311-MT` | `75 118` | `VL` | PEUGEOT Expert | 2022-03-30 | 5 | — | — | Tous risques | — | — |
| `UL 11` | `HA-522-KK` | `75 114` | `VPSP` | PEUGEOT Boxer | 2024-11-26 | 5 | 2026-11-26 | — | Tous risques | `P04001-03` | `VF3YCCNFBR2Z13429` |
| `UL 11` | `EE-286-AM` | `75 112` | `VPSP` | RENAULT Master | 2016-07-19 | 5 | 2026-11-27 | — | Tous risques | — | `VF1MAF4ZC55315097` |
| `UL 11` | `CM-586-QC` | `75 116` | `VL` | RENAULT Kangoo | 2012-11-07 | 7 | 2028-04-13 | — | Tiers | — | `VF1KW05H547889500` |
| `UL 12` | `GT-775-FR` | `75 122` | `VPSP` | PEUGEOT Boxer | 2023-12-22 | 5 | 2026-05-30 | — | Tous risques | `P03667-32` | `VF3YCCNFB12X18719` |
| `UL 12` | `CT-538-WF` | `75 127` | `VL` | PEUGEOT Partner | 2013-05-17 | 5 | 2027-03-20 | — | Tous risques | — | `VF37J5FS0DJ645818` |
| `UL 12` | `CT-926-WE` | `75 126` | `VL` | PEUGEOT Expert | 2013-05-17 | 9 | — | — | Tous risques | — | — |
| `UL 12` | `54-QHQ-75` | `75 129` | `Utilitaire` | PEUGEOT Boxer | 2005-09-01 | 5 | 2026-04-25 | — | Tous risques | — | `VF3ZATMRA17627625` |
| `UL 13` | `FT-453-KP` | `75 138` | `VL` | CITROEN Spacetourer | 2020-10-15 | 5 | 2027-07-07 | — | Tous risques | — | `VF7VEAHXKCZ072264` |
| `UL 13` | `GT-048-CR` | `75 132` | `VPSP` | PEUGEOT Boxer | 2023-12-19 | 5 | 2026-09-20 | — | Tous risques | `P03667-31` | `VF3YCCPFB12X29653` |
| `UL 13` | `186-RBJ-75` | `75 136` | `VL` | RENAULT Modus | 2007-10-15 | 5 | 2027-08-27 | — | Tiers | — | `VF1JP0F0538377143` |
| `UL 14` | `EQ-611-EC` | `75 146` | `VL` | RENAULT Kangoo | 2017-08-31 | 7 | 2027-04-27 | — | Tous risques | — | `VF1KW32H258690512` |
| `UL 14` | `HG-416-NW` | `75 142` | `VPSP` | PEUGEOT Boxer | 2025-11-10 | 5 | 2026-11-10 | — | Tous risques | `P04249-02` | `VF3YCG6F6SMB31856` |
| `UL 15` | `GH-513-XM` | `75 152` | `VPSP` | PEUGEOT Boxer | 2022-08-05 | 5 | 2027-07-26 | — | Tous risques | `P03529-17` | `VF3YCCNFB12U51393` |
| `UL 15` | `EL-505-EZ` | `VLA 7515` | `VL` | GOUPIL G4 *(électrique)* | 2017-03-29 | 3 | 2028-02-09 | — | Tous risques | — | `VRWGWMZZZG0K00093` |
| `UL 15` | `EH-864-TK` | `75 156` | `VL` | RENAULT Kangoo | 2016-12-22 | 5 | 2027-12-29 | — | Tiers | — | `VF1FW51M156371223` |
| `UL 15` | `HM-954-GS` | `75 158` | `VL` | PEUGEOT Partner | 2009-04-03 | 5 | 2027-12-22 | — | Tiers | — | `VF37J9HXC9J044035` |
| `UL 16` | `FS-871-LG` | `75 16 VTA` | `VL` | PEUGEOT Boxer | 2020-09-03 | 7 | 2028-09-06 | 2027-09-06 | Tous risques | — | `VF3YCANFB12M79336` |
| `UL 16` | `EK-988-BB` | `75 162` | `VPSP` | CITROEN Jumper | 2017-02-15 | 5 | 2027-07-08 | — | Tous risques | — | `VF7YDUMFC12B76128` |
| `UL 16` | `CH-054-PF` | `75 164` | `VPSP` | CITROEN Jumper | 2012-07-11 | 5 | 2027-03-23 | — | Tous risques | — | `VF7YDPMFC12181842` |
| `UL 16` | `DB-660-CL` | `75 566` | `VL` | PEUGEOT 308 | 2013-12-05 | 5 | 2027-01-10 | — | Tiers | — | `VF3LB9HCGDS222621` |
| `UL 16` | `CR-648-YQ` | `75 468` | `VL` | PEUGEOT 308 | 2013-03-20 | 5 | 2027-05-11 | — | Tiers | — | `VF34C9HR8DS038079` |
| `UL 16` | `CR-743-YQ` | `75 168 OLD` | `VL` | PEUGEOT Expert Tepee | 2013-03-20 | 5 | 2027-04-02 | — | Tiers | — | `VF37J9HL0DJ574520` |
| `UL 16` | `HK-151-YX` | `75 168` | `VL` | PEUGEOT Rifter | 2026-05-28 | 5 | 2030-07-26 | — | Tous risques | — | `VR3EBYHP5TJ707723` |
| `UL 16` | `BT-462-YJ` | `75 466` | `VL` | PEUGEOT 4007 | 2011-09-13 | 5 | 2027-10-23 | — | Tiers | — | `VF3VU4HK8BU803864` |
| `UL 16` | `AL-512-QN` | `75 166 OLD` | `VL` | PEUGEOT Expert Tepee | 2010-02-12 | 9 | 2026-07-12 | — | Tiers | — | `VF3XDRHKHAZ007520` |
| `UL 16` | `HN-970-CP` | `75 166` | `VL` | PEUGEOT Expert | 2026-09-30 | 9 | 2030-09-30 | — | Tous risques | — | `VF3VNFC13TU471996` |
| `UL 16` | `DF-346-NP` | `QUAD` | `Quad` | BRP CAN-AM | 2014-05-06 | 2 | 2029-04-23 | — | Tiers | — | `3JBEPHM1XEJ000020` |
| `UL 17` | `GR-021-JZ` | `75 178` | `VL` | DACIA Jogger | 2023-09-25 | 7 | 2027-09-25 | — | Tous risques | — | `UU1DJF00871503315` |
| `UL 17` | `GP-242-LM` | `75 172` | `VPSP` | PEUGEOT Boxer | 2023-06-12 | 5 | 2027-06-24 | — | Tous risques | `P03667-29` | `VF3YCCPFB12W02038` |
| `UL 17` | `EY-435-KQ` | `75 176` | `VL` | RENAULT Kangoo | 2018-06-22 | 5 | 2027-06-24 | — | Tous risques | — | `VF1KW32H260837210` |
| `UL 18` | `GV-114-QM` | `75 188` | `VL` | RENAULT Espace | 2024-03-11 | 7 | 2028-03-11 | — | Tous risques | — | `VF1RHN00472485396` |
| `UL 18` | `EF-619-AB` | `75 182` | `VPSP` | RENAULT Master | 2016-09-05 | 5 | 2027-05-03 | — | Tous risques | — | `VF1VAE4YC55850264` |
| `UL 18` | `ES-267-ND` | `75 486` | `VL` | RENAULT Kangoo | 2017-12-06 | 5 | 2027-05-02 | — | Tous risques | — | `VF1KW34B259517108` |
| `UL 18` | `HJ-269-FE` | `75 186` | `VL` | RENAULT 4 E-TECH *(électrique)* | 2026-02-18 | 5 | 2030-02-18 | — | Tous risques | — | `VYSP01H0876365199` |
| `UL 19` | `FC-728-GA` | `75 192` | `VPSP` | RENAULT Master | 2018-12-04 | 5 | — | — | Tous risques | — | `VF1VA000961203408` |
| `UL 19` | `ER-077-BX` | `75 196` | `VL` | PEUGEOT 5008 | 2017-10-06 | 7 | 2027-10-13 | — | Tous risques | — | `VF3MJAHXHHL048534` |
| `UL 20` | `GP-190-BR` | `75 202` | `VPSP` | PEUGEOT Boxer | 2023-05-24 | 5 | 2027-04-25 | — | Tous risques | `P03667-19` | `VF3YCCPFB12V99641` |
| `UL 20` | `CQ-779-KV` | `75 206` | `VL` | RENAULT Trafic | 2013-02-04 | 6 | 2027-03-20 | — | Tous risques | — | `VF1JLA4AADY473247` |

*(Les colonnes `Commentaires` et `Lieu de Stationnement` de chaque ligne sont lues directement depuis le fichier Excel passé via `--file` lors de l'exécution du script. `*` `UL 08 / 75 088` : date CT aberrante traitée en surcharge manuelle `nextCtDateOverride`, cf. § 5.)*
