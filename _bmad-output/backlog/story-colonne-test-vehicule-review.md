# Rapport de revue — Afficher et renseigner le champ facultatif « test » sur la fiche véhicule

- **Dépôt** : `jndev-42/CRF-Fleet-management`
- **Branche** : `feature/issue-209`
- **Story** : `_bmad-output/backlog/story-colonne-test-vehicule.md` (issue `#209`)
- **Base comparée (`origin/main`)** : `1cb9db4e7a9d344d33bda5ace739d4a8fc6372a2`
- **Commit relu (`HEAD`)** : `03116a0cf9db432dd9c94f680b319d4d4f189018` (depuis la revue précédente `4b53f2d` : `e6a3a09`, `0c90460`, `03116a0`)
- **Mode** : `bmad-code-review` en mode `no-code` (inspection statique seule, sans modification du code relu ni exécution de tests) et sans questions (`interactive=false`)
- **Lentilles exécutées** : `blind-hunter`, `edge-case-hunter`, `verification-gap`, `intent-alignment` (aucune lentille en échec)

## Hypothèses (mode sans questions)

- Le commit `3324fd2` (`BMAD mis à jour … (ob-bmad)`) ne touche que `.agents/` et `_bmad/` (vérifié via `git show --name-only 3324fd2`), et le commit `0c90460` (`graphe graphify à jour (ob-graph)`) ne touche que `graphify-out/graph.json` ; le diff soumis aux 4 lentilles couvre les 23 fichiers applicatifs, scripts, tests, CI et fichiers d'ignore modifiés par la branche par rapport à `origin/main` (`70 029` octets, `1 225` lignes).
- En mode `no-code` selon les instructions permanentes de Reviewer, aucun fichier hors du présent rapport n'est modifié (ni le plan ni `deferred-work.md`).

## Suivi depuis la revue précédente (`4b53f2d`)

- **Correctifs ajoutés sur la branche** :
  - `e6a3a09` (`graphe graphify : fichiers d'ignore (ob-graph)`) et `0c90460` (`graphe graphify à jour (ob-graph)`) : mise à jour automatisée du graphe par `ob-graph` (conforme aux règles).
  - `03116a0` (`fix(ci): nommer le job CI exactement 'ci' pour les check-runs GitHub (#209)`) : retrait de `name: CI` sous le job `ci` dans `.github/workflows/ci.yml` afin que GitHub publie le check-run sous le nom exact `ci`, répondant au motif `ob-ship`.
- **Blocage persistant** : `F1` demeure ouvert faute de `.openbot/deploy.toml` et de câblage CI de la migration `scripts/add-vehicle-test.ts` (les 3 questions d'`ob-ci-init --dry-run` restent en attente d'arbitrage humain). Les constats non bloquants sur `scripts/ob-migrate.ts` et `scripts/add-vehicle-test.ts` restent également ouverts.

## Déploiement et CI

`ob-ci-check: PASS (ci seul, sans deploy.toml)`

## Questions

