---
title: 'Choisir le nombre de lignes affichées dans le tableau des utilisateurs'
type: feature
ticket: '4'
created: '2026-12-31'
status: built
baseline_revision: '53ede2644558021aaba0f9d6bca39b568a05fe6c'
route: oneshot
route_source: auto
risk: low
review: none
review_source: pinned
lenses_ran: []
review_loop_iteration: 0
followup_review_recommended: false
context: []
warnings: []
deferred: []
---

<intent-contract>

## Intent

**Problem:** Le tableau des utilisateurs de la page Administration (`UsersTab` / `UsersTable`) impose une taille de page fixe de 6 lignes, sans possibilité pour l'utilisateur d'adapter le nombre de lignes affichées.

**Approach:** Remplacer la limite fixe de 6 lignes par une taille de page dynamique initialisée à `10` dans `UsersTab`, pilotée par un sélecteur « Lignes par page » (`5`, `10`, `15`, `20`, `50`) intégré dans le pied de tableau de `UsersTable`, en réinitialisant la page à `1` uniquement sur changement de taille de page tout en préservant la compatibilité avec la recherche, les filtres par UL, les mutations de liste, tous les rôles et le responsive mobile.

</intent-contract>

## Implementation Notes

Route `oneshot` retenue : modification localisée et mécanique (~60 lignes de code applicatif sur 3 fichiers + tests unitaires sur 2 fichiers), entièrement spécifiée par la story [story-taille-page-tableau-utilisateurs.md](story-taille-page-tableau-utilisateurs.md) et la note d'architecture [story-taille-page-tableau-utilisateurs-architecture.md](story-taille-page-tableau-utilisateurs-architecture.md).

- `src/components/admin/UsersTable.tsx` : export de `USERS_PAGE_SIZE_OPTIONS` (`[5, 10, 15, 20, 50]`), `UsersPageSize` et `DEFAULT_USERS_PAGE_SIZE` (`10`) ; ajout des props `pageSize` et `onPageSizeChange` ; rendu du `<label>` + `<select className="form-select">` « Lignes par page » dans le pied de tableau `.pied`.
- `src/components/admin/UsersTable.module.css` : ajout des classes `.piedInfos`, `.taillePage` et `.taillePageSelect` (avec `width: auto` et règle responsive `@media (max-width: 760px)` à `min-height: 44px; font-size: 16px`).
- `src/components/admin/UsersTab.tsx` : remplacement de `usersPerPage = 6` par `useState<UsersPageSize>(DEFAULT_USERS_PAGE_SIZE)` et ajout de `handlePageSizeChange` qui met à jour `pageSize` et remet `currentPage` à `1` ; `handleSearch`, `handleScope` et le clamp `Math.min(requestedPage, totalPages)` conservent `pageSize`.
- `src/__tests__/components/UsersTable.test.tsx` : mise à jour de `baseProps` et ajout de 3 tests unitaires sur le sélecteur de taille de page.
- `src/__tests__/components/UsersTab.test.tsx` : adaptation des 2 tests de pagination qui supposaient 6 lignes/page (`length: 8` → `11`, `length: 7` → `11`) et ajout de 7 tests couvrant les 6 exigences de la story.
- CI : `ob-ci-init` (`deploy.toml présent, gardé ; CI conforme, gardée : rien à écrire`), `ob-ci-check: PASS (gabarit, avec deploy.toml)`.

## Plan Change Log

## Review Triage Log

## Verification

**Commands:**
- `ob-verdict -- npx vitest run src/__tests__/components/UsersTable.test.tsx src/__tests__/components/UsersTab.test.tsx` -- expected: tous les tests passent (exit 0) -> PASS (2 fichiers, 44 tests)
- `npx tsc --noEmit` -- expected: aucune erreur TypeScript (exit 0) -> PASS
- `npx eslint --max-warnings=0 src/components/admin/UsersTable.tsx src/components/admin/UsersTab.tsx src/__tests__/components/UsersTable.test.tsx src/__tests__/components/UsersTab.test.tsx` -- expected: aucun avertissement ni erreur (exit 0) -> PASS

## Tests

