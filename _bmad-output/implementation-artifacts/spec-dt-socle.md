---
title: 'Socle DT : la Direction Territoriale devient une structure'
type: 'feature'
created: '2026-11-30'
status: 'done'
baseline_commit: '2e98698f35cc525c3691ef4a9afdd3051b05ff4e'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/specs/spec-dt-structure/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-dt-structure/brownfield.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** La DT n'est qu'un texte libre `UniteLocale.dtCode` : pas d'entité, pas de gestion, et n'importe quel ADMIN peut attribuer le rôle DT.

**Approach:** Table `DirectionTerritoriale` gérée par le SUPER_ADMIN, UL rattachées par `UniteLocale.dtId`, migration des `dtCode` existants ; la DT apparaît dans le sélecteur d'UL des porteurs du rôle DT et ouvre `/vehicles` en périmètre DT (Vue DT actuelle, lecture seule à ce stade) ; rôle DT attribuable seulement par SUPER_ADMIN ou ADMIN+DT. Livrable 1/5 de SPEC-dt-structure (CAP-1, CAP-2).

## Boundaries & Constraints

**Always:** filtres DT par `dtId` (jamais plus par égalité de texte) ; `dtCode` reste exposé en lecture (= nom de la DT, via jointure) pour ne pas casser missions, cartes et bandeaux ; colonne `UniteLocale.dtCode` conservée en base mais plus écrite ; migration idempotente (dry-run, `--apply`, `--env`) documentée dans CLAUDE.md ; INACTIF bloque tout ; quand une DT est active, `session.user.ulId` reste une UL réelle de cette DT où l'utilisateur porte DT (rattachement principal d'abord) afin qu'aucune route existante ne reçoive un id de DT.
**Décisions (prises par l'agent sur consigne de JN, modifiables) :** DT d'un utilisateur = DT de ses UL où il porte DT (UserUL.roles ou UserRole global) ; SUPER_ADMIN voit toutes les DT ; suppression d'une DT refusée (409) tant qu'une UL y est rattachée ; slug/id `dt-<slug>` dérivé du nom ; menu restreint à Véhicules quand la DT est active ; le bouton Vue UL/Vue DT existant reste en place (remplacé au livrable 3).

**Never:** véhicules propres à la DT, droits d'écriture DT, stats DT, réservation/notifications DT (livrables 2 à 5) ; `DROP COLUMN dtCode` ; mettre un id de DT dans `session.user.ulId`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Migration | UL « DT 75 », « DT 75 », « DT 92 », sans code | 2 DT créées, 3 UL rattachées, 4e sans DT ; 2e passage : rien | dry-run n'écrit rien |
| Codes proches | « DT 75 » et « DT 75 » (espaces) | 1 seule DT (trim) | — |
| CRUD DT | SUPER_ADMIN POST/PATCH/DELETE `/api/dt` | 201/200 | ADMIN → 403 ; nom vide → 400 ; doublon → 409 ; DT avec UL → 409 |
| Rattachement UL | PATCH `/api/ul/[id]` `{ dtId }` | UL rattachée, `dtCode` lu = nom | dtId inconnu → 400 |
| Rôle DT | ADMIN sans DT ajoute DT (`PUT /api/users/[email]`, `PUT /api/users/[email]/ul`, `POST /api/users`) | 403 | ADMIN+DT ou SUPER_ADMIN → OK |
| Sélecteur | porteur DT d'une UL de « DT 75 » | entrée « DT 75 » dans le sélecteur ; choix → `/vehicles` en périmètre DT | non porteur → pas d'entrée, `update({ dtId })` ignoré |

</frozen-after-approval>

## Code Map

- `scripts/add-dt-structure.ts` (nouveau) -- migration ; modèle `scripts/add-checkout-photos-and-dossier-tickets.ts` (+ test via execFile sur libsql temporaire).
- `scripts/setup-dev.ts:88-133,158` -- créer la table, la colonne `dtId`, seed d'une DT de démo rattachée à `ul-paris-18`.
- `src/__tests__/integration/setup.ts` -- fixtures : table DT + `dtId`.
- `src/app/api/dt/route.ts`, `src/app/api/dt/[id]/route.ts` (nouveaux, skill api-route-template) -- GET (authentifié) / POST, PATCH, DELETE (SUPER_ADMIN), `withAudit`.
- `src/app/api/ul/route.ts`, `src/app/api/ul/[id]/route.ts` -- accepter `dtId`, renvoyer `dtId` + `dtCode` (nom joint) ; ne plus écrire `dtCode`.
- `src/app/api/vehicles/route.ts:50-188`, `src/app/api/vehicles/calendar/route.ts:27-70`, `src/app/api/vehicles/[id]/photo/route.ts:40-48` -- filtres par `dtId`.
- `src/lib/missions/create-mission-report.ts:367-380` -- éligibilité DT via jointure sur le nom (`mission_reports.dt_code` inchangé).
- `src/lib/user-uls.ts` -- `ULEntry` gagne `dtId`, `dtCode` = nom joint ; nouvelle `fetchUserDTs(db, userId, isSuperAdmin)`.
- `src/auth.ts:220-346` + types next-auth -- `token.availableDTs`, `token.dtId` ; `update({ dtId })` validé contre `availableDTs` (bascule `ulId` sur l'UL porteuse), `update({ ulId })` remet `dtId` à null.
- `src/lib/contexts/ULContext.tsx`, `src/components/Navbar.tsx:30,71-79` -- DT dans le sélecteur (groupe « Directions territoriales »), `switchDT`, menu restreint.
- `src/app/vehicles/page.tsx:44` -- DT active ⇒ `isDtView` forcé.
- `src/lib/roles.ts:326` `canAssignRole` -- DT ⇒ `isSuperAdmin || (isAdminOrAbove && includes DT)` ; appliquer aussi dans `src/app/api/users/[email]/ul/route.ts:135-270` (diff ajout/retrait DT) et `src/app/api/users/route.ts:184-270`.
- `src/components/admin/UsersTable.tsx`, `src/components/admin/modals/AddUserModal.tsx` -- case DT masquée si non attribuable.
- `src/components/admin/ULsTab.tsx`, `src/components/admin/DTsTab.tsx` (nouveau, skill component-templates), `src/app/users/page.tsx:30-38` -- onglet « DT » SUPER_ADMIN ; champ DT de l'UL = liste déroulante.
- `npm run mcp:catalog`, `src/lib/demo/readOnly.ts` (rien : pas d'écriture hors base).

## Tasks & Acceptance

**Execution:**
- [x] Migration + setup-dev + fixtures de test.
- [x] Routes `/api/dt` + adaptation `/api/ul`.
- [x] Filtres DT par `dtId` (véhicules, calendrier, photo, missions).
- [x] Session : `availableDTs`, `dtId`, bascule ; sélecteur et menu ; `/vehicles`.
- [x] Garde d'attribution du rôle DT (lib + 3 routes + UI).
- [x] Onglet DT + ULsTab.
- [x] Tests : migration, routes dt (401/403/400/409/nominal), ul dtId, `canAssignRole`, routes users (DT), `fetchUserDTs`, jwt `update({ dtId })`, dt-view existant adapté, DTsTab, ULsTab.
- [x] Version 5.61.0, CHANGELOG, CLAUDE.md (script), AGENTS.md touchés, catalogue MCP.

**Acceptance Criteria:**
- Given une base prod migrée, when on ouvre la Vue DT d'une UL, then elle liste les mêmes véhicules qu'avant la migration.
- Given un porteur DT, when il choisit sa DT dans le sélecteur, then le menu ne montre que Véhicules et `/vehicles` liste les véhicules de toutes les UL de la DT.

## Implementation Notes

- Implémenté par sous-agent (v5.61.0) : migration `scripts/add-dt-structure.ts`, lib `src/lib/dt/*`, routes `/api/dt`, filtres par `dtId`, session `availableDTs`/`dtId`, garde `canManageDtRole`, onglet DT. Ajout non prévu : rattacher une UL à une DT (`dtId` sur `/api/ul`) réservé au SUPER_ADMIN.
- Correctif à la vérification : `/vehicles` s'appuie sur `activeDT` (et non `activeUL.dtId`) pour la Vue DT, le libellé et la clé de rechargement — l'UL d'appui d'un SUPER_ADMIN peut être hors de ses `availableULs`, `activeUL` retombait alors sur une autre UL.

- Revue : 28 constats triés (1 high : INACTIF contourné via `fetchUserDTs`), 18 patchs appliqués par le sous-agent, 2 reportés (deferred-work), le reste rejeté.
- Vérification finale : lint 0/0, build OK, 5657/5659 tests ; les 2 échecs (`report-pdf.test.ts`) sont environnementaux : le worktree n'a pas de `node_modules` propre et pdfjs cherche `pdf.worker.mjs` sous le worktree. Sans lien avec le socle DT.

## Spec Change Log

## Review Triage Log

| # | Source | Constat | Verdict | Preuve / Routage |
|---|--------|---------|---------|------------------|
| 1 | blind, edge, verif | POST `/api/dt` après renommage : id `dt-<slug>` déjà pris → 500 | medium | PATCH garde l'id, POST ne teste que nom/slug → patch |
| 2 | edge | Création/renommage concurrents → UNIQUE en 500 | low | catch UNIQUE → 409, correction directe → patch |
| 3 | blind, edge | DELETE DT : COUNT puis DELETE séparés → dtId orphelin possible | low | DELETE … AND NOT EXISTS, correction directe → patch |
| 4 | edge | Relance de la migration ré-attache une UL détachée volontairement (dtCode périmé) | medium | `alreadyAttached = dtId IS NULL` à chaque passage → patch : reprise des codes seulement au passage qui ajoute la colonne |
| 5 | edge | Relance après renommage : INSERT OR IGNORE ignoré, rattachement faussé | medium | même cause que 4 → patch (4) |
| 6 | blind, edge | Codes à slug vide ignorés sans trace ; codes fusionnés par slug sans avertissement | low | `continue` muet → patch : journaliser ignorés et fusions |
| 7 | edge | `fetchUserDTs` : INACTIF du rattachement principal ignoré si l'UL principale n'a pas de DT (JOIN interne) | high | ligne home absente de `ulRes` → DT proposée ; bascule résout les rôles de l'UL d'appui → contournement d'INACTIF → patch |
| 8 | edge | UL d'appui détachée de la DT au rafraîchissement : `ulId` et `dtId` divergent | medium | `refreshAvailableDTs` ne ré-ancre pas → patch |
| 9 | edge | `ulId` conservé via `activeDtUlId` périmé avant que `refreshAvailableDTs` retire `dtId` | medium | ordre des appels dans les deux branches jwt → patch (avec 8) |
| 10 | edge | Erreur DB passagère dans `fetchUserDTs` → sortie silencieuse de la DT | low | `catch` → `[]` ; garder la liste précédente, correction directe → patch |
| 11 | blind, edge | `PATCH …/ul` add/remove : CSV vide = rôles globaux DT, garde contournée (add non gardé, remove ne lit que le CSV) | medium | cascade CSV→global de `fetchUserDTs` → patch |
| 12 | edge | dtId orphelin → « Vision DT — undefined » | low | rendu improbable après 3 → rejeté |
| 13 | blind, edge, verif | Renommage d'une DT : `mission_reports.dt_code` (nom) orphelin | medium | renommer met à jour les rapports dans la même transaction → patch |
| 14 | edge | Brouillon de mission restauré avec l'ancien nom → 400 | low | brouillon côté client, rare → rejeté |
| 15 | edge (claim) | « mêmes véhicules qu'avant » faux si fusion de codes par slug | low | couvert par la journalisation de 6 → patch (6) |
| 16 | blind | Ligne `Role` DT absente de la migration | maybe-false | rôle DT déjà attribué en prod (Vue DT livrée) ; vérifier `SELECT id FROM Role WHERE name='DT'` en prod → rejeté (low) |
| 17 | blind | Mode DT « lecture seule » seulement par masquage du menu | false | hors périmètre par intention : CAP-3 côté API = livrable 2 (deferred-work) ; `ulId` reste une UL réelle où l'utilisateur a ses droits |
| 18 | blind | Pas de FK sur `dtId` | low | FK non appliquées par défaut en libSQL ; 3 suffit → rejeté |
| 19 | blind | Requêtes DB supplémentaires à chaque callback jwt | low | la branche normale relit déjà User/UserUL/rôles à chaque appel ; +2 requêtes du même ordre → rejeté |
| 20 | blind | `Step0ULSelection` : commentaire « DT non stockées » faux | low | correction directe → patch |
| 21 | blind | DTsTab : suppression active si `ulCount > 0` | low | désactivation directe → patch ; Entrée/Échap et JSON non-JSON rejetés (low, ajout de logique) |
| 22 | blind | CLAUDE.md « Roles & access » muet sur le rôle DT | low | fichier de contexte agent → defer |
| 23 | blind | Regex à caractères combinants invisibles ; `includes('SUPER_ADMIN')` brut | low | corrections directes → patch |
| 24 | verif | Branche jwt non-dev (prod) jamais testée pour `availableDTs`/`dtId`, ni le callback session | gap | patch (tests) |
| 25 | verif | Garde DT de `PATCH …/ul` remove non testée | gap | patch (tests) |
| 26 | verif | Branche « rôle DT global » de la garde PUT non testée | gap | patch (tests) |
| 27 | verif | Câblage `/vehicles` DT active sans test de page | gap | defer (pas de harnais de page) |
| 28 | verif | Dérive CSV/UserRole bloque une édition sans rapport | low | rare → rejeté |

## Verification

**Commands:**
- `npm run lint` -- 0 erreur, 0 avertissement
- `npm run test` -- tout vert
- `npm run build` -- succès
