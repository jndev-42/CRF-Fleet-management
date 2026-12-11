---
title: 'Tableau de bord DT : véhicules propres et gestion des véhicules de la DT'
type: 'feature'
created: '2026-11-30'
status: 'done'
baseline_commit: '94263a627c1144fb429b5c84129d4d3f9d570722'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/specs/spec-dt-structure/SPEC.md'
  - '{project-root}/_bmad-output/implementation-artifacts/spec-dt-socle.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Après le socle (v5.61.0), une DT active n'offre qu'une liste en lecture seule : elle ne possède aucun véhicule, ses porteurs DT ne peuvent rien gérer, et rien n'empêche côté API d'utiliser les autres modules en mode DT.

**Approach:** Chaque DT reçoit une UL d'appui cachée (`UniteLocale.isDtStructure = 1`, `dtId` = la DT) qui porte ses véhicules propres ; DT active ⇒ `session.user.ulId` = cette UL d'appui, si bien que toute la mécanique véhicule indexée par UL (création, R2, QR, réservations, trajets, suivi technique, notifications) marche telle quelle. Un porteur DT gère les véhicules de toutes les UL de sa DT. Livrable 2/5 de SPEC-dt-structure (CAP-3, CAP-4, CAP-5).

## Boundaries & Constraints

**Always:**
- UL d'appui : créée avec la DT (`POST /api/dt`, migration pour les DT existantes), renommée avec elle, supprimée avec elle (DELETE DT refusé 409 si l'UL d'appui a des véhicules) ; id `ul-<dtId>`, slug unique parmi les UL ; jamais de ligne `UserUL` dessus.
- UL d'appui exclue de toute liste d'UL présentée à un utilisateur ou parcourue comme UL : `GET /api/ul`, vcard, `ulCount` de `/api/dt`, repli SUPER_ADMIN de `fetchUserDTs`, éligibilité DT des comptes rendus, scripts qui itèrent les UL ; incluse dans les filtres véhicules par `dtId` (la vue globale doit montrer les véhicules de la DT).
- Session DT : `ulId` = UL d'appui, rôles = ceux de l'UL porteuse du rôle DT (conservée en `token.dtAnchorUlId`), `session.user.dtUlIds` = ids des UL de la DT (UL d'appui comprise).
- `canManageVehicles` vrai aussi pour DT (droits d'un responsable véhicule), INACTIF toujours dominant.
- Contrôle de périmètre : un helper unique remplace les comparaisons strictes `isOutsideUl(roles, session.user.ulId, res)` : en DT active, une ressource dont l'UL ∈ `dtUlIds` est dans le périmètre ; hors DT, comportement inchangé. Appliqué à toutes les routes véhicule, réservation, trajet, maintenance, checklist, connexion, incidents et suivi technique (`ownsResource`).
- DT active ⇒ API hors liste blanche véhicules (véhicules, trajets, réservations, maintenance, checklist, suivi technique, incidents, Renault/connexion, médias véhicule, notifications, push, me, auth, dt, ul en lecture, thèmes, paramètres de menu en lecture) répond 403 ; pages hors `/vehicles/**` redirigées vers `/vehicles`.
- `/vehicles` en DT active : bascule « Véhicules de la DT » (UL d'appui, vue normale avec ajout et suivi technique) / « Vue globale » (toutes les UL + DT, actions de gestion disponibles pour un porteur DT) ; plus de bandeau « lecture seule » pour un porteur DT.

**Décisions (agent, consigne JN) :** le suivi technique du tableau de bord DT couvre les véhicules propres de la DT (il reste par UL) ; en vue UL normale, un porteur DT garde les droits véhicule de son UL (conséquence de `canManageVehicles`).

**Never:** vue globale ouverte aux chauffeurs (livrable 3), stats DT (livrable 4), réservation validée par la DT et notifications DT (livrable 5) ; id de DT dans `session.user.ulId` ; périmètre élargi à une autre DT.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Véhicule DT | porteur DT, DT active, `POST /api/vehicles` | véhicule créé sur l'UL d'appui, visible en « Véhicules de la DT » et en vue globale | — |
| Gestion UL de la DT | porteur DT actif, PUT véhicule d'une UL de sa DT | 200 | véhicule d'une autre DT → 403/404 comme aujourd'hui |
| Hors DT | même compte, DT non active, véhicule d'une autre UL de sa DT | refus inchangé | — |
| Module interdit | DT active, `GET /api/expenses` | 403 | page `/expenses` → redirection `/vehicles` |
| Listes d'UL | `GET /api/ul`, `/api/dt` | UL d'appui absente, `ulCount` sans elle | — |
| Suppression DT | DT dont l'UL d'appui a un véhicule | 409 | sans véhicule ni UL : DT + UL d'appui supprimées |
| INACTIF | `['DT','INACTIF']` | aucun droit véhicule | 403 |

</frozen-after-approval>

## Code Map

- `src/lib/dt/schema.ts`, `scripts/add-dt-backing-ul.ts` (nouveau, modèle `add-dt-structure.ts`, test execFile), `scripts/setup-dev.ts`, `src/__tests__/integration/setup.ts` -- colonne `isDtStructure`, UL d'appui par DT.
- `src/app/api/dt/route.ts`, `src/app/api/dt/[id]/route.ts` -- création / renommage / suppression de l'UL d'appui dans la même transaction.
- `src/lib/user-uls.ts` (`fetchUserDTs`, `DTEntry` + `backingUlId`), `src/auth.ts` (`syncDtAndActiveUl`, bascule `update({ dtId })`, `dtAnchorUlId`, `dtUlIds`, callback session) -- session DT.
- `src/lib/apiAuth.ts:40-48` `isOutsideUl` -- nouveau helper de périmètre DT-aware (session) ; remplacer les ~50 appels listés : `src/app/api/vehicles/[id]/**`, `src/app/api/trips/**`, `src/app/api/reservations/**`, `src/app/api/checklist/**`, `src/app/api/media/upload`, `src/app/api/renault/[vin]`, `src/app/api/vehicles/[id]/connection/route.ts:126` (contrôle inline), `src/lib/incidentAccess.ts:52-55`, `src/lib/fleetTracking/access.ts:40` `ownsResource`.
- `src/lib/roles.ts:172` `canManageVehicles` -- inclure DT.
- `src/proxy.ts` -- garde DT active (API liste blanche → 403, pages → `/vehicles`), lecture de session via `authConfig`.
- `src/app/api/ul/route.ts:32`, `src/app/api/vcard/route.ts:115`, `src/lib/missions/create-mission-report.ts:378`, scripts `add-expense-budgets.ts:76`, `add-ul-qr-token.ts:46`, `add-uniforms.ts:127`, `setup-dev.ts:1023` -- exclure `isDtStructure = 1`.
- `src/app/vehicles/page.tsx`, `useDtFilters.ts`, `DtVehicleResults.tsx`, `VehicleCard.tsx` -- bascule DT / vue globale, gestion permise au porteur DT, plus de `?dtView=true` lecture seule pour lui.
- `src/components/Navbar.tsx` -- menu DT inchangé (Véhicules).
- Ne PAS modifier : routes `qr/[token]/*` (périmètre par jeton), `stats/**`.

## Tasks & Acceptance

**Execution:**
- [x] Schéma, migration `add-dt-backing-ul.ts` (+ CLAUDE.md), setup-dev, fixtures.
- [x] Cycle de vie de l'UL d'appui dans `/api/dt`.
- [x] Exclusion de l'UL d'appui des listes d'UL.
- [x] Session DT (UL d'appui, ancre, `dtUlIds`).
- [x] Helper de périmètre DT-aware + remplacement des appels ; `canManageVehicles` + DT.
- [x] Garde DT active dans `src/proxy.ts`.
- [x] `/vehicles` : bascule DT / vue globale gérable.
- [x] Tests : migration, routes dt (UL d'appui), helper de périmètre (matrice), échantillon de routes véhicule/réservation/suivi technique en DT active (200 dans la DT, refus hors DT), proxy (403 / redirection), `GET /api/ul` sans UL d'appui, `roles.test` (`canManageVehicles` + DT, INACTIF).
- [x] Version 5.62.0, CHANGELOG, AGENTS.md touchés, `npm run mcp:catalog` si routes changent.

**Acceptance Criteria:**
- Given un porteur DT avec la DT active, when il ajoute un véhicule puis modifie le kilométrage d'un véhicule d'une UL de sa DT depuis la vue globale, then les deux opérations réussissent et le premier véhicule n'apparaît dans aucune UL.
- Given la DT active, when on ouvre l'onglet suivi technique de `/vehicles`, then il porte sur les véhicules propres de la DT.

## Implementation Notes

- v5.62.0. `isOutsideUl` reste l'unique helper de périmètre : 4e argument optionnel `dtUlIds` (`session.user.dtUlIds`), passé par toutes les routes véhicule/réservation/trajet/maintenance/checklist/connexion/incidents/médias ; `ownsResource` (suivi technique) garde l'égalité stricte avec l'UL d'appui (suivi = véhicules propres de la DT).
- Écarts assumés : `canManageVehicles` + DT entraîne `canSuperviseVehicles` et `canManageReservations` (gestion des réservations des véhicules de la DT) ; `canViewStatsPage` écarte explicitement DT (stats = livrable 4). Liste blanche proxy étendue à `/api/qr*`, `/api/bugs/report` et, en lecture, `/api/banners`, `/api/changelog`, `/api/demo/status` (habillage de l'interface). `add-ul-qr-token.ts` et `add-uniforms.ts` n'itèrent pas les UL (contrôle de doublons de jetons) : inchangés. Le proxy lit le JWT (`getToken`) seulement pour les routes hors liste blanche.
- Non vérifié en navigateur : bascule « Véhicules de la DT » / « Vue globale » (typage, lint, build et tests de composants/intégration seulement).
- Revue : 25 constats, 16 patchs appliqués (collision d'id UL d'appui, UL d'appui refusée hors /api/dt, suppression DT complète, QR publics et listes de conducteurs ouverts en DT active, UL d'appui absente, tests par famille de routes), 4 reportés (dont notifications et emprunt des véhicules DT → livrable 5), le reste rejeté. `ScheduledAlert` non purgée : ses clés ne portent pas d'id d'UL.
- Vérification finale : lint 0/0, build OK, 5815/5817 tests (2 échecs `report-pdf.test.ts` environnementaux, comme au livrable 1).

## Spec Change Log

## Review Triage Log

| # | Source | Constat | Verdict | Preuve / Routage |
|---|--------|---------|---------|------------------|
| 1 | blind, edge | Id de l'UL d'appui `ul-dt-<slug>` peut entrer en collision avec une UL réelle (`ul-<slug>`) ; la migration prend alors l'UL réelle pour l'UL d'appui | medium | `POST /api/ul` n'interdit pas `dt-…` ; script `if (ids.has(id)) continue` → patch |
| 2 | blind, edge (claim) | Notifications des véhicules propres de la DT sans destinataire ; notifications de l'UL d'ancrage masquées en DT active | medium | ciblage `UserUL.ulId` ; hors périmètre par intention (CAP-9 = livrable 5) → defer vers livrable 5 |
| 3 | blind, edge (claim) | Section suivi technique d'un véhicule d'UL ouverte depuis la vue globale → 403 | medium | décision : suivi = véhicules propres ; la fiche ne doit pas afficher la section hors UL de session → patch (masquer) |
| 4 | blind | UL d'appui acceptée par `PATCH /api/users/[email]/ul` (add), `/api/ul/[id]/qr-token`, liste des thèmes | medium | aucun filtre `isDtStructure` → patch |
| 5 | blind | Personne ne peut emprunter un véhicule propre de la DT | medium | `isOutsideUl` + UL d'appui sans `UserUL` ; hors périmètre par intention (CAP-8 = livrable 5) → defer vers livrable 5 |
| 6 | blind, edge | DELETE DT laisse des lignes orphelines (suivi technique, Notification, ScheduledAlert, SeasonalThemeUL) ; message 409 erroné | medium | seul `Vehicle` bloque → patch |
| 7 | blind, verif | `PATCH /api/dt` : `UPDATE OR IGNORE` laisse l'ancien nom à l'UL d'appui sans le dire | low | correction directe (nom unique suffixé comme POST) → patch |
| 8 | blind | Périmètre DT élargi pour tous les rôles de la session (CHVL emprunte dans toute la DT) | low | cohérent avec CAP-5 (gestion complète des véhicules de la DT) ; DT active réservée aux porteurs DT → rejeté |
| 9 | blind, edge | UL d'appui absente (migration non lancée) : session sur une UL fantôme | medium | `backingUlId` non vérifié → patch (DT non sélectionnable sans UL d'appui ; `fetchDtUlIds` vide → repli) |
| 10 | blind, edge | Proxy : `getToken` sur chaque requête hors liste blanche, échec ouvert | low | déchiffrement local ; un jeton illisible n'authentifie pas non plus la route → rejeté |
| 11 | edge | Parcours QR publics (`/api/qr-ul`, `/api/qr-uniforms`, `/api/qr-stock`, pages associées) bloqués en DT active | medium | préfixe `/api/qr` à segment exact → patch |
| 12 | edge | Listes de conducteurs (`GET /api/users?vehicleType=`) des modales de réservation/prise → 403 en DT active | medium | absente de la liste blanche → patch (lecture autorisée) |
| 13 | edge | SUPER_ADMIN en DT active : fiche d'un véhicule d'UL en lecture seule | low | correction directe (`hasDTRole`) → patch |
| 14 | edge | Création concurrente d'UL : 409 « DT existe déjà » trompeur | low | improbable, ajout de logique → rejeté |
| 15 | blind | Bouton d'ajout en vue globale crée sur la DT sans le dire | low | libellé à corriger → patch |
| 16 | blind | `seedDtBackingUl` : slug par défaut différent de la prod | low | correction directe → patch |
| 17 | blind | CLAUDE.md : mention « à relancer après la bascule » manquante | low | fichier de contexte agent → defer |
| 18 | verif | Câblage `dtUlIds` des ~30 routes non testé en session DT | gap | patch (tests par famille de routes) |
| 19 | verif | 404 sur `PATCH`/`DELETE /api/ul/[id]` pour l'UL d'appui non testé | gap | patch |
| 20 | verif | Exclusion vcard non testée | gap | patch |
| 21 | verif | `canAccessFolder` périmètre DT non testé | gap | patch |
| 22 | verif | `VehicleCalendar` édition en DT active non testée | gap | patch |
| 23 | verif | `isDtManager` et `activeUL` synthétique de `ULProvider` non testés | gap | patch |
| 24 | verif | Validation DT des comptes rendus sans UL réelle non testée | gap | defer (rare, faible impact) |
| 25 | verif | Budgets non semés sur l'UL d'appui non testé | low | script sans test existant → rejeté |

## Verification

**Commands:**
- `npm run lint` -- 0 erreur, 0 avertissement
- `npm run test` -- tout vert (hors `report-pdf.test.ts` si le worktree n'a pas de `node_modules` propre)
- `npm run build` -- succès
