---
title: 'Renseigner plusieurs véhicules et chauffeurs (CH) sur un rapport de mission'
type: feature
ticket: '1'
created: '2026-12-21'
status: done
baseline_revision: '37c6bfe5fd1825fb4952681b72dee2ed449a809a'
route: full
route_source: auto
risk: medium
review: 'none'
review_source: 'user'
lenses_ran: []
review_loop_iteration: 0
followup_review_recommended: false
context:
  - '_bmad-output/backlog/story-multi-vehicules-chauffeurs-rapport-mission.md'
  - '_bmad-output/backlog/story-multi-vehicules-chauffeurs-rapport-mission-architecture.md'
warnings: []
deferred: []
---

<intent-contract>

## Intent

**Problem:** Les comptes rendus de mission (formulaire standard et parcours QR code d'UL) ne permettent de renseigner qu'un seul véhicule et un seul chauffeur (`vehicle_id` / `driver_id`), ce qui empêche de refléter les missions multi-véhicules ou multi-chauffeurs (relais, équipages multiples).

**Approach:** Ajouter deux tables de liaison ordonnées (`mission_report_vehicles` et `mission_report_drivers`) avec backfill idempotent et synchronisation des colonnes scalaires historiques (`vehicle_id` / `driver_id` = premier élément ou `null`), étendre les schémas API, l'historique d'édition, les suppressions (rapport et utilisateur), le wizard « Équipage » et la fiche détail.

## Boundaries & Constraints

**Always:**
- Dédupliquer `vehicle_ids` et `driver_ids` en préservant l'ordre ; rejeter en `400` tout identifiant vide (`""`, espaces seuls) ou mal formé.
- Conserver la rétrocompatibilité totale : rapports pré-migration (sans lignes dans les tables de liaison), brouillons `localStorage` antérieurs (`vehicle_id` / `driver_id`), payloads simples `vehicle_id` / `driver_id` sur `POST` et `PATCH`.
- Maintenir `mission_reports.vehicle_id` = `vehicle_ids[0] ?? null` et `mission_reports.driver_id` = `driver_ids[0] ?? null` à chaque création, modification et suppression d'utilisateur.
- Règle VPSP : filtrer les chauffeurs proposables (y compris « Moi ») à `CHVPSP` et retirer les chauffeurs connus non-`CHVPSP` uniquement si `vehicle_ids.length > 0` et tous sont VPSP ; conserver les chauffeurs `stored` absents de la liste courante jusqu'à retrait explicite.
- Masquer « Matériel » et « Oxygène » uniquement si `vehicle_ids.length > 0` et tous commencent par `EXTERNAL_`.
- Supprimer explicitement `mission_report_vehicles` et `mission_report_drivers` dans `DELETE /api/missions/[id]` (FK désactivées sur libSQL) ; ne jamais altérer `mission_report_edits` lors de `DELETE /api/users/[email]`.
- Régénérer `src/lib/mcp/schemas.generated.ts` via `npm run mcp:catalog` après modification des schémas Zod.

**Never:**
- Ne pas modifier le tableau de liste des rapports (`src/app/missions/MissionsTable.tsx`), le PDF signé (`src/lib/missions/report-pdf.ts`), les règles d'accès (`src/lib/missions/access.ts`), ni les trajets (`Trip`).
- Ne pas exécuter de migration sur une base distante.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Multi-sélection création | `vehicle_ids: ['V1', 'EXTERNAL_VL', 'V1']`, `driver_ids: ['u1', 'u2']` | Persiste `['V1', 'EXTERNAL_VL']` et `['u1', 'u2']` ordonnés sans doublon ; `mission_reports.vehicle_id='V1'`, `driver_id='u1'` | Aucune erreur |
| Zéro véhicule / chauffeur | `vehicle_ids: []`, `driver_ids: []` | Persiste listes vides, `vehicle_id=null`, `driver_id=null` ; étapes Matériel/Oxygène affichées ; lignes masquées sur fiche détail | Aucune erreur |
| Identifiant vide / mal formé | `vehicle_ids: ['   ']` ou `driver_ids: ['']` ou `vehicle_id: ''` | Rejet Zod avant écriture | HTTP `400` |
| Payload historique simple | `{ vehicle_id: 'V1', driver_id: 'u1' }` sans tableaux | Normalisé en `vehicle_ids: ['V1']`, `driver_ids: ['u1']` | Aucune erreur |
| Rapport pré-migration non backfillé | Ligne `mission_reports` avec `vehicle_id='V1'`, tables liaison vides | `GET /api/missions/[id]` et `loadSnapshot` replient sur `['V1']` | Aucune erreur |
| Tous VPSP → ajout VL | `['VPSP1']` → ajout `'VL1'` | Filtrage `CHVPSP` actif puis relâché à tous les chauffeurs | Aucune erreur |
| Tous externes → ajout interne | `['EXTERNAL_VL', 'EXTERNAL_VPSP']` → ajout `'VL1'` | Étapes Matériel/Oxygène masquées puis réaffichées | Aucune erreur |
| Édition sans changement | `PATCH` avec mêmes `vehicle_ids` et `driver_ids` dans le même ordre | `changed: false`, aucune entrée ajoutée dans `mission_report_edits` | Aucune erreur |
| Suppression d'un utilisateur chauffeur | `DELETE /api/users/[email]` d'un chauffeur d'un rapport à 2 chauffeurs | Retiré de `mission_report_drivers`, `mission_reports.driver_id` resynchronisé sur le 2e chauffeur (ou `NULL`), rapport et `mission_report_edits` intacts | Aucune erreur |

</intent-contract>

## Code Map

- `src/lib/missions/crew-schema.ts` (nouveau) -- DDL partagé de `mission_report_vehicles`, `mission_report_drivers`, leurs index et les requêtes de backfill SQL idempotentes (`INSERT OR IGNORE`).
- `scripts/add-mission-report-crew.ts` (nouveau) -- Migration production idempotente (`--apply`, `--env`, dry-run par défaut) calquée sur `scripts/add-mission-report-edits.ts`.
- `scripts/ob-migrate.ts` (nouveau) + `package.json` -- Exécutant ciblé `ob:migrate` pour la CI (`_ob_migrations`, sha256, `--apply`).
- `scripts/setup-dev.ts` -- Exécute les DDL, index et backfill de `crew-schema.ts`.
- `src/__tests__/integration/setup.ts` -- Crée les tables/index dans `createTables()` et les vide avant `mission_reports` dans `truncateTables()`.
- `src/lib/missions/create-mission-report.ts` -- Étend `missionReportContentSchema`, `updateMissionReportSchema`, ajoute `resolveCrewIds` / normalisation `sessionUserId`, insère dans les tables de liaison et synchronise `vehicle_id`/`driver_id`.
- `src/lib/missions/update-mission-report.ts` -- Passe `MissionReportSnapshot` à `vehicle_ids`/`driver_ids`, repli pré-migration dans `loadSnapshot`, diff de listes (`Véhicule(s)` / `Chauffeur(s)`), mise à jour des tables de liaison.
- `src/app/api/missions/[id]/route.ts` -- `GET` charge les listes ordonnées avec repli pré-migration et expose `vehicles`, `drivers`, `vehicle_ids`, `driver_ids` + scalaires ; `DELETE` purge `mission_report_vehicles` et `mission_report_drivers`.
- `src/app/api/users/[email]/route.ts` -- `DELETE` retire l'utilisateur de `mission_report_drivers` et resynchronise `mission_reports.driver_id`.
- `src/lib/mcp/schemas.generated.ts` -- Régénéré via `npm run mcp:catalog`.
- `src/lib/missions/edit-form.ts` -- Peuple `vehicle_ids`/`driver_ids` dans `reportToWizardState` avec repli scalaire.
- `src/lib/missionDraft.ts` -- Helper pur `normalizeDraftFormData` pour migrer un ancien brouillon (`vehicle_id`/`driver_id`) vers `vehicle_ids`/`driver_ids`.
- `src/components/missions/MissionWizard.tsx` -- Remplace `vehicle_id`/`driver_id` par `vehicle_ids`/`driver_ids`, migration de brouillon, règle `allExternalVehicles`, transmission `storedVehicles`/`storedDrivers`.
- `src/components/missions/steps/Step2Vehicle.tsx` + `src/components/missions/MissionWizard.module.css` -- Sélecteur multi-véhicules et multi-chauffeurs (puces + retrait individuel, anti-doublon, règle VPSP multi-véhicules, préservation des éléments `stored`).
- `src/app/missions/[id]/page.tsx` -- Affiche « Véhicule »/« Véhicules » et « Chauffeur »/« Chauffeurs » dans « Informations mission », masqués si vides.
- `src/app/missions/[id]/edit/page.tsx` -- Passe `storedVehicles` (avec `type`) et `storedDrivers` à `MissionWizard`.

## Tasks & Acceptance

**Execution:**
- [x] `src/lib/missions/crew-schema.ts` & `scripts/add-mission-report-crew.ts` & `scripts/setup-dev.ts` & `src/__tests__/integration/setup.ts` -- Créer le DDL partagé, la migration prod idempotente et mettre à jour dev/test setup -- Socle relationnel unique sans divergence.
- [x] `src/lib/missions/create-mission-report.ts` & `src/lib/missions/update-mission-report.ts` & `src/lib/mcp/schemas.generated.ts` -- Étendre validation Zod, persistance transactionnelle, diff d'historique multi-valeurs et régénérer le catalogue MCP -- Couvre création, édition, rétrocompatibilité et historique.
- [x] `src/app/api/missions/[id]/route.ts` & `src/app/api/users/[email]/route.ts` -- Exposer listes ordonnées + repli en `GET`, purger liaisons en `DELETE` rapport et resynchroniser en `DELETE` utilisateur -- Intégrité des données et rétrocompatibilité.
- [x] `src/lib/missions/edit-form.ts` & `src/lib/missionDraft.ts` & `src/components/missions/MissionWizard.tsx` & `src/components/missions/steps/Step2Vehicle.tsx` & `src/components/missions/MissionWizard.module.css` & `src/app/missions/[id]/page.tsx` & `src/app/missions/[id]/edit/page.tsx` -- Implémenter l'UI multi-véhicules/multi-chauffeurs, migration de brouillon, règles VPSP/externes et affichage détail/édition -- Couvre toutes les exigences UI.
- [x] `scripts/ob-migrate.ts` & `package.json` -- Ajouter l'exécutant ciblé `ob:migrate` pour la CI Turso -- Prérequis `ob-ci-init` pour appliquer `scripts/add-*.ts`.
- [x] `src/__tests__/unit/missionReportEdits.test.ts`, `src/__tests__/unit/missionDraft.test.ts`, `src/__tests__/integration/add-mission-report-crew.test.ts`, `src/__tests__/integration/mission-report-crew.test.ts`, `src/__tests__/integration/ob-migrate.test.ts`, `src/__tests__/integration/missions.test.ts`, `src/__tests__/integration/mission-report-edits.test.ts`, `src/__tests__/integration/qr-ul-mission-report.test.ts`, `src/__tests__/components/Step2Vehicle.test.tsx`, `src/__tests__/components/MissionWizard.test.tsx`, `src/__tests__/components/MissionReportEdits.test.tsx`, `src/__tests__/components/MissionDetailPage.test.tsx` (et mise à jour des fixtures `MissionFormData` dans `Step0ULSelection.test.tsx`, `Step5Team.test.tsx`) -- Écrire et exécuter les tests unitaires, d'intégration et composants -- Vérifie chaque exigence et cas limite.

**Acceptance Criteria:**
- Given un utilisateur autorisé crée un rapport (standard ou QR d'UL) avec plusieurs véhicules et chauffeurs, when il soumet, then tous sont persistés sans doublon et 0 ou 1 élément reste valide.
- Given un utilisateur est à l'étape « Équipage », when il ajoute/retire des véhicules ou chauffeurs, then chaque élément se retire individuellement et aucun doublon (y compris `EXTERNAL_VL`/`EXTERNAL_VPSP`) n'est ajoutable.
- Given tous les véhicules sélectionnés sont VPSP (≥ 1), when la liste chauffeurs est affichée ou qu'un véhicule change, then seuls les `CHVPSP` sont proposables et les chauffeurs connus non-`CHVPSP` sont retirés ; sinon tous les chauffeurs sont proposables.
- Given tous les véhicules sélectionnés sont externes (≥ 1), when le wizard calcule ses étapes, then « Matériel » et « Oxygène » sont masquées ; sinon elles restent affichées.
- Given la fiche détail d'un rapport, when 1 ou ≥ 2 véhicules/chauffeurs sont renseignés, then les libellés s'accordent au singulier/pluriel et sont masqués si 0.
- Given un rapport modifié puis enregistré, when les listes changent, then l'historique fige les libellés lisibles (`", "` ou `"—"`), conserve les éléments hors liste courante jusqu'à retrait explicite, et n'écrit rien si inchangé.
- Given un rapport pré-migration ou un ancien brouillon local, when consulté/repris, then le véhicule/chauffeur existant apparaît en tête ; `POST`/`PATCH` rejettent en `400` les identifiants vides/mal formés.
- Given un utilisateur chauffeur ou un rapport est supprimé, when `DELETE` s'exécute, then les liaisons sont nettoyées sans supprimer le rapport ni altérer `mission_report_edits`.

## Implementation Notes

- Réponse utilisateur (Q1, `jndev-42`, 2026-12-22) : nom de la base de production Turso = `cr-chauffeur` (passé via `ob-ci-init --prod cr-chauffeur --migrations 'scripts/add-*.ts'`).
- CI/CD (`ob-ci-init` puis `ob-ci-check`) :
  - `ob-ci-init: hypothèse : deploy.toml repris de origin/main (absent de la branche, tirée avant son merge) : ses réponses (prod, migrations, variables, seed) valent ici`
  - `ob-ci-init: écart : ci.yml : déclencheur pull_request différent du gabarit : remis du gabarit`
  - `ob-ci-init: écart : ci.yml : déclencheur schedule absent : remis du gabarit`
  - `ob-ci-init: écart : ci.yml : déclencheur workflow_dispatch absent : remis du gabarit`
  - `ob-ci-init: écart : ci.yml : concurrency différent du gabarit : remis du gabarit`
  - `ob-ci-init: écart : ci.yml : job \`ci\` absent : ajouté du gabarit`
  - `ob-ci-init: écart : ci.yml : job \`preview-db\` absent : ajouté du gabarit`
  - `ob-ci-init: écart : ci.yml : job \`preview\` absent : ajouté du gabarit`
  - `ob-ci-init: écart : ci.yml : job \`preview-cleanup\` absent : ajouté du gabarit`
  - `ob-ci-init: écart : ci.yml : job \`test\` remplacé par \`ci\` (même commande \`npm run test\`, dans deploy.toml) : les tests ne tournent qu'une fois`
  - `ob-ci-init: écart : ci.yml : \`name\` différent du gabarit : perdu à la réécriture`
  - `ob-ci-init: écart : ci.yml : \`lint\`, \`build\` gardé(s) tel(s) quel(s), à la fin de jobs:`
  - `ob-ci-init: écart : prod.yml absent : copié du gabarit`
  - `ob-ci-init: écart : .openbot/migrate.sh absent : copié du gabarit (la CI n'applique que les migrations du changement)`
  - `ob-ci-init: écart : vercel.json : git.deploymentEnabled = false (déploiement de Vercel à chaque push coupé, les autres clés gardées) : seule la CI déploie`
  - Contrôle CI : `ob-ci-check: PASS (gabarit, avec deploy.toml)` (`.openbot/deploy.toml`, `.openbot/migrate.sh`, `.github/workflows/ci.yml`, `.github/workflows/prod.yml`, `vercel.json`).
- Migration `scripts/add-mission-report-crew.ts` : strictement additive (tables `mission_report_vehicles` et `mission_report_drivers`, index et backfill idempotent), compatible avec l'ancien code de `origin/main` qui continue de lire `mission_reports.vehicle_id` et `mission_reports.driver_id`.

## Version

- Ancienne version (`origin/main`) : `5.75.0` (branche tirée depuis `5.70.0`)
- Nouvelle version : `5.76.0` (fonctionnalité → incrément mineur par rapport à `origin/main`)
- Entrée ajoutée dans `CHANGELOG.md` :
  - `## [5.76.0] — 22 décembre 2026`
  - **Ajouté** : sélection multiple de véhicules et chauffeurs à l'étape « Équipage » (formulaire classique et QR d'UL), sans doublon et avec retrait individuel ; affichage complet et accord singulier/pluriel sur la fiche détail et suivi dans l'historique des modifications.
  - **Modifié** : filtrage CHVPSP appliqué uniquement lorsque tous les véhicules sélectionnés sont des VPSP ; masquage des étapes « Matériel » et « Oxygène » uniquement lorsque tous les véhicules sélectionnés sont externes.

## Tests

- Commande : `ob-verdict -- env NODE_OPTIONS=--no-experimental-webstorage npx vitest run src/__tests__/unit/missionReportEdits.test.ts src/__tests__/unit/missionDraft.test.ts src/__tests__/unit/mcp-schema-extract.test.ts src/__tests__/integration/add-mission-report-crew.test.ts src/__tests__/integration/mission-report-crew.test.ts src/__tests__/integration/ob-migrate.test.ts src/__tests__/integration/missions.test.ts src/__tests__/integration/mission-report-edits.test.ts src/__tests__/integration/qr-ul-mission-report.test.ts src/__tests__/components/Step2Vehicle.test.tsx src/__tests__/components/MissionWizard.test.tsx src/__tests__/components/MissionReportEdits.test.tsx src/__tests__/components/MissionDetailPage.test.tsx src/__tests__/components/Step0ULSelection.test.tsx src/__tests__/components/Step5Team.test.tsx`
- Résultat : `VERDICT: PASS (exit 0)`
- Tests ajoutés / mis à jour :
  - `src/__tests__/integration/add-mission-report-crew.test.ts` : migration `scripts/add-mission-report-crew.ts` (dry-run par défaut, `--apply`, création tables/index, backfill idempotent).
  - `src/__tests__/integration/mission-report-crew.test.ts` : création/édition/lecture/suppression multi-véhicules et multi-chauffeurs (standard et QR d'UL), déduplication, rejet `400` des identifiants vides/mal formés, rétrocompatibilité payload simple et rapports pré-migration, `DELETE /api/missions/[id]` et `DELETE /api/users/[email]` (resynchronisation `driver_id` sans altérer `mission_report_edits`).
  - `src/__tests__/integration/ob-migrate.test.ts` : exécutant ciblé `ob:migrate` (liste vide, URL/jeton manquant, exécution `--apply` + journal `_ob_migrations` + idempotence, échec si `sha256` modifié).
  - `src/__tests__/unit/missionReportEdits.test.ts` : diff multi-valeurs `Véhicule(s)` / `Chauffeur(s)`, libellés figés `", "` / `"—"`, absence d'entrée si inchangé.
  - `src/__tests__/unit/missionDraft.test.ts` : normalisation des anciens brouillons `localStorage` (`vehicle_id`/`driver_id` → `vehicle_ids`/`driver_ids`).
  - `src/__tests__/components/Step2Vehicle.test.tsx` : ajout/retrait individuel, anti-doublon (dont `EXTERNAL_VL`/`EXTERNAL_VPSP`), règle VPSP multi-véhicules, préservation des éléments `stored` et non-réinjection d'un chauffeur `stored` non-`CHVPSP` présent dans `drivers` ou `currentUserId`.
  - `src/__tests__/components/MissionWizard.test.tsx` : règle de masquage « Matériel » et « Oxygène » (tous externes vs mixte vs 0 véhicule) et reprise d'anciens brouillons.
  - `src/__tests__/components/MissionReportEdits.test.tsx` : édition multi-véhicules/multi-chauffeurs et conservation des éléments hors liste courante.
  - `src/__tests__/components/MissionDetailPage.test.tsx` : affichage singulier/pluriel (« Véhicule »/« Véhicules », « Chauffeur »/« Chauffeurs ») et masquage si 0.
  - `src/__tests__/components/Step0ULSelection.test.tsx` & `src/__tests__/components/Step5Team.test.tsx` : mise à jour des fixtures `MissionFormData` (`vehicle_ids`/`driver_ids`).

## Plan Change Log

## Review Triage Log

- **Revue `story-multi-vehicules-chauffeurs-rapport-mission-review.md` (bloquant + 3 mineurs)** :
  - Bloquant (`Step2Vehicle.tsx`) : `availableStoredDrivers` filtre désormais sur `!drivers.some(d => d.id === sd.id) && sd.id !== currentUserId` au lieu de `visibleDrivers`/`showCurrentUserOption`, évitant la réinjection d'un chauffeur connu (ou « Moi ») non-`CHVPSP` lorsque tous les véhicules sélectionnés sont des VPSP ; test dédié ajouté dans `Step2Vehicle.test.tsx`.
  - Mineur 1 (`src/app/api/missions/[id]/route.ts`) : normalisation `.trim()` sur `legacyVehicleId` et `legacyDriverId` avant le repli scalaire.
  - Mineur 2 (`src/lib/missions/update-mission-report.ts`) : normalisation `.trim()` sur `row.vehicle_id` et `row.driver_id` dans `loadSnapshot`.
  - Mineur 3 (`CLAUDE.md`) : ajout de `npx tsx scripts/add-mission-report-crew.ts` dans la section `Commands`.

## Design Notes

- `resolveCrewIds(list, single)`: si `list !== undefined`, déduplique `list` en préservant l'ordre ; sinon si `single` non nul, retourne `[single]` ; sinon `[]`. Pour `driver_ids`, normalise chaque élément égal à `sessionUserId` vers l'UUID résolu avant déduplication.
- Dans `Step2Vehicle`, le `<select>` véhicule et le `UserCombobox` chauffeur servent d'ajouteurs (sélectionner un élément l'ajoute aussitôt à `vehicle_ids` / `driver_ids` puis réinitialise le contrôle, en filtrant les options déjà présentes). Les éléments sélectionnés s'affichent sous forme de puces avec bouton de retrait individuel.
- En édition, ne purger les chauffeurs non-`CHVPSP` que lors d'une action utilisateur sur la liste des véhicules (ajout/retrait), afin d'éviter toute purge prématurée pendant le chargement asynchrone des listes.

## Verification

**Commands:**
- `npm run mcp:catalog` -- expected: code 0, catalogue synchronisé
- `ob-verdict -- npx vitest run src/__tests__/unit/missionReportEdits.test.ts src/__tests__/unit/missionDraft.test.ts src/__tests__/unit/mcp-schema-extract.test.ts src/__tests__/integration/add-mission-report-crew.test.ts src/__tests__/integration/ob-migrate.test.ts src/__tests__/integration/missions.test.ts src/__tests__/integration/mission-report-edits.test.ts src/__tests__/integration/qr-ul-mission-report.test.ts src/__tests__/components/Step2Vehicle.test.tsx src/__tests__/components/MissionWizard.test.tsx src/__tests__/components/MissionReportEdits.test.tsx src/__tests__/components/MissionDetailPage.test.tsx src/__tests__/components/Step0ULSelection.test.tsx src/__tests__/components/Step5Team.test.tsx` -- expected: `VERDICT: PASS (exit 0)`
- `npx tsc --noEmit` -- expected: code 0
- `npx eslint --max-warnings=0 <fichiers modifiés>` -- expected: code 0
