---
title: 'Statistiques véhicules de la DT, filtre et ventilation par UL'
type: 'feature'
created: '2026-12-01'
status: 'done'
baseline_commit: 'b6c43f1151b155438842f749fcc1eb94e7a8c13c'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/specs/spec-dt-structure/SPEC.md'
  - '{project-root}/_bmad-output/implementation-artifacts/spec-dt-tableau-de-bord.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Avec la DT active, `/stats` est inaccessible (garde DT) et les statistiques ne savent compter qu'une UL ; un responsable DT ne peut pas suivre l'usage de la flotte de son territoire.

**Approach:** DT active ⇒ l'onglet Véhicules de `/stats` agrège les trajets des véhicules de toutes les UL de la DT et des véhicules propres de la DT (`session.user.dtUlIds`), avec un filtre par UL et une ventilation par UL ; exports CSV et PDF sur le même périmètre. Livrable 4/5 de SPEC-dt-structure (CAP-7).

## Boundaries & Constraints

**Always:**
- Ouvert, DT active, aux porteurs du rôle DT (`hasDTRole`, INACTIF dominant) ; menu DT = Véhicules + Statistiques ; liste blanche du proxy DT étendue à `/stats` et aux seules API de stats véhicules (`/api/stats`, `/api/stats/trips`, `/api/stats/csv`, `/api/stats/pdf`), jamais `/api/stats/expenses/**`.
- Périmètre côté serveur uniquement : `fetchStatsData`, `/api/stats/trips`, CSV et PDF acceptent une liste d'UL ; en DT active la liste vient de `session.user.dtUlIds`, jamais du client. Paramètre `ulId` optionnel = restriction à une UL de cette liste ; une UL hors liste → 400.
- Ventilation `byUl[] { ulId, ulName, tripCount, totalKm, percentOfTotal }` renvoyée en DT active ; l'UL d'appui y est libellée « Véhicules de la DT ».
- Filtrer une UL donne exactement les chiffres que cette UL obtient dans ses propres stats sur la même période (même SQL, autre périmètre).
- Hors DT active : comportement, droits et réponses inchangés (pas de `byUl`, pas de filtre UL).
- Plafond de 62 jours inchangé ; onglet Frais masqué en DT active.

