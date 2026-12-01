---
title: 'Vue globale des véhicules de la DT ouverte aux chauffeurs'
type: 'feature'
created: '2026-12-01'
status: 'done'
baseline_commit: 'db83f90d4391031c3fe1aa75c08303a065b74b94'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/specs/spec-dt-structure/SPEC.md'
  - '{project-root}/_bmad-output/implementation-artifacts/spec-dt-tableau-de-bord.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** La « Vue DT » de `/vehicles` (véhicules de toutes les UL de la DT, disponibilités sur une période) n'est ouverte qu'aux porteurs du rôle DT ; les chauffeurs ne voient pas la flotte voisine qu'ils pourraient solliciter.

**Approach:** Renommer la Vue DT en « Vue globale » et l'ouvrir, en lecture seule, aux chauffeurs CHVL et CHVPSP de toute UL rattachée à une DT ; elle couvre les véhicules des UL de la DT de l'UL active et les véhicules propres de la DT. Livrable 3/5 de SPEC-dt-structure (CAP-6).

## Boundaries & Constraints

**Always:**
- Nouveau prédicat `canViewGlobalFleet(roles)` dans `src/lib/roles.ts` = chauffeur (CHVL ou CHVPSP) ou `hasDTRole`, enveloppé par `denyWhenInactive` ; il remplace `hasDTRole` partout où il ne garde que la lecture de la vue (API liste et calendrier `view=dt`, lecture de la photo d'un véhicule de la même DT, bascule de `/vehicles`).
- Périmètre = DT de l'UL active (`dtId` de l'UL de session) ; UL sans DT ⇒ pas de bascule, `view=dt` → 400 comme aujourd'hui.
- Hors DT active, la vue globale reste en lecture seule pour tous (bandeau, badge UL, aucune action de gestion, fiche en lecture seule) ; la fiche d'un véhicule d'une autre UL de la DT s'ouvre en lecture : les seules routes GET dont la fiche en lecture a besoin acceptent un lecteur `canViewGlobalFleet` de la même DT, aucune route d'écriture n'est élargie.
- Libellés : « Vue globale » (bascule, titre, bandeau) à la place de « Vue DT » / « Vision DT » ; le paramètre d'URL `vue=dt` reste valide.
- En DT active (livrable 2), comportement inchangé.

**Décision (agent, consigne JN) :** les ADMIN/RESP_VEHICULE sans rôle chauffeur ni DT n'ont pas la vue globale (lecture littérale de CAP-6 : chauffeurs et porteurs DT).

**Never:** emprunt ou réservation d'un véhicule d'une autre UL depuis la vue globale (livrable 5) ; périmètre national ; écriture élargie.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Chauffeur | CHVL d'une UL de « DT 75 », `GET /api/vehicles?view=dt` | véhicules des UL de DT 75 + véhicules propres de DT 75 | — |
| Autre DT | même requête | aucun véhicule d'une autre DT | — |
| UL sans DT | CHVL, `view=dt` | 400 | bascule absente |
| Non chauffeur | ADMIN seul, `view=dt` | 403 | bascule absente |
| INACTIF | `['CHVL','INACTIF']` | 403 | — |
| Fiche voisine | CHVL ouvre un véhicule d'une autre UL de la DT | fiche en lecture seule | véhicule d'une autre DT → 404 |
| Écriture | CHVL, PUT/POST sur ce véhicule | refus inchangé (403/404) | — |

</frozen-after-approval>

## Code Map

- `src/lib/roles.ts` -- `canViewGlobalFleet` (+ doc-comment), tests dans `roles.test.ts`.
- `src/app/api/vehicles/route.ts:150-170`, `src/app/api/vehicles/calendar/route.ts:23-35`, `src/app/api/vehicles/[id]/photo/route.ts:78` -- `hasDTRole` → `canViewGlobalFleet` pour la lecture.
- `src/app/vehicles/[id]/page.tsx:149-156` + les GET qu'elle appelle (`src/app/api/vehicles/[id]/route.ts` GET et sous-ressources lues par la fiche en lecture : documents GET, réservations GET, désinfections, metrics…) -- lecture même-DT pour `canViewGlobalFleet` via un helper de lecture partagé (pas de modification de `isOutsideUl` pour les écritures).
- `src/app/vehicles/page.tsx:47-160`, `DtVehicleResults.tsx`, `DtFilterPanel.tsx`, `VehicleCard.tsx`, `src/components/vehicle/VehicleCalendar.tsx` -- bascule pour `canViewGlobalFleet`, libellés « Vue globale ».
- `src/lib/demo/fetchInterceptor.ts` -- si la vue DT y est simulée par rôle, aligner.
- Ne PAS modifier : garde du proxy DT, `canManageVehicles`, routes d'écriture.

