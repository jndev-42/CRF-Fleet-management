# Note d'architecture — Choisir le nombre de lignes affichées dans le tableau des utilisateurs

- **Story** : `_bmad-output/backlog/story-taille-page-tableau-utilisateurs.md` (issue `#236`)
- **Dépôt / branche** : `jndev-42/CRF-Fleet-management` — `feature/issue-236`
- **Risque** : faible (changement strictement côté client, sans modification d'API ni de base de données)
- **Graphe du code** : `graphify-out/graph.json` régénéré sans modèle (`7 693` nœuds, `25 867` liens). `.graphifyignore` est présent et limite l'indexation au code sous `src/` (en excluant documentation, PDF, images et configurations hors code).

---

## 1. Décision d'architecture

L'onglet « Utilisateurs » de la page Administration (`UsersTab`) pagine déjà côté client la liste complète fournie par `AdminPageContent` (`src/app/users/page.tsx`) avec une constante fixe `usersPerPage = 6`. L'évolution consiste à :

1. **Rendre la taille de page dynamique dans `UsersTab`** via un état local initialisé à `10` (non persisté, conformément aux bornes de la story) et réinitialiser la page courante à `1` uniquement lors d'un changement de taille de page (comme c'est déjà le cas pour la recherche et le filtre par UL).
2. **Enrichir le pied de tableau existant dans `UsersTable`** plutôt que de migrer vers le composant générique `Pagination` (`src/components/Pagination.tsx`).
   - *Pourquoi* : `Pagination` affiche des boutons icônes (`Page précédente` / `Page suivante`), alors que la story (exigence 2) et les tests existants attendent explicitement les libellés visibles « Précédent » et « Suivant » ainsi que le résumé « Affichage de X à Y sur Z utilisateur(s) ».
   - *Alignement ergonomique* : le sélecteur reprend le motif `<label>` + `<select className="form-select">` déjà utilisé dans `ExpensesTable` (`src/app/expenses/ExpensesTable.tsx`), avec les mêmes règles tactiles mobile (`min-height: 44px`, `font-size: 16px`) que `.ul` dans `UsersTable.module.css`.
3. **Centraliser les options autorisées** (`5`, `10`, `15`, `20`, `50`) dans une constante typée exportée depuis `UsersTable.tsx`, partagée par `UsersTab.tsx` et les tests afin de garantir une source de vérité unique.

### Hypothèses retenues (sans ambiguïté bloquante)

