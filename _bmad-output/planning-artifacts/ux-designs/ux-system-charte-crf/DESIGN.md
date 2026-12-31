---
name: Martine, charte Croix-Rouge
description: Langue visuelle des documents du pôle DPS, reprise de Derogator, avec un mode nuit et trois thèmes saisonniers.
status: final
updated: 2026-12-31
colors:
  rouge: '#e30613'
  rouge-fonce: '#b8000f'
  rouge-fonce-nuit: '#c40511'
  rouge-clair: '#fde7ea'
  rouge-clair-nuit: '#431318'
  rouge-texte: '#a3000f'
  rouge-texte-nuit: '#ff7a80'
  sur-rouge: '#ffffff'
  encre: '#000000'
  encre-nuit: '#f6f5f2'
  gris: '#5f6368'
  gris-nuit: '#a8abb2'
  fond: '#ffffff'
  fond-nuit: '#19191c'
  fond-page: '#f4f4f6'
  fond-page-nuit: '#0f0f11'
  fond-sourd: '#fafafa'
  fond-sourd-nuit: '#232327'
  puce: '#e8eaed'
  puce-nuit: '#2c2c31'
  trait: '#e3e3e6'
  trait-nuit: '#303036'
  trait-fort: '#85858e'
  trait-fort-nuit: '#7d7d88'
  focus: '#000000'
  focus-nuit: '#ffffff'
  marqueur-ciel: '#44bdee'
  marqueur-ciel-nuit: '#0a5f82'
  marqueur-violet: '#9595e4'
  marqueur-violet-nuit: '#4f4a9c'
  marqueur-lilas: '#c8beff'
  marqueur-lilas-nuit: '#473f86'
  marqueur-jaune: '#ffeb00'
  info-fond: '#e3f5fd'
  info-texte: '#075a85'
  info-fond-nuit: '#0c2f42'
  info-texte-nuit: '#8fd6f7'
  attention-fond: '#fff0d1'
  attention-texte: '#704400'
  attention-fond-nuit: '#3b2a08'
  attention-texte-nuit: '#ffc96b'
  attente-fond: '#eeebff'
  attente-texte: '#4a3fa8'
  attente-fond-nuit: '#2a2553'
  attente-texte-nuit: '#c6bcff'
  succes-fond: '#e2f3e6'
  succes-texte: '#14672c'
  succes-fond-nuit: '#12331d'
  succes-texte-nuit: '#85dc9c'
  danger-fond: '#fde7ea'
  danger-texte: '#a3000f'
  danger-fond-nuit: '#431318'
  danger-texte-nuit: '#ff9aa0'
  neutre-fond: '#ececef'
  neutre-texte: '#4a4d52'
  neutre-fond-nuit: '#2c2c31'
  neutre-texte-nuit: '#c2c4ca'
typography:
  titre-document: { fontFamily: Ultra, fontSize: 36px, lineHeight: 42px, fontWeight: 400 }
  titre-page: { fontFamily: Ultra, fontSize: 26px, lineHeight: 32px, fontWeight: 400 }
  titre-section: { fontFamily: Anton, fontSize: 20px, lineHeight: 26px, fontWeight: 400 }
  chiffre: { fontFamily: Anton, fontSize: 36px, lineHeight: 40px, fontWeight: 400 }
  etiquette: { fontFamily: Anton, fontSize: 13px, lineHeight: 18px, fontWeight: 400, letterSpacing: 0.02em }
  titre-carte: { fontFamily: Poppins, fontSize: 16px, lineHeight: 22px, fontWeight: 600 }
  corps: { fontFamily: Poppins, fontSize: 16px, lineHeight: 24px, fontWeight: 400 }
  corps-dense: { fontFamily: Poppins, fontSize: 14px, lineHeight: 20px, fontWeight: 400 }
  legende: { fontFamily: Poppins, fontSize: 12px, lineHeight: 18px, fontWeight: 400 }
  plaque: { fontFamily: ui-monospace, fontSize: 13px, lineHeight: 18px, fontWeight: 500 }
