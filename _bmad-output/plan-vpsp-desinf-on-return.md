---
title: 'Désinfection à chaque retour activable sur un VPSP'
type: feature
ticket: ''
created: '2026-12-21'
status: built
baseline_revision: 'a8743a87aaa348a8c2e8dfc41709f2de3501663a'
route: full
route_source: auto
risk: medium
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** L'option « 🧴 Activer le suivi de la désinfection » (lot + type demandés à chaque retour) n'est proposée qu'aux véhicules non-VPSP : la case est masquée pour un VPSP dans les modales de création et de modification, et toute la chaîne (retour appli, retour QR, contrôle serveur, historique, badge) exclut les VPSP.

**Approach:** Proposer la même case sur un VPSP, en plus du sélecteur de périodicité (1/2/3 mois) qui reste inchangé, et appliquer au retour d'un VPSP qui l'a activée les mêmes champs obligatoires (n° de lot + type simple/complète) qu'aux non-VPSP.

**Success signal:** un VPSP avec l'option activée exige lot et type à chaque retour (appli et QR), ces retours apparaissent dans son historique de désinfection, et sa désinfection périodique (missions « Désinfection », échéance `nextDesinfMaxDate`) fonctionne comme avant.

## Boundaries & Constraints

**Always:** le comportement des non-VPSP ne change pas ; la désinfection périodique VPSP (mission « Désinfection », responsable + lot, recalcul de `lastDesinfDate` / `nextDesinfMaxDate`) ne change pas ; un retour d'une mission « Désinfection » ne demande pas en plus les champs « à chaque retour » (la mission saisit déjà le lot) ; le contrôle serveur de `PATCH /api/trips/[id]/checkin` refuse un retour sans lot ou sans type quand l'option est active.

**Decision (Q1, 2026-12-21) :** l'option VPSP est stockée dans une **nouvelle colonne `Vehicle.desinfOnReturn`** (INTEGER NOT NULL DEFAULT 0), distincte de `desinfTracking`. Pour un non-VPSP, l'option reste `desinfTracking` ; pour un VPSP, c'est `desinfOnReturn`. Migration prod `scripts/add-vehicle-desinf-on-return.ts` (dry-run / `--apply` / `--env`), à exécuter AVANT le déploiement, documentée dans `CLAUDE.md`.

**Never:** un retour « à chaque retour » ne repousse pas l'échéance périodique (`nextDesinfMaxDate`) ; pas de modification du cron `daily-alerts` ni de l'onglet Contrôles ; pas de refonte des deux formulaires de retour.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| VPSP option active, retour normal | trajet « Mission », lot + type fournis | 200, lot/type enregistrés sur le Trip, `nextDesinfMaxDate` inchangé | — |
| VPSP option active, lot manquant | trajet « Mission », sans lot | 400 « numéro de lot et type requis » | message affiché dans la modale |
| VPSP option active, mission Désinfection | responsable + lot fournis, pas de type | 200, échéance recalculée comme aujourd'hui | — |
| VPSP option inactive | retour sans lot | 200 (comportement actuel) | — |
| Historique VPSP option active | missions Désinfection + retours avec lot | les deux apparaissent, tri par date de retour | — |
| Non-VPSP | inchangé | inchangé | — |

</frozen-after-approval>

## Code Map

