---
title: "Renseigner le VIN facultatif à la création d'un véhicule"
type: feature
ticket: '1'
created: '2026-12-21'
status: done
baseline_revision: 'b7921d3521547111ee2c0c6bfa4d169b5f0181fc'
route: oneshot
route_source: auto
risk: low
review: 'none'
review_source: 'user'
lenses_ran: []
review_loop_iteration: 0
followup_review_recommended: false
context: []
warnings: []
deferred: []
---

<intent-contract>

## Intent

**Problem:** Lors de la création d'un véhicule, la modale « Ajouter un véhicule » ne propose pas de champ VIN et `POST /api/vehicles` force explicitement `vin` à `null` tout en omettant `vin` de la réponse `201`, obligeant les gestionnaires de flotte à repasser par la fiche véhicule pour saisir un VIN manuel.

**Approach:** Réutiliser `vinSchema` (`optionalText(32, 'VIN')`) dans `createVehicleSchema` de `POST /api/vehicles` pour persister `data.vin ?? null` et retourner `vin` dans la réponse `201`, ajouter un champ texte facultatif « VIN » (normalisé en majuscules, `maxLength={32}`, réinitialisé à chaque ouverture) directement dans `AddVehicleModal` (sans toucher `VehicleMetadataFields` ni `EditVehicleModal`), régénérer `src/lib/mcp/schemas.generated.ts` via `npm run mcp:catalog`, et mettre à jour les tests d'intégration et de composant.

</intent-contract>

## Implementation Notes

