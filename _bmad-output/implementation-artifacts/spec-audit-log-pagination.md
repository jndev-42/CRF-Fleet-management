---
title: 'Journal d''audit — pagination (10 lignes par page)'
type: 'feature'
created: '2026-10-03'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** L'onglet « Journal d'audit » affiche 50 événements d'un coup puis un bouton « Charger plus » qui allonge la liste : la lecture devient pénible et on ne sait jamais combien d'événements il y a ni où l'on se trouve.

**Approach:** Paginer le journal à 10 lignes par page, avec boutons page précédente / suivante, « Page X sur Y » et le total d'événements, comme la pagination déjà en place sur les notes de frais. Le changement de personne filtrée ramène à la page 1.

</frozen-after-approval>

## Implementation Notes

- API `src/app/api/audit-logs/route.ts` : remplacer le curseur `before` par une pagination par numéro de page (`page` ≥ 1, défaut 1 ; `limit` conservé, défaut 10, max 200) avec `LIMIT ? OFFSET ?`, et une requête `COUNT(*)` sur le même `WHERE` (fenêtre de rétention + filtre personne) ; réponse `{ entries, page, pageSize, total, totalPages }` (forme alignée sur `src/app/api/inventory/route.ts`). Seul consommateur du curseur : `AuditLogTab` — on le supprime.
- Composant `src/components/admin/AuditLogTab.tsx` : état `page`, chargement de la page demandée (remplace, n'ajoute plus), garde `requestIdRef` conservée contre les réponses périmées, barre de pagination (icônes `ChevronLeft`/`ChevronRight`, `aria-label` « Page précédente » / « Page suivante », boutons désactivés aux bornes et pendant le chargement), retour en page 1 au changement de personne. Styles dans `AuditLogTab.module.css`.
- Tests : adapter `src/__tests__/integration/audit-logs.test.ts` (défaut 10, page 2, total/totalPages, 400 sur `page=0`) et `src/__tests__/components/AuditLogTab.test.tsx` (navigation, bornes, reset de page au filtre, réponses périmées).
- Version `package.json` / `package-lock.json` + entrée `CHANGELOG.md` (utilisateur, en français).
- Ajouté : `src/components/admin/AuditLogPagination.tsx` (barre extraite) + son test ; borne `page` ≤ 100 000 côté API.

## Review Triage Log

- Perte du focus clavier pendant le chargement (bouton désactivé) — medium, réel : `disabled={loading}`. Patch : boutons actifs pendant le chargement (la garde `requestIdRef` écarte les réponses périmées).
- `page` sans borne haute → OFFSET hors entier sûr — low, réel, correction triviale. Patch : `.max(100000)` + tests 400.
- COUNT et SELECT non atomiques — low, rare (purge quotidienne) ; rejeté.
- Glissement des pages par OFFSET — low, réel ; compromis documenté dans la route, snapshot `asOf` reporté.
- Navigation limitée (première/dernière, URL) — idée de fonctionnalité ; reportée.
- `pageSize` serveur ignoré — false : le serveur renvoie toujours le `limit` envoyé par le client (10).
- Barre de pagination dupliquée ailleurs — dette antérieure ; reportée.
- Repli sur dernière page : total/totalPages périmés pendant l'aller-retour — low, correction d'une ligne. Patch.
- `aria-live` partiel — low, cosmétique ; rejeté.
- Tests manquants (composant, page + filtre, page décimale) — medium (règle projet). Patch.
- CHANGELOG ne mentionne pas 50 → 10 lignes — false : c'est l'objet même de la demande, et l'entrée le dit.
