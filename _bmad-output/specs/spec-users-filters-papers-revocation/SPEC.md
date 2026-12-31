---
id: SPEC-users-filters-papers-revocation
companions:
  - brownfield.md
sources: []
---

> **Canonical contract.** This SPEC and the files in `companions:` are the complete, preservation-validated contract for what to build, test, and validate. Source documents listed in frontmatter are for traceability — consult them only if you need narrative rationale or prose color this contract intentionally omits.

# Utilisateurs : filtres par UL et annulation de la vérification des papiers

## Why

**Douleur opérationnelle.** Le tableau des utilisateurs mélange toutes les UL, six comptes par page : un admin ne peut isoler ni les membres de son UL, ni les comptes sans UL. Par ailleurs, des papiers validés le restent 182 jours : aucune action ne permet de revenir sur une validation.

## Capabilities

- **CAP-1**
  - **intent:** Une personne ayant accès au tableau des utilisateurs le restreint à « Tous les utilisateurs », « Seulement mon UL » ou « Utilisateurs sans UL ».
  - **success:** Avec un compte rattaché à mon UL, un rattaché à une autre UL dont la mienne est secondaire et un sans UL, « Tous les utilisateurs » montre les trois, « Seulement mon UL » le premier, « Utilisateurs sans UL » le dernier. Le filtre se combine avec la recherche, le total et la pagination suivent, et changer de filtre ramène à la page 1. Rattacher un compte à une UL le retire aussitôt de « Utilisateurs sans UL ».
- **CAP-2**
  - **intent:** Une personne habilitée à valider les papiers annule, après confirmation, la vérification d'un chauffeur de son UL, qui passe aussitôt en période de grâce.
  - **success:** Une annulation le 1er mars affiche « Non validés — depuis » le 1er mars ; le chauffeur voit 14 jours restants, emprunte jusqu'au 14 mars et est bloqué le 15. Le valider de nouveau arrête le délai.
- **CAP-3**
  - **intent:** Le chauffeur apprend dès l'annulation que ses papiers sont à faire revalider et à quelle date il sera bloqué.
  - **success:** L'annulation produit une notification dans l'appli, un push et un mail portant la date de blocage ; les rappels à 3 jours et au jour du blocage partent ensuite normalement, sans répéter le premier message.

## Constraints

- Annulent : ADMIN, PRESIDENT et CADRE sur leur UL active, SUPER_ADMIN partout. Le serveur le vérifie ; masquer le bouton ne suffit pas.
- L'annulation ne s'applique qu'à un chauffeur (CHVL ou CHVPSP) dont les papiers sont marqués valides. Elle ne modifie jamais un délai en cours ni un blocage : un second appel prolongerait la grâce.
- La grâce est celle de la règle existante (14 jours, en jours de Paris) : aucune durée ni règle de blocage propre à l'annulation.
- Le mail reste neutre : ni nom de l'auteur, ni motif. Il suit le réglage « papiers » du destinataire.
- L'annulation est tracée au journal d'audit, distinctement de la validation.
- Aucune migration de base.

## Non-goals

- Bloquer immédiatement un chauffeur, ou choisir la durée de sa grâce.
- Saisir un motif d'annulation.
- Annuler plusieurs vérifications à la fois.
- Changer qui voit le tableau, ou le cloisonner par UL : les filtres sont un confort d'affichage, pas un droit d'accès.
- Filtrer par une autre UL que la sienne, par rôle ou par état des papiers.

## Success signal

- Un admin isole les membres de son UL, annule la vérification de l'un d'eux, et ce chauffeur reçoit dans la foulée la date à laquelle il ne pourra plus emprunter ; sans nouvelle validation, l'emprunt lui est refusé ce jour-là.

## Assumptions

- « Mon UL » est l'UL active de la session. Sans UL active, « Seulement mon UL » n'est pas proposé.
- « Sans UL » désigne un compte sans aucune UL. Un compte n'ayant qu'une UL secondaire n'apparaît que dans « Tous les utilisateurs ».
- L'annulation porte sur les membres de l'UL, rattachés ou secondaires, comme la validation. Pour un compte sans UL, elle est réservée au SUPER_ADMIN, alors que la validation est ouverte à tous les habilités.
- Personne n'annule la vérification de ses propres papiers, comme pour la validation.
- Le filtre par défaut est « Tous les utilisateurs » ; le choix n'est pas mémorisé d'une visite à l'autre.