ob-ci-init: question : script ob:migrate (exécutant à journal) : quel glob de fichiers de migration (relatif à la racine, ex. scripts/migrations/*.sql) ? relance `ob-ci-init --migrations '<glob>' <worktree>`
ob-ci-init: question : [db] env_url : plusieurs noms lus par le code (TURSO_DATABASE_URL, TURSO_DEMO_DATABASE_URL) : lequel porte l'URL de la base que lit l'app ? (à écrire dans [db] de deploy.toml)
ob-ci-init: question : [db] env_token : plusieurs noms lus par le code (TURSO_AUTH_TOKEN, TURSO_DEMO_AUTH_TOKEN) : lequel porte le jeton de la base ? (à écrire dans [db] de deploy.toml)

### Gardes CI, graphe, sécurité et déploiement

- **`.github/workflows/`** : seul `.github/workflows/ci.yml` est complété (retrait de `branches: [main]` sur `push` et ajout du job agrégateur `ci` avec `needs: [lint, test, build]`, sans `name:` surchargé depuis `03116a0`) — pas de réécriture ni remplacement complet, job `ci` présent et nommé exactement `ci`, `ob-ci-check` rend `PASS (ci seul, sans deploy.toml)`.
- **`graphify-out/graph.json`** : unique commit sur la branche `0c90460 graphe graphify à jour (ob-graph)` (`git log origin/main..HEAD -- graphify-out/`), conforme au message attendu d'`ob-graph`.
- **`.github/CODEOWNERS`** : absent / non modifié.
- **Secrets** : aucun jeton ni secret détecté dans le diff.
- **Exécutant `scripts/ob-migrate.ts`** : applique strictement la liste de fichiers reçue en arguments (ou `OB_MIGRATION_FILES`), n'applique rien sans argument (`files.length === 0`), et échoue avant toute exécution si une migration déjà journalisée dans `_ob_migrations` a un `sha256` différent. Aucun script `build`/`install` de `package.json` ni `vercel.json` ne lance de migration.
- **Migration et compatibilité ascendante** : `scripts/add-vehicle-test.ts` est purement additive (`ALTER TABLE "Vehicle" ADD COLUMN "test" TEXT`, nullable) et ne casse pas le code de `origin/main`. **En revanche**, la PR ajoute une migration (`scripts/add-vehicle-test.ts`) indispensable au fonctionnement de `POST /api/vehicles` et `PATCH /api/vehicles/[id]` (HTTP `500` sans la colonne) alors que la CI de la branche ne l'applique ni en preview ni en prod (**absence de `.openbot/deploy.toml`**) — **constat bloquant `F1`**.

## Corrections demandées

Aucune correction demandée sur une PR (aucune revue « Request changes » du propriétaire) dans `ob-guard reason "jndev-42/CRF-Fleet-management" 209`. Le motif technique retourné par `ob-guard reason` est uniquement :

- `ob-ship: pas de CI : aucun job nommé « ci » dans les runs du commit : crée la CI (.github/workflows/, job 'ci')` — **Avis : traité dans le diff** (`03116a0` retire `name: CI` du job `ci` dans `.github/workflows/ci.yml:74-78`, de sorte que GitHub nomme le check-run exactement `ci` ; `ob-ci-check` rend `PASS (ci seul, sans deploy.toml)`).

---

## Synthèse du triage `bmad-code-review`

> **Code review complete.** 2 `decision-needed`, 11 `patch`, 2 `defer`, 5 rejected.

### 1. Décisions requises (`decision-needed`)

1. **[F1 — Bloquant / `high`]** `scripts/add-vehicle-test.ts`, `.openbot/deploy.toml` (absent) — **Migration ajoutée non appliquée par la CI en preview et en prod** (`reviewer-ci-guard`)
   - **Problème** : la PR ajoute la migration `scripts/add-vehicle-test.ts` ainsi que des requêtes SQL (`POST /api/vehicles`, `PATCH /api/vehicles/[id]`) qui référencent nommément `Vehicle.test` (erreur HTTP `500` sans la colonne), mais aucun `.openbot/deploy.toml` ni workflow CI (`preview-db`, `prod-migrate`) n'exécute cette migration. `ob-ci-init --dry-run` s'arrête sur 3 questions ouvertes (`--migrations`, `[db] env_url`, `[db] env_token`). Selon les instructions permanentes de Reviewer, toute migration ajoutée que la CI de la branche n'applique pas en preview et en prod (dont l'absence de `.openbot/deploy.toml`) vaut `Bloquant : oui`.
   - **Options** :
     - Option 1 : Répondre aux 3 questions d'`ob-ci-init` (`--migrations`, `[db] env_url`, `[db] env_token`), générer `.openbot/deploy.toml` et les workflows de migration preview/prod via `ob-ci-init`, puis vérifier `ob-ci-check: PASS`.
     - Option 2 : Reporter la fusion / le changement de schéma de cette PR jusqu'à ce que `.openbot/deploy.toml` soit configuré sur le dépôt.
   - **Recommandé** : Option 1 — garantit l'exécution automatique de `scripts/add-vehicle-test.ts` avant déploiement en preview et en prod et lève le blocage CI.

2. **[F12 — `low`]** `.github/workflows/ci.yml:3-12` — **Exécutions CI en double sur les push de branche avec PR ouverte et sur les tags** (`blind-hunter+edge-case-hunter`)
   - **Problème** : le retrait de `branches: [main]` sous `on.push` combiné à `concurrency.group: ci-${{ github.workflow }}-${{ github.ref }}` déclenche deux runs CI parallèles (`push` sur `refs/heads/...` et `pull_request` sur `refs/pull/.../merge`) à chaque push sur une branche ayant une PR ouverte, ainsi que sur les tags.
   - **Options** :
     - Option 1 : Conserver `.github/workflows/ci.yml` tel quel afin de préserver `ob-ci-check: PASS` et le check-run `ci` sur `push` exigé par `ob-ship` avant ouverture de PR.
     - Option 2 : Ajuster `concurrency.group` sur `github.head_ref || github.ref` (et exclure les tags) uniquement si compatible avec `ob-ci-check` et le gabarit `ob-ci-init`.
   - **Recommandé** : Option 1 — évite de casser le check-run `ci` sur `push` attendu par `ob-ship` avant génération complète de la CI.

### 2. Correctifs recommandés (`patch` — non bloquants)

1. **[F2 — `medium`]** `scripts/ob-migrate.ts:28-41, 155-166`, `src/__tests__/integration/ob-migrate.test.ts:37-42, 85-134` — **Chargement via `OB_MIGRATION_FILES` (test no-op) et ordre d'exécution multi-fichiers non vérifiés** (`verification-gap+blind-hunter`)
   - Le seul passage utilisant `OB_MIGRATION_FILES` (`ob-migrate.test.ts:118-121`) fournit `relM1` alors qu'il a déjà été appliqué en ligne 115 (no-op) : ignorer totalement `OB_MIGRATION_FILES` laisserait tous les tests verts. De plus, aucun test CLI n'exécute 2 migrations ou plus dans une même invocation pour vérifier l'ordre d'exécution.
2. **[F3 — `medium`]** `scripts/ob-migrate.ts:55-80, 129-153`, `src/__tests__/integration/ob-migrate.test.ts:49-67, 76-192` — **Chemin nominal `OB_ENV_MIGRATE_URL` / `OB_ENV_TOKEN` et propagation d'`authToken` non testés** (`verification-gap+blind-hunter`)
   - Les tests unitaires de `resolveDbConfig` ne couvrent que les erreurs et les tests CLI suppriment `OB_ENV_*` avec un jeton vide ; les branches `authToken !== undefined` (`TURSO_AUTH_TOKEN`, `DATABASE_AUTH_TOKEN`, `childEnv[tokenVar]`, `childEnv[urlVar]`) utilisées sur Turso en preview/prod ne sont jamais exercées.
3. **[F4 — `medium`]** `scripts/ob-migrate.ts:87-90, 162-181`, `src/__tests__/integration/ob-migrate.test.ts` — **Gestion des conflits concurrents `isUniqueConstraintError` sur `_ob_migrations` non testée** (`verification-gap+blind-hunter`)
   - Aucun test ne déclenche de violation `PRIMARY KEY` / `UNIQUE` réelle sur `_ob_migrations` pour vérifier la convergence lorsque le `sha256` enregistré est identique et le rejet (`Conflit concurrent sur _ob_migrations`) lorsqu'il diffère.
4. **[F5 — `medium`]** `scripts/ob-migrate.ts:155-166`, `src/__tests__/integration/ob-migrate.test.ts:136-192` — **Arrêt sur échec d'une migration et non-journalisation dans `_ob_migrations` non testés** (`verification-gap+blind-hunter`)
   - Aucun test CLI n'exécute une migration en échec (code de sortie non nul) pour prouver qu'elle n'est pas enregistrée dans `_ob_migrations` et empêche l'exécution des migrations suivantes.
5. **[F6 — `medium`]** `scripts/add-vehicle-test.ts:21-53`, `scripts/ob-migrate.ts:110-182` — **Course concurrente non interceptée sur `ALTER TABLE` (`duplicate column name`) dans `migrateVehicleTest`** (`blind-hunter+edge-case-hunter`)
   - Deux exécutions concurrentes passant `PRAGMA table_info` avant le commit d'`ALTER TABLE` font échouer le second sous-processus sur `duplicate column name` avant d'atteindre la gestion de conflit concurrent d'`ob-migrate.ts:167-181`.
6. **[F7 — `medium`]** `scripts/ob-migrate.ts:17-26, 111-127, 155-161` — **Normalisation incomplète des chemins dans `normalizeMigrationPath`** (`blind-hunter+edge-case-hunter`)
   - `normalizeMigrationPath` ne relativise pas par rapport à `process.cwd()` et ne filtre pas les traversées `../` ni les fichiers non-TS/JS : passer le même script en chemin absolu et en chemin relatif crée deux clés `name` distinctes dans `_ob_migrations`, contournant la déduplication, l'idempotence et la vérification `sha256`.
7. **[F8 — `medium`]** `scripts/ob-migrate.ts:67-71` — **Contournement du rejet `:memory:` par `?mode=memory` ou la casse `FILE::memory:`** (`blind-hunter+edge-case-hunter`)
   - `url === ':memory:' || url.startsWith('file::memory:')` laisse passer `file:mig?mode=memory` et `FILE::memory:`, laissant parent et sous-processus travailler sur des bases éphémères distinctes.
8. **[F9 — `medium`]** `scripts/add-vehicle-test.ts:66-89` — **Drapeaux CLI inconnus ignorés (absence de `--env <fichier>`) et variables `TURSO_*` non trimmées** (`blind-hunter`)
   - Contrairement aux migrations récentes du dépôt (`scripts/add-user-fleet-view-preference.ts`), `add-vehicle-test.ts` ignore silencieusement les drapeaux inconnus : lancer `--env .env.preview --apply` cible `.env` au lieu de `.env.preview`, et une faute de frappe (`--aply`) exécute un dry-run silencieux (code 0). `TURSO_DATABASE_URL` / `TURSO_AUTH_TOKEN` ne sont pas non plus trimmés ni validés pour une URL distante.
9. **[F13 — `low`]** `scripts/ob-migrate.ts:28-41, 55-80` — **Cas limites mineurs dans `scripts/ob-migrate.ts`** (`blind-hunter+edge-case-hunter`)
   - `urlVar ?? 'DATABASE_URL'` et `tokenVar ?? 'DATABASE_AUTH_TOKEN'` laissent un nom vide sur chaîne blanche (`||` requis) ; un argument CLI blanc (`['   ']`) replie sur `OB_MIGRATION_FILES` (`argv.length > 0` requis) ; `resolveDbConfig` rejette `http://localhost:8080` (`scripts/dev-db.ts`) sans jeton.
10. **[F14 — `low`]** `src/components/vehicle/modals/AddVehicleModal.tsx:136`, `EditIdentityModal.tsx:57`, `EditVehicleModal.tsx:178` — **Détails de validation Zod (`data.details`) non affichés dans les trois modales en cas d'erreur 400** (`intent-alignment`)
    - Sur HTTP `400`, les trois modales n'affichent que `data.error` (`'Données invalides'`) au lieu de remonter `data.details` (`'Test : 255 caractères maximum'`). Note : `<input maxLength={255}>` empêche la saisie > 255 côté navigateur, et ce comportement est commun aux champs existants.
11. **[F15 — `low`]** `CLAUDE.md`, `src/lib/vehicleMetadata.ts:2-3`, `VehicleIdentityCard.tsx:20-21`, `EditIdentityModal.tsx:19-20`, `VehicleMetadataFields.tsx:42`, `src/__tests__/unit/vehicleTypes.test.ts:48-67`, `src/__tests__/integration/ob-migrate.test.ts` — **Documentation et compléments de tests unitaires/bout-en-bout** (`blind-hunter`)
    - Enregistrer `scripts/add-vehicle-test.ts` (et `ob:migrate`) dans `CLAUDE.md` (convention `scripts/AGENTS.md:38`), ajouter `test` aux listes JSDoc et à `src/__tests__/unit/vehicleTypes.test.ts`, et ajouter un test CLI `ob:migrate` exécutant le vrai `scripts/add-vehicle-test.ts`.

### 3. Reportés (`defer`)

1. **[F10 — `medium`]** `src/components/vehicle/modals/AddVehicleModal.tsx:41, 52-80`, `src/__tests__/components/AddVehicleModal.test.tsx:416-462` — **Non-réinitialisation de `metadata` à la réouverture d'`AddVehicleModal`** (`blind-hunter+intent-alignment`) — *deferred: comportement préexistant pour l'ensemble des métadonnées véhicule (`brand`, `model`, `seats`, `insurance`, `bausSerialNumber`), hors périmètre de la story.*
2. **[F11 — `medium`]** `src/app/vehicles/[id]/VehicleDetailGrid.tsx:90`, `src/app/vehicles/[id]/page.tsx:293-304` — **Bouton d'édition `VehicleIdentityCard` visible en vue globale multi-UL (`isDtView`)** (`intent-alignment`) — *deferred: comportement préexistant sur `VehicleDetailGrid` (hors diff de cette PR, commun à tous les champs d'Identification ; l'API `PATCH` bloque déjà l'écriture en `404` via `isOutsideVehicleAccess`).*

### 4. Rejetés (`Rejected`)

- **R10** (`blind-hunter`, `.gitignore:65-71`, `.graphifyignore:13-17`) : `low` rejeté — fichiers générés automatiquement par `ob-graph` (`e6a3a09`), aucun fichier `.json` sous `src/`, aucun impact fonctionnel.
- **R23** (`intent-alignment`, absence de test `VehicleDetailPage` / E2E Playwright) : `low` rejeté — les tests E2E Playwright relèvent du périmètre QA et la couverture unitaire, composant et intégration API correspond à l'architecture de tests existante du dépôt.
- **R25** (`intent-alignment`, `scripts/setup-dev.ts:340`) : `low` rejeté — `scripts/setup-dev.ts` est un script de seed local sans suite de tests dans le dépôt ; `add-vehicle-test.test.ts` et `vehicles.test.ts` couvrent la migration et la lecture de véhicules existants avec `test = NULL`.
- **R26** (`intent-alignment`, `VehicleMetadataFields.tsx:119`, `src/lib/vehicleMetadata.ts:24-25`) : `false` — `<input maxLength={255}>` couplé à Zod `.trim().max(255)` est explicitement prescrit par la note d'architecture et identique aux champs texte voisins (`brand`, `model`, `bausSerialNumber`).
- **R27** (`intent-alignment`, `.github/workflows/ci.yml`, `.gitignore`, `.graphifyignore`, `package.json`, `scripts/ob-migrate.ts`) : `false` — `schemas.generated.ts` est exigé par le test `mcp-catalog`, `ci.yml`/`ob:migrate` relèvent des conventions CI OpenBot, et `.gitignore`/`.graphifyignore` ont été générés par `ob-graph` (`e6a3a09`).

---

## Couverture des critères et limites de la story

| Critère / Limite | Statut | Vérification par inspection |
| --- | --- | --- |
| 1. Affichage valeur renseignée dans carte « Identification » (`Test`) | Couvert | `GET /api/vehicles/[id]` (`route.ts:188`), `VehicleIdentityCard.tsx:35`, test `EditIdentityModal.test.tsx:27-31` |
| 2. Affichage « — » si vide ou absent, sans erreur | Couvert | `VehicleIdentityCard.tsx:35` (`vehicle.test?.trim() \|\| '—'`), tests `EditIdentityModal.test.tsx:33-46` (`null`, `undefined`, `''`, `'   '`) |
| 3. Création avec ou sans valeur (`≤ 255`, trim, vide/espaces → `null`) | Couvert | `vehicleMetadataFields.test`, `POST /api/vehicles` (`route.ts:440-499`), `VehicleMetadataFields.tsx:38,113-124`, tests `vehicles.test.ts:933-974` et `AddVehicleModal.test.tsx:416-462` |
| 4. Modification et effacement depuis la fiche, persistance après rechargement | Couvert | `PATCH /api/vehicles/[id]` via `vehicleMetadataFields`, `EditIdentityModal.tsx:33`, `EditVehicleModal.tsx:28`, tests `vehicles.test.ts:976-1030`, `EditIdentityModal.test.tsx:104-125`, `EditVehicleModal.test.tsx:530-560` |
| 5. Refus `> 255` caractères avec message explicite, base inchangée | Couvert | `optionalText(255, 'Test')` → `'Test : 255 caractères maximum'` (HTTP 400), tests `vehicles.test.ts:941-945, 991-1005` |
| 6. Contrôle des droits d'écriture (UI lecture seule + refus API) | Couvert | `VehicleDetailGrid.tsx:90` (`canManageVehicles`), `POST`/`PATCH` garde `canManageVehicles` → `403`, test `vehicles.test.ts:1011-1018` (remarque préexistante `F11` sur `isDtView`) |
| 7. Migration additive et idempotente sur bases existantes | Partiel (câblage CI bloquant) | `scripts/add-vehicle-test.ts` + `scripts/setup-dev.ts:340` + `src/__tests__/integration/setup.ts:69` + test CLI `add-vehicle-test.test.ts` en place, mais **non appliquée par la CI en preview/prod (`F1`)** |
| Limites (autres champs Identification, vue liste/tableau, QR public, UL/DT, réservations, trajets, entretien) | Respectées | Aucune exposition de `test` dans `GET /api/vehicles`, `fleetTable`, `/api/qr/[token]/vehicle`, ni régression sur les autres champs/flux ; catalogue MCP (`src/lib/mcp/schemas.generated.ts`) aligné |

*Note sur le rapport QA (`_bmad-output/backlog/story-colonne-test-vehicule-qa.md`)* : le verdict QA signale `VERDICT: FAIL (exit 1)` sur 9 fichiers de test existants échouant sur `localStorage.clear()` en environnement local ; aucun de ces 9 fichiers n'est touché par cette branche et tous les fichiers de test de la story ont passé. Les tests n'ont pas été relancés dans cette revue (`no-code`).

---

## Bloc de reprise pour agent de développement (`handoff`)

- **Base comparée (`origin/main`)** : `1cb9db4e7a9d344d33bda5ace739d4a8fc6372a2`
- **Commit relu (`HEAD`)** : `03116a0cf9db432dd9c94f680b319d4d4f189018`
- **Note** : aucune commande de test, lint ou build n'a été exécutée durant cette revue (`no-code`).

### Décisions non résolues (`decision-needed` — ne pas deviner)

- **`F1` (Bloquant / `high`)** : générer `.openbot/deploy.toml` et les workflows CI de migration preview/prod uniquement après arbitrage humain sur les 3 questions d'`ob-ci-init` recopiées dans la section `## Questions`.
- **`F12` (`low`)** : choix entre conserver `.github/workflows/ci.yml` tel quel (recommandé pour préserver `ob-ci-check: PASS` et le check-run `ci` sur `push` attendu par `ob-ship`) ou ajuster `concurrency.group`.

### Correctifs recommandés (`patch` — non bloquants)

1. **`F2` — Couverture réelle de `OB_MIGRATION_FILES` et de l'ordre multi-fichiers (`scripts/ob-migrate.ts:28-41, 155-166`, `src/__tests__/integration/ob-migrate.test.ts:37-42, 85-134`)** :
   - *Défaut* : `OB_MIGRATION_FILES` n'est exercé qu'en no-op sur un fichier déjà appliqué et aucun test CLI n'exécute 2 migrations ou plus dans une même invocation.
   - *Résultat attendu* : tester `resolveFiles([], 'scripts/a.ts\r\n\nscripts/b.ts\nscripts/a.ts\n')` en unitaire, et ajouter un test CLI appliquant 2 migrations en attente (`m1`, `m2`) via `OB_MIGRATION_FILES` en vérifiant leur exécution dans l'ordre, leur présence dans `_ob_migrations`, puis leur saut au 2e passage.
   - *Vérification* : `npx vitest run src/__tests__/integration/ob-migrate.test.ts`.
2. **`F3` — Couverture nominale de `OB_ENV_MIGRATE_URL` / `OB_ENV_TOKEN` et propagation d'`authToken` (`scripts/ob-migrate.ts:55-80, 129-153`, `src/__tests__/integration/ob-migrate.test.ts`)** :
   - *Défaut* : la branche `authToken !== undefined` et la transmission des variables personnalisées `OB_ENV_*` dans `childEnv` ne sont jamais exécutées.
   - *Résultat attendu* : vérifier en unitaire que `resolveDbConfig` retourne `{ url, authToken }` trimmés pour `OB_ENV_MIGRATE_URL` + `OB_ENV_TOKEN`, et vérifier en CLI que le sous-processus reçoit `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `DATABASE_AUTH_TOKEN` et les variables personnalisées.
   - *Vérification* : `npx vitest run src/__tests__/integration/ob-migrate.test.ts`.
3. **`F4` — Couverture des conflits concurrents sur `_ob_migrations` (`scripts/ob-migrate.ts:87-90, 162-181`, `src/__tests__/integration/ob-migrate.test.ts`)** :
   - *Défaut* : `isUniqueConstraintError` et le bloc `catch` de l'`INSERT` ne sont jamais exercés.
   - *Résultat attendu* : ajouter des tests CLI où le script de migration insère lui-même sa ligne dans `_ob_migrations` avant de quitter (une fois avec le même `sha256` → succès, une fois avec un `sha256` différent → échec `/Conflit concurrent sur _ob_migrations/`).
   - *Vérification* : `npx vitest run src/__tests__/integration/ob-migrate.test.ts`.
4. **`F5` — Couverture de l'arrêt sur échec d'une migration (`scripts/ob-migrate.ts:155-166`, `src/__tests__/integration/ob-migrate.test.ts`)** :
   - *Défaut* : aucun test n'exécute une migration qui échoue pendant `execFileSync`.
   - *Résultat attendu* : passer `[failingM1, m2]` en CLI et vérifier que `ob:migrate` échoue, n'enregistre ni `failingM1` ni `m2` dans `_ob_migrations`, et n'exécute pas `m2`.
   - *Vérification* : `npx vitest run src/__tests__/integration/ob-migrate.test.ts`.
5. **`F6` — Garde concurrente `duplicate column name` dans `scripts/add-vehicle-test.ts:21-53`** :
   - *Défaut* : deux exécutions concurrentes passant `PRAGMA table_info` font échouer la seconde sur `ALTER TABLE`.
   - *Résultat attendu* : intercepter l'erreur `duplicate column name` lors de `ALTER TABLE` (tout en conservant la vérification `PRAGMA table_info` finale).
   - *Vérification* : `npx vitest run src/__tests__/integration/add-vehicle-test.test.ts`.
6. **`F7` — Canonisation des chemins dans `normalizeMigrationPath` (`scripts/ob-migrate.ts:17-26`)** :
   - *Défaut* : un chemin absolu et un chemin relatif vers le même fichier produisent deux clés distinctes dans `_ob_migrations`.
   - *Résultat attendu* : relativiser par rapport à `process.cwd()` en POSIX canonique (et rejeter les chemins non-script / hors dépôt si souhaité).
   - *Vérification* : tests unitaires et CLI dans `src/__tests__/integration/ob-migrate.test.ts`.
7. **`F8` — Rejet complet des URL SQLite en mémoire (`scripts/ob-migrate.ts:67-71`)** :
   - *Défaut* : `file:mig?mode=memory` et `FILE::memory:` contournent la garde `:memory:`.
   - *Résultat attendu* : rejeter de façon insensible à la casse `:memory:`, `file::memory:` et `[?&]mode=memory(?:&|$)`.
   - *Vérification* : test unitaire dans `src/__tests__/integration/ob-migrate.test.ts`.
8. **`F9` — Durcissement CLI de `scripts/add-vehicle-test.ts:66-89`** :
   - *Défaut* : drapeaux inconnus ignorés (ex. `--env .env.preview` cible `.env`, `--aply` fait un dry-run exit 0) et `TURSO_DATABASE_URL`/`TURSO_AUTH_TOKEN` non trimmés.
   - *Résultat attendu* : supporter `--env <fichier>` (ou rejeter explicitement tout drapeau inconnu autre que `--apply`), trimmer `TURSO_DATABASE_URL` et `TURSO_AUTH_TOKEN`, et échouer vite si une URL distante manque de jeton.
   - *Vérification* : tests CLI dans `src/__tests__/integration/add-vehicle-test.test.ts`.
9. **`F13` — Cas limites mineurs dans `scripts/ob-migrate.ts:28-41, 55-80`** :
   - *Défaut* : `urlVar ?? 'DATABASE_URL'` / `tokenVar ?? 'DATABASE_AUTH_TOKEN'` gardent `""` sur chaîne blanche ; `cliFiles.length > 0` replie sur `OB_MIGRATION_FILES` sur argument CLI blanc ; `http://localhost:8080` sans jeton refusé.
   - *Résultat attendu* : utiliser `||`, tester `argv.length > 0` avant le repli `OB_MIGRATION_FILES`, et autoriser les URL locales `http://localhost` / `http://127.0.0.1` sans jeton si pertinent.
   - *Vérification* : `npx vitest run src/__tests__/integration/ob-migrate.test.ts`.
10. **`F14` — Remontée des détails Zod (`data.details`) dans les trois modales (`AddVehicleModal.tsx:136`, `EditIdentityModal.tsx:57`, `EditVehicleModal.tsx:178`)** :
    - *Défaut* : seul `data.error` est affiché sur HTTP `400`.
    - *Résultat attendu* : afficher le détail de validation (`data.details`) lorsqu'il est présent, sinon `data.error`.
    - *Vérification* : tests composants des modales véhicule.
11. **`F15` — Documentation et compléments de tests (`CLAUDE.md`, JSDoc, `vehicleTypes.test.ts`, `ob-migrate.test.ts`)** :
    - *Défaut* : `scripts/add-vehicle-test.ts` (et `ob:migrate`) absents de `CLAUDE.md`, `test` absent de 4 JSDoc et de `vehicleTypes.test.ts`, aucun test `ob:migrate` → `scripts/add-vehicle-test.ts`.
    - *Résultat attendu* : enregistrer la migration dans `CLAUDE.md`, aligner les JSDoc et `vehicleTypes.test.ts`, et ajouter un cas bout-en-bout `ob:migrate` exécutant `scripts/add-vehicle-test.ts`.
    - *Vérification* : `npx vitest run src/__tests__/unit/vehicleTypes.test.ts src/__tests__/integration/ob-migrate.test.ts`.

### Points reportés (`defer` — hors périmètre de cette PR)

- **`F10` (`medium`)** : `src/components/vehicle/modals/AddVehicleModal.tsx:41, 52-80` — non-réinitialisation de `metadata` à la réouverture d'`AddVehicleModal` (préexistant pour toutes les métadonnées).
- **`F11` (`medium`)** : `src/app/vehicles/[id]/VehicleDetailGrid.tsx:90` — bouton d'édition `VehicleIdentityCard` visible en vue globale multi-UL (`isDtView`) (préexistant, API protégée en `404`).

---

## Conclusion

**à corriger** — Les critères fonctionnels 1 à 6, les limites de la story et le motif technique `ob-ship` (job `ci` nommé exactement `ci` en `03116a0`, graphe mis à jour par `ob-graph` en `0c90460`) sont conformes. Toutefois, le constat bloquant **`F1`** reste ouvert : la PR ajoute la migration `scripts/add-vehicle-test.ts` (requise avant déploiement sous peine de HTTP `500` sur `POST /api/vehicles` et `PATCH /api/vehicles/[id]`) alors que `.openbot/deploy.toml` est absent et que la CI de la branche ne l'applique ni en preview ni en prod (3 questions `ob-ci-init` en attente d'arbitrage humain). Les compléments de tests et durcissements non bloquants sur `scripts/ob-migrate.ts`, `scripts/add-vehicle-test.ts`, les modales et la documentation (`F2`–`F9`, `F12`–`F15`) sont également consignés pour la PR.

Bloquant : oui