rounded: { sm: 4px, md: 8px, lg: 10px, xl: 14px, full: 999px }
spacing: { '1': 4px, '2': 8px, '3': 12px, '4': 16px, '6': 24px, '8': 32px, '12': 48px }
components:
  bouton-primaire: { background: '{colors.rouge}', color: '{colors.sur-rouge}', hover: '{colors.rouge-fonce}', rounded: '{rounded.md}' }
  bouton-secondaire: { background: '{colors.fond}', color: '{colors.encre}', border: '{colors.trait-fort}', rounded: '{rounded.md}' }
  bouton-danger: { background: '{colors.fond}', color: '{colors.danger-texte}', border: '{colors.danger-texte}', rounded: '{rounded.md}' }
  carte: { background: '{colors.fond}', border: '{colors.trait}', rounded: '{rounded.lg}', padding: '{spacing.4}' }
  badge-statut: { typography: '{typography.legende}', rounded: '{rounded.sm}' }
  champ: { background: '{colors.fond}', border: '{colors.trait-fort}', rounded: '{rounded.md}' }
---

# Martine, charte Croix-Rouge

## Brand & Style

Martine parle la même langue que Derogator et que les documents du pôle DPS : noir sur blanc, titres massifs, un coup de marqueur là où il faut regarder. Source : `derogator/_bmad-output/planning-artifacts/ux/design-system`. Ce contrat reprend ses jetons sans les modifier. Il ajoute le mode nuit, les thèmes saisonniers et les icônes propres aux véhicules.

En cas d'écart avec la [maquette](mockups/maquette.html), ce document fait foi.

## Colors

