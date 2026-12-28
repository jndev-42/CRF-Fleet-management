---
title: "Points d'attention : vue consolidée des véhicules"
type: feature
ticket: ''
created: '2026-12-23'
status: built
baseline_revision: '5abe5bd44210d7b28395dda952d2682ac9375341'
route: full
route_source: auto
risk: medium
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context:
  - _bmad-output/specs/spec-vehicle-issues-overview/SPEC.md
  - _bmad-output/specs/spec-vehicle-issues-overview/issue-rules.md
  - _bmad-output/specs/spec-vehicle-issues-overview/brownfield.md
  - _bmad-output/specs/spec-vehicle-issues-overview/stories.yaml
  - _bmad-output/planning-artifacts/ux-designs/ux-Martine-2026-12-23-points-attention/DESIGN.md
  - _bmad-output/planning-artifacts/ux-designs/ux-Martine-2026-12-23-points-attention/EXPERIENCE.md
  - _bmad-output/planning-artifacts/ux-designs/ux-Martine-2026-12-23-points-attention/mockups/points-attention.html
  - src/__tests__/CLAUDE.md
  - src/lib/fleetTracking/AGENTS.md
  - src/app/vehicles/AGENTS.md
  - .claude/rules/lint.md
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** CAP-1 à CAP-9 de SPEC.md (stories 1 à 4, une seule PR, sans checkpoint : décision de JN).

**Problem:** Un responsable véhicule croise plusieurs écrans pour savoir quels véhicules demandent son attention, et la DT ne le peut pas pour ses UL. Deux véhicules peuvent aussi porter le même nom à une espace près.

**Approach:** Une vue « Points d'attention » en lecture seule sur `/vehicles`, par véhicule, avec compteur sur le bouton ; périmètre UL ou DT tiré de la session. Nom de véhicule nettoyé de ses espaces et unique.

## Boundaries & Constraints

**Always:** Constraints de SPEC.md. Règles et ordre d'issue-rules.md. DESIGN.md et EXPERIENCE.md l'emportent sur la maquette. L'onglet Contrôles, ses compteurs et la réponse de `GET /api/fleet-tracking/controls` ne changent pas.

**Never:** Migration ou colonne nouvelle ; accès à la production ; Non-goals de SPEC.md ; recopie des règles d'échéance ; commit, push.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| CAP-4 | Accès | sans session / CHVL, INACTIF / sans UL active | aucune donnée | 401 / 403 / 400 |
| CAP-3 | Seuil | échéance à 30 j, 31 j | présente, absente | |
| CAP-3 | Dépassé avec rendez-vous à venir | CT passé, RDV dans 5 j | niveau 1, deux dates ; RDV passé non affiché | |
| CAP-3 | Révision au kilométrage atteint, date lointaine | reste ≤ 0 km | niveau 1 | |
| CAP-7 | Date incalculable | contrôle suivi sans base | niveau 4 ; jamais CT ni pollution pour une remorque | |
| CAP-2 | Dossier Nouveau, En cours, En attente / clos / rouvert / supprimé | déclaration envoyée | présent / absent / présent / absent | |
| CAP-2 | Brouillon, ou déclaration sans dossier | | absent | |
| CAP-2 | Sans `occurredAt` | | date de déclaration, signalée comme telle | |
| CAP-4 | Véhicule de DT attribué à l'UL / véhicule d'une autre UL | session UL | présent / absent, même avec un paramètre forgé | |
| CAP-5 | DT active | véhicule propre, deux UL, un attribué, autre DT | chacun une fois avec son UL ; autre DT absente | |
| CAP-8 | Filtre UL X | DT active | mêmes véhicules et points que la vue de X | UL inconnue dans l'URL : filtre ignoré |
| CAP-9 | « 75-188 » existe, y compris stocké « 75-188 » + espace | créer ou renommer avec espaces ou autre casse, autre UL | rien n'est écrit | 400 « Un véhicule avec ce nom existe déjà. » |
| CAP-9 | Nom fait d'espaces | | | 400 |

