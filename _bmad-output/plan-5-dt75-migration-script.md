---
title: 'Story 5 — Script de migration production et synchronisation Excel DT75'
type: feature
ticket: '5'
created: '2026-12-01'
status: built
baseline_revision: '153ccfd05cd8a8ba4582501eb8c0ee63bdd037f3'
route: full
route_source: auto
risk: high
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/specs/spec-vehicle-fleet-metadata/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-vehicle-fleet-metadata/domain-model.md'
  - '{project-root}/_bmad-output/specs/spec-vehicle-fleet-metadata/dt75-inventory-migration.md'
  - '{project-root}/scripts/CLAUDE.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** La prod n'a ni les nouvelles colonnes `Vehicle` des stories 1–4, ni les métadonnées et échéances tenues dans le classeur Excel DT75, ni les 24 véhicules actifs de la DT75. Couvre CAP-7 de SPEC.md et l'intégralité de dt75-inventory-migration.md.

**Approach:** Un script prod idempotent `scripts/sync-vehicle-fleet-metadata.ts` (dry-run par défaut, `--apply`, `--env`, `--file`, `--import-ul`) qui applique le schéma, lit uniquement l'onglet `Véhicules`, apparie par plaque normalisée, met à jour sans détruire, crée les véhicules DT75 manquants, pose les pré-attributions et amorce CT/pollution en protégeant les données Martine plus récentes, avec un rapport détaillé. La logique de décision vit dans un module pur testable ; le script ne fait que lire, planifier, afficher et écrire.

**Success signal:** Sur une base avec des véhicules existants, `--apply` met à jour les véhicules appariés et crée les 24 véhicules actifs DT75 avec `VPSP 753` → Paris 15 et `VPSP 754` → Paris 7 ; une seconde exécution `--apply` n'écrit rien ; `NAT` et `Sorti du parc auto` sont ignorés ; toute échéance Martine plus récente est conservée et listée dans le rapport.

## Boundaries & Constraints

