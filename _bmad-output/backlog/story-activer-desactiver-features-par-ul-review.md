# Revue de code — Activer ou désactiver les fonctionnalités par Unité Locale

- **Dépôt** : `jndev-42/CRF-Fleet-management`
- **Branche** : `feature/issue-227`
- **Issue** : `#227`
- **Story** : `_bmad-output/backlog/story-activer-desactiver-features-par-ul.md`
- **Base comparée (`origin/main`)** : `edd3ec560c3517ae9754968fd3fb5d50c59ed0a4`
- **Commit relu (`HEAD`)** : `c51806363aa3d8bf668215440ae6744102f5a8de`
- **Mode de revue** : `bmad-code-review` (`quick`, `no-code`, non interactive — inspection statique seule)
- **Synthèse triage** : `0 decision-needed`, `1 patch` (0 bloquant, 1 mineur), `0 defer`, `0 rejected`

---

## Vérification des corrections de la boucle précédente

- **Bloquant (`src/proxy.ts:72-77,96,113-114`)** : corrigé dans `c518063`. `ulFeatureGuard` lit désormais `token.userId` (sans repli sur `token.id`/`token.sub`) et préserve `token.roles` sans appeler `resolveSessionRoles` pour les sessions `@dev.local`. Tests ajoutés dans `src/__tests__/unit/proxy-ul-features.test.ts` (couvrant `userId` distinct de `sub` et `@dev.local`).
- **Mineur (`CLAUDE.md:29`)** : corrigé dans `c518063`. `npx tsx scripts/add-ul-enabled-features.ts` est documenté dans la section `Commands`.
- **Mineur (`src/__tests__/components/UlFeatureRouteGuard.test.tsx`)** : corrigé dans `c518063`. Test composant React Testing Library ajouté (redirection sur module désactivé ou restreint globalement, maintien sur `/vehicles`, absence de redirection pendant `loading` ou session non authentifiée).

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

## Mineurs

- `src/proxy.ts:114` : passer `prodDb` au lieu de `client` à `resolveSessionRoles(prodDb, userId, ulId)` dans `ulFeatureGuard` (conserver `client` pour `getUlFeatures` et `getGlobalMenuVisibility`) afin de rester aligné sur `src/auth.ts:4` et `src/lib/demo/AGENTS.md:27` (les rôles de session sont toujours résolus sur `prodDb`, même en mode démo), et ajouter un test unitaire dans `src/__tests__/unit/proxy-ul-features.test.ts` vérifiant que `resolveSessionRoles` reçoit `prodDb` en mode démo lorsque `visibility` est `admin_only` ou `super_admin_only`.

---

## Hypothèses de Dev

Aucune nouvelle hypothèse `ob-ci-init` n'a été ajoutée dans le plan (`.openbot/deploy.toml` existait déjà sur `origin/main` et n'a pas été modifié).

Vérification contre le code :
- `[db] migrations = "scripts/add-*.ts"` couvre le fichier de migration ajouté par la PR (`scripts/add-ul-enabled-features.ts`).
- `env_url = "TURSO_DATABASE_URL"` et `env_token = "TURSO_AUTH_TOKEN"` correspondent aux variables lues par `scripts/add-ul-enabled-features.ts` et l'application de production.
- `scripts/ob-migrate.ts` n'applique que les fichiers passés en arguments, ne fait rien sans argument et échoue si le `sha256` d'une migration déjà journalisée dans `_ob_migrations` a changé.
- `scripts/add-ul-enabled-features.ts` est strictement additive (`ALTER TABLE "UniteLocale" ADD COLUMN "enabledFeatures" TEXT`), idempotente et ne casse pas le code de `origin/main`.

---

## Déploiement et CI

- **Dernière ligne d'`ob-ci-check`** : `ob-ci-check: PASS (gabarit, avec deploy.toml)`
- **Sortie d'`ob-ci-init --dry-run`** : `ob-ci-init: deploy.toml présent, gardé ; CI conforme, gardée : rien à écrire`
- **Contrôles complémentaires** : `vercel.json` contient `"git": {"deploymentEnabled": false}`, `.github/CODEOWNERS` non modifié, `graphify-out/graph.json` mis à jour uniquement par le commit `c16b844` (`graphe graphify à jour (ob-graph)`), aucun jeton ni secret détecté.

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

Aucune demande de correction sur PR (`ob-guard reason` indique uniquement la reprise après la revue bloquante #1).

---

## Conclusion

rien de bloquant

Bloquant : non
