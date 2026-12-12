---
id: 1
type: story
title: "Afficher et renseigner le champ facultatif « test » sur la fiche véhicule"
parent: none
sources: []
companions: []
after: []
refined: true
hitl: false
risk: low
---

# Afficher et renseigner le champ facultatif « test » sur la fiche véhicule

## Description

Ajouter une colonne texte facultative `test` sur les véhicules afin de pouvoir stocker une information libre associée à chaque véhicule et l'afficher directement sur sa fiche. Les gestionnaires de véhicules peuvent renseigner, modifier ou effacer ce champ depuis les formulaires d'ajout et d'édition du véhicule, tandis que les autres utilisateurs autorisés à consulter la fiche le voient en lecture seule.

## Requirements

1. **Affichage d'une valeur renseignée sur la fiche véhicule**
   **Given** un véhicule existant dont le champ `test` contient une valeur texte non vide
   **When** un utilisateur autorisé à consulter ce véhicule ouvre sa fiche véhicule
   **Then** une ligne « Test » est affichée dans la carte « Identification » avec la valeur enregistrée

2. **Affichage lorsque le champ « test » n'est pas renseigné**
   **Given** un véhicule existant dont le champ `test` est vide ou absent
   **When** un utilisateur autorisé à consulter ce véhicule ouvre sa fiche véhicule
   **Then** la ligne « Test » est affichée dans la carte « Identification » avec « — »
   **And** aucune erreur d'affichage ni de chargement ne survient

3. **Création d'un véhicule avec ou sans valeur pour « test »**
   **Given** un gestionnaire de véhicules qui ouvre le formulaire d'ajout de véhicule
   **When** il crée un véhicule en laissant le champ « Test » vide ou en saisissant un texte de 255 caractères au plus
   **Then** le véhicule est créé et le champ `test` est enregistré sans espaces en début ni en fin (ou comme valeur absente si la saisie est vide ou composée uniquement d'espaces)
   **And** la valeur enregistrée est visible dès l'ouverture de la fiche du véhicule

4. **Modification et effacement du champ « test »**
   **Given** un véhicule existant et un gestionnaire de véhicules
   **When** il modifie la valeur du champ « Test » depuis la fiche véhicule, ou la vide entièrement, puis enregistre
   **Then** la nouvelle valeur — ou l'absence de valeur affichée en « — » — est persistée en base
   **And** elle reste identique après rechargement de la fiche véhicule

5. **Refus d'une valeur dépassant la longueur maximale**
   **Given** un gestionnaire de véhicules qui crée ou modifie un véhicule
   **When** il soumet une valeur de plus de 255 caractères pour le champ « Test »
   **Then** l'enregistrement est refusé avec un message d'erreur de validation explicite
   **And** aucune donnée existante du véhicule n'est modifiée

6. **Contrôle des droits d'écriture**
   **Given** un utilisateur authentifié qui ne dispose pas du droit de gestion des véhicules
   **When** il consulte la fiche véhicule ou tente d'envoyer une modification du champ « Test » via l'API
   **Then** aucun contrôle d'édition du champ ne lui est proposé sur la fiche
   **And** toute tentative de modification via l'API est refusée sans altérer la valeur enregistrée

7. **Migration additive et idempotente sur les bases existantes**
   **Given** une base de données existante contenant déjà des véhicules sans la colonne `test`
   **When** la migration de schéma est exécutée une ou plusieurs fois
   **Then** la colonne texte facultative `test` est ajoutée à la table `Vehicle` sans erreur et sans perte de données
   **And** les véhicules existants conservent une valeur absente par défaut et restent consultables sur leur fiche

## Constraints

- L'ajout de la colonne `test` sur `Vehicle` doit être livré avec un script de migration idempotent pour les bases existantes et une mise à jour de l'initialisation locale.
- La fonctionnalité doit être accompagnée des tests automatisés couvrant la validation, l'API (création, lecture, modification, contrôle d'accès, erreur de validation) et l'affichage/édition sur la fiche véhicule.

## Boundaries

- Must not change: l'affichage, la validation et l'enregistrement des autres champs de la carte « Identification » (marque, modèle, date de MEC, nombre de places, assurance, N° Série BAUS réservé aux VPSP, VIN).
- Must not change: la vue liste des véhicules (cartes et tableau), la fiche QR publique, les filtres de recherche et la synchronisation d'inventaire existants.
- Must not change: les règles de cloisonnement UL/DT, les flux de réservation, les sorties/retours et le suivi d'entretien.

## References

- issue — https://github.com/jndev-42/CRF-Fleet-management/issues/209, Description

## Notes

- Assumption: le champ est affiché sous le libellé « Test » dans la carte « Identification » de la fiche véhicule (au même endroit que les autres métadonnées facultatives du véhicule), avec « — » lorsqu'il est vide.
- Assumption: le champ est éditable dans les formulaires d'ajout et d'édition de véhicule par les mêmes rôles gestionnaires que les autres métadonnées véhicule, et en lecture seule pour les autres utilisateurs.
- Assumption: le champ accepte un texte libre sur une ligne de 255 caractères maximum ; les espaces de début et de fin sont retirés et une chaîne vide est enregistrée comme valeur absente (`null`).
- Assumption: la colonne est exposée uniquement sur la fiche véhicule et ses formulaires associés, hors liste des véhicules (cartes/tableau) et hors fiche QR publique.
- Assumption: niveau de risque évalué à `low` (champ texte facultatif nullable, sans impact sur les flux métier critiques ; seule la migration additive préalable au déploiement est à exécuter).
