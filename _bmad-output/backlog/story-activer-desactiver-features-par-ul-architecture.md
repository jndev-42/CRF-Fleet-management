# Note d'architecture — Activer ou désactiver les fonctionnalités par Unité Locale

- **Story** : `_bmad-output/backlog/story-activer-desactiver-features-par-ul.md` (issue #227)
- **Branche** : `feature/issue-227`
- **Graphe** : `graphify-out/graph.json` mis à jour sans modèle (`.graphifyignore` présent : couvre uniquement `src/` et exclut docs, PDF, images, vidéos).

---

## 1. Vue d'ensemble et choix d'architecture

L'application dispose déjà d'un mécanisme global de visibilité des menus (`MenuSetting` + `MenuSettingsContext` + `src/lib/menuVisibility.ts`) et d'une garde centralisée dans `src/proxy.ts` (`dtGuard`). L'activation par Unité Locale s'inscrit directement dans ces deux rails existants, sans dupliquer de garde sur la trentaine de routes API métier :

1. **Stockage sur `UniteLocale`** : ajout d'une colonne JSON nullable `"enabledFeatures" TEXT` sur la table `"UniteLocale"` (même convention que `phoneNumbers` et `defaultParkingSpots`).
   - `NULL` (UL existantes avant migration et nouvelles UL créées via `POST /api/ul`) est interprété comme **tout activé** : `{ expenses: true, missions: true, inventory: true, uniforms: true }`.
   - Aucune donnée métier des modules n'est supprimée ni modifiée à la désactivation ; une réactivation restitue l'état complet.
2. **Intersection (ET logique) avec « Administration → Menus »** : une fonctionnalité optionnelle n'est visible et accessible que si le réglage global `MenuSetting` l'autorise pour les rôles de l'utilisateur **ET** qu'elle est activée sur l'UL active.
   - Quand une fonctionnalité est désactivée sur une UL, elle est masquée et bloquée pour **tous** les utilisateurs opérant sur cette UL (y compris `ADMIN` et `SUPER_ADMIN` sur cette UL). La réactivation reste toujours accessible depuis « Administration → Unités Locales ».
3. **Propagation client immédiate (multi-UL et édition en direct)** :
   - `GET /api/settings/menus` renvoie en plus `ulFeatures` (lu en base pour `session.user.ulId`, ou tout activé en vue DT / sans UL).
   - `MenuSettingsProvider` écoute `session?.user?.ulId` (via `useSession()`) et rafraîchit automatiquement `/api/settings/menus` à chaque changement d'UL active dans `ULContext`, sans reconnexion ni rechargement complet.
   - `ULsTab` appelle `refresh()` de `useMenuSettings()` après un `PATCH /api/ul/[id]` réussi pour mettre à jour immédiatement la barre de navigation, la visite guidée et l'onglet Frais des statistiques.
4. **Blocage serveur centralisé (`src/proxy.ts`) + garde client SPA (`UlFeatureRouteGuard`) + routes QR dédiées** :
   - **Pages et API authentifiées** : `src/proxy.ts` (qui tourne sous Node en Next 16) intercepte les préfixes de pages (`/expenses`, `/missions`, `/inventory`, `/uniforms`) et d'API (`/api/expenses`, `/api/expense-budgets`, `/api/stats/expenses`, `/api/missions`, `/api/inventory`, `/api/uniforms`), lit `enabledFeatures` de l'UL active (base prod ou base démo selon `DEMO_COOKIE_NAME`) ainsi que `MenuSetting`, et renvoie respectivement une redirection vers `/vehicles` (page) ou `403` JSON avec message explicite (API). Aucune requête DB supplémentaire sur les routes Véhicules.
   - **Bascule d'UL en SPA** : un composant léger `UlFeatureRouteGuard` monté dans `RootLayout` redirige vers `/vehicles` si l'utilisateur change d'UL alors qu'il se trouve déjà sur une page de module désactivé sur la nouvelle UL.
   - **Accès QR publics** (`/api/qr-ul/[token]/*`, `/api/qr-stock/[token]/*`, `/api/qr-uniforms/[token]/*`) : l'UL de référence est celle **propriétaire du QR code** (et non l'UL de session). Chaque route QR vérifie `requireUlFeature(targetUlId, feature)` et retourne `403` avec le message de désactivation, que les pages `/qr-ul/[token]`, `/qr-stock/[token]` et `/qr-uniforms/[token]` affichent déjà nativement dans leur encart d'erreur.
   - **Véhicules & DT intouchés** : aucune route `/vehicles`, `/api/vehicles`, `/api/trips`, `/api/reservations`, `/api/fleet-tracking`, `/api/qr/[token]/*` ni `/api/stats` (véhicules) n'est concernée.

