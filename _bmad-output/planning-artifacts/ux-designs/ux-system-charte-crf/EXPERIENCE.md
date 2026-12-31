---
name: Martine, expérience
status: final
updated: 2026-12-31
---

# Martine, expérience

La refonte change la présentation. Les routes, les droits, les règles métier et les données restent identiques. Visuels : [DESIGN.md](DESIGN.md).

## Information architecture

Les entrées de menu et leur visibilité par rôle ne changent pas. En ligne à partir de 900 px, dans un menu en dessous. Une fenêtre n'en ouvre jamais une autre par-dessus, sauf une confirmation.

| Écran | Ce qui change |
|---|---|
| Connexion | Logo, « Martine » surligné, un bouton. |
| Véhicules | Les quatre compteurs servent de filtres et remplacent les boutons de statut. |
| Fiche véhicule | Une action principale (prendre ou rendre), l'incident à côté, le reste dans « Plus d'actions ». |
| Prendre, rendre, QR | Trois blocs : mission, vérifications, photos. Bouton de validation fixé en bas. |
| Vue DT, administration | Marqueur violet, tableaux denses, une ligne d'onglets. |
| Frais, missions, inventaire, uniformes, statistiques, aide | Même structure : titre, action principale, filtres, liste ou tableau. |

## Voice and tone

Vouvoiement, phrases courtes. Boutons à l'infinitif. Une erreur dit ce qui s'est passé et quoi faire. Dates `02/01/2027`, heures `08:00`, espace insécable avant `: ; ? !`.

## Component patterns

- Une action bloquée reste visible, avec la raison écrite à côté, et non dans une infobulle seule : le mobile n'en affiche pas.
- Un statut reprend toujours le même mot, la même icône et le même ton.
- Le choix clair ou sombre et le masquage du thème saisonnier restent mémorisés comme aujourd'hui.

## State patterns

| État | Règle |
|---|---|
| Vide | Icône grise, une phrase, l'action utile s'il y en a une. |
| Chargement | Blocs gris à la place du contenu. |
| Erreur | Bandeau danger au-dessus du formulaire ; la saisie est conservée. |
| Hors connexion | Même bandeau, avec un bouton pour recommencer. |
| Lecture seule | Bandeau info en haut ; les actions disparaissent. |
| Succès | Message court, 4 secondes, annoncé aux lecteurs d'écran. |

## Accessibility floor

Texte à 4,5:1, contours de champ et icônes porteuses de sens à 3:1. Anneau de focus de 2 px sur tout élément interactif. Cibles de 44 px au doigt. Aucune information portée par la couleur seule. Animations coupées si le système le demande.

## Key flows

**Camille prend le VPSP 181.** Camille scanne le QR code, voit « Disponible » et appuie sur « Prendre le véhicule ». Les trois blocs se suivent, et le bouton reste visible sous le pouce. Le départ confirmé, la fiche affiche « En mission ». Si le réseau tombe, un bandeau le dit et la saisie reste en place.

**Alex cherche un véhicule pour la DT.** Alex passe sur la DT, le marqueur devient violet. Alex choisit la période, lit la colonne statut et ouvre une fiche. Sur un véhicule hors de son périmètre, un bandeau annonce la lecture seule.

## Migration

1. **Socle** : polices, jetons clair et nuit, classes globales. Les anciens noms de variables (`--bg-card`, `--text-primary`…) pointent vers les nouveaux jetons, donc toute l'application change d'un coup.
2. **Icônes** : un module unique, puis remplacement des emojis (156 fichiers) et adaptation des tests (65 fichiers).
3. **Écrans clés** : en-tête, connexion, véhicules, fiche, prise et retour, QR.
4. **Autres écrans** : frais, missions, inventaire, uniformes, statistiques, administration, aide ; retrait des couleurs en dur.
5. **Thèmes saisonniers** : les trois feuilles de style réduites aux quatre variables de `DESIGN.md`.
6. **Garde-fou** : un test échoue si un emoji réapparaît dans le code de l'application.
