---
title: "Refonte visuelle de Martine à la charte Croix-Rouge"
template: ux-system
status: final
created: 2026-12-31
updated: 2026-12-31
companions: [DESIGN.md, EXPERIENCE.md]
sources: [derogator/_bmad-output/planning-artifacts/ux/design-system, src/app/globals.css, src/styles/seasons]
---

# Refonte visuelle de Martine à la charte Croix-Rouge

- [DESIGN.md](DESIGN.md) : couleurs claires et nuit, typographie, composants, icônes, thèmes saisonniers.
- [EXPERIENCE.md](EXPERIENCE.md) : écrans, états, textes, parcours, ordre de migration.
- [Maquette](mockups/maquette.html) : sept écrans, clair et sombre, trois thèmes. Se reconstruit avec `node mockups/construire.mjs <chemin de derogator>`.

## Open questions

- [ASSUMPTION: Ultra reste la police des titres pendant les thèmes saisonniers ; Creepster et Playfair sont retirées.]
- [ASSUMPTION: le mode sombre reste le mode par défaut, comme aujourd'hui.] Derogator n'existe qu'en clair.
- L'ancienne icône (`public/crf-logo.svg`), qui redessine l'emblème, reste le logo des PDF de statistiques et d'incident. À remplacer par le logo officiel ou à faire valider.