**Always:**
- Tout ce que dt75-inventory-migration.md §§ 1–5 et SPEC.md (Constraints, Assumptions) exigent : séquence § 2, correspondance des colonnes § 3, valeurs par défaut de création, règles d'amorçage § 4, anomalies § 5 (alias `791-RND-75` → `HM-954-GS`, `75 088` en surcharge, BAUS en double et VIN atypique en `WARN`).
- N'ouvrir que l'onglet `Véhicules` (repérage par nom) ; aucune donnée des autres onglets lue, journalisée ni écrite dans le dépôt ; aucun fichier Excel réel commité. Les tests construisent un classeur fictif minimal.
- Schéma : mêmes colonnes/index que la story 1, `ALTER TABLE ... ADD COLUMN` après `PRAGMA table_info`, `CREATE INDEX IF NOT EXISTS`.
- Calculs CT/pollution : réutiliser `getCtSchedule`/`getPollutionSchedule`/`defaultPollutionTracking` de `src/lib/maintenanceUtils.ts` (story 2), jamais une copie.
- Renommage `name` : collision insensible à la casse → `WARN` et pas de renommage ; sinon mise à jour de `InvLocation.name` (si la table existe) dans la même transaction.
- Écriture en une transaction par exécution (tout ou rien), puis relecture de vérification ; seconde exécution = 0 écriture (le dry-run l'affiche).
- UL d'appui DT75 absente → arrêt explicite qui renvoie vers `scripts/add-dt-backing-ul.ts` ; UL Excel introuvable pour `--import-ul` → avertissement, UL sautée.
- SQL paramétré uniquement. Documenter la commande dans la section Commands du `CLAUDE.md` racine (« À EXÉCUTER AVANT LE DÉPLOIEMENT de la v5.68.0 » : sans les colonnes, la liste et les fiches véhicule répondent 500), et une ligne dans `## [5.68.0]` de `CHANGELOG.md` côté utilisateur.

**Never:**
- Pas d'import des colonnes ignorées (`Opérationnel Mécanique` hors filtrage, `Raison Indispo`, `Carte Grise`, `Nom Syntéthique`, `Instructions…`), ni de `NAT` / `Sorti du parc auto`.
- Pas d'import par défaut des véhicules manquants hors DT75.
- Ne jamais écraser `notes` ni un `parkingSpot` non vide ; ne jamais insérer de passage futur ; ne jamais écraser une échéance Martine plus récente ; ne jamais écraser une attribution déjà posée.
- Pas de déplacement d'objets R2.
- Pas de contrainte `UNIQUE` sur BAUS ni de checksum VIN.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Dry-run | aucun flag | diff complet affiché, 0 écriture | — |
| Véhicule apparié | base `name='VPSP3'`, plaque `fv107fa` ; Excel `FV-107-FA` / `VPSP 753` | renommé `VPSP 753`, `InvLocation` suivie, métadonnées écrites | collision de nom → WARN, pas de renommage |
| Alias SIV | base `791-RND-75` | plaque → `HM-954-GS` | — |
| Notes | base `notes='A'`, Excel `B` | `'A\n\nB'` ; 2ᵉ passage inchangé | — |
| Parking | base non vide / vide | inchangé / rempli | — |
| Création DT75 | 24 actifs absents | 24 créés, défauts § 3 (électriques, Remorque `Non applicable`, `pollutionTracking`) | — |
| Pré-attributions | `VPSP 753`, `VPSP 754`, `assignedUlId` NULL | Paris 15, Paris 7 ; déjà attribué ailleurs → conservé | UL cible introuvable → WARN |
| Exclusions | `NAT`, `Sorti du parc auto` | ignorées, comptées | — |
| UL non DT75 manquant | sans `--import-ul` / avec `--import-ul "UL 16"` | ignoré / créé | UL inconnue → WARN |
| CT véhicule ayant un CT | VL, CT Excel 2027-10-06 | passage `CT` 2025-10-06 inséré une seule fois | — |
| CT neuf | MEC 2026-05-28, CT 2030-07-26 | aucun passage ; `nextCtDateOverride` 2030-07-26 | — |
| CT aberrant | VL MEC 2016, CT 2030-01-16 | WARN + `nextCtDateOverride` ; aucun passage futur | — |
| CT Martine plus récent | base : CT 2026-06-01, Excel → passage 2025-10-06 | rien écrit, écart listé dans le rapport | — |
| Pollution égale | Utilitaire, poll Excel = lastCt + 1 an | `pollutionTracking=1`, aucune surcharge | — |
| Pollution postérieure au calcul | date Excel > calcul | `nextPollutionDateOverride` = Excel + notice | — |
| UL d'appui absente | pas de DT75 | arrêt avec message `add-dt-backing-ul.ts` | code de sortie ≠ 0 |
| Idempotence | 2ᵉ `--apply` | 0 écriture | — |

</frozen-after-approval>

## Code Map

- `scripts/add-dt-backing-ul.ts` -- modèle de script prod à suivre (en-tête JSDoc, `--env` via `dotenv`, `createClient` direct, `tableExists`/`hasColumn`, plan → affichage → écriture en lot → vérification).
- `src/lib/dt/backing.ts` -- `backingUlId(dtId)` ; DT75 = `DirectionTerritoriale` dont le nom/slug désigne Paris / DT 75 ; UL d'appui `isDtStructure = 1`.
- `src/lib/maintenanceUtils.ts` -- calculs de la story 2 (importables depuis un script via chemin relatif `../src/lib/...`, comme `add-dt-backing-ul.ts`).
- `src/lib/vehicleTypes.ts` -- `VEHICLE_TYPES` et `canonicalVehicleType` (story 1) pour valider la colonne `Type`. Depuis la story 1, l'API refuse un type hors liste : un véhicule apparié reçoit le type canonique de l'Excel ; pour TOUS les véhicules en base (appariés ou non), le script normalise un type reconnu à la casse près (`canonicalVehicleType`) et liste en `WARN` dans le rapport ceux dont le type reste hors liste (ex. `VPSP (Ambulance)`), sans le deviner.
- `canBorrow` n'existe pas : la règle de conduite est `getBorrowEligibility` (`src/lib/vehicleBorrowEligibility.ts`), inchangée.
- `VehicleMaintenanceRecord` n'a que `id, vehicleId, date, type, mileage, createdAt` : les `notes`/`recordedBy` d'amorçage cités par dt75-inventory-migration.md § 4 n'ont pas de colonne — ne pas en créer ; l'origine « migration:dt75-inventory » figure dans le rapport et le journal JSONL.
- Lecture `.xlsx` : aucune dépendance aujourd'hui. Ajouter `exceljs` en `devDependencies` (script uniquement, jamais importé par `src/`).
- Nouveau module pur `scripts/lib/dt75Sync.ts` (ou `src/lib/fleetSync/dt75.ts` s'il doit être testé sous `src/__tests__/unit`) : parsing de ligne → `ExcelVehicle`, normalisation (plaque, assurance, électrique, types), décisions par véhicule (`planVehicleUpdate`, `planVehicleCreate`, `planCtSeed`, `planPollutionSeed`) en fonction de l'état base, sans I/O.
- `scripts/setup-dev.ts` -- inchangé (colonnes déjà ajoutées par la story 1).
- `CLAUDE.md` racine, section Commands -- ajouter la ligne du script.

## Tasks & Acceptance

**Execution:**
- [x] `package.json` / `package-lock.json` -- `exceljs` en devDependency.
- [x] Module pur de décision + tests unitaires couvrant chaque ligne de la matrice (CT, pollution, notes, parking, alias, exclusions, assurance, BAUS, défauts de création, idempotence par comparaison d'état).
- [x] `scripts/sync-vehicle-fleet-metadata.ts` -- CLI, schéma, lecture onglet `Véhicules`, résolution DT/UL, plan, rapport, écriture transactionnelle, vérification, journal JSONL `scripts/out/`.
- [x] Test d'intégration du script contre la base SQLite de test : classeur fictif généré en mémoire (exceljs), `--apply` puis second `--apply` = 0 écriture, UL d'appui absente → erreur.
- [x] `CLAUDE.md` (Commands), `CHANGELOG.md`.

**Acceptance Criteria:**
- Given une copie de base avec véhicules, when on lance le script sans flag, then aucun octet de la base ne change et le rapport liste créations, mises à jour, renommages, amorçages, surcharges, données Martine conservées, lignes ignorées et avertissements.
- Given le classeur réel, when le script s'exécute, then aucune donnée des 29 autres onglets n'apparaît dans la sortie ni dans `scripts/out/`.

## Implementation Notes

- Module pur : `src/lib/fleetSync/dt75.ts` (testé sous `src/__tests__/unit/fleetSyncDt75.test.ts`) ; `buildSyncPlan(sheet, state, options)` avec `today` dans `options`, `applyPlanToState` pour l'idempotence sans base.
- Lecture Excel : `jszip` (déjà transitif d'exceljs, déclaré en devDependency) repère l'onglet `Véhicules` dans `xl/workbook.xml` et reconstruit en mémoire un classeur réduit à cet onglet avant exceljs ; seule la table des chaînes partagées (commune) reste chargée. Le lecteur en flux d'exceljs s'est révélé instable (nom d'onglet inconnu selon l'ordre de l'archive).
- Préservation Martine : seules les données Martine réelles (passages, surcharges) protègent ; un calcul pur depuis la MEC ne bloque pas la surcharge d'un véhicule neuf.
- Véhicule « neuf » : passage rétrocalculé antérieur au premier CT dû depuis la MEC (inclut la règle littérale `dateExcel - cycle <= MEC`, couvre `75 168`).
- Un passage CT amorcé efface `nextCtDateOverride` (comme dans l'appli).

## Plan Change Log

## Review Triage Log

### Pass 1 (quick) — high 1 / medium 4 / low 2 — tous patchés
| Verdict | Route | Finding | Evidence |
|---|---|---|---|
| high | patch | `resolveUlCode` retombe sur toutes les UL réelles : pré-attribution ou `--import-ul` possibles vers une UL d'une autre DT | boucle `[real.filter(dtId), real]` ; contraire à la contrainte « même dtId » et à la route d'attribution (400) |
| medium | patch | Cycles CT recopiés (`ctCycles`, `lastRecordDay`) au lieu de réutiliser `maintenanceUtils` | règle Always du plan : jamais une copie |
| medium | patch | Échec de la vérification post-écriture : écritures déjà commises et aucun journal JSONL | `writeJournal` appelé après la vérification |
| medium | patch | VIN d'un véhicule apparié écrasé par l'Excel | `vin` dans `PRESERVE_FIELDS` ; clé de `/api/renault/[vin]`, écrite seulement par le flux de connexion |
| medium | patch | Test d'intégration dépendant de la date réelle (échoue à partir du 2028-01-16) | `today = parisDay()` non injectable dans le sous-processus |
| low | patch | Puce CHANGELOG insérée entre deux puces liées de la story 4 | correction directe |
| low | patch | `planCtSeed`, `planPollutionSeed`, `isElectricModel` sans test unitaire direct | règle CLAUDE.md : toutes les fonctions exportées testées |

## Design Notes

Une seule fonction d'entrée exportée par le module (`buildSyncPlan(rows, dbState, options, today)` → `{ schema, updates, creates, assignments, seeds, preserved, skipped, warnings }`) permet de tester l'idempotence sans base : appliquer le plan à l'état puis recalculer doit donner un plan vide. Le script n'applique que ce plan.

## Verification

**Commands:**
- `npx vitest run src/__tests__/unit src/__tests__/integration` -- expected: vert
- `npx tsx scripts/sync-vehicle-fleet-metadata.ts --file <classeur fictif généré par le test>` sur `file:./dev.db` -- expected: dry-run sans écriture
- `npm run test` -- expected: suite complète verte
- `npm run lint` -- expected: 0 erreur, 0 warning