- `src/components/vehicle/modals/AddVehicleModal.tsx:311-340` / `EditVehicleModal.tsx:358-387` -- case masquée par `!form.type...includes('VPSP')` ; la rendre visible pour tous les types (le sélecteur de périodicité VPSP reste au-dessus). Pour un VPSP, adapter le sous-texte (« en plus de la désinfection périodique »).
- `src/app/api/vehicles/route.ts` (POST, schéma l.25, INSERT l.440) et `src/app/api/vehicles/[id]/route.ts` (PATCH l.27, GET l.159) -- champ du drapeau ; nouvelle colonne `desinfOnReturn` (décision Q1).
- `src/app/api/qr/[token]/vehicle/route.ts:115`, `src/app/qr/[token]/types.ts:31`, `src/app/vehicles/[id]/types.ts:75` -- exposition du drapeau.
- `src/components/vehicle/modals/CheckInModal.tsx:146-161,194-200,290-293,565-610` et `src/app/qr/[token]/CheckInForm.tsx:34-36,74-91,125-127,328-365` -- `hasDesinfTracking = vehicle.desinfTracking && !isVPSP` ; devient « option active ET pas mission Désinfection » pour tous les types.
- `src/app/api/trips/[id]/checkin/route.ts:181-189` -- garde serveur limitée aux non-VPSP ; l'étendre, en excluant `missionType === 'Désinfection'`.
- `src/app/api/vehicles/[id]/desinfections/route.ts:47-75` -- branche VPSP = missions Désinfection seules ; si option active, inclure aussi les trajets avec `desinfLotNumber` (`missionType = 'Désinfection' OR desinfLotNumber non vide`).
- `src/components/vehicle/VehicleBadges.tsx:95` et `src/app/vehicles/[id]/VehicleDetailGrid.tsx:145` -- badge « Suivi désinf. » et carte « Désinfections » : afficher le badge aussi pour un VPSP ; la carte VPSP « Prochaine désinf. » mène déjà à l'historique, ne pas dupliquer la carte.
- Ne pas toucher : `src/app/api/cron/daily-alerts/route.ts`, `src/lib/fleetTracking/controls.ts` (lisent `desinfTracking` pour l'échéance périodique), `DesinfPreCheckinModal`.
- Tests : `src/__tests__/integration/checkin.test.ts`, `desinf.test.ts`, `vehicles.test.ts` ; fabrique `seedVehicle` dans `src/__tests__/integration/setup.ts:763-794`.

## Tasks & Acceptance

**Execution:**
- [x] `src/lib/desinfOnReturn.ts` (nouveau) -- `requiresDesinfOnReturn(vehicle: {type, desinfTracking, desinfOnReturn}, missionType?)` : `false` si mission « Désinfection » ; sinon VPSP → `desinfOnReturn`, autre → `desinfTracking` -- une seule règle partagée par les deux formulaires, la garde serveur, l'historique et le badge
- [x] `scripts/add-vehicle-desinf-on-return.ts` (nouveau) -- `PRAGMA table_info` puis `ALTER TABLE "Vehicle" ADD COLUMN "desinfOnReturn" INTEGER NOT NULL DEFAULT 0` ; idempotent, dry-run par défaut, `--apply`, `--env <fichier>` (modèle : `scripts/add-vehicle-desinf-interval.ts`)
- [x] `scripts/setup-dev.ts` (CREATE TABLE Vehicle l.~241 + boucle d'ALTER l.~327) et `src/__tests__/integration/setup.ts` (schéma l.44, `seedVehicle` l.763-794) -- ajouter la colonne
- [x] `src/app/api/vehicles/route.ts` (POST : schéma `desinfOnReturn: z.boolean().default(false)`, INSERT, réponse ; GET l.195) et `src/app/api/vehicles/[id]/route.ts` (PATCH optionnel, GET) -- lire/écrire ; forcer `0` pour un non-VPSP
- [x] `src/app/api/qr/[token]/vehicle/route.ts`, `src/app/qr/[token]/types.ts`, `src/app/vehicles/[id]/types.ts` (et type de liste si `VehicleBadges` le lit) -- exposer `desinfOnReturn`
- [x] `AddVehicleModal.tsx`, `EditVehicleModal.tsx` -- pour un VPSP, case liée à `desinfOnReturn` sous le sélecteur de périodicité (sous-texte : « Lot et type demandés à chaque retour, en plus de la désinfection périodique. ») ; non-VPSP inchangé
- [x] `CheckInModal.tsx`, `CheckInForm.tsx` -- `hasDesinfTracking` = `requiresDesinfOnReturn(vehicle, missionType)`
- [x] `src/app/api/trips/[id]/checkin/route.ts:181` -- garde = `requiresDesinfOnReturn(vehicle, trip.missionType)` (SELECT du véhicule à compléter avec `desinfOnReturn`)
- [x] `src/app/api/vehicles/[id]/desinfections/route.ts` -- VPSP avec `desinfOnReturn` : `missionType = 'Désinfection' OR (desinfLotNumber non vide)`
- [x] `VehicleBadges.tsx:95` -- badge si VPSP+`desinfOnReturn` ou non-VPSP+`desinfTracking`
- [x] Tests : unitaire `src/__tests__/unit/desinfOnReturn.test.ts` ; intégration `checkin.test.ts`, `desinf.test.ts`, `vehicles.test.ts` (matrice I/O, POST/PATCH avec `desinfOnReturn`, nextDesinfMaxDate inchangé)
- [x] `package.json` + `package-lock.json` → 5.71.0 ; `CHANGELOG.md` (français, orienté utilisateur, mention de la migration) ; `CLAUDE.md` (ligne du script de migration) ; `npm run mcp:catalog`

**Acceptance Criteria:**
- Given un ADMIN qui modifie un VPSP, when il ouvre la modale, then il voit le sélecteur de périodicité ET la case « suivi de la désinfection à chaque retour ».
- Given un VPSP avec l'option, when un conducteur le rend par QR, then lot et type sont demandés avant validation.

## Implementation Notes

## Plan Change Log

## Review Triage Log

### Pass 1 (quick) — high 0 / medium 2 / low 2 / false 1 / maybe-false 0 / rejected-low 1 / deferred 1
| # | Finding | Verdict | Route | Evidence |
|---|---------|---------|-------|----------|
| 1 | `POST /api/qr/[token]/checkin` n'exige pas lot/type côté serveur | medium | patch | route l.37-39 : champs optionnels, aucun appel à `requiresDesinfOnReturn` ; le signal de succès vise « appli et QR ». Garde à ajouter avec la règle partagée (mêmes champs que le formulaire exige déjà). |
| 2 | GET liste `/api/vehicles` n'expose pas `desinfOnReturn` | low | patch | l.197 n'expose que `desinfTracking` ; tâche du plan « GET l.195 » non faite. Ajout d'une ligne. |
| 3 | En-tête du script de migration : « la liste répond 500 » | low | patch | la liste lit `SELECT v.*`, ne nomme pas la colonne ; correction du texte. |
| 4 | Aucun test RTL pour les modales, formulaires de retour, badge ; pas de test QR GET | medium | patch | règle CLAUDE.md « composant avec état → test RTL » ; fichiers de test existants non modifiés. |
| 5 | `desinfections/AGENTS.md` décrit l'ancien comportement VPSP | low | defer | fichier de contexte agent → defer. |
| 6 | Lignes « à chaque retour » sans responsable dans l'historique (« — ») | low | reject | le plan exige seulement que les deux apparaissent ; la colonne vide est correcte (aucun responsable saisi) ; une distinction visuelle ajouterait de la complexité. |
| 7 | Réponse PATCH sans valeur forcée | false | reject | le relecteur l'a lui-même vérifié : `desinfOnReturn: false` est bien dans la réponse quand il est forcé, comme le BAUS. |


## Verification

**Commands:**
- `npx vitest run src/__tests__/integration/checkin.test.ts src/__tests__/integration/desinf.test.ts src/__tests__/integration/vehicles.test.ts` -- expected: all pass
- `npm run lint` -- expected: 0 errors, 0 warnings
- `npm run mcp:catalog` puis `npx vitest run src/__tests__/unit/mcp-catalog*` -- expected: catalogue à jour si un schéma Zod change
