---
title: 'Libellés de checklist figés à chaque sortie'
type: feature
ticket: ''
created: '2026-12-23'
status: built
baseline_revision: 'e428a1cc522efe7fdc60195eb00f4e26525fba33'
route: full
route_source: auto
risk: medium
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context: ['{project-root}/_bmad-output/specs/spec-vehicle-logbook/SPEC.md', '{project-root}/_bmad-output/specs/spec-vehicle-logbook/entry-fields.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Une sortie n'enregistre que l'identifiant des points de checklist et leur case. Dès qu'un point est renommé ou supprimé, on ne sait plus ce que le chauffeur a réellement vérifié.

**Approach:** À chaque prise et à chaque retour, depuis la fiche ou par QR code, le serveur conserve avec la réponse le libellé des points lu en base à cet instant. Succès : renommer puis supprimer un point ne change rien au libellé conservé (CAP-8).

## Boundaries & Constraints

**Always:** libellés lus en base, dans la transaction qui enregistre la sortie, limités aux points du véhicule concerné ; format de `checklistOut` / `checklistIn` inchangé ; checklists existantes jamais réécrites ; migration de prod idempotente, exécutée avant le déploiement.

**Never:** aucun écran (stories suivantes) ; aucun libellé accepté du navigateur ; aucun refus de sortie parce qu'un point a disparu ; aucune reprise de l'historique ; aucune exécution en prod par l'agent.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Prise ou retour, fiche ou QR | réponse `{p1: true, p2: false}` | réponse inchangée, plus `{p1: "Pneus", p2: "Huile"}` | aucune |
| Point renommé puis supprimé après | sortie enregistrée | libellé d'origine conservé | aucune |
| Point supprimé pendant la saisie, ou d'un autre véhicule | identifiant inconnu pour ce véhicule | sortie enregistrée, ce point sans libellé | lu « Point supprimé » |
| Libellé envoyé par le navigateur | champ en trop dans le corps | ignoré, libellé de la base conservé | aucune |
| Aucune réponse | champ absent ou `{}` | aucun libellé (`NULL`) | aucune |
| Lecture d'une ancienne sortie | pas de libellé figé | libellé actuel, sinon « Point supprimé » | JSON illisible : pas de checklist |

</frozen-after-approval>

## Code Map

- `src/app/api/trips/route.ts` -- POST, `INSERT INTO Trip` (~l.195) dans `tx`
- `src/app/api/trips/[id]/checkin/route.ts` -- PATCH, `UPDATE Trip` (~l.220) dans `tx` ; véhicule = `trip.vehicleId`
- `src/app/api/qr/[token]/checkout/route.ts` -- POST, INSERT (~l.148) dans `tx`
- `src/app/api/qr/[token]/checkin/route.ts` -- POST, UPDATE (~l.200) dans `tx`
- `src/app/api/qr/[token]/vehicle/route.ts` -- relit `checklistOut` brut ; à ne pas changer, le format reste le même
- `VehicleChecklistItem` -- `id, vehicleId, label` ; le point DSA (`dsa-checkout-<vehicleId>`) y figure aussi
- `scripts/add-trip-photos-skipped-in.ts` et son test d'intégration -- modèle à suivre
- `scripts/setup-dev.ts` -- table Trip (l.260) et liste de colonnes idempotente (~l.985)
- `src/__tests__/setup.ts`, `src/__tests__/integration/setup.ts` -- schémas de test ; `seedChecklistItem` existe
- Schémas Zod inchangés : `mcp:catalog` inutile

## Tasks & Acceptance

**Execution:**
- [x] `scripts/add-trip-checklist-labels.ts` -- ajouter `Trip.checklistOutLabels` et `Trip.checklistInLabels` (TEXT), dry-run / `--apply` / `--env`, puis vérification
- [x] `scripts/setup-dev.ts`, `src/__tests__/setup.ts`, `src/__tests__/integration/setup.ts` -- mêmes colonnes
- [x] `src/lib/checklistLabels.ts` -- `freezeChecklistLabels(tx, vehicleId, réponse)` (JSON ou `null`) et `readChecklist(réponse, libellés figés, libellés actuels)`, pure, qui applique le tableau « Checklist » d'`entry-fields.md`
- [x] les quatre routes d'écriture -- enregistrer les libellés dans la même requête que la réponse
- [x] `src/__tests__/unit/` -- tests de `checklistLabels` couvrant la matrice
- [x] `src/__tests__/integration/` -- renommage puis suppression, libellé du navigateur ignoré et point inconnu, sur les quatre routes ; test du script de migration
- [x] `CLAUDE.md`, `CHANGELOG.md`, `package.json`, `package-lock.json` -- script documenté, version 5.77.0, entrée en français côté utilisateur

**Acceptance Criteria:**
- Given une prise et un retour faits par la fiche ou par QR code, when un point est renommé puis supprimé, then le libellé lu pour cette sortie est celui du jour de la sortie.
- Given une sortie ouverte avant la livraison, when elle est rendue après, then son départ reste lisible sans libellé figé et son retour en porte.
- Given une base sans les colonnes, when le script est lancé deux fois avec `--apply`, then la seconde exécution ne fait rien.

## Implementation Notes

## Plan Change Log

## Review Triage Log

Passe 1 (quick, 2026-12-23) : high 0, medium 0, low 0, false 1, maybe-false 0.

| Constat | Verdict | Suite | Preuve |
|---|---|---|---|
| Point DSA désactivé pendant la saisie puis réactivé : lu « J'ai vérifié le DSA » au lieu de « Point supprimé » | false | rejeté | Le libellé DSA est un texte fixe non modifiable : le libellé affiché reste exact, et l'ordre figé, actuel, « Point supprimé » est celui du plan |

## Design Notes

Deux colonnes séparées plutôt qu'un JSON enrichi : `checklistOut` est relu tel quel par la route QR et comparé dans des tests ; l'ancienne version de l'appli reste compatible entre migration et bascule, et en cas de retour arrière. Coût : une migration avant déploiement.

La règle de lecture est écrite et testée ici, sans écran, car c'est elle qui prouve CAP-8 ; la story du volet de détail la réutilise. Ordre de lecture : figé, puis actuel, puis « Point supprimé ».

## Verification

**Commands:**
- `npx vitest run src/__tests__/unit src/__tests__/integration` -- expected: tout passe
- `npm run lint` -- expected: 0 erreur, 0 avertissement
- `npm run build` -- expected: succès
