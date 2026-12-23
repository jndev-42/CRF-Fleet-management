# Revue de code — Activer ou désactiver les fonctionnalités par Unité Locale

- **Dépôt** : `jndev-42/CRF-Fleet-management`
- **Branche** : `feature/issue-227`
- **Issue** : `#227`
- **Story** : `_bmad-output/backlog/story-activer-desactiver-features-par-ul.md`
- **Base comparée (`origin/main`)** : `edd3ec560c3517ae9754968fd3fb5d50c59ed0a4`
- **Commit relu (`HEAD`)** : `6c0f2e4215e3670b68d91f4d42a428ea4a7e166c`
- **Mode de revue** : `bmad-code-review` (`quick`, `no-code`, non interactive — inspection statique seule)
- **Synthèse triage** : `0 decision-needed`, `3 patch` (1 bloquant, 2 mineurs), `0 defer`, `0 rejected`

---

## Constats bloquants

1. **`src/proxy.ts:71,108-109` (et `src/__tests__/unit/proxy-ul-features.test.ts:48,59`) — Régression sur les menus globaux `admin_only` / `super_admin_only` (`token.id` lu au lieu de `token.userId`)**
   - **Problème** : dans `ulFeatureGuard`, `userId` est extrait via `token.id ?? token.sub`. Or `src/auth.ts` (`245-246`, `426`, `455`) enregistre l'identifiant base `User.id` dans `token.userId` (jamais dans `token.id`), tandis que `token.sub` porte l'identifiant OAuth du fournisseur (Google). Dès qu'un module (`expenses`, `missions`, `inventory`, `uniforms`) est configuré en `admin_only` ou `super_admin_only` dans « Administration → Menus », `resolveSessionRoles(client, userId, ulId)` interroge `UserRole`/`UserUL` avec `token.sub`, ne trouve aucune ligne, renvoie `[]`, et `canSeeFeatureMenu` bloque tous les `ADMIN` et `SUPER_ADMIN` légitimes (HTTP `403` sur les API, redirection `/vehicles` sur les pages).
   - **Cas `@dev.local`** : pour les comptes de dev (`src/auth.ts:416`), les rôles proviennent du JWT (`token.roles` / `devRoles`) et contournent la base ; appeler `resolveSessionRoles` écrase ces rôles dev.
   - **Test masquant le défaut** : `src/__tests__/unit/proxy-ul-features.test.ts:48,59` mocke `getToken` avec `{ id: 'u1', ... }` au lieu de `{ userId: 'u1', ... }`.
   - **Correction attendue** : lire `token.userId` dans `src/proxy.ts:71` (sans utiliser `token.id`, et en ne remplaçant pas `token.roles` par `resolveSessionRoles` pour les sessions `@dev.local`), puis mettre à jour `src/__tests__/unit/proxy-ul-features.test.ts` pour utiliser `userId` (et couvrir un token réaliste ayant `userId` distinct de `sub` ainsi que le cas `@dev.local`).
   - **Motif de blocage** : régression manifeste et écart avec le critère 7 et la limite « Must not change : le fonctionnement de l'onglet global Menus réservé au Super Admin » de la story.

---

## Critères de la story non couverts

- **Critère 7 (Combinaison avec les réglages globaux des menus — Super Admin)** et **limite sur l'onglet global « Menus »** : en échec lorsque la visibilité globale d'un des 4 modules est `admin_only` ou `super_admin_only`, à cause de la lecture de `token.id`/`token.sub` au lieu de `token.userId` dans `src/proxy.ts:71,108-109`.
- Les critères 1, 2, 3, 4, 5, 6 et 8 sont couverts par le diff.

---

## Tests unitaires (plan de Dev)

`VERDICT: PASS (exit 0)`

---

## Mineurs

- `CLAUDE.md:20-65` : ajouter `npx tsx scripts/add-ul-enabled-features.ts` dans la section `Commands` (règle `scripts/AGENTS.md:37-38`), avec une courte description (`UniteLocale.enabledFeatures`, idempotente, dry-run / `--apply` / `--env`, à exécuter avant le déploiement de la v5.80.0).
- `src/components/UlFeatureRouteGuard.tsx:1-36` : ajouter un test composant React Testing Library (ex. `src/__tests__/components/UlFeatureRouteGuard.test.tsx`) couvrant la redirection vers `/vehicles` lorsqu'un module est désactivé sur l'UL ou restreint globalement, ainsi que l'absence de redirection sur `/vehicles` ou pendant `loading` (règle `CLAUDE.md` `## Testing`).

---

## Hypothèses de Dev

Aucune nouvelle hypothèse `ob-ci-init` n'a été ajoutée dans le plan (`.openbot/deploy.toml` existait déjà sur `origin/main` et n'a pas été modifié).

Vérification contre le code :
- `[db] migrations = "scripts/add-*.ts"` couvre bien le fichier de migration ajouté par la PR (`scripts/add-ul-enabled-features.ts`).
- `env_url = "TURSO_DATABASE_URL"` et `env_token = "TURSO_AUTH_TOKEN"` correspondent aux variables lues par `scripts/add-ul-enabled-features.ts` et l'application de production.
- `scripts/ob-migrate.ts` n'applique que les fichiers passés en arguments, ne fait rien sans argument et échoue si le `sha256` d'une migration déjà journalisée dans `_ob_migrations` a changé.
- `scripts/add-ul-enabled-features.ts` est strictement additive (`ALTER TABLE "UniteLocale" ADD COLUMN "enabledFeatures" TEXT`), idempotente et ne casse pas le code de `origin/main`.

---

## Déploiement et CI

- **Dernière ligne d'`ob-ci-check`** : `ob-ci-check: PASS (gabarit, avec deploy.toml)`
- **Sortie d'`ob-ci-init --dry-run`** : `ob-ci-init: deploy.toml présent, gardé ; CI conforme, gardée : rien à écrire`
- **Contrôles complémentaires** : `vercel.json` contient `"git": {"deploymentEnabled": false}`, `.github/CODEOWNERS` non modifié, `graphify-out/` non modifié, aucun jeton ni secret détecté.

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

Aucune (`ob-guard reason` : `aucun motif enregistré`).

---

## Conclusion

à corriger

Bloquant : oui
