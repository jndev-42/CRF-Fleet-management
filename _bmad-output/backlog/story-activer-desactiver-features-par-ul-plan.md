---
title: 'Activer ou désactiver les fonctionnalités par Unité Locale'
type: feature
ticket: 'story-activer-desactiver-features-par-ul'
created: '2026-12-23'
status: built
baseline_revision: '2883ba88f7d7c71b31b3a443f5c55ee28c935b72'
route: full
route_source: auto
risk: medium
review: none
review_source: pinned
lenses_ran: []
review_loop_iteration: 0
followup_review_recommended: false
context:
  - _bmad-output/backlog/story-activer-desactiver-features-par-ul.md
  - _bmad-output/backlog/story-activer-desactiver-features-par-ul-architecture.md
warnings: []
deferred: []
---

<intent-contract>

## Intent

**Problem:** Toutes les Unités Locales exposent actuellement les quatre modules optionnels (Notes de frais, Missions, Inventaire, Uniformes) sans possibilité pour un administrateur d'UL ou un Super Admin d'activer ou désactiver chaque module indépendamment pour son UL.

**Approach:** Stocker une colonne JSON nullable `enabledFeatures` sur `"UniteLocale"` (`NULL` = tout activé), exposer sa lecture/édition via l'API UL et l'onglet « Administration → Unités Locales », diffuser l'état de l'UL active dans `GET /api/settings/menus` et `MenuSettingsContext` (réactif aux changements d'UL), et appliquer l'intersection (réglage global `MenuSetting` ET activation par UL) dans la navigation, la visite guidée, Statistiques, le proxy serveur (`src/proxy.ts`), le garde SPA (`UlFeatureRouteGuard`) et les routes QR publiques.

## Boundaries & Constraints

**Always:**
- La partie Véhicules (navigation, pages, API, QR codes, statistiques véhicules) reste toujours active et non désactivable.
- Toutes les UL existantes (`enabledFeatures IS NULL`) et nouvellement créées démarrent avec les 4 fonctionnalités activées.
- Toute modification de `enabledFeatures` est journalisée dans `AuditLog` (via `withAudit` sur `PATCH /api/ul/[id]`).
- La désactivation/réactivation d'un module ne supprime ni n'altère aucune donnée métier.
- L'accès effectif est l'intersection (ET logique) du réglage global `MenuSetting` et de `UniteLocale.enabledFeatures` ; quand un module est désactivé sur une UL, il est masqué et bloqué pour tous les utilisateurs opérant sur cette UL (y compris `ADMIN` et `SUPER_ADMIN`).
- La migration `scripts/add-ul-enabled-features.ts` est idempotente (dry-run par défaut, `--apply` pour écrire, `--env`), et uniquement additive.

**Never:**
- Ne jamais modifier l'accès, la navigation, les pages, les API, les QR codes ni les statistiques de la partie Véhicules.
- Ne jamais modifier le fonctionnement de « Administration → Menus » (Super Admin) ni la vue Direction Territoriale (DT).
- Ne jamais exécuter de requête DB dans `src/proxy.ts` sur les routes Véhicules ou hors préfixes des 4 modules.
- Ne jamais lancer une migration contre une base distante.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
| --- | --- | --- | --- |
| UL existante ou nouvelle | `enabledFeatures = NULL` ou `POST /api/ul` | `{ expenses: true, missions: true, inventory: true, uniforms: true }` | JSON invalide → fallback tout activé |
| Modification partielle par ADMIN (son UL) ou SUPER_ADMIN | `PATCH /api/ul/[id]` `{ enabledFeatures: { uniforms: false } }` | Fusion avec l'état courant en base, persisté + entrée `AuditLog` | 404 si UL absente ou `isDtStructure = 1` |
| Modification non autorisée | `ADMIN` sur autre UL ou rôle `CADRE`/`PRESIDENT`/`CHVL` | Configuration inchangée | HTTP `403` |
| Payload invalide | `{ enabledFeatures: { vehicles: false } }` ou clé inconnue | Rejeté par Zod `.strict()` | HTTP `400` |
| Accès page module désactivé | GET `/expenses`, `/missions/new`, `/inventory`, `/uniforms` | Redirection `307` vers `/vehicles` (proxy) ou `router.replace('/vehicles')` (SPA) | Véhicules jamais redirigé |
| Accès API module désactivé | `/api/expenses*`, `/api/expense-budgets*`, `/api/stats/expenses*`, `/api/missions*`, `/api/inventory*`, `/api/uniforms*` | Bloqué avec message explicite | HTTP `403` JSON |
| Accès QR public module désactivé sur UL du QR | `/api/qr-ul/[token]*`, `/api/qr-stock/[token]*`, `/api/qr-uniforms/[token]*` | Vérifié sur l'UL propriétaire du QR | HTTP `403` JSON (affiché par la page QR) |
| Changement d'UL active (multi-UL) | Bascule UL A (activé) ↔ UL B (désactivé) | `MenuSettingsProvider` rafraîchit via `AbortController`, nav & accès mis à jour sans reconnexion | Réponse obsolète annulée |

</intent-contract>

## Code Map

- `src/lib/ul-features.ts` (nouveau) -- Constantes, types, `parseUlFeatures`, `ulFeaturesPatchSchema` (`.strict()`), `featureForPagePath`, `featureForApiPath`, `disabledFeatureMessage`.
- `src/lib/ul-features.server.ts` (nouveau) -- Helpers DB `getUlFeatures`, `getGlobalMenuVisibility`, `requireUlFeature`.
- `src/components/UlFeatureRouteGuard.tsx` (nouveau) -- Garde SPA monté dans `RootLayout`.
- `scripts/add-ul-enabled-features.ts` (nouveau) -- Migration idempotente `ALTER TABLE "UniteLocale" ADD COLUMN "enabledFeatures" TEXT`.
- `scripts/setup-dev.ts` & `src/__tests__/integration/setup.ts` -- Ajout colonne `enabledFeatures TEXT` sur `"UniteLocale"`.
- `src/lib/menuVisibility.ts` -- Ajout `canSeeFeatureMenu(feature, visibility, roles)`.
- `src/proxy.ts` -- Factorisation `getSessionToken`, ajout `ulFeatureGuard` (JWT + `x-crf-mcp-assertion`, prod/démo via cookie `DEMO_COOKIE_NAME`, `resolveSessionRoles` pour `admin_only`/`super_admin_only`).
- `src/app/api/settings/menus/route.ts` -- Retourne `{ settings, ulFeatures }`.
- `src/app/api/ul/route.ts` & `src/app/api/ul/[id]/route.ts` & `src/app/api/ul/[id]/qr-token/route.ts` -- Lecture/édition `enabledFeatures`, garde `requireUlFeature(id, 'missions')` sur `GET`/`POST` `qr-token`.
- `src/lib/mcp/schemas.generated.ts` -- Régénéré via `npm run mcp:catalog`.
- `src/lib/inventory/stocks.ts` -- `resolveStockByQrToken` retourne `{ id, name, ulId }`.
- `src/app/api/qr-ul/[token]/{route,drivers/route,vehicles/route,mission-report/route}.ts` -- Garde `requireUlFeature(ulId, 'missions')`.
- `src/app/api/qr-stock/[token]/{stock/route,adjust/route}.ts` -- Garde `requireUlFeature(stock.ulId, 'inventory')`.
- `src/app/api/qr-uniforms/[token]/{catalog/route,loans/route,laundry/route,laundry/[loanId]/route}.ts` -- Garde `requireUlFeature(ul.id, 'uniforms')`.
- `src/lib/contexts/MenuSettingsContext.tsx` -- Écoute `session?.user?.ulId`, `AbortController`, expose `ulFeatures` et `isFeatureEnabled`.
- `src/app/layout.tsx`, `src/components/Navbar.tsx`, `src/components/GuidedTour.tsx`, `src/app/stats/page.tsx`, `src/app/uniforms/page.tsx`, `src/components/admin/ULsTab.tsx` -- UI et intégration.

## Tasks & Acceptance

**Execution:**
- [x] `src/lib/ul-features.ts`, `src/lib/ul-features.server.ts`, `src/lib/menuVisibility.ts` -- Créer les helpers purs/serveur et `canSeeFeatureMenu` -- Socle partagé client/serveur/proxy.
- [x] `scripts/add-ul-enabled-features.ts`, `scripts/setup-dev.ts`, `src/__tests__/integration/setup.ts` -- Créer la migration idempotente et mettre à jour les schémas dev/test -- Rétrocompatibilité `NULL` = tout activé.
- [x] `src/app/api/ul/route.ts`, `src/app/api/ul/[id]/route.ts`, `src/app/api/ul/[id]/qr-token/route.ts`, `src/app/api/settings/menus/route.ts`, `src/lib/mcp/schemas.generated.ts` -- Exposer/persister `enabledFeatures`, garder `qr-token` (`GET`/`POST`), renvoyer `ulFeatures` dans `/api/settings/menus`, régénérer le catalogue MCP -- API complètes et contrat MCP à jour.
- [x] `src/proxy.ts` -- Ajouter `ulFeatureGuard` après `dtGuard` avec support JWT, MCP assertion, mode démo et intersection `MenuSetting` -- Blocage serveur centralisé sans coût sur Véhicules.
- [x] `src/lib/inventory/stocks.ts` & routes `src/app/api/qr-ul/**`, `src/app/api/qr-stock/**`, `src/app/api/qr-uniforms/**` -- Vérifier `requireUlFeature` sur l'UL propriétaire du QR -- Blocage QR public par UL.
- [x] `src/lib/contexts/MenuSettingsContext.tsx`, `src/components/UlFeatureRouteGuard.tsx`, `src/app/layout.tsx`, `src/components/Navbar.tsx`, `src/components/GuidedTour.tsx`, `src/app/stats/page.tsx`, `src/app/uniforms/page.tsx`, `src/components/admin/ULsTab.tsx` -- Propagation réactive multi-UL, garde SPA, filtrage UI et formulaire d'édition UL -- Expérience utilisateur complète.
- [x] Tests (`ulFeatures.test.ts`, `proxy-ul-features.test.ts`, `ul-enabled-features.test.ts`, `ULsTab.test.tsx`, `Navbar.test.tsx`, `StatsPage.test.tsx`, `GuidedTour.test.tsx`) -- Couvrir matrice I/O et critères d'acceptation -- Vérification complète.
- [x] Version `5.79.0` → `5.80.0`, `CHANGELOG.md`, `ob-ci-init` / `ob-ci-check` -- Mise à jour version, changelog utilisateur et conformité CI -- Livrable prêt pour revue.

**Acceptance Criteria:**
- Given une UL existante (`enabledFeatures = NULL`) ou nouvellement créée, when ses paramètres sont consultés, then les 4 modules optionnels sont activés et Véhicules est obligatoire.
- Given un ADMIN (sur son UL) ou SUPER_ADMIN (sur toute UL) modifie les fonctionnalités dans « Administration → Unités Locales », when il enregistre, then la config est persistée pour cette UL uniquement, auditée dans `AuditLog`, et la navigation/visite guidée/Statistiques se mettent à jour immédiatement.
- Given un module désactivé sur l'UL active, when un utilisateur accède directement à une page ou sous-page du module, appelle son API métier ou scanne un QR public rattaché à cette UL, then la page redirige vers `/vehicles` et les API/QR répondent HTTP 403 avec un message explicite.
- Given un utilisateur multi-UL bascule d'une UL où un module est activé vers une UL où il est désactivé, when le changement d'UL s'effectue, then la navigation et l'accès s'actualisent immédiatement sans reconnexion.
- Given un réglage global `MenuSetting` restrictif, when une UL laisse le module activé, then la restriction globale prime (et inversement).
- Given des données métier existantes dans un module, when le module est désactivé puis réactivé, then aucune donnée n'est supprimée ni altérée.

## Implementation Notes

- Implémentation complète des fonctionnalités par Unité Locale (`enabledFeatures` JSON nullable sur `UniteLocale`, défaut tout activé).
- Migration additive idempotente `scripts/add-ul-enabled-features.ts` testée en local (dry-run, `--apply` et ré-exécution idempotente sur SQLite local).
- Catalogue MCP régénéré via `npm run mcp:catalog` (`src/lib/mcp/schemas.generated.ts`).
- `ob-ci-init` :
  - `écart : .github/workflows/prod-alert.yml absent : copié du gabarit (prod rouge → webhook OpenBot → PR de correction)`
  - `ob-ci-check: PASS (gabarit, avec deploy.toml)`
- Vérifications locales complémentaires : `npx tsc --noEmit` (0 erreur), `npx eslint --max-warnings=0` sur tous les fichiers touchés (0 erreur, 0 avertissement).

## Tests

- **Commande** : `NODE_OPTIONS="--localstorage-file=/tmp/vitest-ls" ob-verdict -- npx vitest run src/__tests__/integration/inventory-stocks-lib.test.ts src/__tests__/integration/ul-enabled-features.test.ts src/__tests__/unit/ulFeatures.test.ts src/__tests__/unit/proxy-ul-features.test.ts` (4/4 fichiers, 83/83 tests)
- **Verdict** : `VERDICT: PASS (exit 0)`
- **Tests ajoutés / mis à jour** :
  - `src/__tests__/integration/inventory-stocks-lib.test.ts` — mise à jour des assertions sur `resolveStockByQrToken` pour inclure `ulId` (correspondant au nouveau contrat `{ id, name, ulId }` requis par le contrôle `requireUlFeature(stock.ulId, 'inventory')` des routes QR stock).
  - `src/__tests__/unit/ulFeatures.test.ts` — `parseUlFeatures` (NULL/vide/corrompu/partiel/complet), `isUlFeatureEnabled`, `ulFeaturesPatchSchema` (`.strict()`, rejet `vehicles` et clés inconnues), `featureForPagePath` / `featureForApiPath` (4 modules + sous-pages/APIs, `null` pour Véhicules/stats/QR), `canSeeFeatureMenu` et `disabledFeatureMessage`.
  - `src/__tests__/unit/proxy-ul-features.test.ts` — redirection 307 vers `/vehicles` sur pages/sous-pages désactivées (y compris ADMIN/SUPER_ADMIN), 403 explicite sur APIs désactivées (dont `/api/stats/expenses*` et `/api/expense-budgets`), Véhicules intouchés sans lecture DB, priorité intersection `MenuSetting` × UL, lecture de `token.userId` distinct de `token.sub` pour `resolveSessionRoles`, passage de `prodDb` (et non du client démo) à `resolveSessionRoles` en mode démo pour `admin_only`/`super_admin_only`, conservation de `token.roles` sans appel DB pour `@dev.local`, mode DT inchangé, assertion MCP.
  - `src/__tests__/integration/ul-enabled-features.test.ts` — défaut tout activé (`GET`/`POST /api/ul`), fusion partielle + `AuditLog` (`PATCH /api/ul/[id]`), 403 hors UL / rôles non-admin, 400 sur `vehicles` ou clé inconnue, `GET /api/settings/menus` multi-UL, blocage 403 des QR publics (`qr-ul`, `qr-stock`, `qr-uniforms`) et `GET /api/ul/[id]/qr-token` (`DELETE` conservé), préservation des données après désactivation/réactivation.
  - `src/__tests__/components/ULsTab.test.tsx` — case Véhicules verrouillée (« Obligatoire »), bascule des fonctionnalités optionnelles, envoi `enabledFeatures` au `PATCH`, appel `refresh()`.
  - `src/__tests__/components/Navbar.test.tsx` — masquage des modules désactivés, disparition du menu groupé Inventaire/Uniformes quand les deux sont désactivés, maintien de Véhicules, actualisation immédiate au changement d'UL.
  - `src/__tests__/components/StatsPage.test.tsx` — masquage de l'onglet « Frais » quand Notes de frais est désactivé sur l'UL.
  - `src/__tests__/components/GuidedTour.test.tsx` — exclusion des étapes des modules désactivés sur l'UL active.
  - `src/__tests__/components/UlFeatureRouteGuard.test.tsx` — redirection `/vehicles` quand un module est désactivé sur l'UL ou restreint globalement (`MenuSetting`), aucune redirection quand autorisé, sur `/vehicles`, pendant `loading` ou session non authentifiée.

## Version

- **Version** : `5.79.0` → `5.80.0` (`package.json`, `package-lock.json`)
- **Entrée `CHANGELOG.md`** :
  - `## [5.80.0] — 23 décembre 2026` — `### ✨ Ajouté` : activation/désactivation indépendante des quatre modules optionnels par UL depuis « Administration → Unités Locales » (Véhicules obligatoire, tout activé par défaut), effet immédiat sur la navigation, la visite guidée, Statistiques, les redirections et les QR codes publics, actualisation immédiate au changement d'UL sans reconnexion, préservation des données.

## Auto Run Result

Status: built
Review: none (pinned)

## Plan Change Log

## Review Triage Log

- **Boucle CI #1 (`inventory-stocks-lib.test.ts`)** :
  - Mise à jour des deux assertions `resolveStockByQrToken` dans `src/__tests__/integration/inventory-stocks-lib.test.ts` pour inclure `ulId` (`'ul-paris-18'` et `'ul-lyon-3'`), aligné sur le retour `{ id, name, ulId }` introduit pour `requireUlFeature(stock.ulId, 'inventory')`.
- **Boucle revue #1 (`story-activer-desactiver-features-par-ul-review.md`)** :
  - **Bloquant (`src/proxy.ts`)** : lecture de `token.userId` (au lieu de `token.id ?? token.sub`) et préservation de `token.roles` sans appel à `resolveSessionRoles` pour les sessions `@dev.local` ; tests mis à jour dans `src/__tests__/unit/proxy-ul-features.test.ts` (couvrant `userId` distinct de `sub` et le cas `@dev.local`).
  - **Mineur (`CLAUDE.md`)** : ajout de `npx tsx scripts/add-ul-enabled-features.ts` dans la section `Commands`.
  - **Mineur (`src/components/UlFeatureRouteGuard.tsx`)** : ajout du test composant `src/__tests__/components/UlFeatureRouteGuard.test.tsx`.

## Design Notes

- `MenuSettingsContext` utilise `useSession()` (`session?.user?.ulId`) + `AbortController` dans `fetchSettings` afin qu'une bascule rapide d'UL n'écrase jamais la configuration la plus récente.
- Dans `src/proxy.ts`, la sélection du client DB en mode démo lit le cookie `DEMO_COOKIE_NAME` (`isDemo && isDemoDbConfigured() ? getDemoClient() ?? prodDb : prodDb`), jamais `db` (qui dépend de `next/headers`).
- Les routes `DELETE /api/ul/[id]/qr-token` restent autorisées même si `missions` est désactivé pour permettre la révocation d'un QR compromis.

## Verification

**Commands:**
- `ob-verdict -- npm test` -- expected: `VERDICT: PASS (exit 0)`
- `ob-ci-check /data/worktrees/github.com/jndev-42/CRF-Fleet-management/feature-issue-227` -- expected: `ob-ci-check: PASS (...)`