- Route `oneshot` choisie automatiquement : changement localisé et mécanique d'environ 25 lignes de code applicatif (route `POST /api/vehicles`, JSDoc `vinSchema`, champ `VIN` dans `AddVehicleModal`, régénération du catalogue MCP) sans migration de base de données ni impact sur les flux de connexion constructeur.
- Réponse utilisateur à la question Q1 (`ob-guard ask`, issue #210) : `Q1 : A — cr-chauffeur` (nom de la base de production Turso passé à `ob-ci-init --prod cr-chauffeur`).
- Exécutant de migrations ciblé `ob:migrate` (`scripts/ob-migrate.ts` + script `package.json`) ajouté conformément à la règle CI/CD pour Turso (le dépôt contient déjà des scripts `scripts/add-*.ts` sans outil de migration reconnu) : n'applique que les fichiers passés en arguments (ou `OB_MIGRATION_FILES`), journalise dans `_ob_migrations` (`name`, `sha256`, `applied_at`), échoue sans rien appliquer si une migration journalisée a changé ou si l'URL/jeton manque.

## CI/CD (`ob-ci-init` & `ob-ci-check`)

Commande exécutée : `ob-ci-init <worktree> --prod cr-chauffeur --migrations 'scripts/add-*.ts'` puis `ob-ci-check <worktree>` → `ob-ci-check: PASS (gabarit, avec deploy.toml)`.

### Hypothèses `ob-ci-init`
- `hypothèse : env_url = "TURSO_DATABASE_URL" : choisi parmi TURSO_DATABASE_URL, TURSO_DEMO_DATABASE_URL (les autres sont des noms de démo ou de test : DEMO, TEST, LOCAL, E2E, EXAMPLE), à relire dans la PR`
- `hypothèse : env_migrate_url = "TURSO_DATABASE_URL" (env_url) : aucun nom lu dans le code, à relire dans la PR`
- `hypothèse : env_token = "TURSO_AUTH_TOKEN" : choisi parmi TURSO_AUTH_TOKEN, TURSO_DEMO_AUTH_TOKEN (les autres sont des noms de démo ou de test : DEMO, TEST, LOCAL, E2E, EXAMPLE), à relire dans la PR`
- `hypothèse : env_url = "TURSO_DATABASE_URL" : nom lu dans le code, la CI y pose la base (mêmes valeurs que DATABASE_URL)`
- `hypothèse : env_token = "TURSO_AUTH_TOKEN" : nom lu dans le code, la CI y pose la base (mêmes valeurs que DATABASE_URL, DATABASE_AUTH_TOKEN)`
- `hypothèse : node = "22" : aucune version dans engines.node ni .nvmrc`
- `hypothèse : migrations = "scripts/add-*.ts", tool = "files" : la CI n'applique que les fichiers de ce glob ajoutés ou modifiés par le changement, à relire dans la PR`
- `hypothèse : prod = "cr-chauffeur" : donné par --prod`

### Écarts corrigés par `ob-ci-init`
- `écart : ci.yml : déclencheur pull_request différent du gabarit : remis du gabarit`
- `écart : ci.yml : déclencheur schedule absent : remis du gabarit`
- `écart : ci.yml : déclencheur workflow_dispatch absent : remis du gabarit`
- `écart : ci.yml : concurrency différent du gabarit : remis du gabarit`
- `écart : ci.yml : job ci absent : ajouté du gabarit`
- `écart : ci.yml : job preview-db absent : ajouté du gabarit`
- `écart : ci.yml : job preview absent : ajouté du gabarit`
- `écart : ci.yml : job preview-cleanup absent : ajouté du gabarit`
- `écart : ci.yml : job test remplacé par ci (même commande npm run test, dans deploy.toml) : les tests ne tournent qu'une fois`
- `écart : ci.yml : name différent du gabarit : perdu à la réécriture`
- `écart : ci.yml : lint, build gardé(s) tel(s) quel(s), à la fin de jobs:`
- `écart : prod.yml absent : copié du gabarit`
- `écart : .openbot/migrate.sh absent : copié du gabarit (la CI n'applique que les migrations du changement)`
- `écart : vercel.json : git.deploymentEnabled = false (déploiement de Vercel à chaque push coupé, les autres clés gardées) : seule la CI déploie`

## Plan Change Log

## Review Triage Log

## Tests

- **Commande** : `ob-verdict -- npx vitest run src/__tests__/integration/vehicles.test.ts src/__tests__/components/AddVehicleModal.test.tsx src/__tests__/unit/mcp-catalog.test.ts src/__tests__/integration/ob-migrate.test.ts`
- **Verdict** :
`VERDICT: PASS (exit 0)`
- **Tests ajoutés / mis à jour** :
  - `src/__tests__/integration/vehicles.test.ts` : critères 2, 3, 4 et 6 (VIN trimmé retourné en 201 et visible en GET, VIN atypique ≤ 32 caractères sans checksum, absence/vide/espaces/`null` → `null`, rejet HTTP 400 au-delà de 32 caractères, absence de contrainte d'unicité, édition/effacement ultérieur via `PATCH` sans connexion constructeur)
  - `src/__tests__/components/AddVehicleModal.test.tsx` : critères 1, 2, 3 et 5 (champ `VIN` facultatif vide par défaut avec `maxLength={32}`, normalisation majuscules et trim à l'envoi, envoi `vin: null` si vide/espaces, réinitialisation à la réouverture)
  - `src/__tests__/unit/mcp-catalog.test.ts` : vérification de synchronisation de `src/lib/mcp/schemas.generated.ts` avec `createVehicleSchema`
  - `src/__tests__/integration/ob-migrate.test.ts` : exécutant ciblé `ob:migrate` (liste vide, URL/jeton manquant, exécution `--apply` + journal `_ob_migrations` + idempotence, échec sans rien appliquer si sha256 modifié)

## Verification

**Commands:**
- `npm run mcp:catalog` -- expected: régénère `src/lib/mcp/schemas.generated.ts` avec `vin` sur `/api/vehicles` sans erreur
- `ob-verdict -- npx vitest run src/__tests__/integration/vehicles.test.ts src/__tests__/components/AddVehicleModal.test.tsx src/__tests__/unit/mcp-catalog.test.ts src/__tests__/integration/ob-migrate.test.ts` -- expected: `VERDICT: PASS (exit 0)`
- `npx eslint --max-warnings=0 scripts/ob-migrate.ts src/__tests__/integration/ob-migrate.test.ts src/app/api/vehicles/route.ts src/lib/vehicleMetadata.ts src/components/vehicle/modals/AddVehicleModal.tsx src/__tests__/integration/vehicles.test.ts src/__tests__/components/AddVehicleModal.test.tsx` -- expected: exit 0 sans avertissement
- `npx tsc --noEmit` -- expected: exit 0 sans erreur de type
- `ob-ci-check <worktree>` -- expected: `ob-ci-check: PASS (gabarit, avec deploy.toml)`