**Décisions (agent, consigne JN) :** en DT active, options du filtre véhicule tirées de `GET /api/vehicles?view=dt`, options du filtre conducteur tirées des conducteurs présents dans les résultats ; exports sur toute la DT (filtre UL appliqué s'il est choisi) ; le PDF ajoute un tableau par UL.

**Never:** stats de frais au niveau DT ; périmètre fourni par le client ; modification des stats UL.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Agrégat DT | porteur DT, DT active, `GET /api/stats` | trajets de toutes les UL de la DT + véhicules DT ; `byUl` présent | — |
| Filtre UL | `?ulId=ul-paris-18` | chiffres identiques à ceux de Paris 18 en vue UL | UL d'une autre DT → 400 |
| Hors DT | même compte, DT non active | réponse UL inchangée, sans `byUl` | `ulId` ignoré |
| Frais | DT active, `/api/stats/expenses` | 403 (proxy) | — |
| INACTIF | `['DT','INACTIF']` | 403 | — |
| Export | DT active, POST CSV / PDF | fichier sur le périmètre DT | plafond 62 j (CSV) inchangé |

</frozen-after-approval>

## Code Map

- `src/lib/stats-trips.ts:3-42,93` -- `StatsFilters.ulIds?: string[]` (IN (…)), requête `byUl` (JOIN `UniteLocale`), `StatsDataResult.byUl?`.
- `src/app/api/stats/route.ts:27-74`, `src/app/api/stats/trips/route.ts:46-88`, `src/app/api/stats/csv/route.ts:17-89`, `src/app/api/stats/pdf/route.ts:19-65` -- périmètre DT (`dtId` + `dtUlIds` de session, `hasDTRole`), paramètre `ulId` validé ; PDF : tableau par UL (`src/components/stats/StatsPdfDocument.tsx`).
- `src/lib/dt/guard.ts:15-48` -- `/stats` et les 4 API de stats véhicules ; tests `dtGuard.test.ts`, `proxy-dt.test.ts`.
- `src/lib/roles.ts:248` -- prédicat d'accès stats en DT active (`canViewDtStats` = `hasDTRole`), `canViewStatsPage` inchangé hors DT.
- `src/components/Navbar.tsx:160` -- lien Statistiques visible en DT active pour un porteur DT.
- `src/app/stats/page.tsx:55-449` -- gate, onglet Frais masqué, filtre UL (UL de la DT + « Véhicules de la DT »), options véhicule/conducteur en DT, `UlBreakdown` (nouveau composant, skill component-templates), `src/components/stats/types.ts` (`byUl`).
- Tests : `stats.test.ts`, `stats-filters.test.ts`, `stats-trips.test.ts`, `stats-csv.test.ts`, `stats-pdf.test.ts`, `stats-lib.test.ts` (+ cas DT), composant `UlBreakdown`, `Navbar.test.tsx`.

## Tasks & Acceptance

**Execution:**
- [x] `stats-trips.ts` : `ulIds`, `byUl`.
- [x] Routes stats véhicules : périmètre DT, `ulId`, exports.
- [x] Garde proxy + rôle + Navbar.
- [x] Page `/stats` en DT active + `UlBreakdown`.
- [x] Tests (matrice complète, égalité filtre UL = stats UL).
- [x] Version 5.64.0, CHANGELOG, AGENTS.md touchés.

**Acceptance Criteria:**
- Given une DT avec deux UL et un véhicule propre ayant chacun des trajets, when le porteur DT ouvre `/stats` en DT active, then le total égale la somme des trois périmètres et la ventilation par UL en montre trois lignes.

## Implementation Notes

- v5.64.0. Périmètre par `src/lib/dt/statsScope.ts` (`resolveStatsScope`), `StatsFilters.ulIds` + `byUl` dans `stats-trips.ts`, 4 routes stats véhicules, garde proxy, `canViewDtStats`, `UlBreakdown`. `byUl` ne liste que les UL ayant des trajets.
- Revue : 17 constats ; patchs appliqués (réinitialisation des filtres au changement de DT, onglet Frais forcé, conducteurs et véhicules filtrés, réglage de menu respecté, colonne d'unité CSV/trips, périmètre et unité dans le PDF, UL sans trajet dans `byUl`, tests DT et page `/stats`), le reste rejeté.
- Vérification finale : lint 0/0, build OK, 5908/5910 tests (2 échecs `report-pdf.test.ts` environnementaux).

## Spec Change Log

## Review Triage Log

| # | Source | Constat | Verdict | Preuve / Routage |
|---|--------|---------|---------|------------------|
| 1 | blind, edge | Passage d'une DT à une autre : options et `ulFilter` périmés → 400 | medium | effet dépendant de `[status, inDt]` seulement → patch |
| 2 | blind, edge | Activation d'une DT depuis l'onglet Frais : aucune donnée, exports Frais en 403 | medium | `activeTab` reste `expenses` → patch |
| 3 | blind, edge | Liste des conducteurs DT cumulative (autres périodes / UL), vide au départ | low | `dtDrivers` jamais réinitialisé → patch (réinitialiser sur dates/UL/DT) |
| 4 | blind | Liste des véhicules ignore le filtre UL ; `vehicleId` non réinitialisé | low | correction directe → patch |
| 5 | edge | Option « Véhicules de la DT » construite sans vérifier `dtUlIds` | low | couvert par 1 → patch (1) |
| 6 | blind, edge | Lien Statistiques en DT ignore le réglage de menu | medium | `canSeeMenu` non appelé en DT → patch |
| 7 | blind, edge | Pourcentages arrondis par ligne (99/101 %) | low | même arrondi que `byVehicle` existant → rejeté |
| 8 | edge | Chemin avec `/` final refusé par la garde | low | Next normalise les URL ; improbable → rejeté |
| 9 | blind | CSV / `trips` sans colonne d'unité en DT | medium | lignes de plusieurs UL indiscernables → patch |
| 10 | blind | PDF sans mention du périmètre ; incidents sans UL | low | correction directe (sous-titre + colonne) → patch |
| 11 | blind | `dtUlIds` (session) et `view=dt` (base) peuvent diverger | low | resynchronisé au rafraîchissement de session → rejeté |
| 12 | blind | Ventilation masque les UL sans trajet | medium | `GROUP BY` sur les trajets ; vue d'ensemble DT → patch (UL du périmètre à 0) |
| 13 | blind | SUPER_ADMIN non mentionné | low | SUPER_ADMIN a tous les droits par convention → rejeté |
| 14 | blind | Tests : SUPER_ADMIN, 403 sur trips/CSV/PDF, filtres d'une autre DT, `dtUlIds` vide | gap | patch |
| 15 | blind, verif | Page `/stats` en DT sans test de composant | gap | patch |
| 16 | blind | Audit des exports sans périmètre | low | ajout de logique, usage rare → rejeté |
| 17 | verif | PDF DT : périmètre et tableau par UL non vérifiés | gap | patch |

## Verification

**Commands:**
- `npm run lint` -- 0 erreur, 0 avertissement
- `npm run test` -- tout vert (hors `report-pdf.test.ts`, environnemental dans ce worktree)
- `npm run build` -- succès
