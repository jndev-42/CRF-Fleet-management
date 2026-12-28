---
name: Martine — Points d'attention
description: Référence visuelle de la vue « Points d'attention » de /vehicles. Aucun nouveau langage visuel ; réutilise src/app/globals.css et ne précise que les blocs véhicule et les étiquettes.
status: final
updated: 2026-12-23
sources:
  - src/app/globals.css
colors:
  # Fonds : variables de globals.css. Textes : valeurs clair / sombre, car --status-* est trop pâle en texte sur fond clair.
  overdue-bg: 'var(--status-maintenance-bg)'
  overdue-text: '#C81E1E'
  overdue-text-dark: '#FCA5A5'
  incident-bg: 'rgba(234, 88, 12, 0.14)'
  incident-text: '#7C2D12'
  incident-text-dark: '#FDBA74'
  upcoming-bg: 'rgba(245, 158, 11, 0.16)'
  upcoming-text: '#8A4B00'
  upcoming-text-dark: '#FBBF24'
  unknown-bg: 'rgba(107, 114, 128, 0.14)'
  unknown-text: '#4B5563'
  unknown-text-dark: '#B6BAC6'
  appointment-text: '#15803D'
  appointment-text-dark: '#4ADE80'
rounded:
  block: 'var(--radius-md)'
  tag: 999px
spacing:
  block-gap: 12px
  line-padding: 9px 16px
components:
  vehicle-block:
    background: 'var(--bg-card)'
    border: '1px solid var(--border-primary)'
    radius: '{rounded.block}'
  tag:
    radius: '{rounded.tag}'
    font: 600 12px
---

## Brand & Style

Outil interne sobre, identique au reste de Martine. Maquette : [mockups/points-attention.html](mockups/points-attention.html) ; ce document l'emporte en cas d'écart.

## Colors

Une étiquette par niveau : rouge « Dépassé », orange « Incident », ambre « À venir », gris « Date inconnue ». Vert réservé au rendez-vous fixé. Rouge CRF réservé aux boutons actifs.

## Typography

Inter hérité. Titre `.page-title`, nombre de véhicules `.section-title`, nom du véhicule 16 px gras, textes secondaires 13 px en `--text-secondary` (`--text-muted` est trop pâle en sombre).

## Layout & Spacing

Blocs pleine largeur, écart {spacing.block-gap}. Une ligne de point aligne quatre zones : étiquette (104 px), intitulé (210 px), date et détail, puis rendez-vous ou PDF à droite. Sous 640 px, étiquette et intitulé sur une ligne, le reste dessous.

## Components

- **Bloc véhicule** : en-tête (nom, plaque, type, UL en périmètre DT, chevron), puis une ligne par point séparée par un filet.
- **Étiquette** : fond et texte du niveau, toujours avec son libellé.
- **Bouton de vue** : `.btn` du groupe existant ; le compteur suit le libellé dans une pastille.

## Do's and Don'ts

- Do : `.btn`, `.page-title`, `.section-title`, `.empty-state`, `DashboardSkeletons`.
- Don't : colorer tout le bloc selon l'urgence ; l'étiquette suffit.
- Don't : colorer le texte d'une étiquette avec `--status-*` en thème clair.