- **Rouge** : le logo et l'action principale, une seule par écran. Il ne décore rien. Trois exceptions : le filet de l'onglet courant, comme dans Derogator, la jauge de carburant sous le quart, et « Signaler un incident » (`.btn-incident` : fond rouge pâle, bord et texte rouges, jamais plein pour ne pas concurrencer l'action principale).
- **Jauges** : vert à partir de la moitié (`--jauge-haute`), orange entre le quart et la moitié (`--jauge-moyenne`), rouge en dessous (`--jauge-basse`). La valeur est toujours écrite à côté.
- **Accents de statut** : compteurs et icône des cartes véhicule, carte d'une échéance (entretien, désinfection), quantité de l'inventaire. Toujours le ton du statut écrit à côté, jamais une couleur seule ni décorative.
- **Graphiques** : `--serie-ciel` puis `--serie-violet`, identiques en clair et en sombre (`COLORS` dans `src/components/stats/colors.ts`).
- **Rouge en texte** : utiliser `{colors.rouge-texte}`.
- **Marqueurs** : la couleur dit à qui s'adresse l'écran. `{colors.marqueur-ciel}` pour une UL ; `{colors.marqueur-violet}` (titre) et `{colors.marqueur-lilas}` (intertitres) pour la vue DT et l'administration ; `{colors.marqueur-jaune}` seulement pour ce qui est accordé.
- **Statuts** : toujours une icône et un mot. Fond et texte d'un même ton ne se séparent pas.

| Statut | Ton | Icône |
|---|---|---|
| Disponible, validée, fait | succes | `circle-check` |
| En mission | attente | `route` |
| En attente de réponse | attente | `hourglass` |
| Réservé | info | `calendar-days` |
| Échéance proche, papiers à revalider | attention | `clock` |
| Maintenance, incident, refus, échéance dépassée | danger | `wrench`, `siren`, `circle-x` |
| Retour à confirmer, annulé | neutre | `circle-help`, `ban` |

**Mode nuit.** Des noirs neutres, sans bleu. Les marqueurs s'assombrissent, car le titre dépasse du trait : le même texte clair doit rester lisible dessus et à côté. Les couples de texte ci-dessus atteignent au moins 4,5:1 sur leurs fonds. `{colors.rouge}` garde sa valeur : blanc dessus, 4,88:1.

**Thèmes saisonniers.** Un thème change quatre choses, et rien d'autre : le fond de page, la couleur du marqueur, le filet et la guirlande sous l'en-tête, le décor des marges. La neige de Noël est conservée.

| Thème | Marqueur clair / nuit | Fond clair / nuit | Filet clair / nuit |
|---|---|---|---|
| Noël | `#a9d8b0` / `#1f5c3a` | `#fbf8ef` / `#0b1610` | `#c9a227` / `#e2bf5a` |
| Halloween | `#ffa14d` / `#7a3a08` | `#fdf7f0` / `#0f0a1a` | `#2a1245` / `#ff7a1a` |
| Vendanges | `#ffc72c` / `#6d2f7a` | `#fdfbf4` / `#0e0b12` | `#111111` / `#ffc72c` |

Le bouton principal reste rouge. Les polices Creepster et Playfair, les cadres autour du logo et les ornements de titre, de carte et de bouton disparaissent. L'activation, les dates et les UL ciblées ne changent pas.

## Typography

Ultra pour le titre d'écran et le nom Martine. Anton pour les intertitres, les chiffres et les en-têtes de tableau. Poppins pour le reste. Police système à chasse fixe pour les plaques. Ultra et Anton n'ont qu'une graisse : jamais de gras. Titre d'écran à 24 px sur mobile. Champs à 16 px au moins. Les polices sont hébergées dans l'application.

## Layout & Spacing

Pas de 4 px. Contenu limité à 1120 px, 1600 px pour les tableaux et calendriers DT. Gouttière de 16 px. Écrans UL : contrôles de 44 px. Écrans DT et administration : contrôles de 36 px sur ordinateur, 44 px sur écran tactile.

## Elevation & Depth

Des bordures, pas d'ombres. Une seule ombre, pour ce qui flotte : menus, fenêtres, connexion. Pas de carte qui se soulève au survol, pas de dégradé, pas de flou.

## Shapes

`{rounded.sm}` pour les statuts, `{rounded.md}` pour les contrôles, `{rounded.lg}` pour les cartes, `{rounded.full}` pour les puces de date et de plaque. Pas de carte à bord coloré.

## Components

- **En-tête** : 56 px, sur `{colors.fond}`, logo officiel puis « Martine ». Le logo n'est ni redessiné ni recoloré ; en mode nuit, il est posé sur une plaque blanche.
- **Titre d'écran** : un seul trait de marqueur, sur 82 % de la largeur du titre.
- **Chiffre-filtre** : le nombre en Anton et son libellé ; un clic filtre la liste, sélection en contour `{colors.encre}`.
- **Carte véhicule** : photo ou icône du type, nom, plaque, statut, puis kilométrage, place, DSA et jauge. Les badges colorés par type de carburant ou de boîte deviennent une ligne d'icônes grises.
- **Fenêtre** : même anatomie qu'une carte, `{rounded.xl}`, actions en bas à droite, pleine largeur sur mobile. Hauteur limitée à la partie visible de l'écran (`dvh`, jamais `vh` seul) ; titre et « Fermer » restent visibles pendant le défilement.

**Icônes.** Lucide (`lucide-react`, déjà installé et utilisé par Derogator), trait de 2 px, couleur du texte. Huit icônes sont dessinées sur la même grille, faute d'équivalent : VPSP, PCM, remorque, quad, DSA, désinfection, boîte manuelle, boîte automatique. Leurs tracés et la correspondance emoji par emoji sont dans [construire.mjs](mockups/construire.mjs). Aucune icône ne montre de croix : l'emblème est protégé.

**Icône de l'application.** Une fiche à pince noire sur le rouge de la charte, le « M » d'Ultra en blanc et une ligne cochée. Fichiers dans `public/icons/` ; `martine-onglet.svg` agrandit le « M » et retire la ligne, illisible à 16 px. Ni croix, ni logo officiel : trop long pour un carré.

## Do's and Don'ts

- Une action rouge par écran. Le reste est secondaire ou rangé dans « Plus d'actions ».
- Jamais d'emoji : écrans, notifications, mails, PDF et visite guidée. Là où une icône est impossible, le mot suffit.
- Jamais de couleur écrite en dur dans un composant.
- Jamais une icône seule sans libellé accessible.