## Tasks & Acceptance

**Execution:**
- [x] `canViewGlobalFleet` + tests.
- [x] API liste, calendrier, photo : lecture ouverte aux chauffeurs.
- [x] Lecture de la fiche voisine (GET nécessaires uniquement) + tests 200 même DT / 404 autre DT / écriture refusée.
- [x] `/vehicles` : bascule et libellés « Vue globale » ; fiche en lecture seule.
- [x] Tests d'intégration (`dt-view.test.ts` : CHVL 200, ADMIN seul 403, INACTIF 403, autre DT exclue, véhicules propres de la DT inclus) et composants (bascule visible pour CHVL).
- [x] Version 5.63.0, CHANGELOG, AGENTS.md touchés.

**Acceptance Criteria:**
- Given un CHVPSP d'une UL rattachée à une DT, when il ouvre `/vehicles`, then il voit la bascule « Vue globale » et y retrouve les véhicules des autres UL de sa DT et ceux de la DT, sans aucun bouton de gestion.

## Implementation Notes

- v5.63.0. `canViewGlobalFleet` (CHVL, CHVPSP, DT, SUPER_ADMIN ; INACTIF dominant). Lecture voisine via `src/lib/dt/readScope.ts` (`isOutsideUlForRead`, `shareDt`) sur les seuls GET : fiche, document, réservations, désinfections, Renault, photo. `drivers` et incidents GET non élargis (listes d'utilisateurs) : la fiche voisine journalise l'échec de `drivers`.
- Revue : 11 constats ; patchs appliqués (champs personnels masqués en lecture croisée, `drivers` et `refresh-renault` non appelés sur une fiche voisine, libellés « vue globale », CHANGELOG, tests `readScope`/documents/Renault/CHVPSP/UL d'appui). Pas de liste GET des documents (la fiche les reçoit par `GET /api/vehicles/[id]`). Test d'écriture fixé à 403 : le refus de droit précède le contrôle de périmètre. 2 reportés.
- Vérification finale : lint 0/0, build OK, 5856/5858 tests (2 échecs `report-pdf.test.ts` environnementaux).

## Spec Change Log

## Review Triage Log

| # | Source | Constat | Verdict | Preuve / Routage |
|---|--------|---------|---------|------------------|
| 1 | blind, edge (claim) | Fiche voisine partielle : liste des documents (`documents/route.ts:59`) et `drivers` en 404 | medium | `isOutsideUl` inchangé sur ces GET ; `useVehicleDetail.ts:75` appelle `drivers` → patch (élargir la liste des documents ; ne pas appeler `drivers` en lecture voisine) |
| 2 | blind | Document unitaire élargi mais pas la liste | medium | même cause que 1 → patch (1) |
| 3 | blind, edge | Fiche voisine : e-mails des conducteurs, `connection.lastError`, e-mails des réservations visibles par tout chauffeur de la DT | medium | payload inchangé en lecture croisée → patch (retirer ces champs quand `isOutsideUl` est vrai) |
| 4 | blind | « vision DT » restant sur la fiche (`[id]/page.tsx:711`) et `aria-label` de `DtFilterPanel` | low | correction directe → patch |
| 5 | blind | AGENTS.md décrivent l'ancienne règle de périmètre | low | fichiers de contexte agent → defer |
| 6 | blind | CHANGELOG « Modifié » trompeur, codes de rôle | low | correction directe, règle CHANGELOG orientée utilisateur → patch |
| 7 | blind, verif | Pas de test pour `readScope.ts`, document unitaire, Renault, CHVPSP par véhicule, UL d'appui en lecture voisine | gap | patch (tests) |
| 8 | blind, edge | Test d'écriture accepte 403 ou 404 ; test 400 en doublon | low | correction directe → patch (404 attendu, fusion) |
| 9 | blind | Import de `isOutsideUlForRead` placé après `patchHandler` | low | correction directe → patch ; double `denyWhenInactive` rejeté (inoffensif) |
| 10 | edge | `isOutsideUlForRead` interroge la base pour une UL de session `default` | low | correction directe (retour anticipé) → patch |
| 11 | verif (autre) | `GET /api/vehicles/[id]/maintenance` sans contrôle d'UL | medium | antérieur au changement → defer |

## Verification

**Commands:**
- `npm run lint` -- 0 erreur, 0 avertissement
- `npm run test` -- tout vert (hors `report-pdf.test.ts`, environnemental dans ce worktree)
- `npm run build` -- succès