- Commande : `npx vitest run src/__tests__/components/UsersTable.test.tsx src/__tests__/components/UsersTab.test.tsx`
- VERDICT: PASS (exit 0)
- Tests ajoutés / adaptés :
  - `src/__tests__/components/UsersTable.test.tsx` :
    - exactitude des 5 options (`5`, `10`, `15`, `20`, `50`) et valeur courante sélectionnée (exigence 1) ;
    - appel de `onPageSizeChange` avec la valeur numérique sélectionnée (exigence 2) ;
    - présence et accessibilité du sélecteur en lecture seule (`isAdmin: false, isReadOnly: true`) et sur liste vide (exigences 4 et 6).
  - `src/__tests__/components/UsersTab.test.tsx` :
    - adaptation des 2 tests existants qui reposaient sur 6 lignes/page au défaut de 10 lignes/page ;
    - affichage par défaut à 10 lignes et liste exacte des options `5`, `10`, `15`, `20`, `50` (exigence 1) ;
    - changement dynamique sur 55 comptes (`5`, `15`, `20`, `50`) avec vérification du nombre de lignes, de la plage, du nombre total de pages (`11`, `4`, `3`, `2`) et des boutons « Précédent » / « Suivant » (exigence 2) ;
    - retour à la page 1 lors d'un changement de taille de page depuis la page 3 (exigence 3) ;
    - conservation de la taille de page avec les filtres par UL et la recherche, y compris sur résultat vide `0 à 0 sur 0`, `Page 1 sur 1` (exigence 4) ;
    - conservation de `5` lignes/page et retour automatique à une page existante après rattachement ou suppression du seul compte de la dernière page (exigence 5) ;
    - fonctionnement identique en lecture seule (`isAdmin: false, isReadOnly: true`) (exigence 6).

## Version

- Ancienne version : `5.84.0`
- Nouvelle version : `5.85.0`
- Entrée `CHANGELOG.md` :
  ```markdown
  ## [5.85.0] — 31 décembre 2026

  ### Ajouté

  - Dans « Administration → Utilisateurs », vous pouvez désormais choisir le nombre de lignes affichées par page (5, 10, 15, 20 ou 50, avec 10 lignes par défaut) depuis le pied du tableau. Le choix reste actif avec la recherche et les filtres par UL.
  ```

## Auto Run Result

- Status: built
- Summary: Ajout du sélecteur dynamique de nombre de lignes par page (`5`, `10`, `15`, `20`, `50`, défaut `10`) dans le pied du tableau des utilisateurs (`UsersTab` / `UsersTable`), compatible avec la recherche, les filtres par UL, les mutations de liste, la lecture seule et le responsive mobile.
- Files changed:
  - `src/components/admin/UsersTable.tsx` : constantes `USERS_PAGE_SIZE_OPTIONS` / `DEFAULT_USERS_PAGE_SIZE`, props `pageSize` / `onPageSizeChange` et sélecteur « Lignes par page » dans le pied de tableau.
  - `src/components/admin/UsersTable.module.css` : mise en page responsive du pied de tableau et règle tactile mobile `44px` / `16px`.
  - `src/components/admin/UsersTab.tsx` : état local `pageSize` initialisé à `10` et handler `handlePageSizeChange` avec retour à la page 1.
  - `src/__tests__/components/UsersTable.test.tsx` : mise à jour de `baseProps` et 3 tests unitaires du sélecteur.
  - `src/__tests__/components/UsersTab.test.tsx` : adaptation des 2 tests basés sur 6 lignes/page et 7 tests couvrant les 6 exigences.
  - `package.json`, `package-lock.json`, `CHANGELOG.md` : incrément de version `5.84.0` → `5.85.0` et entrée utilisateur du changelog.
  - `_bmad-output/backlog/story-taille-page-tableau-utilisateurs-plan.md` : plan BMAD et résultats de vérification.
- Review: none, no lenses launched
- Verification:
  - `ob-verdict -- npx vitest run src/__tests__/components/UsersTable.test.tsx src/__tests__/components/UsersTab.test.tsx` → `VERDICT: PASS (exit 0)` (44/44 tests)
  - `npx tsc --noEmit` → exit 0
  - `npx eslint --max-warnings=0 src/components/admin/UsersTable.tsx src/components/admin/UsersTab.tsx src/__tests__/components/UsersTable.test.tsx src/__tests__/components/UsersTab.test.tsx` → exit 0
  - `ob-ci-init` → `deploy.toml présent, gardé ; CI conforme, gardée : rien à écrire`
  - `ob-ci-check` → `ob-ci-check: PASS (gabarit, avec deploy.toml)`
- Residual risks: La suite complète `npm test` n'a pas été exécutée localement (prise en charge par la CI).
