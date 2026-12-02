---
title: 'Navbar : regrouper Inventaire et Uniformes dans un sous-menu Inventaire (Stock / Uniforme)'
type: feature
ticket: ''
created: '2026-12-02'
status: built
baseline_revision: '81d7357876b4f62a7b900b02abd56ce133550934'
route: full
route_source: auto
risk: low
review: quick
review_source: pinned
lenses_ran:
  - quick
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Dans la barre de navigation (`Navbar`), « Inventaire » (`/inventory`) et « Uniformes » (`/uniforms`) sont deux entrées séparées de premier niveau, ce qui alourdit le menu principal alors qu'elles relèvent toutes deux de la gestion du matériel/inventaire.

**Approach:** Regrouper `/inventory` et `/uniforms` sous une seule entrée de menu déroulant **« Inventaire »** (calquée sur `MissionsNavMenu`) proposant deux sous-entrées : **« Stock »** (`/inventory`) et **« Uniforme »** (`/uniforms`), en conservant exactement les règles d'accès par rôle et par `MenuSetting` existantes pour chaque sous-entrée.

**Success signal:** Dans la `Navbar` (bureau et menu mobile), « Uniformes » n'apparaît plus en premier niveau ; le bouton « Inventaire » ouvre un sous-menu affichant « Stock » (`/inventory`) et/ou « Uniforme » (`/uniforms`) selon les droits de l'utilisateur, marque la section active sur `/inventory` et `/uniforms`, et la visite guidée cible toujours le bouton « Inventaire » sans perte d'ancrage.

## Boundaries & Constraints

**Always:**
- Réutiliser exactement les classes CSS existantes de `src/app/globals.css` (`.nav-dropdown`, `.nav-dropdown-toggle`, `.nav-dropdown-chevron`, `.nav-dropdown-menu`, `.nav-sublink`, `.active`) afin d'hériter du rendu bureau, mobile (`<= 768px`), mode sombre et thèmes saisonniers sans nouvelle règle CSS.
- Conserver les prédicats de visibilité indépendants de chaque sous-entrée :
  - `showStock = !inDt && (canAccessAdminPanel(userRoles) || canManageInventory(userRoles)) && canSeeInventoryMenu(getVisibility('inventory'), userRoles)`
  - `showUniforms = !inDt && !isInactive(userRoles) && canSeeUniformsMenu(getVisibility('uniforms'), userRoles)`
