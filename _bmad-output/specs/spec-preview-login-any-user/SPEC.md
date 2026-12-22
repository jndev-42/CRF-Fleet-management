---
id: SPEC-preview-login-any-user
companions:
  - brownfield.md
sources: []
---

> **Contrat canonique.** Cette SPEC et les fichiers de `companions:` forment le contrat complet de ce qu'il faut construire, tester et valider.

# Connexion en preview avec n'importe quel compte

## Why

**Une douleur à lever.** Avec le nouveau workflow de la PR #217, chaque PR déploie une preview sur une copie migrée de la base de prod (`<dépôt>-pr-<n>`, créée depuis `cr-chauffeur`). En preview, Google est retiré, et la connexion en un clic ne connaît que les comptes `@preview.local`. Or ces comptes n'existent pas dans une copie de prod. Résultat : une preview n'a aujourd'hui aucun moyen de connexion utilisable. JN veut tester chaque feature avec de vrais comptes (rôles, UL et DT réels), sans mot de passe ni compte Google, et uniquement en preview.

## Capabilities

- **CAP-1**
  - **intent :** Sur `/login` d'une preview, le testeur recherche un compte par nom ou par email parmi les `User` existants de la base de preview, le choisit et entre en un clic.
  - **success :** Sur une preview dont la base contient le compte X, taper une partie du nom de X fait apparaître X ; un clic ouvre une session au nom de X, sans mot de passe ni écran Google.
- **CAP-2**
  - **intent :** La session ouverte est celle du compte choisi : identité, `userId`, rôles, UL, DT et blocage `INACTIF` sont lus dans la base, comme après une connexion Google en prod.
  - **success :** Pour un même compte, la session obtenue par le sélecteur (rôles, UL disponibles, UL active, DT disponibles) est identique à celle d'une connexion Google sur la même base. Un compte `INACTIF` reste bloqué.
- **CAP-3**
  - **intent :** Hors preview (production, dev local), il n'y a ni sélecteur, ni liste des comptes, ni connexion par simple choix d'email.
  - **success :** Sur une configuration de prod, `/login` n'affiche que Google, la liste des comptes répond 404, et une requête forgée vers le provider de connexion directe avec un email valide est refusée. Des tests automatisés le prouvent.
- **CAP-4**
  - **intent :** Le testeur change de compte en se déconnectant, ce qui le ramène au sélecteur.
  - **success :** Après une déconnexion, le sélecteur s'affiche et permet d'entrer sous un autre compte. La nouvelle session ne garde rien de la précédente (rôles, UL, DT).
- **CAP-5**
  - **intent :** Chaque base de preview recréée depuis la prod contient les comptes `@preview.local` (un par rôle), rattachés à l'UL Paris 18 et proposés à côté du sélecteur.
  - **success :** Sur une preview fraîchement déployée, chaque compte `@preview.local` se connecte en un clic. Sa session porte le rôle attendu, sur l'UL Paris 18 réelle de la copie.

## Constraints

- L'activation est décidée côté serveur et reste fermée par défaut. Elle exige deux signaux preview indépendants : la variable de build et l'environnement d'exécution Vercel. Si un signal manque ou diffère, la fonction est désactivée.
- Elle n'est jamais active quand l'app est branchée sur la base de prod (`cr-chauffeur`), même sur un déploiement preview.
- Seuls des `User` existants sont sélectionnables. Le flux ne crée aucun compte et refuse tout email absent de la base.
- Le sélecteur ne propose que les comptes en `@croix-rouge.fr`, en plus des comptes `@preview.local` seedés. Les autres domaines sont exclus, car la session les refuserait.
- Le seed des comptes preview est une étape du CI : dans le job `preview-db`, après la copie de la prod et les migrations de la PR, sur la base `<slug>-pr-<n>`. Un échec du seed fait échouer `preview-db`. L'étape vient du gabarit openbot : une clé `seed` dans `.openbot/deploy.toml` (`[db] seed = <commande>`) que `preview-db` exécute après les migrations, sur la base de preview et jamais sur la prod. Ce dépôt ne fait que déclarer la commande, sans écart au gabarit.
- Seule la base vient de la prod. Les appels externes (push, email, R2, API constructeurs, Drive) restent en preview comme aujourd'hui, mockés ou neutralisés. Cette fonction ne doit pas rendre un service réel joignable depuis une preview.
- La liste des comptes n'est servie qu'aux visiteurs non connectés d'une preview active. Elle ne renvoie que ce qu'il faut pour choisir : nom, email, UL de rattachement et rôles. Ailleurs, elle répond 404.
- Rien ne change en production : la restriction `@croix-rouge.fr`, le flux Google et l'impersonation existante restent tels quels.
- Les règles du projet s'appliquent : tests obligatoires (route : 401/403/400/cas nominal, composant avec état : RTL), `npm run lint` sans erreur ni avertissement, `npm run mcp:catalog` si une route est ajoutée.

## Non-goals

- Aucun changement en production ni en dev local (`DEV_USERS`, `npm run dev:prod`).
- Pas de Google OAuth en preview.
- Pas de création de compte depuis le sélecteur.
- Pas de bascule de compte en cours de session : l'impersonation existante reste la seule.
- Pas d'anonymisation de la copie de prod.

## Success signal

- Sur la preview d'une PR déployée par le nouveau CI, JN ouvre l'URL et choisit un vrai compte CHVL de la copie de prod. Il voit l'appli avec les UL et les droits de ce compte. Il se déconnecte, choisit un PRESIDENT et voit la vue président. Il n'a saisi ni mot de passe ni identifiant Google. Le même commit, déployé en production, n'affiche que Google et refuse une connexion directe forgée.

## Assumptions

- CAP-5 dépend d'une évolution du gabarit openbot, hors de ce dépôt (clé `seed` gérée par `ob-ci-init`, `ob-ci-check` et `ci.yml`). Elle n'est livrable qu'une fois le gabarit publié et la CI régénérée.
- Les previews sont protégées par la protection de déploiement Vercel (accès réservé à l'équipe). CLAUDE.md documente `VERCEL_AUTOMATION_BYPASS_SECRET` pour les previews protégées. Sans cette protection, toute personne ayant l'URL pourrait entrer en SUPER_ADMIN sur des données personnelles réelles.
- Les comptes `INACTIF` restent sélectionnables, pour tester le blocage.
- Le dev local ne change pas.

## Open Questions

- La configuration Vercel Preview garantit-elle qu'aucune intégration n'atteint un service réel avec les données copiées (VAPID, R2 de prod, `CREDENTIALS_ENCRYPTION_KEY` de prod, email, Drive) ? Aucun code ne neutralise selon `isPreview` : tout repose sur les variables. À vérifier avant la première preview sur copie de prod.
