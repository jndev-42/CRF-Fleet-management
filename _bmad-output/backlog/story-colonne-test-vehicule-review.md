# Rapport de revue — Afficher et renseigner le champ facultatif « test » sur la fiche véhicule

- **Dépôt** : `jndev-42/CRF-Fleet-management`
- **Branche** : `feature/issue-209`
- **Story** : `_bmad-output/backlog/story-colonne-test-vehicule.md` (issue `#209`)
- **Base comparée (`origin/main`)** : `1cb9db4e7a9d344d33bda5ace739d4a8fc6372a2`
- **Commit relu (`HEAD`)** : `516324f4009d4390452fc06e9dba7be5cbd85d63` (commit d'implémentation : `f4776ac8de06c9027381987bf1aa2c6b09a58bd5`)
- **Mode** : `bmad-code-review` en mode `no-code` (inspection statique seule, sans modification du code relu ni exécution de tests) et sans questions (`interactive=false`)
- **Lentilles exécutées** : `blind-hunter`, `edge-case-hunter`, `verification-gap`, `intent-alignment` (aucune lentille en échec)

## Hypothèses (mode sans questions)

- Le commit `3324fd2` (`BMAD mis à jour … (ob-bmad)`) ne touche que `.agents/` et `_bmad/` (vérifié séparément via `git show --stat 3324fd2`) ; le diff soumis aux 4 lentilles couvre les 19 fichiers fonctionnels, scripts, tests et CI modifiés par la branche.
- En mode `no-code` selon les instructions permanentes de Reviewer, aucun fichier hors du présent rapport n'est modifié (ni le plan ni `deferred-work.md`).

## Déploiement et CI

`ob-ci-check: PASS (ci seul, sans deploy.toml)`

## Questions

- ob-ci-init: question : script ob:migrate (exécutant à journal) : quel glob de fichiers de migration (relatif à la racine, ex. scripts/migrations/*.sql) ? relance `ob-ci-init --migrations '<glob>' <worktree>`
- ob-ci-init: question : [db] env_url : plusieurs noms lus par le code (TURSO_DATABASE_URL, TURSO_DEMO_DATABASE_URL) : lequel porte l'URL de la base que lit l'app ? (à écrire dans [db] de deploy.toml)
- ob-ci-init: question : [db] env_token : plusieurs noms lus par le code (TURSO_AUTH_TOKEN, TURSO_DEMO_AUTH_TOKEN) : lequel porte le jeton de la base ? (à écrire dans [db] de deploy.toml)

### Gardes CI, graphe, sécurité et déploiement

- **`.github/workflows/`** : seul `.github/workflows/ci.yml` est complété (retrait de `branches: [main]` sur `push` et ajout du job agrégateur `ci` avec `needs: [lint, test, build]`) — pas de réécriture/remplacement complet, job `ci` présent, `ob-ci-check` rend `PASS (ci seul, sans deploy.toml)`.
- **`graphify-out/graph.json`** : aucun commit sur la branche (`git log origin/main..HEAD -- graphify-out/` vide).
- **`.github/CODEOWNERS`** : absent / non modifié.
- **Secrets** : aucun jeton ni secret détecté dans le diff.
- **Migration et compatibilité ascendante** : la migration `scripts/add-vehicle-test.ts` est purement additive (`ALTER TABLE "Vehicle" ADD COLUMN "test" TEXT`, nullable) et ne casse pas le code de `origin/main`. **En revanche**, la PR ajoute une migration (`scripts/add-vehicle-test.ts`) indispensable au fonctionnement de `POST /api/vehicles` et `PATCH /api/vehicles/[id]` alors que la CI de la branche ne l'applique ni en preview ni en prod (**absence de `.openbot/deploy.toml`** suite aux 3 questions d'`ob-ci-init --dry-run`) — **constat bloquant F1**.

## Corrections demandées

Aucun motif enregistré (`ob-guard reason "jndev-42/CRF-Fleet-management" 209`).

---

## Synthèse du triage `bmad-code-review`

> **Code review complete.** 2 `decision-needed`, 11 `patch`, 1 `defer`, 2 rejected.

### 1. Décisions requises (`decision-needed`)

1. **[F1 — Bloquant / `high`]** `scripts/add-vehicle-test.ts`, `.github/workflows/ci.yml`, `.openbot/deploy.toml` (absent) — **Migration ajoutée non appliquée par la CI en preview et en prod** (`blind-hunter`)
   - **Problème** : la PR ajoute la migration `scripts/add-vehicle-test.ts` et des requêtes SQL (`POST /api/vehicles` ligne 440, `PATCH /api/vehicles/[id]`) qui référencent explicitement `Vehicle.test` (erreur HTTP `500` sans la colonne), mais aucun `.openbot/deploy.toml` ni workflow CI (`preview-db`, `prod-migrate`) n'exécute cette migration. `ob-ci-init --dry-run` s'arrête avec 3 questions ouvertes (`--migrations`, `[db] env_url`, `[db] env_token`). Selon les règles Reviewer, toute migration que la CI de la branche n'applique pas en preview et en prod (dont l'absence de `.openbot/deploy.toml`) est bloquante.
   - **Options** :
     - Option 1 : Répondre aux 3 questions d'`ob-ci-init` (`--migrations`, `[db] env_url`, `[db] env_token`), générer `.openbot/deploy.toml` et les workflows de migration preview/prod via `ob-ci-init`, puis vérifier `ob-ci-check: PASS`.
     - Option 2 : Retirer le changement de schéma / déploiement de cette PR jusqu'à la configuration de `.openbot/deploy.toml` sur le dépôt.
   - **Recommandé** : Option 1 — assure l'exécution automatique de `scripts/add-vehicle-test.ts` avant déploiement en preview et en prod et supprime le risque de régression HTTP `500`.

2. **[F11 — `low`]** `.github/workflows/ci.yml:3-12` — **Exécutions CI en double sur les push de branche avec PR ouverte** (`blind-hunter+edge-case-hunter`)
   - **Problème** : le retrait de `branches: [main]` sous `on.push` combiné à `concurrency.group: ci-${{ github.workflow }}-${{ github.ref }}` déclenche deux runs CI parallèles (un pour `push` sur `refs/heads/...`, un pour `pull_request` sur `refs/pull/.../merge`) à chaque push sur une branche ayant une PR ouverte.
   - **Options** :
     - Option 1 : Conserver `ci.yml` tel quel afin de préserver la conformité `ob-ci-check: PASS` en attendant le gabarit généré par `ob-ci-init`.
     - Option 2 : Adapter `concurrency.group` sur `github.head_ref || github.ref` après vérification de compatibilité avec `ob-ci-check`.
   - **Recommandé** : Option 1 — évite toute divergence avec `ob-ci-check` avant génération complète de la CI.

### 2. Correctifs recommandés (`patch`)

1. **[F2 — `high`]** `scripts/ob-migrate.ts:29-30` — **Repli silencieux sur `DATABASE_URL` / `DATABASE_AUTH_TOKEN` quand `OB_ENV_MIGRATE_URL` ou `OB_ENV_TOKEN` désigne une variable absente** (`blind-hunter+edge-case-hunter`)
   - L'expression `(urlVar ? process.env[urlVar] : undefined) || process.env.DATABASE_URL` (et son pendant pour `authToken`) replie sur `DATABASE_URL`/`DATABASE_AUTH_TOKEN` au lieu d'échouer lorsque la variable explicitement nommée par `OB_ENV_MIGRATE_URL`/`OB_ENV_TOKEN` est vide ou absente, risquant de migrer la mauvaise base ou d'apparier URL et jeton de deux bases distinctes.
2. **[F3 — `high`]** `scripts/add-vehicle-test.ts:80-81` — **Garde `isDirectRun` fragile pouvant sortir `0` sans exécuter la migration** (`blind-hunter+edge-case-hunter`)
   - `import.meta.url === pathToFileURL(process.argv[1]).href` renvoie `false` si `process.argv[1]` passe par un symlink ou est invoqué sans extension `.ts` sous `tsx`. Le script sortirait `0` sans exécuter `main()`, et `scripts/ob-migrate.ts:107-114` enregistrerait la migration dans `_ob_migrations` sans avoir ajouté la colonne `Vehicle.test`.
3. **[F4 — `medium`]** `scripts/ob-migrate.ts:13-119`, `package.json:23` — **Absence totale de tests pour l'exécutant `scripts/ob-migrate.ts`** (`blind-hunter+verification-gap`)
   - Aucun test ne couvre le no-op sans arguments, `OB_MIGRATION_FILES`, la journalisation `_ob_migrations`, le rejet d'un fichier déjà appliqué dont le sha256 a changé (avant exécution des fichiers suivants) ni les erreurs d'URL/jeton manquant.
4. **[F5 — `medium`]** `src/__tests__/integration/vehicles.test.ts:42, 940-965`, `scripts/add-vehicle-test.ts:63-86` — **Test de migration contournant l'entrée CLI (`npx tsx`) et `isDirectRun`** (`verification-gap`)
   - Le test importe `migrateVehicleTest()` directement sur `:memory:` au lieu d'exécuter `npx tsx scripts/add-vehicle-test.ts` (dry-run, `--apply`, second `--apply`, `TURSO_DATABASE_URL` manquante) sur une base temporaire `file:`, contrairement aux autres tests de migration du dépôt (`add-user-fleet-view-preference.test.ts`).
5. **[F6 — `medium`]** `scripts/ob-migrate.ts:71-88` — **Chemins non normalisés et doublons non dédupliqués dans un même lot** (`blind-hunter+edge-case-hunter`)
   - `./scripts/add-vehicle-test.ts` et `scripts/add-vehicle-test.ts` sont traités comme deux noms distincts dans `_ob_migrations` (contournement de l'idempotence et du contrôle sha256), et passer deux fois le même fichier dans un appel provoque deux exécutions suivies d'une erreur `PRIMARY KEY`.
6. **[F7 — `medium`]** `scripts/ob-migrate.ts:90-98`, `scripts/add-vehicle-test.ts:15` — **Fuite de jetons ambiants dans `childEnv` sur base locale et effet de bord global `import "dotenv/config"`** (`blind-hunter+edge-case-hunter`)
   - Quand `authToken === undefined` (base locale `file:`), `childEnv` conserve `TURSO_AUTH_TOKEN`/`DATABASE_AUTH_TOKEN` de `process.env`. En parallèle, `import "dotenv/config"` au niveau module dans `scripts/add-vehicle-test.ts` charge `.env` dès l'import (y compris lors des tests Vitest) et affaiblit l'isolation sans `.env` d'`ob-migrate.ts`.
7. **[F8 — `medium`]** `scripts/add-vehicle-test.ts:72-78` — **Client libSQL non fermé (`db.close()`) dans `main()`** (`blind-hunter+edge-case-hunter`)
   - `main()` ne ferme pas le client créé par `createClient(...)` dans un bloc `finally`.
8. **[F9 — `medium`]** `scripts/ob-migrate.ts:38-39` — **`:memory:` accepté alors que les migrations s'exécutent dans un sous-processus isolé** (`edge-case-hunter`)
   - `isLocalFile` autorise `url === ':memory:'`, mais le sous-processus `execFileSync` ouvre une base en mémoire distincte, rendant les DDL invisibles au processus parent.
9. **[F10 — `medium`]** `scripts/ob-migrate.ts:106-115` — **Absence de garde sur les exécutions concurrentes et séparation d'arguments `tsx`** (`blind-hunter+edge-case-hunter`)
   - Deux exécutions concurrentes d'`ob:migrate` échouent sur collision `PRIMARY KEY` sur `_ob_migrations`, et un nom de fichier commençant par `-` passé à `tsx` sans garde serait interprété comme drapeau CLI.
10. **[F12 — `low`]** `scripts/add-vehicle-test.ts:22-25`, `scripts/ob-migrate.ts:107-110` — **Durcissement mineur des scripts (table `"Vehicle"` absente en dry-run et `stdio`/`timeout` sur `execFileSync`)** (`blind-hunter+edge-case-hunter`)
    - `PRAGMA table_info("Vehicle")` renvoie 0 ligne si la table `"Vehicle"` n'existe pas, produisant un faux plan `ALTER TABLE` en dry-run ; dans `ob-migrate.ts`, `execFileSync` hérite de `stdin` et n'impose aucun `timeout`.
11. **[F13 — `low`]** `src/components/vehicle/VehicleIdentityCard.tsx:35`, `src/__tests__/integration/vehicles.test.ts:918-919`, `src/__tests__/components/{AddVehicleModal,EditVehicleModal,EditIdentityModal}.test.tsx` — **Affichage défensif `vehicle.test?.trim() || '—'` et tests de cas limites complémentaires** (`blind-hunter+intent-alignment`)
    - `vehicle.test?.trim() || '—'` évite d'afficher du blanc si une valeur composée d'espaces existait en base ; des tests complémentaires peuvent couvrir le corps d'erreur/non-insertion du `POST` 400, une valeur non-chaîne, le `POST` 403 sans droit, `test: ''` dans `VehicleIdentityCard`, et une saisie d'espaces seuls dans `AddVehicleModal`/`EditVehicleModal`.

### 3. Reportés (`defer`)

1. **[F14 — `low`]** `src/components/vehicle/modals/AddVehicleModal.tsx:52-80` — **Non-réinitialisation de `metadata` à la réouverture d'`AddVehicleModal`** (`blind-hunter`) — *deferred: comportement préexistant pour l'ensemble des métadonnées véhicule (`brand`, `model`, `seats`, `insurance`, `bausSerialNumber`), hors périmètre de la story.*

### 4. Rejetés (`Rejected`)

- **R11** (`blind-hunter`, `VehicleMetadataFields.tsx:115-122`) : `false` sur la collision d'ID (les modales sont mutuellement exclusives et rendent `null` lorsqu'elles sont fermées) ; `low` non retenu sur `type="text"` / `maxLength={255}` (identique à tous les champs voisins et conforme à l'architecture).
- **R29** (`intent-alignment`, `VehicleMetadataFields.tsx:119`) : `false` — le plafond `maxLength={255}` côté UI couplé au rejet Zod/API explicite (`'Test : 255 caractères maximum'`) correspond exactement à la note d'architecture et aux autres champs de métadonnées.
- **R30** (`intent-alignment`, `.github/workflows/ci.yml`, `package.json`, `scripts/ob-migrate.ts`, `src/lib/mcp/schemas.generated.ts`) : `false` — `schemas.generated.ts` est requis par le test `mcp-catalog` du dépôt, et l'outillage CI/`ob:migrate` relève des conventions CI OpenBot (l'absence de câblage CI de la migration étant traitée dans F1).

---

## Couverture des critères et limites de la story

| Critère / Limite | Statut | Vérification par inspection |
| --- | --- | --- |
| 1. Affichage valeur renseignée dans carte « Identification » (`Test`) | Couvert | `GET /api/vehicles/[id]` (`route.ts:188`), `VehicleIdentityCard.tsx:35`, test `EditIdentityModal.test.tsx:27-31` |
| 2. Affichage « — » si vide ou absent, sans erreur | Couvert | `VehicleIdentityCard.tsx:35` (`vehicle.test \|\| '—'`), tests `EditIdentityModal.test.tsx:33-40` (amélioration mineure `F13` pour espaces seuls) |
| 3. Création avec ou sans valeur (`≤ 255`, trim, vide/espaces → `null`) | Couvert | `vehicleMetadataFields.test`, `POST /api/vehicles` (`route.ts:440-499`), `VehicleMetadataFields.tsx:38,113-124`, tests `vehicles.test.ts:866-892` et `AddVehicleModal.test.tsx:281-312` |
| 4. Modification et effacement depuis la fiche, persistance après rechargement | Couvert | `PATCH /api/vehicles/[id]` via `vehicleMetadataFields`, `EditIdentityModal.tsx:33`, `EditVehicleModal.tsx:28`, tests `vehicles.test.ts:894-938`, `EditIdentityModal.test.tsx:101-120`, `EditVehicleModal.test.tsx:484-514` |
| 5. Refus `> 255` caractères avec message explicite, base inchangée | Couvert | `optionalText(255, 'Test')` → `'Test : 255 caractères maximum'` (HTTP 400), tests `vehicles.test.ts:859-863, 909-919` |
| 6. Contrôle des droits d'écriture (UI lecture seule + refus API) | Couvert | `VehicleDetailGrid.tsx:90` (`canManageVehicles`), `PATCH` garde `canManageVehicles` → `403`, test `vehicles.test.ts:921-926` |
| 7. Migration additive et idempotente sur bases existantes | Partiel (câblage CI bloquant) | Script `scripts/add-vehicle-test.ts` + `scripts/setup-dev.ts:340` + `src/__tests__/integration/setup.ts:69` en place, mais **non appliquée par la CI (F1)** et garde `isDirectRun` / tests CLI à corriger (F3, F5) |
| Limites (autres champs Identification, vue liste/tableau, QR public, UL/DT, réservations, trajets, entretien) | Respectées | Aucune fuite de `test` dans `GET /api/vehicles`, `fleetTable`, `/api/qr/[token]/vehicle`, ni régression sur les autres champs/flux ; catalogue MCP (`src/lib/mcp/schemas.generated.ts`) aligné |

*Critères non entièrement tenus* : exécution automatisée de la migration par la CI en preview/prod (**F1**, bloquant) et vérification réelle de la suite de tests/lint/build (non exécutée localement faute de `node`/`npm` dans l'environnement et hors périmètre d'une revue `no-code`).

---

## Bloc de reprise pour agent de développement (`handoff`)

- **Base comparée (`origin/main`)** : `1cb9db4e7a9d344d33bda5ace739d4a8fc6372a2`
- **Commit relu (`HEAD`)** : `516324f4009d4390452fc06e9dba7be5cbd85d63`
- **Note** : aucune commande de test, lint ou build n'a été exécutée durant cette revue (`no-code`).

### Correctifs à appliquer (`patch`)

1. **`F2` — Résolution stricte de la configuration base dans `scripts/ob-migrate.ts:25-46`** :
   - *Défaut* : `resolveDbConfig()` utilise `||` vers `DATABASE_URL` / `DATABASE_AUTH_TOKEN` même quand `OB_ENV_MIGRATE_URL` / `OB_ENV_TOKEN` nomme explicitement une variable absente ou vide.
   - *Résultat attendu* : lorsque `OB_ENV_MIGRATE_URL` (resp. `OB_ENV_TOKEN`) est défini, lire uniquement cette variable et échouer si elle est absente/vide, sans repli sur `DATABASE_URL` (resp. `DATABASE_AUTH_TOKEN`).
   - *Vérification* : test d'intégration vérifiant l'échec quand `OB_ENV_MIGRATE_URL=TURSO_DATABASE_URL` est défini sans `TURSO_DATABASE_URL` alors que `DATABASE_URL` est défini.
2. **`F3` — Garde d'exécution directe fiable dans `scripts/add-vehicle-test.ts:80-86`** :
   - *Défaut* : `import.meta.url === pathToFileURL(process.argv[1]).href` peut être faux avec un lien symbolique ou un appel `tsx` sans extension `.ts`, sortant `0` sans migrer.
   - *Résultat attendu* : comparer les chemins canoniques résolus (`realpathSync(fileURLToPath(import.meta.url))` contre `realpathSync(process.argv[1])`, en tolérant les résolutions de chemin de `tsx`) afin que toute invocation directe exécute `main()`.
   - *Vérification* : test CLI exécutant `npx tsx scripts/add-vehicle-test.ts --apply` (y compris via chemin relatif et lien symbolique) et confirmant l'ajout de la colonne `Vehicle.test`.
3. **`F4` — Tests d'intégration de `scripts/ob-migrate.ts`** :
   - *Défaut* : aucun test ne couvre l'exécutant `ob:migrate` (`scripts/ob-migrate.ts`, `package.json:23`).
   - *Résultat attendu* : ajouter une suite `src/__tests__/integration/ob-migrate.test.ts` exécutant `npx tsx scripts/ob-migrate.ts` sur une base temporaire `file:` et couvrant : no-op sans arguments, exécution ciblée par arguments CLI et `OB_MIGRATION_FILES`, journalisation `_ob_migrations` et saut idempotent, rejet d'une migration modifiée (sha256 différent) avant toute migration suivante, échec sur URL/jeton manquant.
   - *Vérification* : `npx vitest run src/__tests__/integration/ob-migrate.test.ts` au vert en CI.
4. **`F5` — Test CLI en sous-processus pour `scripts/add-vehicle-test.ts`** :
   - *Défaut* : `src/__tests__/integration/vehicles.test.ts:940-965` appelle `migrateVehicleTest()` directement en mémoire sans exercer l'entrée CLI.
   - *Résultat attendu* : ajouter un test d'intégration en sous-processus (`npx tsx scripts/add-vehicle-test.ts`) sur base SQLite temporaire `file:` (sur le modèle de `src/__tests__/integration/add-user-fleet-view-preference.test.ts`) vérifiant dry-run sans écriture, `--apply`, second `--apply` no-op et échec si `TURSO_DATABASE_URL` est absente.
   - *Vérification* : exécution Vitest en CI au vert.
5. **`F6` — Normalisation et déduplication des chemins dans `scripts/ob-migrate.ts:71-88`** :
   - *Défaut* : `./scripts/x.ts` et `scripts/x.ts` sont journalisés comme deux entrées distinctes, et un doublon dans le même lot provoque deux exécutions puis une erreur `PRIMARY KEY`.
   - *Résultat attendu* : normaliser les chemins en format POSIX relatif (`path.posix.normalize(...)`), dédupliquer dans le lot en conservant l'ordre d'apparition, et utiliser la clé normalisée dans `_ob_migrations`.
   - *Vérification* : couvert dans `src/__tests__/integration/ob-migrate.test.ts`.
6. **`F7` — Isolation d'environnement dans `scripts/ob-migrate.ts:90-104` et `scripts/add-vehicle-test.ts:15`** :
   - *Défaut* : `childEnv` laisse fuiter `TURSO_AUTH_TOKEN`/`DATABASE_AUTH_TOKEN` ambiants quand `authToken === undefined`, et `import "dotenv/config"` au niveau module pollue `process.env` à l'import et contourne l'isolation sans `.env`.
   - *Résultat attendu* : supprimer explicitement `DATABASE_AUTH_TOKEN`, `TURSO_AUTH_TOKEN` (et `OB_ENV_TOKEN`) de `childEnv` quand `authToken === undefined`, et ne charger `dotenv/config` dans `scripts/add-vehicle-test.ts` qu'en exécution directe hors CI (ou uniquement quand `TURSO_DATABASE_URL` n'est pas déjà injectée).
   - *Vérification* : test d'intégration avec `TURSO_AUTH_TOKEN` ambiant et base `file:`.
7. **`F8` — Fermeture du client libSQL dans `scripts/add-vehicle-test.ts:72-78`** :
   - *Défaut* : `main()` ne ferme pas `db`.
   - *Résultat attendu* : encapsuler `await migrateVehicleTest(db, apply)` dans `try { ... } finally { db.close(); }`.
   - *Vérification* : inspection + exécution CLI se terminant sans délai.
8. **`F9` — Refus de `:memory:` dans `scripts/ob-migrate.ts:38-39`** :
   - *Défaut* : `:memory:` est accepté bien que les sous-processus n'y partagent aucune base.
   - *Résultat attendu* : rejeter explicitement `:memory:` avec un message d'erreur clair (seul `file:` est valide en local).
   - *Vérification* : cas de test dans `src/__tests__/integration/ob-migrate.test.ts`.
9. **`F10` — Garde contre les collisions concurrentes et drapeaux CLI dans `scripts/ob-migrate.ts:106-115`** :
   - *Défaut* : pas de gestion d'une insertion concurrente sur `_ob_migrations`, ni de protection contre un nom de fichier commençant par `-`.
   - *Résultat attendu* : refuser un chemin commençant par `-` (ou le préfixer `./` / résoudre le chemin réel) et gérer proprement une collision `UNIQUE`/`PRIMARY KEY` sur `_ob_migrations` en re-vérifiant l'égalité du `sha256`.
   - *Vérification* : cas de test unitaire/intégration dans `ob-migrate.test.ts`.
10. **`F12` — Durcissement mineur des scripts (`scripts/add-vehicle-test.ts:22-25`, `scripts/ob-migrate.ts:107-110`)** :
    - *Défaut* : `PRAGMA table_info("Vehicle")` vide en cas de table absente et `execFileSync` sans fermeture de `stdin` ni `timeout`.
    - *Résultat attendu* : lever une erreur explicite si `cols.rows.length === 0` dans `migrateVehicleTest` ; passer `stdio: ['ignore', 'inherit', 'inherit']` et un `timeout` borné à `execFileSync`.
    - *Vérification* : test sur base vide sans table `"Vehicle"`.
11. **`F13` — Affichage défensif et tests complémentaires (`src/components/vehicle/VehicleIdentityCard.tsx:35`, tests API et composants)** :
    - *Défaut* : `vehicle.test || '—'` ne trimme pas d'éventuels espaces en base ; quelques cas limites de tests manquent (`POST` 400 body/DB, non-chaîne, `POST` 403, `test: ''` dans `VehicleIdentityCard`, espaces seuls en modale).
    - *Résultat attendu* : utiliser `vehicle.test?.trim() || '—'` dans `VehicleIdentityCard.tsx:35` et ajouter ces assertions ciblées.
    - *Vérification* : `npm test` en CI.

### Décisions non résolues (`decision-needed` — ne pas deviner)

- **`F1` (Bloquant)** : générer `.openbot/deploy.toml` et les workflows CI de migration preview/prod uniquement après réponse humaine aux 3 questions d'`ob-ci-init` recopiées dans la section `## Questions`.
- **`F11` (`low`)** : choix entre conserver `.github/workflows/ci.yml` tel quel (recommandé pour préserver `ob-ci-check: PASS`) ou ajuster `concurrency.group`.

### Points reportés (`defer` — hors périmètre de cette PR)

- **`F14` (`low`)** : `src/components/vehicle/modals/AddVehicleModal.tsx:52-80` — non-réinitialisation de `metadata` à la réouverture de la modale (préexistant pour toutes les métadonnées).

---

## Conclusion

**à corriger** — Le code fonctionnel du champ `test` (validation Zod, API `POST`/`GET`/`PATCH`, catalogue MCP, types, carte Identification, modales et respect des limites de la story) est propre et conforme aux critères fonctionnels 1 à 6. Cependant, la PR ajoute la migration `scripts/add-vehicle-test.ts` (nécessaire avant déploiement sous peine de HTTP `500` sur `/api/vehicles`) alors que la CI de la branche ne l'applique pas en preview ni en prod (absence de `.openbot/deploy.toml`, 3 questions `ob-ci-init` en suspens — **F1**), ce qui est bloquant. Par ailleurs, l'exécutant `scripts/ob-migrate.ts` et le point d'entrée CLI de `scripts/add-vehicle-test.ts` présentent des défauts à corriger (`F2`–`F10`, `F12`, `F13`) avant fusion.

Bloquant : oui