</frozen-after-approval>

## Code Map

- `src/app/api/vehicles/route.ts` (schéma l. 18, doublon l. 408, insertion et notification via `data.name`) et `src/app/api/vehicles/[id]/route.ts` (schéma l. 19, doublon l. 315, renommage d'InvLocation l. 390) -- `z.string().trim().min(1)` suffit à enregistrer un nom propre ; comparer avec `UPPER(TRIM(name))`.
- `src/lib/fleetTracking/controls.ts` -- `vehicleDues` (privé) omet en silence une échéance incalculable ; `computeControls`, `soon`, `dueLabel`, `parisDay`, `CONTROL_TYPE_LABELS` à réutiliser.
- `src/lib/fleetTracking/controlsStore.ts` -- `loadUlControls` contient les lectures Vehicle et VehicleMaintenanceRecord à partager ; `listUlAppointments` lit notes, contact et tâche : ne pas s'en servir pour la vue.
- `src/lib/fleetTracking/access.ts` -- `requireFleetManager`, renvoie `session`, `roles`, `ulId`, `userId`.
- `src/lib/apiAuth.ts` -- `vehicleUlScope`. `src/lib/incidentAccess.ts` -- `canViewIncident`. `src/lib/logbook/time.ts` -- `parseParisLocal`, `parseUtc`, `dayOf`.
- `src/lib/fleetTracking/incidentDossiers.ts` -- `INCIDENT_SOURCE_TYPE` ; `dossiers.ts` -- `DOSSIER_STATUS_LABELS`, `isDossierActive`.
- `src/app/vehicles/page.tsx` -- boutons « Vue UL » / « Vue globale » en ligne, rendus si `canAccessDtView && !tracking.isTracking`. `useDtFilters.ts` + `dtFilters.ts` (`DT_PARAM_KEYS`) et `useFleetTrackingView.ts` réécrivent `vue`.
- `src/app/api/incidents/[id]/pdf/route.ts` -- PDF existant, inchangé.
- Tests modèles : `src/__tests__/integration/fleet-tracking-controls.test.ts`, `vehicles.test.ts` (doublons l. 197 et 466), `components/VehiclesPageGlobalView.test.tsx`, `VehiclesPageFleetDisplay.test.tsx`, `useFleetTrackingView.test.tsx`.

## Tasks & Acceptance

**Execution:**
- [x] `src/app/api/vehicles/route.ts`, `src/app/api/vehicles/[id]/route.ts` -- nettoyer et comparer le nom (CAP-9) ; tests dans `vehicles.test.ts`
- [x] `scripts/list-duplicate-vehicle-names.ts` -- lecture seule, sur le modèle de `scripts/list-managers-without-driver-role.ts` (`--env`), liste les noms égaux après TRIM et UPPER avec id, plaque et UL ; ligne dans les commandes de `CLAUDE.md` ; l'exécuter seulement sur une base locale ou de test
- [x] `src/lib/fleetTracking/controls.ts` -- fonction pure des contrôles suivis à échéance incalculable, d'après `vehicleDues` ; tests unitaires par type
- [x] `src/lib/fleetTracking/attention.ts` (pur, client-safe) -- types de la réponse, construction, niveaux, ordre, filtre par UL ; tests unitaires, dont l'exemple d'ordre d'issue-rules.md
- [x] `src/lib/fleetTracking/controlsStore.ts` et `attentionStore.ts` -- lectures partagées selon un périmètre (UL, ou liste d'UL de la DT) ; rendez-vous réduits à véhicule, type et date ; incidents joints au dossier par la source
- [x] `src/app/api/fleet-tracking/attention/route.ts` -- `GET` sans paramètre : `today`, `scope`, `uls` (DT seulement), `vehicles` ; tests d'intégration de la matrice ; `npm run mcp:catalog`
- [x] `src/app/vehicles/useAttentionView.ts` (URL), `useAttention.ts` (données), composants de la vue et du groupe de boutons, `page.tsx`, `dtFilters.ts`, `useFleetTrackingView.ts` -- écran selon EXPERIENCE.md ; tests RTL listés dans `stories.yaml`
- [x] `CHANGELOG.md`, `package.json`, `package-lock.json` -- version 5.78.0, une seule entrée du 23 décembre 2026, en français, côté utilisateur, sans terme technique
- [x] `AGENTS.md` des dossiers modifiés -- y décrire les nouveaux fichiers et l'exception inter-UL de la vue DT (incident, statut de son dossier, date de rendez-vous, rien d'autre)

**Acceptance Criteria:**
- CAP-1 : WHEN un responsable ouvre `/vehicles`, the system shall afficher sur le bouton le nombre de véhicules que liste la vue.
- CAP-1 : IF le chargement du compteur échoue, THEN the system shall afficher le bouton sans nombre et la page intacte.
- CAP-3 : WHILE une UL est active, the system shall lister exactement les contrôles datés du filtre « Sous 30 jours » de l'onglet Contrôles.
- CAP-5 : the system shall exécuter le même nombre de requêtes SQL pour une et plusieurs UL.
- CAP-5 : the system shall n'envoyer aucun contenu de dossier, tâche, note, pièce jointe ou contact.
- CAP-6 : WHEN la DT est active, the system shall ouvrir la fiche sans `dtView=true`.
- CAP-1 : WHERE l'utilisateur n'a pas `canManageVehicles`, the system shall garder la page actuelle, même avec `?vue=attention`.

## Implementation Notes

- Désinfection à date inconnue signalée pour les seuls VPSP : ailleurs, `desinfTracking` demande une désinfection à chaque retour, sans échéance périodique.
- Kilomètres restants masqués si la dernière révision n'a pas de kilométrage : le calcul rend alors l'intervalle entier.
- Message vide propre aux véhicules de la DT.

## Plan Change Log

## Review Triage Log

Passe 1 (quick) : high 0, medium 0, low 3, false 1. Aucun critère non rempli.

- low, patch : `src/app/vehicles/AGENTS.md` décrivait `isAdmin` comme `isAdminOrAbove` alors que la page utilise `canManageVehicles`. Corrigé.
- low, patch : `groupBy` (`attention.ts`) évaluait la clé deux fois et recopiait le groupe à chaque élément. Corrigé.
- false : `controlScopeSql` avec une liste vide. SQLite accepte `IN ()` (aucune ligne), et `loadAttention` ne passe jamais de liste vide.
- low, rejeté : `placeholders` répété sur une ligne entre deux modules ; le partager ajouterait un export pour rien.

## Design Notes

- Une seule route sert le compteur et la vue : une même réponse, donc un compteur toujours égal à la liste. La page la charge à part de la flotte. Le filtre par UL se fait dans le navigateur, sur une réponse déjà cloisonnée.
- URL : `?vue=attention&ul=<id UL>` ou `ul=dt` pour les véhicules propres. Quitter la vue retire `ul`. Cliquer « Flotte » quand elle est déjà active ne change rien.
- Périmètre : DT si `session.user.dtId`, avec `dtUlIds` sur `Vehicle.ulId` seul ; sinon `vehicleUlScope`. L'UL d'appui se reconnaît à `UniteLocale.isDtStructure` et s'affiche « Véhicules de la DT ».
- Révision au kilométrage atteint : « N km de trop », ou « kilométrage atteint » à 0 ; sinon « N km restants » si connus.
- `page.tsx` est déjà longue : n'y ajouter que l'assemblage.

## Verification

**Commands:**
- `npm run lint && npx tsc --noEmit` -- expected: 0 erreur, 0 avertissement
- `npm run test` -- expected: tout passe
- `npm run build` -- expected: réussit