- Le libellé visible du sélecteur est **« Lignes par page »**, associé directement au `<select>` (accessible au clavier, au toucher et aux lecteurs d'écran).
- Le pied de tableau (et donc le sélecteur) reste affiché même lorsque la liste filtrée est vide (`0 à 0 sur 0`, `Page 1 sur 1`), afin que la taille de page choisie reste visible et modifiable sans réinitialisation (exigence 4).
- Aucun contrôle de rôle n'est appliqué sur le sélecteur : il est visible et utilisable pour tous les rôles ayant accès au tableau (lecture seule comme administration).

---

## 2. Nœuds du graphe

Nœuds exacts issus de `graphify-out/graph.json` concernés par le changement ou consultés comme contexte :

### Nœuds modifiés

- `src_components_admin_userstab` (`UsersTab.tsx`)
  - `src_components_admin_userstab_userstab` (`UsersTab()`) — remplace `usersPerPage = 6` par un état `pageSize` (défaut `10`) et ajoute `handlePageSizeChange`.
  - `src_components_admin_userstab_userstab_handlesearch` (`handleSearch()`) — inchangé dans son comportement (remet la page à `1` sans toucher à `pageSize`).
  - `src_components_admin_userstab_userstab_handlescope` (`handleScope()`) — inchangé dans son comportement (remet la page à `1` sans toucher à `pageSize`).
- `src_components_admin_userstable` (`UsersTable.tsx`)
  - `src_components_admin_userstable_userstableprops` (`UsersTableProps`) — ajout des props `pageSize` et `onPageSizeChange`.
  - `src_components_admin_userstable_userstable` (`UsersTable()`) — rendu du sélecteur « Lignes par page » dans le pied de tableau `.pied`.
- `src_tests_components_userstab_test` (`UsersTab.test.tsx`)
  - `src_tests_components_userstab_test_baseprops` (`baseProps()`) — adaptation des jeux de données des tests de pagination existants et ajout des scénarios de la story.
- `src_tests_components_userstable_test` (`UsersTable.test.tsx`)
  - `src_tests_components_userstable_test_baseprops` (`baseProps()`) — ajout de `pageSize` et `onPageSizeChange` par défaut et tests du sélecteur.

### Nœuds non modifiés (frontières et références vérifiées)

- `src_app_users_page` (`users/page.tsx`) / `src_app_users_page_adminpagecontent` (`AdminPageContent()`) — aucun changement : `UsersTab` reste entièrement contrôlé pour la liste `users` et gère sa propre pagination.
- `src_components_admin_userscope` (`userScope.ts`) / `src_components_admin_userscope_matchesscope` (`matchesScope()`) — aucun changement sur le filtrage par UL.
- `src_components_pagination` (`Pagination.tsx`) — non utilisé ici afin de préserver les boutons textuels « Précédent » / « Suivant ».
- `src_app_expenses_expensestable` (`ExpensesTable.tsx`) / `src_app_expenses_expensestable_expensestable` (`ExpensesTable()`) — référence de motif pour le `<select className="form-select">` de taille de page.

*(Note : `src/components/admin/UsersTable.module.css` est un fichier CSS non extrait comme nœud de code par graphify, mais fait partie des fichiers à modifier ci-dessous.)*

---

## 3. Fichiers à créer ou modifier

Aucun fichier à créer. Modifications strictement limitées à 5 fichiers existants :

| Fichier | Rôle de la modification |
| --- | --- |
| `src/components/admin/UsersTable.tsx` | Exporter `USERS_PAGE_SIZE_OPTIONS`, `DEFAULT_USERS_PAGE_SIZE` et le type `UsersPageSize` ; étendre `UsersTableProps` ; afficher le `<label>` + `<select>` dans `.pied`. |
| `src/components/admin/UsersTable.module.css` | Ajouter les styles de mise en page du bloc gauche du pied de tableau (`.piedInfos`, `.taillePage`, `.taillePageSelect`) avec adaptation responsive et cible tactile `44px` sur mobile. |
| `src/components/admin/UsersTab.tsx` | Remplacer `const usersPerPage = 6` par `useState<UsersPageSize>(DEFAULT_USERS_PAGE_SIZE)`, ajouter `handlePageSizeChange`, transmettre `pageSize` et `onPageSizeChange` à `UsersTable`. |
| `src/__tests__/components/UsersTable.test.tsx` | Mettre à jour `baseProps` et ajouter les tests unitaires du sélecteur de taille de page. |
| `src/__tests__/components/UsersTab.test.tsx` | Adapter les 2 tests qui reposaient implicitement sur `6` lignes/page et ajouter les tests d'intégration couvrant les 6 exigences de la story. |

---

## 4. Interface et comportement détaillés

### 4.1 Constantes et contrat de `UsersTable.tsx`

```ts
export const USERS_PAGE_SIZE_OPTIONS = [5, 10, 15, 20, 50] as const;
export type UsersPageSize = (typeof USERS_PAGE_SIZE_OPTIONS)[number];
export const DEFAULT_USERS_PAGE_SIZE: UsersPageSize = 10;
```

Ajout dans `UsersTableProps` :

```ts
pageSize: UsersPageSize;
onPageSizeChange: (pageSize: UsersPageSize) => void;
```

### 4.2 État et calculs dans `UsersTab.tsx`

```ts
const [pageSize, setPageSize] = useState<UsersPageSize>(DEFAULT_USERS_PAGE_SIZE);

function handlePageSizeChange(nextPageSize: UsersPageSize) {
    setPageSize(nextPageSize);
    setCurrentPage(1);
}
```

- Calculs de pagination (identiques dans leur forme, basés sur `pageSize` au lieu de `usersPerPage`) :
  - `totalPages = Math.ceil(filteredUsers.length / pageSize) || 1`
  - `currentPage = Math.min(requestedPage, totalPages)` — garantit automatiquement le retour à une page existante après rattachement UL ou suppression du dernier élément de la dernière page, sans réinitialiser `pageSize` (exigence 5).
  - `indexOfLastUser = currentPage * pageSize`
  - `indexOfFirstUser = indexOfLastUser - pageSize`
  - `currentUsers = filteredUsers.slice(indexOfFirstUser, indexOfLastUser)`
  - `rangeStart = currentUsers.length > 0 ? indexOfFirstUser + 1 : 0`
  - `rangeEnd = Math.min(indexOfLastUser, filteredUsers.length)`
- `handleSearch` et `handleScope` continuent de faire `setCurrentPage(1)` sans modifier `pageSize` (exigence 4).

### 4.3 Rendu et responsive dans `UsersTable.tsx` & `UsersTable.module.css`

Dans `.pied` :

```tsx
<div className={styles.pied}>
    <div className={styles.piedInfos}>
        <div>
            Affichage de <strong>{rangeStart}</strong> à <strong>{rangeEnd}</strong> sur <strong>{totalCount}</strong> utilisateur(s)
        </div>
        <label className={styles.taillePage}>
            <span>Lignes par page</span>
            <select
                className={`form-select ${styles.taillePageSelect}`}
                value={pageSize}
                onChange={(e) => {
                    const next = Number(e.target.value) as UsersPageSize;
                    if (USERS_PAGE_SIZE_OPTIONS.includes(next)) {
                        onPageSizeChange(next);
                    }
                }}
            >
                {USERS_PAGE_SIZE_OPTIONS.map((option) => (
                    <option key={option} value={option}>
                        {option}
                    </option>
                ))}
            </select>
        </label>
    </div>
    <div className={styles.pages}>
        {/* boutons Précédent / Page X sur Y / Suivant inchangés */}
    </div>
</div>
```

Dans `UsersTable.module.css` :
- `.piedInfos` : `display: flex; flex-wrap: wrap; align-items: center; gap: 12px;`
- `.taillePage` : `display: inline-flex; align-items: center; gap: 8px; white-space: nowrap;`
- `.taillePageSelect` : `width: auto; min-height: 36px; padding-top: 4px; padding-bottom: 4px; font-size: 14px;` (la classe globale `.form-select` de `src/app/globals.css` fournit le chevron SVG, la bordure, le contraste et le contour `:focus`).
- Sous `@media (max-width: 760px)` : `.taillePageSelect { min-height: 44px; font-size: 16px; }` (cohérence avec `.ul`, cible tactile ≥ 44 px et prévention du zoom iOS). Le `flex-wrap: wrap` sur `.pied`, `.piedInfos` et `.pages` empêche tout débordement horizontal sur mobile.

---

## 5. Tests à écrire et adapter

### `src/__tests__/components/UsersTable.test.tsx`

- **Adapter** `baseProps` pour fournir `pageSize: 10` et `onPageSizeChange: vi.fn()`.
- **Ajouter** :
  1. Le sélecteur « Lignes par page » est rendu avec exactement les 5 options `5`, `10`, `15`, `20`, `50` et la valeur courante sélectionnée.
  2. Changer la sélection appelle `onPageSizeChange` avec la valeur numérique correspondante (ex. `20`).
  3. Le sélecteur reste présent et actif en lecture seule (`isAdmin: false, isReadOnly: true`) et lorsque la liste est vide (`users: []`).

### `src/__tests__/components/UsersTab.test.tsx`

- **Adapter les 2 tests existants qui reposaient sur `usersPerPage = 6`** :
  1. *« se combine avec la recherche et ramène à la page 1 »* : passer `many` de `8` à `11` comptes (soit `12` avec `orphan`), afin qu'avec le défaut à `10`, la pagination comporte bien 2 pages avant et après le filtre « Seulement mon UL ».
  2. *« rattacher le seul compte de la dernière page le retire de « sans UL » et revient à une page existante »* : passer `orphans` de `7` à `11` comptes (et rattacher `o10@test.com` seul sur la page 2) pour tester le cas par défaut à `10` lignes/page.
- **Ajouter les tests couvrant chaque exigence de la story** :
  1. **Défaut à 10 lignes** : avec >10 comptes, exactement 10 lignes affichées sur la page 1 et `10` sélectionné parmi `5 / 10 / 15 / 20 / 50`.
  2. **Changement dynamique sur 55 comptes** : sélection successive de `5`, `15`, `20`, `50` → vérification du nombre de lignes `tbody tr`, de la plage (`1` à `X` sur `55`), du nombre total de pages (`11`, `4`, `3`, `2`) et de l'état `disabled` des boutons « Précédent » et « Suivant ».
  3. **Retour à la page 1** : sur 25 comptes à `5` lignes/page, aller en page 3 puis passer à `20` → retour à `Page 1 sur 2` avec 20 lignes affichées.
  4. **Combinaison recherche et filtres UL** : choisir `20` lignes/page, appliquer un filtre UL puis une recherche sans résultat → `20` reste sélectionné, affichage « Aucun utilisateur trouvé. », plage `0` à `0` sur `0`, `Page 1 sur 1`.
  5. **Ajustement après mutation à 5 lignes/page** : sur 6 comptes « sans UL » à `5` lignes/page en page 2 (1 compte), rattacher ce compte (ou le supprimer) → `5` reste sélectionné et retour automatique à `Page 1 sur 1` sans page vide.
  6. **Rôle lecture seule** : avec `isAdmin: false, isReadOnly: true`, le sélecteur fonctionne à l'identique.

---

## 6. Risques et points d'attention

1. **Régression sur les tests existants basés sur 6 lignes/page** : deux tests de `UsersTab.test.tsx` supposent implicitement 6 utilisateurs par page (`length: 8` et `length: 7`). Ils doivent être mis à jour dans le même commit.
2. **Dérive de `requestedPage` après clamp** : `currentPage = Math.min(requestedPage, totalPages)` évite tout `useEffect` superflu et gère proprement la réduction de liste (exigence 5). Si l'utilisateur clique ensuite sur « Précédent » ou « Suivant », `onPageChange` passe `currentPage ± 1`, ce qui resynchronise `requestedPage`. Ce comportement est sain et déjà éprouvé.
3. **Accessibilité et overflow mobile** : ne pas donner de `min-width` rigide au bloc `.piedInfos` ; laisser `.form-select` avec `width: auto` dans `.taillePageSelect` pour éviter qu'il ne prenne `100%` de la largeur (règle par défaut de `.form-select` dans `globals.css`) et casse l'alignement du pied de tableau.
4. **Périmètre** : ne modifier aucun autre onglet d'administration, aucune colonne du tableau, aucune action métier et n'introduire aucune persistance (`localStorage` ou API).