### Hypothèses (mode sans questions)

- **Clé `vehicles` et clés inconnues** : rejetées par `.strict()` sur le schéma Zod `ulFeaturesPatchSchema` dans `PATCH /api/ul/[id]` → HTTP `400`.
- **Mise à jour partielle** : `PATCH /api/ul/[id]` fusionne `enabledFeatures` reçu avec l'état courant en base de l'UL (`{ ...current, ...patch }`), de sorte qu'un appel partiel (ex. `{ expenses: false }`) ne réinitialise pas les autres drapeaux.
- **Appels MCP** : `src/proxy.ts` traite aussi l'en-tête interne `x-crf-mcp-assertion` (via `verifyMcpAssertion` + `loadMcpPrincipal`) pour que les appels IA via `/api/mcp` respectent les mêmes restrictions d'UL.
- **QR token d'UL (`/api/ul/[id]/qr-token`)** : `GET`/`POST` vérifient `requireUlFeature(id, 'missions')` (403 si Missions est désactivé sur l'UL), tandis que `DELETE` reste autorisé pour permettre à un admin de révoquer un QR compromis même si le module est coupé.

---

## 2. Nœuds du graphe

Nœuds existants de `graphify-out/graph.json` touchés par le changement :

### Garde serveur, contexte et visibilité
- `src_proxy`, `src_proxy_hasactivedt`, `src_proxy_dtguard`, `src_proxy_proxy` (`src/proxy.ts`)
- `src_lib_menuvisibility`, `src_lib_menuvisibility_canseemenu`, `src_lib_menuvisibility_canseeuniformsmenu`, `src_lib_menuvisibility_canseeinventorymenu`, `src_lib_menuvisibility_canseemissionsmenu` (`src/lib/menuVisibility.ts`)
- `src_lib_contexts_menusettingscontext`, `src_lib_contexts_menusettingscontext_menusettingscontextvalue`, `src_lib_contexts_menusettingscontext_menusettingsprovider`, `src_lib_contexts_menusettingscontext_usemenusettings` (`src/lib/contexts/MenuSettingsContext.tsx`)
- `src_lib_apiauth_forbiddenresponse` (`src/lib/apiAuth.ts`)

### API UL et paramètres de menus
- `src_app_api_ul_route`, `src_app_api_ul_route_get`, `src_app_api_ul_route_posthandler` (`src/app/api/ul/route.ts`)
- `src_app_api_ul_id_route`, `src_app_api_ul_id_route_updateulschema`, `src_app_api_ul_id_route_patchhandler`, `src_app_api_ul_id_route_patch` (`src/app/api/ul/[id]/route.ts`)
- `src_app_api_ul_id_qr_token_route`, `src_app_api_ul_id_qr_token_route_get` (`src/app/api/ul/[id]/qr-token/route.ts`)
- `src_app_api_settings_menus_route`, `src_app_api_settings_menus_route_get` (`src/app/api/settings/menus/route.ts`)
- `src_lib_mcp_schemas_generated`, `src_lib_mcp_schemas_generated_mcp_route_schemas` (`src/lib/mcp/schemas.generated.ts`)

