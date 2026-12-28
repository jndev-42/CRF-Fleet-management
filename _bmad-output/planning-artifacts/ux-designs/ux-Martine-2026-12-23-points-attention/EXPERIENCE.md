---
name: Martine — Points d'attention
status: final
updated: 2026-12-23
sources:
  - ../../../specs/spec-vehicle-issues-overview/SPEC.md
  - ../../../specs/spec-vehicle-issues-overview/issue-rules.md
companions:
  - DESIGN.md
  - mockups/points-attention.html
---

## Foundation

Web responsive (ordinateur et téléphone, PWA existante), composants maison et CSS Modules. Visuel : [DESIGN.md](DESIGN.md). Maquette : [mockups/points-attention.html](mockups/points-attention.html) ; ce document l'emporte en cas d'écart. Contenu et ordre des lignes : `issue-rules.md`.

## Information Architecture

| Surface | Accès | Rôle |
|---|---|---|
| Vue « Points d'attention » | bouton du groupe de vues de `/vehicles` | Savoir quels véhicules demandent une action, et pourquoi |

| Session | Groupe de vues |
|---|---|
| Responsable avec vue globale | Vue UL · Vue globale · Points d'attention |
| Responsable sans vue globale | Vue UL · Points d'attention |
| DT active | Véhicules de la DT · Vue globale · Points d'attention |
| Chauffeur, cadre, président | inchangé |

La vue remplace le contenu de la page : ni emprunt rapide, ni compteurs de flotte, ni calendrier. La bascule Flotte / Suivi technique reste affichée ; le groupe de vues disparaît en Suivi technique, comme aujourd'hui.

## Voice and Tone

Factuel, sans consigne ni alarme : « dépassée de 4 j », « dans 21 j », « RDV le 05/01/2027 », « aucune date enregistrée », « dossier En cours ».

## Component Patterns

| Composant | Comportement |
|---|---|
| Compteur du bouton | nombre de véhicules de tout le périmètre, visible depuis les autres vues ; il ne suit pas le filtre par UL. Chargé à part, sans retarder la page. |
| Nombre en tête | véhicules affichés ; suit le filtre par UL |
| En-tête du bloc | toute la zone ouvre la fiche du véhicule |
| Rapport PDF | ouvre le PDF dans un nouvel onglet, sans ouvrir la fiche |
| Filtre par UL | DT active seulement ; liste déroulante « toutes », « Véhicules de la DT », puis les UL |

La vue et l'UL filtrée sont dans l'URL : recharger, partager le lien ou revenir de la fiche garde le même affichage.

## State Patterns

| État | Traitement |
|---|---|
| Chargement | squelettes de blocs ; bouton sans compteur |
| Aucun point | « Aucun point d'attention. » ; compteur « 0 » |
| Aucun point pour l'UL filtrée | « Aucun point d'attention pour cette unité locale. » et bouton « Voir toutes les UL » |
| Erreur de la vue | message et bouton « Réessayer » |
| Erreur du compteur | bouton sans compteur, aucun message |
| Lien ouvert sans le droit | vue par défaut de la page |

## Interaction Primitives

Clic ou toucher ; aucun geste ni survol nécessaire. Aucune action d'écriture.

## Accessibility Floor

Chaque véhicule est un titre suivi d'une liste de points. Le bouton actif est annoncé (`aria-pressed`) et le compteur lu « 5 véhicules ». Un changement de filtre annonce le nouveau nombre. Le lien PDF nomme l'incident et le véhicule. Cibles d'au moins 44 px sur téléphone. Aucun sens porté par la couleur ou l'emoji seuls.

## Responsive & Platform

| Largeur | Comportement |
|---|---|
| 640 px et plus | une ligne par point, zones alignées d'un bloc à l'autre |
| moins de 640 px | point sur deux ou trois lignes ; boutons de vue sur plusieurs rangs |

## Key Flows

**Camille, responsable véhicule à Paris 18, commence sa semaine.**
1. Camille ouvre Véhicules : « Points d'attention 5 ».
2. Ouvre la vue.
3. **Climax** : le 75-188 est en tête, CT dépassé de 4 jours et accident au dossier encore en cours. Camille sait en un coup d'œil que ce véhicule ne doit pas sortir.
4. Ouvre la fiche du véhicule pour agir.

**Marc, à la DT de Paris, prépare le point mensuel avec les UL.**
1. Marc active sa DT, puis « Points d'attention ».
2. Voit d'abord le 75-210 de Paris 15, révision dépassée de 21 jours, sans rendez-vous.
3. **Climax** : filtre sur Paris 15 et a sous les yeux la même liste que l'UL, avec le VPSP 753 que la DT lui a attribué.
4. Appelle l'UL avec les mêmes informations qu'elle.
