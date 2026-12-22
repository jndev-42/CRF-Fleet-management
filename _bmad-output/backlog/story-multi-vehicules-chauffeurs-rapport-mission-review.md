# Revue de code — Renseigner plusieurs véhicules et chauffeurs (CH) sur un rapport de mission

- **Dépôt** : `jndev-42/CRF-Fleet-management`
- **Branche** : `feature/issue-211`
- **Issue** : #211
- **Story** : `_bmad-output/backlog/story-multi-vehicules-chauffeurs-rapport-mission.md`
- **Commit relu** : `3522c21d6868ba7973ae40942c59e9ded97a1376` (comparé à `origin/main` `97b2939a33cd7231b84e7378a389127cf962f85e`)
- **Mode de revue** : `bmad-code-review` (`quick`, `no-code`, inspection statique uniquement)

## Constats bloquants

Aucun constat bloquant.

- Le bloquant de la revue précédente dans `src/components/missions/steps/Step2Vehicle.tsx:125-129` (`availableStoredDrivers`) est corrigé : le filtrage exclut désormais tout chauffeur déjà présent dans la liste complète `drivers` ou égal à `currentUserId`, ce qui empêche la réinjection d'un chauffeur connu (ou « Moi ») non-`CHVPSP` lorsque tous les véhicules sélectionnés sont des VPSP, avec un test dédié dans `src/__tests__/components/Step2Vehicle.test.tsx`.
- Les 3 points mineurs précédents (`src/app/api/missions/[id]/route.ts`, `src/lib/missions/update-mission-report.ts` et `CLAUDE.md`) sont également corrigés.

## Critères de la story non couverts

Aucun : l'ensemble des critères d'acceptation (1 à 8) et des limites (`Boundaries`) de la story est couvert.

## Tests unitaires

- Ligne recopiée du plan : `VERDICT: PASS (exit 0)`

## Hypothèses de Dev

- **`--prod cr-chauffeur`** : vérifié conforme à la réponse de `jndev-42` sur Q1 (`2026-12-22T07:04:55Z` : `Q1 : cr-chauffeur`) et reporté dans `.openbot/deploy.toml` (`prod = "cr-chauffeur"`).
- **`--migrations 'scripts/add-*.ts'`** : vérifié ; couvre bien la migration ajoutée par la PR (`scripts/add-mission-report-crew.ts`).
- **`env_url = "TURSO_DATABASE_URL"`, `env_token = "TURSO_AUTH_TOKEN"`** : vérifiés conformes au code de l'application de production (`src/lib/db.ts:6-7`) et aux scripts de migration (`scripts/add-mission-report-crew.ts`, `scripts/ob-migrate.ts`), distincts des variables démo (`TURSO_DEMO_DATABASE_URL`, `TURSO_DEMO_AUTH_TOKEN`).
- **Exécutant ciblé `ob:migrate` (`scripts/ob-migrate.ts`)** : vérifié ; n'applique que la liste de fichiers reçue en arguments (ou `OB_MIGRATION_FILES`), n'applique rien si la liste est vide, journalise dans `_ob_migrations` et échoue sans rien appliquer si un `sha256` déjà journalisé diffère.
- **Compatibilité descendante de la migration (`scripts/add-mission-report-crew.ts`)** : strictement additive (tables `mission_report_vehicles`, `mission_report_drivers`, index et backfill `INSERT OR IGNORE`), aucune suppression ni renommage de colonne ou table lue par `origin/main`.
- **Reprise de `deploy.toml`** : `ob-ci-init: hypothèse : deploy.toml repris de origin/main (absent de la branche, tirée avant son merge) : ses réponses (prod, migrations, variables, seed) valent ici` — cohérent avec `.openbot/deploy.toml` et `vercel.json` (`"git": {"deploymentEnabled": false}`).

## Déploiement et CI

- Dernière ligne d'`ob-ci-check` : `ob-ci-check: PASS (gabarit, avec deploy.toml)`
- `ob-ci-init --dry-run` : `ob-ci-init: deploy.toml présent, gardé ; CI conforme, gardée : rien à écrire`
- `graphify-out/` : mis à jour uniquement par le commit `ob-graph` (`420fdf1 graphe graphify à jour (ob-graph)`).
- `.github/CODEOWNERS` : non modifié.

### Questions

aucune

### Écarts de la CI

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

## Corrections demandées

- `ob-guard reason` : aucune correction « Request changes » de revue PR enregistrée.
- Réponse utilisateur à Q1 (étape Dev, `jndev-42`, `2026-12-22T07:04:55Z`) : `Q1 : cr-chauffeur` — appliquée dans `.openbot/deploy.toml`.
- Retour de revue précédente (bloquant `Step2Vehicle.tsx` et 3 mineurs) : corrigé dans le commit `3522c21`.

## Version

- **Ancienne version (`origin/main`)** : `5.75.0`
- **Nouvelle version (`HEAD`)** : `5.76.0` (incrément mineur conforme pour une nouvelle fonctionnalité)
- **`CHANGELOG.md`** : une seule entrée ajoutée en tête (`## [5.76.0] — 22 décembre 2026`), formulée pour l'utilisateur sans jargon technique, au format du fichier.

## Conclusion

rien de bloquant

Bloquant : non
