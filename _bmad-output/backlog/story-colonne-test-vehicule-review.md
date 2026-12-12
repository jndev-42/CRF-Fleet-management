# Rapport de revue — Afficher et renseigner le champ facultatif « test » sur la fiche véhicule

- **Dépôt** : `jndev-42/CRF-Fleet-management`
- **Branche** : `feature/issue-209`
- **Story** : `_bmad-output/backlog/story-colonne-test-vehicule.md` (issue `#209`)
- **Base comparée (`origin/main`)** : `1cb9db4e7a9d344d33bda5ace739d4a8fc6372a2`
- **Commit relu (`HEAD`)** : `44bea4362662b12603066ef1b1020f6ab2684787` (correctifs ronde 2 : `5f80e94`, `7fc2b1e`, `44bea43` depuis la revue précédente `74c0be8`)
- **Mode** : `bmad-code-review` en mode `no-code` (inspection statique seule, sans modification du code relu ni exécution de tests) et sans questions (`interactive=false`)
- **Lentilles exécutées** : `blind-hunter`, `edge-case-hunter`, `verification-gap`, `intent-alignment` (aucune lentille en échec)

## Hypothèses (mode sans questions)

- Le commit `3324fd2` (`BMAD mis à jour … (ob-bmad)`) ne touche que `.agents/` et `_bmad/` (vérifié via `git show --name-only 3324fd2`) ; le diff soumis aux 4 lentilles couvre les 21 fichiers applicatifs, scripts, tests et CI modifiés par la branche par rapport à `origin/main`.
- En mode `no-code` selon les instructions permanentes de Reviewer, aucun fichier hors du présent rapport n'est modifié (ni le plan ni `deferred-work.md`).

## Suivi depuis la revue précédente (`74c0be8`)

