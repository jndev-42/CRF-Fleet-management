---
title: 'Bouton flottant : signaler un bug ou proposer une évolution'
type: feature
ticket: ''
created: '2026-12-03'
status: built
baseline_revision: '761b582b4ea60af8e35f891234c3dd9cacec534b'
route: oneshot
route_source: auto
risk: low
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Le bouton flottant (en bas à droite) ne permet que de signaler un bug (issue GitHub étiquetée `bug`, avec les traces console et réseau). Il n'existe aucun moyen de proposer une évolution.

**Approach:** La modale du bouton flottant propose un choix « Bug » / « Demande d'évolution ». Un bug garde le comportement actuel (traces jointes, étiquettes `bug` + `user-report`). Une demande d'évolution crée une issue étiquetée `feature request` + `user-report`, sans aucune trace (ni console, ni réseau), y compris côté serveur. Le type par défaut reste « Bug » pour ne pas casser les appels existants.

**Success signal:** depuis le bouton flottant, une demande d'évolution crée une issue GitHub avec l'étiquette `feature request` et sans section de logs ; un bug continue d'arriver avec `bug` et ses traces.

</frozen-after-approval>

## Implementation Notes

Route oneshot : ~100 lignes réparties sur la route `src/app/api/bugs/report/route.ts` (champ `type: 'bug' | 'feature'`, défaut `bug` ; pour `feature` : titre de section « Demande d'évolution », pas de blocs logs, étiquettes `['feature request', 'user-report']`, logs ignorés même s'ils sont envoyés), la modale `src/components/BugReportModal.tsx` (sélecteur de type en tête, titres/libellés adaptés, section logs masquée et non envoyée en mode évolution), le bouton `src/components/BugReportButton.tsx` (libellé « Signaler un bug ou proposer une évolution »), les tests d'intégration et de composant existants, `npm run mcp:catalog` (schéma Zod modifié), CHANGELOG + version 5.70.0.

Revue : sélecteur extrait dans `src/components/ReportTypeSelector.tsx` (+ `.module.css`, radios natifs dans un fieldset), test dédié ajouté ; commentaire de `ReferentielChatButton.tsx` et en-têtes de tests mis à jour.

## Review Triage Log

Pass 1 (quick) — 0 high, 1 medium, 4 low, 0 false.
- medium (patch) : sélecteur inline dans la modale (règle Carpaccio / taille) → extrait dans ReportTypeSelector.
- low (patch) : styles inline fixes → CSS module.
- low (patch) : `button role=radio` sans navigation clavier → radios natifs.
- low (rejeté) : libellé d'audit commun bug/évolution — `labelFromBody` ne lit que `body.action` ; le type figure dans l'issue GitHub, distinguer imposerait de changer withAudit pour un cas rare.
- low (patch) : commentaire obsolète ReferentielChatButton et en-têtes de tests.

## Verification

**Commands:**
- `npx vitest run src/__tests__/integration/bugReport.test.ts src/__tests__/components/BugReportModal.test.tsx src/__tests__/components/BugReportButton.test.tsx src/__tests__/unit/mcp-catalog.test.ts` -- expected: tous verts
- `npm run lint` -- expected: 0 erreur, 0 avertissement