### API QR publiques (Missions, Inventaire, Uniformes)
- `src_app_api_qr_ul_token_route`, `src_app_api_qr_ul_token_route_get` (`src/app/api/qr-ul/[token]/route.ts`)
- `src_app_api_qr_ul_token_drivers_route`, `src_app_api_qr_ul_token_drivers_route_get` (`src/app/api/qr-ul/[token]/drivers/route.ts`)
- `src_app_api_qr_ul_token_vehicles_route`, `src_app_api_qr_ul_token_vehicles_route_get` (`src/app/api/qr-ul/[token]/vehicles/route.ts`)
- `src_app_api_qr_ul_token_mission_report_route`, `src_app_api_qr_ul_token_mission_report_route_posthandler` (`src/app/api/qr-ul/[token]/mission-report/route.ts`)
- `src_lib_inventory_stocks`, `src_lib_inventory_stocks_resolvestockbyqrtoken` (`src/lib/inventory/stocks.ts`)
- `src_app_api_qr_stock_token_stock_route`, `src_app_api_qr_stock_token_stock_route_get` (`src/app/api/qr-stock/[token]/stock/route.ts`)
- `src_app_api_qr_stock_token_adjust_route`, `src_app_api_qr_stock_token_adjust_route_posthandler` (`src/app/api/qr-stock/[token]/adjust/route.ts`)
- `src_app_api_qr_uniforms_token_catalog_route`, `src_app_api_qr_uniforms_token_catalog_route_get` (`src/app/api/qr-uniforms/[token]/catalog/route.ts`)
- `src_app_api_qr_uniforms_token_loans_route`, `src_app_api_qr_uniforms_token_loans_route_posthandler` (`src/app/api/qr-uniforms/[token]/loans/route.ts`)
- `src_app_api_qr_uniforms_token_laundry_route`, `src_app_api_qr_uniforms_token_laundry_route_get` (`src/app/api/qr-uniforms/[token]/laundry/route.ts`)
- `src_app_api_qr_uniforms_token_laundry_loanid_route`, `src_app_api_qr_uniforms_token_laundry_loanid_route_posthandler` (`src/app/api/qr-uniforms/[token]/laundry/[loanId]/route.ts`)

### Interface utilisateur
- `src_app_layout`, `src_app_layout_rootlayout` (`src/app/layout.tsx`)
- `src_components_navbar`, `src_components_navbar_navbar` (`src/components/Navbar.tsx`)
- `src_components_guidedtour`, `src_components_guidedtour_buildactivesteps`, `src_components_guidedtour_guidedtour` (`src/components/GuidedTour.tsx`)
- `src_app_stats_page`, `src_app_stats_page_statspage` (`src/app/stats/page.tsx`)
- `src_app_uniforms_page`, `src_app_uniforms_page_uniformspage` (`src/app/uniforms/page.tsx`)
- `src_components_admin_ulstab`, `src_components_admin_ulstab_ul`, `src_components_admin_ulstab_ulstab`, `src_components_admin_ulstab_ulstab_handleopenmodal`, `src_components_admin_ulstab_ulstab_handlesubmit` (`src/components/admin/ULsTab.tsx`)

---

## 3. Fichiers à créer et modifier

### Fichiers à créer

