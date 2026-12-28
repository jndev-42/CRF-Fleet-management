# Revue de code — Activer ou désactiver les fonctionnalités par Unité Locale

- **Dépôt** : `jndev-42/CRF-Fleet-management`
- **Branche** : `feature/issue-227`
- **Issue** : `#227`
- **Story** : `_bmad-output/backlog/story-activer-desactiver-features-par-ul.md`
- **Base comparée (`origin/main`)** : `edd3ec560c3517ae9754968fd3fb5d50c59ed0a4`
- **Commit relu (`HEAD`)** : `73b1f9f042cb574a7738c1ec3275cc21378628dc`
- **Mode de revue** : `bmad-code-review` (`quick`, `no-code`, non interactive — inspection statique seule)
- **Synthèse triage** : `0 decision-needed`, `0 patch`, `0 defer`, `0 rejected`

---

## Vérification des corrections depuis la boucle précédente

- **Mineur de la boucle 2 (`src/proxy.ts:114`)** : corrigé dans `d942a6f`. `ulFeatureGuard` passe désormais `prodDb` à `resolveSessionRoles(prodDb, userId, ulId)` même en mode démo (tout en conservant `client` pour `getUlFeatures` et `getGlobalMenuVisibility`), avec test unitaire dédié dans `src/__tests__/unit/proxy-ul-features.test.ts` couvrant `admin_only` et `super_admin_only`.
- **Reprise CI rouge (`src/__tests__/integration/inventory-stocks-lib.test.ts:227,240`)** : corrigé dans `73b1f9f`. Les assertions sur `resolveStockByQrToken` incluent désormais `ulId` (`'ul-paris-18'` et `'ul-lyon-3'`), conformément au nouveau retour `{ id, name, ulId }` requis par `requireUlFeature(stock.ulId, 'inventory')`.

---

## Constats bloquants

Aucun.

---

## Critères de la story non couverts

Aucun. Les critères 1 à 8 ainsi que les contraintes et limites de la story sont couverts par le diff.

---

## Tests unitaires (plan de Dev)

`VERDICT: PASS (exit 0)`

---

## Hypothèses de Dev

Aucune nouvelle hypothèse `ob-ci-init` n'a été ajoutée dans le plan (`.openbot/deploy.toml` existait déjà sur `origin/main` et n'a pas été modifié).

Vérification contre le code :
- `[db] migrations = "scripts/add-*.ts"` couvre le fichier de migration ajouté par la PR (`scripts/add-ul-enabled-features.ts`).
- `env_url = "TURSO_DATABASE_URL"` et `env_token = "TURSO_AUTH_TOKEN"` correspondent aux variables lues par `scripts/add-ul-enabled-features.ts` et l'application de production.
- `scripts/add-ul-enabled-features.ts` est strictement additive (`ALTER TABLE "UniteLocale" ADD COLUMN "enabledFeatures" TEXT`), idempotente (dry-run par défaut, `--apply` pour écrire) et ne casse pas le code de `origin/main`.

---

## Déploiement et CI

- **Dernière ligne d'`ob-ci-check`** : `ob-ci-check: PASS (gabarit, avec deploy.toml)`
- **Sortie d'`ob-ci-init --dry-run`** : `ob-ci-init: deploy.toml présent, gardé ; CI conforme, gardée : rien à écrire`
- **Contrôles complémentaires** : `vercel.json` contient `"git": {"deploymentEnabled": false}`, `.github/CODEOWNERS` non modifié, `graphify-out/graph.json` mis à jour uniquement par des commits `ob-graph` (`c16b844` et `3999ec2`, message `graphe graphify à jour (ob-graph)`), aucun jeton ni secret détecté.

### Questions

aucune

### Écarts de la CI

- `écart : .github/workflows/prod-alert.yml absent : copié du gabarit (prod rouge → webhook OpenBot → PR de correction)`

---

## Version

- **Ancienne version (`origin/main`)** : `5.79.0`
- **Nouvelle version (`feature/issue-227`)** : `5.80.0` (incrément mineur conforme ; entrée unique et orientée utilisateur ajoutée en tête de `CHANGELOG.md`).

---

## Corrections demandées

Aucune demande de correction sur PR (`ob-guard reason` indique uniquement la reprise après la CI rouge `ob-ship` sur `src/__tests__/integration/inventory-stocks-lib.test.ts`, corrigée dans `73b1f9f`).

---

## Conclusion

rien de bloquant

Bloquant : non
