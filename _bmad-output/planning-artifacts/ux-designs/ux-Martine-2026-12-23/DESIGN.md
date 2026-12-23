---
name: Martine — Carnet de bord d'un véhicule
description: Référence visuelle de la page « Carnet de bord ». Aucun nouveau langage visuel ; réutilise src/app/globals.css et ne précise que les lignes du registre et le volet.
status: draft
updated: 2026-12-23
sources:
  - src/app/globals.css
colors:
  # globals.css fait foi, en clair (:root) comme en sombre (.dark).
  selection: 'var(--crf-red)'
  incident: 'var(--status-maintenance)'
  incident-bg: 'var(--status-maintenance-bg)'
  warning: 'var(--status-inuse)'
  ok: 'var(--status-available)'
  maintenance: '#3B82F6'   # déjà utilisé par le badge « Désinf. simple » de TripItem
rounded:
  row: 'var(--radius-sm)'
  card: 'var(--radius-md)'
spacing:
  pane-gap: 16px
components:
  register:
    background: 'var(--bg-card)'
    radius: '{rounded.card}'
  row-selected:
    bar: '3px {colors.selection}'
  row-incident:
    background: '{colors.incident-bg}'
  row-incident-unlinked:
    border: '1px dashed {colors.incident}'
  row-maintenance:
    foreground: '{colors.maintenance}'
  detail-pane:
    minWidth: 340px
    radius: '{rounded.card}'
---

## Brand & Style

Outil interne sobre, identique au reste de Martine. Maquette : [mockups/carnet-de-bord.html](mockups/carnet-de-bord.html) ; ce document l'emporte en cas d'écart.

## Colors

Rouge CRF réservé à la ligne choisie et au filtre actif. Rouge d'incident, ambre pour ce qui est en cours ou incomplet, vert pour ce qui est complet, bleu pour l'entretien. Clair et sombre par les variables existantes.

## Typography

Inter hérité. Titre de page `.page-title`, libellés `.trip-detail-label`, valeurs `.trip-detail-value`.

## Layout & Spacing

Registre et volet côte à côte, environ 60 / 40, volet d'au moins 340 px, écart {spacing.pane-gap}. Sous 900 px, une seule colonne.

## Components

- **Ligne de sortie** : date et heures, mission, conducteur, km parcourus, points de checklist cochés sur le total, désinfection.
- **Ligne choisie** : fond léger et barre {components.row-selected.bar} à gauche.
- **Incident lié** : en retrait sous sa sortie, trait plein, préfixe « ↳ ».
- **Incident non lié** : même fond, sans retrait, bordure en pointillés, mention « non lié » écrite.
- **Entretien et immobilisation** : ligne pleine largeur, texte {colors.maintenance}, icône 🔧.
- **Volet** : sections dans l'ordre d'`EXPERIENCE.md`, départ et retour en deux colonnes.

## Do's and Don'ts

- Do : réutiliser `.btn`, `.filter-btn`, `.status-badge`, `.detail-card`, `Pagination`, `PhotoViewer`.
- Don't : distinguer lié et non lié par la seule bordure ou la seule couleur ; le texte le dit toujours.