| Fichier | Rôle |
| --- | --- |
| `src/lib/ul-features.ts` | Module pur (client/serveur/proxy) : constantes `UL_OPTIONAL_FEATURES`, types `UlOptionalFeature` / `UlFeatures`, `DEFAULT_UL_FEATURES`, `UL_FEATURE_LABELS`, `parseUlFeatures()`, `isUlFeatureEnabled()`, `ulFeaturesPatchSchema` (Zod `.strict()`), `featureForPagePath()`, `featureForApiPath()`, `disabledFeatureMessage()`. |
| `src/lib/ul-features.server.ts` | Helpers serveur (DB) : `getUlFeatures(ulId, client?)`, `getGlobalMenuVisibility(feature, client?)`, `requireUlFeature(ulId, feature, client?)` (renvoie `NextResponse` 403 ou `null`). |
| `src/components/UlFeatureRouteGuard.tsx` | Composant client monté dans `RootLayout` : redirige vers `/vehicles` lors d'un changement d'UL active en SPA (ou d'un rafraîchissement des réglages) si la page courante appartient à une fonctionnalité désactivée pour l'UL ou bloquée par le réglage global. |
| `scripts/add-ul-enabled-features.ts` | Migration production idempotente (`--apply`, dry-run par défaut, `--env`) ajoutant `"enabledFeatures" TEXT` à `"UniteLocale"` puis vérifiant via `PRAGMA table_info`. À exécuter **avant** le déploiement. |

### Fichiers à modifier

#### Base de données & fixtures
- `scripts/setup-dev.ts` : ajouter `"enabledFeatures" TEXT` dans `CREATE TABLE IF NOT EXISTS "UniteLocale"` et dans le bloc de migration `PRAGMA table_info("UniteLocale")`.
- `src/__tests__/integration/setup.ts` : ajouter `enabledFeatures TEXT` dans les **deux** définitions `CREATE TABLE IF NOT EXISTS "UniteLocale"`.

#### Logique métier & garde serveur
- `src/lib/menuVisibility.ts` : ajouter `canSeeFeatureMenu(feature: UlOptionalFeature, visibility: MenuVisibility, roles: string[]): boolean` qui aiguille vers `canSeeMenu` (`expenses`), `canSeeMissionsMenu` (`missions`), `canSeeInventoryMenu` (`inventory`), `canSeeUniformsMenu` (`uniforms`).
- `src/proxy.ts` :
  - Refactoriser la lecture du JWT (factoriser `getSessionToken(req)` pour éviter de décoder deux fois le JWT entre `dtGuard` et `ulFeatureGuard`).
  - Ajouter `ulFeatureGuard(req, isApi, isDemo)` exécuté après `dtGuard` uniquement si `featureForApiPath(pathname)` (API) ou `featureForPagePath(pathname)` (page) est non nul :
    - Résout `ulId` (et `userId`/`roles`) depuis le JWT ou l'en-tête `x-crf-mcp-assertion`.
    - Sélectionne le client DB (`isDemo && isDemoDbConfigured() ? getDemoClient() ?? prodDb : prodDb`).
    - Vérifie en parallèle `getUlFeatures(ulId, client)` et `getGlobalMenuVisibility(feature, client)` :
      - Si `!ulFeatures[feature]` → API : `403 { error: disabledFeatureMessage(feature) }` ; Page : redirection `307` vers `/vehicles`.
      - Si `!canSeeFeatureMenu(feature, visibility, roles)` (en résolvant les rôles frais via `resolveSessionRoles` lorsque `visibility` est `'admin_only'` ou `'super_admin_only'`) → API : `403` ; Page : redirection vers `/vehicles`.
- `src/app/api/settings/menus/route.ts` : dans `GET`, lire aussi `getUlFeatures(session.user.ulId)` (si `!session.user.dtId && session.user.ulId && session.user.ulId !== 'default'`, sinon `DEFAULT_UL_FEATURES`) et renvoyer `{ settings, ulFeatures }`.
- `src/app/api/ul/route.ts` :
  - `GET` : ajouter `ul.enabledFeatures` au `SELECT` et exposer `enabledFeatures: parseUlFeatures(r.enabledFeatures)` sur chaque UL.
  - `POST` : exposer `enabledFeatures: { ...DEFAULT_UL_FEATURES }` dans la réponse `201`.
- `src/app/api/ul/[id]/route.ts` :
  - Ajouter `enabledFeatures: ulFeaturesPatchSchema.optional()` à `updateUlSchema`.
  - Dans `patchHandler`, lire `SELECT id, enabledFeatures FROM "UniteLocale" WHERE id = ? AND isDtStructure = 0`, rejeter si aucun champ fourni (incluant `enabledFeatures === undefined`), fusionner `{ ...parseUlFeatures(real.rows[0].enabledFeatures), ...enabledFeatures }` et exécuter `UPDATE "UniteLocale" SET enabledFeatures = ? WHERE id = ?`.
  - L'autorisation (`isSuper || isLocalAdmin` → 403 sinon) et l'audit (`withAudit(..., { action: "Modification d'une UL", entityType: 'ul' })`) sont déjà en place et couvrent automatiquement cette modification.
- `src/app/api/ul/[id]/qr-token/route.ts` : dans `GET` (et `POST` qui lui délègue), appeler `requireUlFeature(id, 'missions')` avant de retourner/créer le token.
- `src/lib/mcp/schemas.generated.ts` : régénérer via `npm run mcp:catalog` après modification de `updateUlSchema`.

#### API QR publiques (vérification sur l'UL du token)
- `src/lib/inventory/stocks.ts` : dans `resolveStockByQrToken(token)`, sélectionner `id, name, ulId` et retourner `{ id, name, ulId }`.
- `src/app/api/qr-ul/[token]/route.ts`, `drivers/route.ts`, `vehicles/route.ts`, `mission-report/route.ts` : après résolution de l'UL par `qrToken`, appeler `const blocked = await requireUlFeature(ulId, 'missions'); if (blocked) return blocked;`.
- `src/app/api/qr-stock/[token]/stock/route.ts`, `adjust/route.ts` : après `resolveStockByQrToken(token)`, appeler `const blocked = await requireUlFeature(stock.ulId, 'inventory'); if (blocked) return blocked;`.
- `src/app/api/qr-uniforms/[token]/catalog/route.ts`, `loans/route.ts`, `laundry/route.ts`, `laundry/[loanId]/route.ts` : après `resolveUlByUniformQrToken(token)`, appeler `const blocked = await requireUlFeature(ul.id, 'uniforms'); if (blocked) return blocked;`.

#### Interface utilisateur
- `src/lib/contexts/MenuSettingsContext.tsx` :
  - Lire `const { data: session } = useSession(); const activeUlId = session?.user?.ulId ?? null;`.
  - Stocker `ulFeatures` (initialisé à `DEFAULT_UL_FEATURES`), mis à jour depuis `data.ulFeatures` de `/api/settings/menus`.
  - Relancer `fetchSettings` lorsque `activeUlId` change (avec `AbortController` pour ignorer une réponse obsolète lors de bascules rapides).
  - Exposer `ulFeatures` et `isFeatureEnabled(feature: UlOptionalFeature): boolean` dans `MenuSettingsContextValue`.
- `src/app/layout.tsx` : monter `<UlFeatureRouteGuard />` à l'intérieur de `ULProvider` (uniquement si `session?.user`).
- `src/components/Navbar.tsx` :
  - Combiner `isFeatureEnabled(...)` avec les contrôles existants pour `expenses`, `inventory` (`showInventoryStock`), `uniforms` (`showInventoryUniforms`) et `missions`.
  - `InventoryNavMenu` disparaît déjà automatiquement quand `showInventoryStock` et `showInventoryUniforms` sont tous deux faux.
- `src/components/GuidedTour.tsx` :
  - Passer `isFeatureEnabled` à `buildActiveSteps(roles, getVisibility, isFeatureEnabled)` et filtrer les étapes `nav-expenses`, `nav-inventory` (Inventaire vs Uniformes) et `nav-missions`.
- `src/app/stats/page.tsx` :
  - Consommer `useMenuSettings()` et conditionner `canViewExpensesStats` par `isFeatureEnabled('expenses') && canSeeMenu(getVisibility('expenses'), userRoles)`. L'onglet retombe automatiquement sur `vehicles` si `canViewExpensesStats` devient faux.
- `src/app/uniforms/page.tsx` :
  - Ajouter `isFeatureEnabled('uniforms')` dans `canAccess` (cohérent avec `UlFeatureRouteGuard` et évite de lancer `useUniformCatalog` quand Uniformes est coupé).
- `src/components/admin/ULsTab.tsx` :
  - Ajouter `enabledFeatures?: UlFeatures` à l'interface `UL` et l'état `formEnabledFeatures` (initialisé dans `handleOpenModal` via `ul.enabledFeatures ?? DEFAULT_UL_FEATURES`).
  - Dans la modale d'édition (`editingUl`), ajouter une section « Fonctionnalités de l'UL » :
    - Case cochée et verrouillée (`disabled`) pour **Véhicules** avec mention « Obligatoire ».
    - 4 cases à cocher indépendantes pour **Notes de frais**, **Missions**, **Inventaire**, **Uniformes**.
  - Envoyer `enabledFeatures: formEnabledFeatures` dans le corps du `PATCH /api/ul/${editingUl.id}` et appeler `refreshMenuSettings()` après succès.

---

## 4. Interfaces et contrats à ajouter

### `src/lib/ul-features.ts`

```ts
export const UL_OPTIONAL_FEATURES = ['expenses', 'missions', 'inventory', 'uniforms'] as const;
export type UlOptionalFeature = (typeof UL_OPTIONAL_FEATURES)[number];
export type UlFeatures = Record<UlOptionalFeature, boolean>;

export const DEFAULT_UL_FEATURES: UlFeatures = {
    expenses: true,
    missions: true,
    inventory: true,
    uniforms: true,
};

export const ulFeaturesPatchSchema = z.object({
    expenses: z.boolean().optional(),
    missions: z.boolean().optional(),
    inventory: z.boolean().optional(),
    uniforms: z.boolean().optional(),
}).strict();

export function parseUlFeatures(raw: unknown): UlFeatures;
export function isUlFeatureEnabled(features: Partial<UlFeatures> | null | undefined, feature: UlOptionalFeature): boolean;
export function featureForPagePath(pathname: string): UlOptionalFeature | null;
export function featureForApiPath(pathname: string): UlOptionalFeature | null;
export function disabledFeatureMessage(feature: UlOptionalFeature): string;
```

### `PATCH /api/ul/[id]` (extension rétrocompatible)

- Corps accepté (champ optionnel) :
  ```json
  {
    "enabledFeatures": {
      "expenses": false,
      "missions": true,
      "inventory": true,
      "uniforms": false
    }
  }
  ```
- Rejet `400` si `enabledFeatures` contient `vehicles` ou toute clé hors `UL_OPTIONAL_FEATURES`, ou une valeur non booléenne.
- Rejet `403` si l'appelant est `ADMIN` sur une autre UL ou n'a ni `ADMIN` ni `SUPER_ADMIN`.

### `GET /api/settings/menus` (extension rétrocompatible)

```json
{
  "settings": [{ "menu_key": "expenses", "visibility": "available" }],
  "ulFeatures": { "expenses": true, "missions": true, "inventory": true, "uniforms": true }
}
```

### `MenuSettingsContextValue` (extension rétrocompatible)

```ts
interface MenuSettingsContextValue {
    settings: MenuSetting[];
    ulFeatures: UlFeatures;
    loading: boolean;
    getVisibility: (key: string) => MenuVisibility;
    isFeatureEnabled: (feature: UlOptionalFeature) => boolean;
    refresh: () => void;
}
```

---

## 5. Tests à écrire

1. **Unitaires (`src/__tests__/unit/ulFeatures.test.ts`)** :
   - `parseUlFeatures` sur `null`, chaîne vide, JSON corrompu, JSON partiel (clés absentes → `true`), JSON complet.
   - `ulFeaturesPatchSchema` : accepte partiel et complet ; rejette `{ vehicles: false }` et toute clé inconnue.
   - `featureForPagePath` et `featureForApiPath` : vérifie tous les préfixes des 4 modules (y compris `/missions/new`, `/missions/123/edit`, `/missions/photos`, `/api/expense-budgets`, `/api/stats/expenses/csv`) et confirme `null` pour `/vehicles`, `/stats`, `/api/stats`, `/api/vehicles`, `/api/qr/*`, `/api/qr-ul/*`, `/api/ul`.
   - `canSeeFeatureMenu` : vérifie l'intersection global × rôle.
2. **Proxy (`src/__tests__/unit/proxy-ul-features.test.ts`, modèle `proxy-dt.test.ts`)** :
   - Page d'un module désactivé sur l'UL → redirection vers `/vehicles` (y compris sous-pages `/missions/new`, `/missions/abc/edit`, `/missions/photos`, et même pour un `ADMIN` ou `SUPER_ADMIN` sur cette UL).
   - API d'un module désactivé sur l'UL (dont `/api/stats/expenses*` et `/api/expense-budgets`) → HTTP `403` avec message explicite.
   - Véhicules (`/vehicles`, `/api/vehicles`, `/api/stats`) toujours autorisés.
   - Combinaison réglage global `MenuSetting` (`disabled`, `super_admin_only`) prioritaire sur une UL activée, et UL désactivée prioritaire sur un réglage global `available`.
   - Mode DT actif inchangé (`dtGuard` reste prioritaire).
3. **Intégration API (`src/__tests__/integration/ul-enabled-features.test.ts`)** :
   - `GET /api/ul` et `POST /api/ul` : toutes les fonctionnalités activées par défaut pour une UL existante (`NULL`) et une UL nouvellement créée.
   - `PATCH /api/ul/[id]` : succès pour `ADMIN` sur son UL et `SUPER_ADMIN` sur toute UL (avec fusion partielle et trace dans `AuditLog`) ; `403` pour `ADMIN` sur une autre UL et pour `CADRE`/`PRESIDENT`/`CHVL` ; `400` si `{ vehicles: false }` ou clé inconnue.
   - `GET /api/settings/menus` : renvoie `ulFeatures` de l'UL active de la session, et reflète immédiatement un changement d'UL.
   - Préservation des données : désactivation puis réactivation d'une fonctionnalité ne modifie ni ne supprime les enregistrements existants.
   - Routes QR publiques (`/api/qr-ul/[token]`, `/api/qr-ul/[token]/mission-report`, `/api/qr-stock/[token]/stock`, `/api/qr-stock/[token]/adjust`, `/api/qr-uniforms/[token]/catalog`, `/api/qr-uniforms/[token]/loans`) : retournent `403` quand la fonctionnalité est désactivée sur l'UL du QR (même si elle est activée sur l'UL du scanneur), et `200`/`201` après réactivation.