- **Correctifs appliqués par Dev (`5f80e94`, `7fc2b1e`)** : tous les constats non bloquants `F2`–`F10`, `F12` et `F13` de la ronde 1 ont été traités (lecture stricte `OB_ENV_MIGRATE_URL`/`OB_ENV_TOKEN`, garde `isDirectRun` par `realpathSync`, suite `src/__tests__/integration/ob-migrate.test.ts`, suite CLI `src/__tests__/integration/add-vehicle-test.test.ts`, déduplication/normalisation POSIX, nettoyage des jetons ambiants dans `childEnv` + chargement paresseux de `dotenv/config`, `db.close()` dans `finally`, rejet de `:memory:`, rejet des chemins commençant par `-`, garde `cols.rows.length === 0`, `stdio`/`timeout` sur `execFileSync`, `vehicle.test?.trim() || '—'` et tests complémentaires).
- **Blocage persistant** : `F1` demeure non résolu faute de `.openbot/deploy.toml` et de câblage CI de la migration (les questions d'`ob-ci-init` nécessitant une décision humaine).

## Déploiement et CI

`ob-ci-check: PASS (ci seul, sans deploy.toml)`

## Questions

ob-ci-init: question : script ob:migrate (exécutant à journal) : quel glob de fichiers de migration (relatif à la racine, ex. scripts/migrations/*.sql) ? relance `ob-ci-init --migrations '<glob>' <worktree>`
ob-ci-init: question : [db] env_url : plusieurs noms lus par le code (TURSO_DATABASE_URL, TURSO_DEMO_DATABASE_URL) : lequel porte l'URL de la base que lit l'app ? (à écrire dans [db] de deploy.toml)
ob-ci-init: question : [db] env_token : plusieurs noms lus par le code (TURSO_AUTH_TOKEN, TURSO_DEMO_AUTH_TOKEN) : lequel porte le jeton de la base ? (à écrire dans [db] de deploy.toml)

### Gardes CI, graphe, sécurité et déploiement

- **`.github/workflows/`** : seul `.github/workflows/ci.yml` est complété (retrait de `branches: [main]` sur `push` et ajout du job agrégateur `ci` avec `needs: [lint, test, build]`) — pas de réécriture ni remplacement complet, job `ci` présent, `ob-ci-check` rend `PASS (ci seul, sans deploy.toml)`.
- **`graphify-out/graph.json`** : aucun commit sur la branche (`git log origin/main..HEAD -- graphify-out/` vide).
- **`.github/CODEOWNERS`** : absent / non modifié.
- **Secrets** : aucun jeton ni secret détecté dans le diff.
- **Exécutant `scripts/ob-migrate.ts`** : applique strictement la liste de fichiers reçue en arguments (ou `OB_MIGRATION_FILES`), n'applique rien sans argument (`files.length === 0`), et échoue avant toute exécution si une migration déjà journalisée dans `_ob_migrations` a un `sha256` différent. Aucun script `build`/`install` ni `vercel.json` ne lance de migration.
- **Migration et compatibilité ascendante** : `scripts/add-vehicle-test.ts` est purement additive (`ALTER TABLE "Vehicle" ADD COLUMN "test" TEXT`, nullable) et ne casse pas le code de `origin/main`. **En revanche**, la PR ajoute une migration (`scripts/add-vehicle-test.ts`) indispensable au fonctionnement de `POST /api/vehicles` et `PATCH /api/vehicles/[id]` alors que la CI de la branche ne l'applique ni en preview ni en prod (**absence de `.openbot/deploy.toml`** suite aux questions ouvertes d'`ob-ci-init --dry-run`) — **constat bloquant `F1`**.

## Corrections demandées

Aucun motif enregistré (`ob-guard reason "jndev-42/CRF-Fleet-management" 209`).

---

## Synthèse du triage `bmad-code-review`

> **Code review complete.** 2 `decision-needed`, 9 `patch`, 2 `defer`, 4 rejected.

### 1. Décisions requises (`decision-needed`)

1. **[F1 — Bloquant / `high`]** `scripts/add-vehicle-test.ts`, `.github/workflows/ci.yml`, `.openbot/deploy.toml` (absent) — **Migration ajoutée non appliquée par la CI en preview et en prod** (`blind-hunter`)
   - **Problème** : la PR ajoute la migration `scripts/add-vehicle-test.ts` ainsi que des requêtes SQL (`POST /api/vehicles`, `PATCH /api/vehicles/[id]`) qui référencent nommément `Vehicle.test` (erreur HTTP `500` sans la colonne), mais aucun `.openbot/deploy.toml` ni workflow CI (`preview-db`, `prod-migrate`) n'exécute cette migration. `ob-ci-init --dry-run` s'arrête avec 3 questions ouvertes (`--migrations`, `[db] env_url`, `[db] env_token`). Selon les règles Reviewer, toute migration que la CI de la branche n'applique pas en preview et en prod (dont l'absence de `.openbot/deploy.toml`) vaut `Bloquant : oui`.
   - **Options** :
     - Option 1 : Répondre aux questions d'`ob-ci-init` (`--migrations`, `[db] env_url`, `[db] env_token`), générer `.openbot/deploy.toml` et les workflows de migration preview/prod via `ob-ci-init`, puis vérifier `ob-ci-check: PASS`.
     - Option 2 : Reporter la fusion / le changement de schéma de cette PR jusqu'à ce que `.openbot/deploy.toml` soit configuré sur le dépôt.
   - **Recommandé** : Option 1 — garantit l'exécution automatique de `scripts/add-vehicle-test.ts` avant déploiement en preview et en prod et lève le blocage CI.

2. **[F10 — `low`]** `.github/workflows/ci.yml:3-12` — **Exécutions CI en double sur les push de branche avec PR ouverte** (`blind-hunter+edge-case-hunter`)
   - **Problème** : le retrait de `branches: [main]` sous `on.push` combiné à `concurrency.group: ci-${{ github.workflow }}-${{ github.ref }}` déclenche deux runs CI parallèles (`push` sur `refs/heads/...` et `pull_request` sur `refs/pull/.../merge`) à chaque push sur une branche ayant une PR ouverte (et sur les tags).
   - **Options** :
     - Option 1 : Conserver `ci.yml` tel quel afin de préserver la conformité `ob-ci-check: PASS` en attendant le gabarit généré par `ob-ci-init`.
     - Option 2 : Adapter `concurrency.group` sur `github.head_ref || github.ref` si compatible avec `ob-ci-check`.
   - **Recommandé** : Option 1 — évite toute divergence avec `ob-ci-check` avant génération complète de la CI.

### 2. Correctifs recommandés (`patch` — non bloquants)

1. **[F2 — `medium`]** `scripts/ob-migrate.ts:28-41`, `src/__tests__/integration/ob-migrate.test.ts:37-42, 85-134` — **Exécution via `OB_MIGRATION_FILES` masquée par un test no-op et couverture multi-fichiers/échec manquante** (`verification-gap+blind-hunter`)
   - Le seul passage utilisant `OB_MIGRATION_FILES` (`ob-migrate.test.ts:118-121`) fournit un fichier déjà appliqué (`relM1`), de sorte qu'ignorer totalement `OB_MIGRATION_FILES` passerait quand même tous les tests. De plus, le test nommé `'applique dans l\'ordre...'` n'exécute qu'un seul fichier (`m1.ts`) et aucun test ne vérifie qu'une migration en échec n'est pas journalisée dans `_ob_migrations` et bloque les suivantes.
2. **[F3 — `medium`]** `scripts/ob-migrate.ts:55-80, 135-153`, `src/__tests__/integration/ob-migrate.test.ts:49-72, 111-112, 172-173` — **Résolution d'`authToken` et propagation `childEnv` pour `OB_ENV_MIGRATE_URL` / `OB_ENV_TOKEN` non testées** (`verification-gap+blind-hunter`)
   - Les tests de `resolveDbConfig` ne couvrent que les rejets, et les tests CLI suppriment `OB_ENV_*` avec un jeton vide ; la branche `if (authToken !== undefined)` (`TURSO_AUTH_TOKEN`, `DATABASE_AUTH_TOKEN`, `childEnv[tokenVar]`, `childEnv[urlVar]`) utilisée en preview/prod Turso n'est jamais exercée.
3. **[F4 — `medium`]** `scripts/ob-migrate.ts:87-90, 162-181`, `scripts/add-vehicle-test.ts:48-53`, `src/__tests__/integration/ob-migrate.test.ts` — **Course concurrente sur `ALTER TABLE` non interceptée et gestion `isUniqueConstraintError` non testée** (`blind-hunter+verification-gap`)
   - `migrateVehicleTest()` (`add-vehicle-test.ts:50`) n'intercepte pas l'erreur SQLite `duplicate column name` en cas d'exécution concurrente entre `PRAGMA table_info` et `ALTER TABLE`, faisant échouer le sous-processus avant d'atteindre le bloc `catch` d'`ob-migrate.ts:167-181`. Par ailleurs, `isUniqueConstraintError` et la détection de conflit concurrent (`sha256` identique vs divergent) n'ont aucun test.
4. **[F5 — `medium`]** `scripts/ob-migrate.ts:17-26, 111-116` — **Normalisation incomplète des chemins (absolu vs relatif, traversée `../`)** (`blind-hunter+edge-case-hunter`)
   - `normalizeMigrationPath` applique `path.posix.normalize` sans relativiser par rapport à `process.cwd()` (`path.relative(process.cwd(), path.resolve(...))`) : passer le même script en absolu et en relatif produit deux clés `name` différentes dans `_ob_migrations`, contournant la déduplication, l'idempotence et le contrôle `sha256`.
5. **[F6 — `medium`]** `scripts/ob-migrate.ts:67-73` — **Contournement du rejet `:memory:` par `?mode=memory` ou casse `FILE::memory:`** (`edge-case-hunter+blind-hunter`)
   - La garde `url === ':memory:' || url.startsWith('file::memory:')` laisse passer `file:db?mode=memory` et `FILE::memory:`, laissant le sous-processus migrer une base mémoire isolée pendant que `_ob_migrations` journalise le succès.
6. **[F7 — `medium`]** `scripts/add-vehicle-test.ts:67-82` — **Drapeaux CLI inconnus ignorés et `TURSO_DATABASE_URL` / `TURSO_AUTH_TOKEN` non trimmés** (`blind-hunter+edge-case-hunter`)
   - Un drapeau mal orthographié (ex. `--aply`) exécute silencieusement un dry-run et sort `0` ; une variable `TURSO_DATABASE_URL` composée d'espaces contourne le contrôle d'absence et le chargement de `dotenv/config`, et `TURSO_AUTH_TOKEN` vide/paddé est passé tel quel à `createClient`.
7. **[F11 — `low`]** `scripts/ob-migrate.ts:32-41, 56-77`, `scripts/add-vehicle-test.ts:26-28` — **Cas limites mineurs dans les scripts de migration** (`edge-case-hunter+blind-hunter`)
   - `urlVar ?? 'DATABASE_URL'` / `tokenVar ?? 'DATABASE_AUTH_TOKEN'` affichent un nom vide lorsque `OB_ENV_MIGRATE_URL` ou `OB_ENV_TOKEN` vaut `""`/`"   "` (`||` requis) ; un argument CLI composé d'espaces replie sur `OB_MIGRATION_FILES` (`argv.length > 0` requis) ; `resolveDbConfig` rejette `http://localhost:8080` sans jeton (utilisé par `scripts/dev-db-init.ts`) ; `existing.has(name)` dans `add-vehicle-test.ts` est sensible à la casse contrairement aux noms de colonnes SQLite.
8. **[F12 — `low`]** `src/components/vehicle/modals/AddVehicleModal.tsx:135-136`, `EditIdentityModal.tsx:56-57`, `EditVehicleModal.tsx:178` — **Détails de validation Zod (`data.details`) non affichés dans les modales** (`blind-hunter+intent-alignment`)
   - Sur erreur HTTP `400`, les trois modales n'affichent que le message générique `data.error` (`'Données invalides'`) au lieu de remonter `data.details` (`'Test : 255 caractères maximum'`). Note : `<input maxLength={255}>` empêche la saisie > 255 côté navigateur, et ce comportement est commun aux champs existants.
9. **[F13 — `low`]** `src/__tests__/integration/{add-vehicle-test,ob-migrate,vehicles}.test.ts`, `src/lib/vehicleMetadata.ts:1-4`, `src/components/vehicle/modals/EditIdentityModal.tsx:18-22` — **Hygiène des tests et commentaires JSDoc** (`blind-hunter+intent-alignment`)
   - Dans `add-vehicle-test.test.ts:40-78`, les trois premiers tests mutent une base partagée (`beforeAll`) ; `ob-migrate.test.ts` ne vérifie pas l'exécution bout-en-bout sur le vrai `scripts/add-vehicle-test.ts` ; quelques cas limites API secondaires (`GET /api/vehicles/[id]` après effacement, `PATCH` avec `'   '`, `POST` avec 255 car. entourés d'espaces) et la liste des champs dans les JSDoc peuvent être complétés.

### 3. Reportés (`defer`)

1. **[F8 — `medium`]** `src/app/vehicles/[id]/VehicleDetailGrid.tsx:90`, `src/app/vehicles/[id]/page.tsx:293-304` — **Bouton d'édition `VehicleIdentityCard` visible en vue globale multi-UL (`isDtView`)** (`intent-alignment`) — *deferred: comportement préexistant sur `VehicleDetailGrid` (hors diff de cette PR, commun à tous les champs d'Identification ; l'API `PATCH` bloque déjà l'écriture en `404` via `isOutsideVehicleAccess`).*
2. **[F9 — `medium`]** `src/components/vehicle/modals/AddVehicleModal.tsx:52-80` — **Non-réinitialisation de `metadata` à la réouverture d'`AddVehicleModal`** (`blind-hunter+intent-alignment`) — *deferred: comportement préexistant pour l'ensemble des métadonnées véhicule (`brand`, `model`, `seats`, `insurance`, `bausSerialNumber`), hors périmètre de la story.*

### 4. Rejetés (`Rejected`)

- **R24 (part `maxLength={255}`)** (`intent-alignment`, `VehicleMetadataFields.tsx:119`) : `false` — le plafond `maxLength={255}` côté UI couplé au rejet Zod/API explicite (`'Test : 255 caractères maximum'`) correspond à la note d'architecture et à tous les champs texte voisins.
- **R26 (part absence de test E2E Playwright)** (`intent-alignment`) : `low` rejeté — les tests E2E Playwright relèvent du périmètre QA et sont hors capacité d'exécution locale ; la couverture unitaire, composant et intégration API répond aux contraintes de la story.
- **R27 (part `src/__tests__/setup.ts`)** (`intent-alignment`, `src/__tests__/setup.ts:51-67`) : `false` — schéma historique minimal n'incluant aucune des colonnes de métadonnées véhicule récentes (`brand`, `model`, `seats`, `insurance`, `bausSerialNumber`).
- **R28** (`intent-alignment`, `.github/workflows/ci.yml`, `package.json`, `scripts/ob-migrate.ts`, `src/lib/mcp/schemas.generated.ts`) : `false` — `schemas.generated.ts` est requis par le test `mcp-catalog` du dépôt, et `ci.yml`/`ob:migrate` relèvent des conventions CI OpenBot (le manque de câblage CI de la migration étant traité dans `F1`).

---

## Couverture des critères et limites de la story

| Critère / Limite | Statut | Vérification par inspection |
| --- | --- | --- |
| 1. Affichage valeur renseignée dans carte « Identification » (`Test`) | Couvert | `GET /api/vehicles/[id]` (`route.ts:188`), `VehicleIdentityCard.tsx:35`, test `EditIdentityModal.test.tsx:27-31` |
| 2. Affichage « — » si vide ou absent, sans erreur | Couvert | `VehicleIdentityCard.tsx:35` (`vehicle.test?.trim() \|\| '—'`), tests `EditIdentityModal.test.tsx:33-46` (`null`, `undefined`, `''`, `'   '`) |
| 3. Création avec ou sans valeur (`≤ 255`, trim, vide/espaces → `null`) | Couvert | `vehicleMetadataFields.test`, `POST /api/vehicles` (`route.ts:440-499`), `VehicleMetadataFields.tsx:38,113-124`, tests `vehicles.test.ts:866-892` et `AddVehicleModal.test.tsx:281-331` |
| 4. Modification et effacement depuis la fiche, persistance après rechargement | Couvert | `PATCH /api/vehicles/[id]` via `vehicleMetadataFields`, `EditIdentityModal.tsx:33`, `EditVehicleModal.tsx:28`, tests `vehicles.test.ts:894-938`, `EditIdentityModal.test.tsx:101-120`, `EditVehicleModal.test.tsx:484-514` |
| 5. Refus `> 255` caractères avec message explicite, base inchangée | Couvert | `optionalText(255, 'Test')` → `'Test : 255 caractères maximum'` (HTTP 400), tests `vehicles.test.ts:859-863, 909-929` |
| 6. Contrôle des droits d'écriture (UI lecture seule + refus API) | Couvert | `VehicleDetailGrid.tsx:90` (`canManageVehicles`), `POST`/`PATCH` garde `canManageVehicles` → `403`, test `vehicles.test.ts:929-936` (remarque préexistante `F8` sur `isDtView`) |
| 7. Migration additive et idempotente sur bases existantes | Partiel (câblage CI bloquant) | `scripts/add-vehicle-test.ts` + `scripts/setup-dev.ts:340` + `src/__tests__/integration/setup.ts:69` + test CLI `add-vehicle-test.test.ts` en place, mais **non appliquée par la CI en preview/prod (`F1`)** |
| Limites (autres champs Identification, vue liste/tableau, QR public, UL/DT, réservations, trajets, entretien) | Respectées | Aucune exposition de `test` dans `GET /api/vehicles`, `fleetTable`, `/api/qr/[token]/vehicle`, ni régression sur les autres champs/flux ; catalogue MCP (`src/lib/mcp/schemas.generated.ts`) aligné |

*Note sur le rapport QA (`_bmad-output/backlog/story-colonne-test-vehicule-qa.md`)* : le verdict QA signale `VERDICT: FAIL (exit 1)` sur 9 fichiers de test existants échouant sur `localStorage.clear()` en environnement local ; aucun de ces 9 fichiers n'est touché par cette branche et tous les fichiers de test de la story ont passé. Les tests n'ont pas été relancés dans cette revue (`no-code`).

---

## Bloc de reprise pour agent de développement (`handoff`)

- **Base comparée (`origin/main`)** : `1cb9db4e7a9d344d33bda5ace739d4a8fc6372a2`
- **Commit relu (`HEAD`)** : `44bea4362662b12603066ef1b1020f6ab2684787`
- **Note** : aucune commande de test, lint ou build n'a été exécutée durant cette revue (`no-code`).

### Décisions non résolues (`decision-needed` — ne pas deviner)

- **`F1` (Bloquant / `high`)** : générer `.openbot/deploy.toml` et les workflows CI de migration preview/prod uniquement après réponse humaine aux 3 questions d'`ob-ci-init` recopiées dans la section `## Questions`.
- **`F10` (`low`)** : choix entre conserver `.github/workflows/ci.yml` tel quel (recommandé pour préserver `ob-ci-check: PASS`) ou ajuster `concurrency.group`.

### Correctifs recommandés (`patch` — non bloquants)

1. **`F2` — Couverture réelle de `OB_MIGRATION_FILES`, ordre multi-fichiers et échec de sous-processus (`scripts/ob-migrate.ts:28-41`, `src/__tests__/integration/ob-migrate.test.ts:37-42, 85-134`)** :
   - *Défaut* : `OB_MIGRATION_FILES` n'est testé qu'avec un fichier déjà appliqué (no-op) ; le test d'ordre n'exécute qu'un seul fichier ; aucun test ne couvre un sous-processus en échec.
   - *Résultat attendu* : vérifier en test unitaire `resolveFiles([], 'a\r\n\nb\na')`, vérifier en CLI qu'une migration en attente fournie uniquement par `OB_MIGRATION_FILES` (avec plusieurs fichiers) s'exécute dans l'ordre et s'enregistre dans `_ob_migrations`, et qu'une migration en échec n'est pas enregistrée et stoppe le lot.
   - *Vérification* : `npx vitest run src/__tests__/integration/ob-migrate.test.ts`.
2. **`F3` — Couverture de la résolution d'`authToken` et de `childEnv` pour `OB_ENV_MIGRATE_URL` / `OB_ENV_TOKEN` (`scripts/ob-migrate.ts:55-80, 135-153`, `src/__tests__/integration/ob-migrate.test.ts`)** :
   - *Défaut* : la branche `authToken !== undefined` et la propagation des variables personnalisées `OB_ENV_*` ne sont jamais testées.
   - *Résultat attendu* : ajouter des tests unitaires nominaux sur `resolveDbConfig` et un test CLI avec `OB_ENV_MIGRATE_URL`/`OB_ENV_TOKEN` + jeton non vide vérifiant que le sous-processus reçoit `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `DATABASE_AUTH_TOKEN` et les variables personnalisées.
   - *Vérification* : `npx vitest run src/__tests__/integration/ob-migrate.test.ts`.
3. **`F4` — Garde concurrente `duplicate column name` dans `scripts/add-vehicle-test.ts:48-53` et tests de `isUniqueConstraintError` dans `src/__tests__/integration/ob-migrate.test.ts`** :
   - *Défaut* : deux exécutions concurrentes d'`add-vehicle-test.ts` peuvent échouer sur `ALTER TABLE` ; le bloc `catch` de conflit sur `_ob_migrations` (`ob-migrate.ts:167-181`) n'est pas testé.
   - *Résultat attendu* : ignorer l'erreur `duplicate column name` dans `migrateVehicleTest` (en conservant la vérification `PRAGMA table_info` finale), et ajouter des tests CLI dans `ob-migrate.test.ts` déclenchant le conflit `PRIMARY KEY` sur `_ob_migrations` avec `sha256` identique (succès) puis divergent (échec `/Conflit concurrent/`).
   - *Vérification* : `npx vitest run src/__tests__/integration/ob-migrate.test.ts src/__tests__/integration/add-vehicle-test.test.ts`.
4. **`F5` — Relativisation des chemins dans `normalizeMigrationPath` (`scripts/ob-migrate.ts:17-26`)** :
   - *Défaut* : un chemin absolu et un chemin relatif vers le même fichier produisent deux clés distinctes dans `_ob_migrations`.
   - *Résultat attendu* : normaliser par rapport à `process.cwd()` (et rejeter les traversées hors dépôt si souhaité) pour garantir une clé POSIX canonique unique.
   - *Vérification* : test unitaire et CLI dans `src/__tests__/integration/ob-migrate.test.ts`.
5. **`F6` — Rejet complet des URL SQLite en mémoire (`scripts/ob-migrate.ts:67-73`)** :
   - *Défaut* : `file:db?mode=memory` et `FILE::memory:` contournent la vérification.
   - *Résultat attendu* : rejeter de façon insensible à la casse `:memory:`, `file::memory:` et tout paramètre `[?&]mode=memory(?:&|$)`.
   - *Vérification* : test unitaire dans `src/__tests__/integration/ob-migrate.test.ts`.
6. **`F7` — Durcissement CLI de `scripts/add-vehicle-test.ts:67-82`** :
   - *Défaut* : drapeaux inconnus ignorés (ex. `--aply` → dry-run exit 0) et `TURSO_DATABASE_URL`/`TURSO_AUTH_TOKEN` non trimmés.
   - *Résultat attendu* : rejeter tout drapeau inconnu autre que `--apply`, trimmer `TURSO_DATABASE_URL` avant le repli `dotenv/config` et la validation, et normaliser `TURSO_AUTH_TOKEN?.trim() || undefined`.
   - *Vérification* : tests CLI dans `src/__tests__/integration/add-vehicle-test.test.ts`.
7. **`F11` — Cas limites mineurs (`scripts/ob-migrate.ts:32-41, 56-77`, `scripts/add-vehicle-test.ts:26-28`)** :
   - *Défaut* : `urlVar ?? 'DATABASE_URL'` / `tokenVar ?? 'DATABASE_AUTH_TOKEN'` laissent un nom vide sur chaîne blanche ; `cliFiles.length > 0` replie sur `OB_MIGRATION_FILES` si un arg CLI est blanc ; `http://localhost` sans jeton refusé ; `existing.has(name)` sensible à la casse.
   - *Résultat attendu* : utiliser `||`, tester `argv.length > 0`, autoriser les URL locales `http://localhost`/`http://127.0.0.1` si pertinent, et comparer `r.name` en minuscules.
   - *Vérification* : `npx vitest run src/__tests__/integration/ob-migrate.test.ts src/__tests__/integration/add-vehicle-test.test.ts`.
8. **`F12` — Remontée des détails Zod (`data.details`) dans les modales (`AddVehicleModal.tsx:135-136`, `EditIdentityModal.tsx:56-57`, `EditVehicleModal.tsx:178`)** :
   - *Défaut* : seul `data.error` est affiché sur erreur `400`.
   - *Résultat attendu* : afficher le premier message de `data.details` (ou concaténé) lorsqu'il est présent, sinon `data.error`.
   - *Vérification* : tests composants des modales véhicule.
9. **`F13` — Isolation des tests de migration, test bout-en-bout `ob:migrate` + `add-vehicle-test.ts`, cas limites API et JSDoc** :
   - *Défaut* : état mutable partagé dans `add-vehicle-test.test.ts`, pas de test exécutant `ob:migrate` sur `scripts/add-vehicle-test.ts`, quelques assertions API secondaires et JSDoc à compléter.
   - *Résultat attendu* : isoler les bases de test par cas dans `add-vehicle-test.test.ts`, ajouter un cas `ob:migrate` → `scripts/add-vehicle-test.ts`, et mettre à jour les commentaires JSDoc de métadonnées.
   - *Vérification* : `npx vitest run src/__tests__/integration/{ob-migrate,add-vehicle-test,vehicles}.test.ts`.

### Points reportés (`defer` — hors périmètre de cette PR)

- **`F8` (`medium`)** : `src/app/vehicles/[id]/VehicleDetailGrid.tsx:90` — bouton d'édition `VehicleIdentityCard` visible en vue lecture seule inter-UL (`isDtView`) (préexistant, API protégée en `404`).
- **`F9` (`medium`)** : `src/components/vehicle/modals/AddVehicleModal.tsx:52-80` — non-réinitialisation de `metadata` à la réouverture de la modale (préexistant pour toutes les métadonnées).

---

## Conclusion

**à corriger** — Tous les critères fonctionnels 1 à 6 et les limites de la story sont couverts proprement, et Dev a corrigé l'ensemble des constats `F2`–`F10`, `F12` et `F13` de la première revue. Toutefois, le constat bloquant **`F1`** reste ouvert : la PR ajoute la migration `scripts/add-vehicle-test.ts` (requise avant déploiement sous peine de HTTP `500` sur `/api/vehicles`) alors que `.openbot/deploy.toml` est absent et que la CI de la branche ne l'applique ni en preview ni en prod (3 questions `ob-ci-init` en attente d'arbitrage humain). Des compléments de tests et durcissements non bloquants sur `scripts/ob-migrate.ts` et `scripts/add-vehicle-test.ts` (`F2`–`F7`, `F11`–`F13`) sont également listés pour la PR.

Bloquant : oui