- Masquer entièrement le menu « Inventaire » (`return null`) quand `showStock` et `showUniforms` sont tous deux faux (ex. vue DT active, utilisateur `INACTIF`, ou les deux menus désactivés).
- Accessibilité clavier et ARIA identiques à `MissionsNavMenu` (`aria-haspopup="true"`, `aria-expanded`, `aria-controls="nav-inventory-menu"`, `aria-current="page"`, fermeture sur `Escape`, clic extérieur et sélection d'un lien) + `data-tour="nav-inventory"` sur le bouton toggle.
- Conserver les routes `/inventory` et `/uniforms`, les clés `MenuSetting` (`'inventory'` et `'uniforms'`) et les contrôles d'accès côté page inchangés.
- Respecter `src/components/CLAUDE.md` (composant < 150 lignes, logique d'état extraite dans un hook `use*`, icône `ChevronDown` de `lucide-react`) ; tests Vitest + `npx tsc --noEmit` + `npx eslint --max-warnings=0 src/`.

**Never:**
- Ne pas modifier les routes `/inventory` ou `/uniforms`, les API, la base de données ni `src/components/admin/MenusTab.tsx` / `src/lib/menuVisibility.ts`.
- Ne pas refactorer `MissionsNavMenu.tsx` (hors périmètre de cette demande).
- Ne pas supprimer l'étape « Uniformes » de `GuidedTour.tsx` ni renommer son titre (testé par `GuidedTour.test.tsx`).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Admin / Super Admin / RESP_INVENTAIRE (`available`/`available`) | `!inDt`, `showStock=true`, `showUniforms=true` | Bouton « Inventaire » visible ; au clic, sous-menu avec liens « Stock » (`/inventory`) et « Uniforme » (`/uniforms`) | Aucune |
| CHVL / RESP_UNIFORME (`available`/`available`) | `!inDt`, `showStock=false`, `showUniforms=true` | Bouton « Inventaire » visible ; au clic, seul le lien « Uniforme » apparaît (« Stock » absent) | Aucune |
| CADRE / RESP_INVENTAIRE avec `uniforms: 'admin_only'` | `!inDt`, `showStock=true`, `showUniforms=false` | Bouton « Inventaire » visible ; au clic, seul le lien « Stock » apparaît (« Uniforme » absent) | Aucune |
| `INACTIF`, vue DT active (`activeDT !== null`), ou deux menus `disabled` | `showStock=false`, `showUniforms=false` | Aucun bouton « Inventaire » ni lien « Stock » / « Uniforme » rendu | Aucune |
| Route active `/inventory` ou `/inventory/...` | `pathname="/inventory"` | Toggle « Inventaire » a `.active` ; dans le sous-menu, « Stock » a `.active` et `aria-current="page"` (pas « Uniforme ») | Aucune |
| Route active `/uniforms` ou `/uniforms/...` | `pathname="/uniforms"` | Toggle « Inventaire » a `.active` ; dans le sous-menu, « Uniforme » a `.active` et `aria-current="page"` (pas « Stock ») | Aucune |
| Fermeture du sous-menu | Menu ouvert → `Escape`, clic extérieur ou clic sur un sous-lien | Le sous-menu se ferme (`aria-expanded="false"`) ; sur clic lien, `onNavigate()` ferme aussi le tiroir mobile | Aucune |
| Visite guidée (`GuidedTour`) | Étapes Inventaire (PART 7) et Uniformes (PART 8) | Les deux étapes ciblent `[data-tour="nav-inventory"]` (présent dans le DOM dès que Stock ou Uniforme est visible) | Aucune |

</frozen-after-approval>

## Code Map

- `src/components/useNavDropdown.ts` *(nouveau)* -- Hook réutilisable léger encapsulant `open`, `toggle`, `close` et `rootRef` (écouteurs `mousedown` extérieur + `Escape` quand ouvert) pour respecter `src/components/CLAUDE.md`.
- `src/components/inventory/InventoryNavMenu.tsx` *(nouveau)* -- Sous-menu « Inventaire » (`Stock` → `/inventory`, `Uniforme` → `/uniforms`), calqué sur `src/components/missions/MissionsNavMenu.tsx` (`data-tour="nav-inventory"`, `id="nav-inventory-menu"`).
- `src/components/Navbar.tsx` -- Remplacer les deux `<Link>` isolés (`/inventory` l.163–165 et `/uniforms` l.174–176) par `<InventoryNavMenu>` à la position d'« Inventaire » (avant `<MissionsNavMenu>`), avec les prédicats `showStock` et `showUniforms` existants.
- `src/components/GuidedTour.tsx` -- Mettre à jour l'étape PART 8 (`l.168-175`) pour cibler `[data-tour="nav-inventory"]` et mentionner `Inventaire › Uniforme` (et `Inventaire › Stock` en PART 7 `l.153-166`) tout en gardant les titres `'Inventaire'` et `'Uniformes'`.
- `src/components/missions/MissionsNavMenu.tsx` & `src/app/globals.css` -- Référence de structure/styles ; ne pas modifier `MissionsNavMenu.tsx` (commentaire optionnel `globals.css:250` inutile).
- `src/__tests__/components/Navbar.test.tsx` -- Mettre à jour les assertions impactées (l.104–115, 139–155) et ajouter la suite dédiée au sous-menu `Inventaire` (`Stock` / `Uniforme`, visibilité partielle, route active, `Escape`, clic extérieur, fermeture mobile).
- `src/__tests__/components/GuidedTour.test.tsx` -- Vérifier que tous les tests existants restent verts (pas de changement de titres).

## Tasks & Acceptance

**Execution:**
- [x] `src/components/useNavDropdown.ts` -- Créer le hook d'état `useNavDropdown` (`open`, `toggle`, `close`, `rootRef`, fermeture `mousedown` extérieur et `Escape`) -- Respecter la règle d'extraction des hooks de `src/components/CLAUDE.md`.
- [x] `src/components/inventory/InventoryNavMenu.tsx` -- Créer le composant sous-menu « Inventaire » affichant « Stock » (`/inventory`) et « Uniforme » (`/uniforms`) selon `showStock` / `showUniforms`, avec `data-tour="nav-inventory"`, classes `.nav-dropdown*` et `aria-current="page"` -- Regrouper les deux entrées sur bureau et mobile.
- [x] `src/components/Navbar.tsx` -- Remplacer les liens isolés `/inventory` et `/uniforms` par `<InventoryNavMenu>` en conservant exactement les conditions de visibilité existantes -- Intégrer le sous-menu dans la navigation principale.
- [x] `src/components/GuidedTour.tsx` -- Pointer l'étape PART 8 (`Uniformes`) sur `[data-tour="nav-inventory"]` et préciser dans le texte que `Stock` et `Uniforme` se trouvent dans le menu `Inventaire` -- Éviter le fallback sans spotlight de la visite guidée.
- [x] `src/__tests__/components/Navbar.test.tsx` -- Adapter les assertions existantes (`CHVL`, `Uniformes admin_only`, `Inventaire admin_only`) et couvrir tous les cas de l'I/O Matrix (ouverture/fermeture, sous-liens conditionnels, routes actives, DT/INACTIF) -- Valider toute la matrice de comportement.

**Acceptance Criteria:**
- Given un utilisateur autorisé à voir Stock et Uniforme (ex. `ADMIN`), when il ouvre la `Navbar` puis clique sur « Inventaire », then aucun lien « Uniformes » de premier niveau n'existe et le sous-menu affiche exactement « Stock » (`/inventory`) et « Uniforme » (`/uniforms`).
- Given un utilisateur avec accès à une seule sous-entrée (ex. `CHVL` ou `RESP_UNIFORME` pour Uniforme uniquement, ou `CADRE` avec `uniforms: 'admin_only'` pour Stock uniquement), when il ouvre « Inventaire », then seule la sous-entrée autorisée est affichée.
- Given la navigation sur `/inventory` ou `/uniforms`, when `Navbar` s'affiche, then le bouton « Inventaire » porte la classe `active` et la sous-entrée correspondante porte `active` + `aria-current="page"`.
- Given la visite guidée active sur l'étape « Uniformes », when `GuidedTour` résout la cible DOM, then elle cible `[data-tour="nav-inventory"]` présent dans la barre de navigation.

## Implementation Notes

- Hook `src/components/useNavDropdown.ts` (31 lignes) et composant `src/components/inventory/InventoryNavMenu.tsx` (75 lignes) créés en réutilisant les classes `.nav-dropdown*` de `globals.css`.
- `Navbar.tsx` monte `<InventoryNavMenu>` conditionnellement sur `showInventoryStock || showInventoryUniforms` (correctif revue : démontage propre sur bascule DT ou changement de réglages menu).
- `GuidedTour.tsx` pointe PART 7 & PART 8 sur `[data-tour="nav-inventory"]` avec disambiguation `step.title === 'Uniformes'` dans `buildActiveSteps`.
- Vérifié après correctif de revue : 419 fichiers / 6050 tests Vitest passés (`Navbar.test.tsx` 35/35, `GuidedTour.test.tsx` 14/14), `tsc --noEmit` 0 erreur, `eslint --max-warnings=0 src/` 0 erreur / 0 warning.

## Plan Change Log

## Review Triage Log

### Pass 1 (`quick`) — counts: 0 high, 1 medium, 0 low, 0 false, 0 maybe-false
- `Navbar.tsx:164-169`, `InventoryNavMenu.tsx:21-27`, `useNavDropdown.ts:14-28` — **medium** | **patch** — Verified: `<InventoryNavMenu>` is mounted unconditionally, so when both `showStock` and `showUniforms` flip to `false` while open (e.g., keyboard DT switch on `ul-switcher` or `MenuSettingsProvider` resolving `disabled`), `rootRef.current` detaches while `open` stays `true`, leaking `document` listeners and reopening spontaneously on return. Fix: conditionally mount `<InventoryNavMenu>` in `Navbar.tsx` only when `showInventoryStock || showInventoryUniforms` (mirroring `<MissionsNavMenu>`), and add a test confirming state resets after toggling DT view.

## Design Notes

- **Duplication vs factorisation avec `MissionsNavMenu.tsx`** : on extrait uniquement le petit hook d'interaction `useNavDropdown.ts` (~25 lignes) pour respecter `src/components/CLAUDE.md` sur le nouveau composant `InventoryNavMenu.tsx` (~65 lignes), sans toucher `MissionsNavMenu.tsx` afin de garder le diff minimal et sans risque de régression sur `Missions`.
- **Détection de route active** : `const onStock = pathname === '/inventory' || pathname.startsWith('/inventory/')` et `const onUniforms = pathname === '/uniforms' || pathname.startsWith('/uniforms/')` pour éviter tout faux positif sur un préfixe accidentel tout en couvrant les sous-routes.

## Verification

**Commands:**
- `npx vitest run src/__tests__/components/Navbar.test.tsx src/__tests__/components/GuidedTour.test.tsx` -- expected: 100 % des tests Navbar et GuidedTour verts.
- `npm run test` -- expected: suite Vitest complète verte.
- `npx tsc --noEmit` -- expected: 0 erreur TypeScript.
- `npx eslint --max-warnings=0 src/` -- expected: 0 erreur, 0 warning.