4. **Composants (`src/__tests__/components/`)** :
   - `ULsTab` : affichage de « Véhicules » coché/désactivé (obligatoire), bascule des 4 cases optionnelles, envoi de `enabledFeatures` au `PATCH`, appel de `refresh()`.
   - `Navbar` : masquage des entrées désactivées, disparition du menu groupé Inventaire/Uniformes quand les deux sont coupés, maintien permanent de « Véhicules », mise à jour immédiate au changement d'UL.
   - `StatsPage` : disparition de l'onglet « Frais » quand `expenses` est désactivé sur l'UL (et repli sur l'onglet « Véhicules »).
   - `GuidedTour` : exclusion des étapes liées aux modules désactivés.

---

## 6. Risques et points d'attention

- **Ordre de déploiement (migration obligatoire avant mise en production)** : `GET /api/ul`, `PATCH /api/ul/[id]` et `getUlFeatures` lisent la colonne `UniteLocale.enabledFeatures`. Si la migration `scripts/add-ul-enabled-features.ts --apply` n'est pas exécutée avant déploiement, ces requêtes SQL échoueront (`no such column`). Mitigation : script idempotent avec dry-run + vérification post-exécution, et valeur `NULL` rétrocompatible.
- **Performance dans `src/proxy.ts`** : le proxy ne doit jamais interroger la base sur les routes Véhicules, les assets statiques ou les routes hors des 4 modules. La garde `ulFeatureGuard` est strictement court-circuitée par `featureForApiPath` / `featureForPagePath` avant toute lecture de JWT ou de DB.
- **Mode démo dans `src/proxy.ts`** : dans le proxy, `headers()` de `next/headers` n'est pas disponible ; le choix entre `prodDb` et `demoDb` doit se faire directement via le cookie `DEMO_COOKIE_NAME` (déjà lu dans `proxy.ts`), jamais via `db` aiguillé par `hasDemoHeader()`.
- **Cohérence du cache client au changement d'UL** : lors d'un `switchUL` rapide, une réponse `/api/settings/menus` en vol pour l'ancienne UL ne doit pas écraser celle de la nouvelle UL ; utiliser un `AbortController` dans `MenuSettingsProvider`.
- **Catalogue MCP** : ne pas oublier `npm run mcp:catalog` après l'ajout de `enabledFeatures` dans `updateUlSchema` afin que le test de fraîcheur du catalogue MCP passe en CI.
