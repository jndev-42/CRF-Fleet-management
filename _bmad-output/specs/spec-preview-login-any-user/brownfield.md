# Brownfield : points d'ancrage dans le code

Ce fichier recense l'état au commit `4c19f0aa` (main) et le CI de la PR #217 (`feature/issue-210`).

## Détection d'environnement

- `src/lib/env.ts` : `isPreview = NEXT_PUBLIC_APP_ENV === 'preview'` (évalué au build), `isDev = NODE_ENV === 'development'`, `isProd = !isPreview && !isDev`. **Aucun contrôle de `VERCEL_ENV`** : c'est le second signal (exécution) que demande la contrainte d'activation.
- Base lue : `TURSO_DATABASE_URL` / `TURSO_AUTH_TOKEN` (`src/lib/db.ts`). En preview, le CI les pose (`deploy --env` ou variable de branche Vercel). La base de prod s'appelle `cr-chauffeur` (`.openbot/deploy.toml`, `prod`), celle d'une preview `<slug dépôt>-pr-<n>`.

## Auth (`src/auth.ts`)

- `providers` : `Google` est retiré quand `isPreview`. `Credentials({ id: 'dev-credentials' })` est actif si `isDev || isPreview`. En preview, `authorize` ne connaît que `PREVIEW_USERS` (clé → email `@preview.local`) et n'injecte pas de `devRoles`. En dev, il injecte des `devRoles` statiques.
- `signIn` : `dev-credentials` → `true` sans autre contrôle. Une connexion directe par email doit donc vérifier elle-même que le `User` existe.
- `session` : les emails `@dev.local` et `@preview.local` contournent la vérification de domaine. Pour les autres, `originalEmail` doit finir par `@croix-rouge.fr` (ou par l'un de ces domaines), sinon la session porte `error: "Unauthorized"`. **Un compte de prod hors `@croix-rouge.fr` serait donc refusé** : il est exclu du sélecteur.
- `jwt` : rôles via `resolveSessionRoles` (UL active ou ancre DT), `availableULs` / `availableDTs` / `ulLookupPending`. Un compte `@croix-rouge.fr` sans `UserUL` déclenche `POST /api/me/ul-lookup`, un appel réel à l'annuaire Apps Script.
- Impersonation : codée en dur pour `jeannoel.durand@croix-rouge.fr` (`trigger === "update"`, `session.impersonateEmail`), auditée par `recordAudit`. Le sélecteur ne la remplace pas.
- Assertion MCP (`x-crf-mcp-assertion`) : chemin distinct, à ne pas toucher.

## Page de connexion

- `src/app/login/page.tsx` (Server Component, actions serveur `signIn`). En preview : boutons `PREVIEW_ACCOUNTS` et pas de Google. En dev : `DEV_ROLES`. En prod : Google seul. La garde d'open-redirect `resolveCallbackUrl()` (`src/lib/auth-callback-url.ts`) doit rester.
- `src/lib/preview-accounts.ts` : `PREVIEW_ACCOUNTS` (`@preview.local`), gardés (CAP-5).
- `src/components/admin/ImpersonationBanner.tsx` : bandeau existant, réutilisable pour signaler le compte en cours si besoin.

## Seed des comptes preview (CAP-5)

- `scripts/seed-preview-users.sql` / `.ts` (lisent `TURSO_DATABASE_URL` / `TURSO_AUTH_TOKEN`) : `INSERT OR IGNORE` d'une UL `ul-paris-18` / slug `paris-18`, des `User` `preview-user-*`, de leurs `UserUL` (rôles en CSV) vers `ul-paris-18`, et rafraîchissement des papiers. **Piège sur une copie de prod** : si Paris 18 y existe sous un autre id, l'insertion de l'UL est ignorée (slug unique) et les `UserUL` visent une UL absente. Le seed doit retrouver la vraie UL Paris 18 de la copie (par slug ou par nom), et vérifier si `resolveSessionRoles` lit aussi `UserRole`.
- Neutralité externe : `isPreview` n'est lu que par `auth.ts`, `login/page.tsx`, `Navbar.tsx` et `env.ts`. Push (`src/lib/push.ts`), R2 (`src/lib/r2.ts`), email, Drive et constructeurs ne testent pas la preview : leur neutralité dépend des variables Vercel Preview.

## CI de preview (PR #217, `.github/workflows/ci.yml`)

- `preview-db` : base Turso `<slug>-pr-<n>` recréée depuis la prod (`seed: {type: "database", name: cr-chauffeur}`), puis seules les migrations `scripts/add-*.ts` de la PR sont appliquées.
- `preview` : `vercel pull --environment=preview` → `vercel build` → `vercel deploy --prebuilt`. Les variables de l'environnement Preview de Vercel (dont `NEXT_PUBLIC_APP_ENV=preview`, défini pour toutes les branches d'après JN) viennent de `vercel pull`, et la base de `--env` (mode `deploy`) ou d'une variable de branche (mode `branch`). `vercel.json` coupe les déploiements Git automatiques.
- Pas de point d'extension pour un seed : `.openbot/migrate.sh` est un gabarit à ne pas retoucher (contrôlé par `ob-ci-check`), et `ob-ci-init` remet les jobs du gabarit dans `ci.yml`. Décision : le gabarit gagne une clé `[db] seed` dans `deploy.toml`, exécutée par `preview-db` après `migrate.sh`, sous les mêmes noms de variables de base (`TURSO_DATABASE_URL` / `TURSO_AUTH_TOKEN`), avec un refus si la base visée est la prod. Côté dépôt, il suffit de déclarer par exemple `seed = "npx tsx scripts/seed-preview-users.ts"`, une fois le script corrigé pour Paris 18.
- `preview-cleanup` : les bases `pr-<n>` sont supprimées à la fermeture de la PR.

## Tests existants à étendre

- `src/__tests__/unit/authCallbacks.test.ts` (callbacks `signIn` / `session` / `jwt`), `src/__tests__/unit/auth-callback-url.test.ts`. Patrons de mock : `src/__tests__/CLAUDE.md`.
