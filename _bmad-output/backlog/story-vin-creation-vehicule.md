---
id: 1
type: story
title: "Renseigner le VIN facultatif à la création d'un véhicule"
parent: none
sources: []
companions: []
after: []
refined: true
hitl: false
risk: low
---

# Renseigner le VIN facultatif à la création d'un véhicule

## Description

Permettre aux gestionnaires de flotte de saisir un numéro de châssis (VIN) facultatif directement lors de la création d'un véhicule dans la modale « Ajouter un véhicule », et persister ce VIN côté API à la création. Le VIN ainsi saisi est immédiatement consultable sur la fiche véhicule et en vue tableau, tout en restant modifiable tant qu'aucune connexion constructeur n'est associée.

## Requirements

1. **Champ VIN facultatif dans la modale « Ajouter un véhicule »**
   **Given** un gestionnaire de flotte autorisé ouvre la modale « Ajouter un véhicule »
   **When** le formulaire s'affiche
   **Then** un champ texte facultatif libellé « VIN » (limité à 32 caractères) est affiché dans la zone d'identification du véhicule, vide par défaut
   **And** la saisie dans ce champ est normalisée en majuscules, à l'identique du formulaire « Éditer l'identification »

2. **Création d'un véhicule avec un VIN renseigné**
   **Given** un gestionnaire de flotte remplit les champs obligatoires de la modale « Ajouter un véhicule » et saisit un VIN (éventuellement entouré d'espaces)
   **When** il soumet la création du véhicule
   **Then** le véhicule est créé avec le VIN nettoyé des espaces de début et de fin
   **And** la réponse de création contient le VIN enregistré
   **And** le VIN s'affiche immédiatement dans la carte « Identification » de la fiche véhicule et dans la colonne « VIN » de la vue tableau

3. **Création d'un véhicule sans VIN**
   **Given** un gestionnaire de flotte remplit les champs obligatoires de la modale « Ajouter un véhicule » en laissant le champ « VIN » vide ou composé uniquement d'espaces
   **When** il soumet la création du véhicule
   **Then** le véhicule est créé sans erreur avec un VIN absent (`null`)
   **And** la carte « Identification » de sa fiche affiche « — » pour le VIN

4. **Validation du VIN à la création**
   **Given** un gestionnaire de flotte envoie une requête de création de véhicule contenant un VIN
   **When** le VIN est un texte atypique d'au plus 32 caractères après retrait des espaces de début et de fin
   **Then** la création est acceptée et le VIN est enregistré sans contrôle de clé (checksum strict)
   **When** le VIN dépasse 32 caractères après retrait des espaces de début et de fin
   **Then** la création est refusée avec une erreur de validation (HTTP 400) indiquant la limite de 32 caractères

5. **Réinitialisation du champ VIN entre deux créations**
   **Given** un gestionnaire de flotte a saisi un VIN lors d'une ouverture précédente de la modale « Ajouter un véhicule »
   **When** il ferme puis rouvre la modale pour ajouter un autre véhicule
   **Then** le champ « VIN » est vide afin qu'aucun VIN d'une création précédente ne soit repris par erreur

6. **Éditabilité ultérieure et absence de connexion constructeur**
   **Given** un véhicule a été créé avec un VIN saisi manuellement et sans connexion constructeur
   **When** un gestionnaire consulte sa fiche véhicule ou ouvre « Éditer l'identification »
   **Then** le VIN reste modifiable ou effaçable
   **And** aucune requête de télémétrie constructeur n'est déclenchée pour ce véhicule tant qu'aucune connexion constructeur n'est configurée

## Constraints

- Le VIN ne porte aucune contrainte d'unicité en base et aucun checksum strict n'est appliqué, conformément aux règles déjà en vigueur sur le modèle véhicule.
- Seuls les rôles autorisés à gérer les véhicules peuvent créer un véhicule (avec ou sans VIN) ; les règles d'autorisation et de cloisonnement UL existantes s'appliquent sans changement.

## Boundaries

- Must not change: le verrouillage du VIN dès qu'une connexion constructeur existe (un véhicule connecté continue de gérer son VIN exclusivement via son flux de connexion).
- Must not change: le fonctionnement existant du formulaire « Éditer l'identification » et de la mise à jour du VIN sur un véhicule existant.
- Must not change: la modale complète « Éditer le véhicule » (le VIN reste édité depuis la carte « Identification » de la fiche véhicule).
- Must not change: les cartes de la liste des véhicules (vue cartes) et la fiche QR publique, qui n'affichent pas le VIN.

## References

- specification — _bmad-output/specs/spec-vehicle-fleet-metadata/domain-model.md, § 1 Évolution du schéma Vehicle
- specification — _bmad-output/specs/spec-vehicle-fleet-metadata/SPEC.md, Assumptions
- issue — https://github.com/jndev-42/CRF-Fleet-management/issues/210, demande initiale

## Notes

- Assumption: l'issue #210 ne comportant pas de description détaillée, le champ VIN à la création reprend exactement les règles déjà en vigueur lors de l'édition d'identification (facultatif, 32 caractères maximum, espaces retirés, chaîne vide enregistrée comme `null`, saisie mise en majuscules, sans checksum strict ni contrainte d'unicité).
- Assumption: le périmètre est limité à la création d'un véhicule (modale « Ajouter un véhicule » et route de création) ; la modale générale « Éditer le véhicule » n'est pas modifiée, le VIN étant déjà éditable via la carte « Identification » de la fiche véhicule.
- Assumption: risque évalué à `low` (la colonne `Vehicle.vin` et son schéma de validation existent déjà ; aucune migration de base de données n'est nécessaire et les flux de connexion constructeur ne sont pas altérés).
