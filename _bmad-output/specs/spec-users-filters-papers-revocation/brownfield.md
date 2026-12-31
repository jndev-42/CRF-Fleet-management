# Existant à connaître

## Tableau des utilisateurs

- `src/app/users/page.tsx` charge tous les comptes (`GET /api/users`) ; `src/components/admin/UsersTab.tsx` fait recherche et pagination côté client ; `UsersTable.tsx` affiche.
- L'API renvoie déjà `homeUlId` (rattachement) et `ulIds` (toutes les UL). `ulIds` manque aux types `User` de la page et de `src/components/admin/types.ts`.
- `UsersTab` accepte `userUlId`, mais la page ne le lui passe pas.
- `session.user.ulId` peut valoir `'default'` : c'est un placeholder, pas une UL.
- `assignUL` ne met à jour que la table locale `userULs`, pas `users` : un filtre fondé sur `users` seul resterait périmé après un rattachement.

## Papiers

- État dans `User` : `papiers_valides`, `last_validation`, `start_date_invalidation_process`, `validated_by`. Règle unique : `getLicenseStatus` (`src/lib/licenseStatus.ts`). `papiers_valides = 0` avec une date de départ égale au jour de Paris donne la grâce de 14 jours.
- Validation : `PATCH /api/users/[email]/validate-papers`. Le segment `[email]` reçoit l'identifiant du compte. Contrôles à reprendre : `canAccessAdminPanel`, refus sur soi-même, appartenance à l'UL active via `UserUL`. Cette route accepte aussi les comptes sans UL ; l'annulation, non (hors SUPER_ADMIN).
- Rôle chauffeur lu en base : `holdsDriverRole` (`src/lib/licenseLifecycle.ts`).
- Après une validation, la page émet `license-validated`.

## Rappels

- `src/lib/alerts/papersCheck.ts` et `papers.ts` : un cycle est identifié par le compte et la date de départ. Un cycle démarré hors du contrôle quotidien n'a pas de marque `papers-cycle:` ; à sa première rencontre, le contrôle tait le rappel `expired`. L'annulation doit donc envoyer elle-même le premier message.
- Si l'annulation pose la marque `papers-cycle:`, elle doit aussi poser la clé `papers-expired:`, sinon le contrôle renvoie ce premier message.
- Annuler, valider puis annuler le même jour retombe sur le même cycle : des clés déjà présentes ne doivent pas provoquer d'erreur.
- `notifyPapersValidated` est le modèle d'envoi : comptes bloqués exclus, ne lève jamais.
- `papers-expired` porte déjà un texte adapté (« Vos papiers doivent être revalidés… à partir du … »), mais son origine est `scheduled` : hors production, ni push ni mail. Un message envoyé sur action demande une entrée d'origine `action` dans `src/lib/mail/notices.ts`.

## Livraison

- Tests exigés : route (401, 403, 404, happy path), composants, notification.
- Nouvelle route : `npm run mcp:catalog`, sinon le test `mcp-catalog` échoue.
- Version dans `package.json` et `package-lock.json`, une seule entrée `CHANGELOG.md` pour la PR, en français, côté utilisateur.
