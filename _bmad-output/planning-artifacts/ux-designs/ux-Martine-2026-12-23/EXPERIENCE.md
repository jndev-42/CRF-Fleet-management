---
name: Martine — Carnet de bord d'un véhicule
status: draft
updated: 2026-12-23
sources:
  - ../../../specs/spec-vehicle-logbook/SPEC.md
companions:
  - DESIGN.md
  - mockups/carnet-de-bord.html
---

## Foundation

Web responsive (ordinateur et téléphone, PWA existante), composants maison et CSS Modules. Visuel : [DESIGN.md](DESIGN.md). Maquette : [mockups/carnet-de-bord.html](mockups/carnet-de-bord.html) ; ce document l'emporte en cas d'écart.

## Information Architecture

| Surface | Accès | Rôle |
|---|---|---|
| Page « Carnet de bord » | bouton « Carnet de bord » de la section « Historique des sorties » de la fiche véhicule | Parcourir tout ce qui est arrivé au véhicule |
| Volet de détail | choix d'une ligne | Lire une sortie, un incident non lié ou un entretien en entier |

L'historique court de la fiche reste en place, avec ses actions de modification et de suppression. Le carnet est en lecture seule.

## Voice and Tone

Phrases courtes, impersonnelles. « Pendant cette sortie », « Non lié · 37 h après le retour du 6 déc. », « Pas de checklist enregistrée », « Point supprimé ». Une valeur absente s'écrit « — ».

## Component Patterns

| Composant | Comportement |
|---|---|
| Période | raccourcis 30 jours, 3 mois (par défaut), 12 mois, Tout ; ou dates « du » et « au » incluses. Saisir une date désactive le raccourci ; une borne vide laisse ce côté ouvert. |
| Afficher | un choix à la fois : Tout, Avec incident, À vérifier, Désinfections, Entretien. Se combine avec la période. |
| Registre | du plus récent au plus ancien, paginé ; changer un filtre ramène à la page 1. |
| Ligne | clic ou Entrée ouvre le détail ; un incident lié ouvre le détail de sa sortie. |
| Volet d'une sortie | dans l'ordre : résumé, départ / retour, incidents, checklist (points non cochés en premier), désinfection, commentaires, photos. Une section sans contenu est masquée, sauf la checklist. |
| Volet d'un incident non lié | type, date, lieu, déclarant, sortie la plus proche (cliquable), rapport PDF. |
| Volet d'un entretien | type, date et km ; ou motif, début et fin d'une immobilisation. |

La période, le filtre, la page et la ligne choisie sont dans l'URL : recharger, partager le lien ou revenir en arrière garde la même vue.

## State Patterns

| État | Traitement |
|---|---|
| Premier affichage, ordinateur | la ligne la plus récente est choisie |
| Chargement | squelettes de lignes ; le volet charge séparément |
| Aucune sortie enregistrée | « Aucune sortie enregistrée pour ce véhicule. » |
| Rien dans la période ou le filtre | « Rien sur cette période. » et bouton « Tout afficher » |
| Date de début après la date de fin | message sous les champs, liste précédente conservée |
| Sortie en cours | « En cours », retour « — », aucune alerte sur ce qui se remplit au retour |
| Erreur | message et bouton « Réessayer » ; une erreur du volet n'efface pas le registre |
| Véhicule inaccessible | « Véhicule non trouvé » |

## Interaction Primitives

Clic ou toucher pour choisir ; flèches haut et bas pour passer d'une ligne à l'autre ; Échap ferme le détail sur téléphone.

## Accessibility Floor

Registre lisible comme un tableau par un lecteur d'écran, ligne choisie annoncée. Le détail reçoit le focus à son ouverture sur téléphone et le rend à la ligne en se fermant. Cibles d'au moins 44 px sur téléphone. Aucun sens porté par la couleur seule.

## Responsive & Platform

| Largeur | Comportement |
|---|---|
| 900 px et plus | registre et volet côte à côte, volet visible pendant le défilement |
| moins de 900 px | cartes empilées ; le détail remplace la liste, « ← Carnet de bord » revient à la même position |

## Key Flows

**Camille, responsable véhicule à Paris 18, reçoit une contravention pour le 8 décembre.**
1. Camille ouvre la fiche du 75-188, puis « Carnet de bord ».
2. Saisit la période du 1er au 15 décembre.
3. **Climax** : le flash du 8 décembre apparaît juste au-dessus de la sortie du 6, avec « non lié · 37 h après le retour ». Aucune sortie n'est enregistrée ce jour-là : le véhicule a roulé sans être emprunté dans Martine.
4. Ouvre le rapport PDF, puis la sortie du 6 pour contacter la dernière personne au volant.

**Marc, à la DT de Paris, prépare une réunion après un accident.**
1. Marc active sa DT, ouvre le véhicule d'une UL, puis son carnet.
2. Choisit « Avec incident » sur 12 mois.
3. **Climax** : la sortie de l'accident montre d'un coup d'œil le point de checklist non coché au départ, l'état au retour et le rapport, sans demander quoi que ce soit à l'UL.
