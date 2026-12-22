---
id: 1
type: story
title: "Renseigner plusieurs véhicules et chauffeurs (CH) sur un rapport de mission"
parent: none
sources: []
companions: []
after: []
refined: true
hitl: false
risk: medium
---

# Renseigner plusieurs véhicules et chauffeurs (CH) sur un rapport de mission

## Description

Permettre aux rédacteurs et éditeurs de comptes rendus de mission (via le formulaire standard ou le QR code d'UL) de renseigner zéro, un ou plusieurs véhicules ainsi que zéro, un ou plusieurs chauffeurs (CH) sur un même rapport, puis d'afficher, modifier et historiser ces sélections multiples tout en conservant l'intégralité des rapports existants.

## Requirements

1. **Sélection multiple de véhicules et de chauffeurs à la création**
   **Given** un utilisateur autorisé remplit un nouveau rapport de mission (formulaire standard ou accès par QR code d'UL) et se trouve à l'étape « Équipage »
   **When** il ajoute plusieurs véhicules (flotte de l'UL et/ou véhicules extérieurs) et plusieurs chauffeurs (y compris l'option « Moi ») puis soumet le rapport
   **Then** le rapport est enregistré avec tous les véhicules et chauffeurs sélectionnés, sans doublon
   **And** il reste possible de soumettre un rapport avec zéro véhicule et/ou zéro chauffeur, ou un seul de chaque.

2. **Ajout, retrait et absence de doublons dans l'étape « Équipage »**
   **Given** un utilisateur se trouve à l'étape « Équipage » d'un rapport en cours de création ou de modification
   **When** il ajoute un véhicule ou un chauffeur puis en retire un de la sélection
   **Then** chaque élément sélectionné peut être retiré individuellement sans effacer les autres
   **And** un véhicule ou un chauffeur déjà sélectionné ne peut pas être ajouté une seconde fois dans le même rapport.

3. **Filtrage des chauffeurs selon le type VPSP des véhicules sélectionnés**
   **Given** un utilisateur se trouve à l'étape « Équipage »
   **When** au moins un véhicule est sélectionné et que tous les véhicules sélectionnés sont de type VPSP (flotte ou « VPSP extérieur »)
   **Then** la liste des chauffeurs proposables (y compris « Moi ») est filtrée aux titulaires du rôle `CHVPSP` et tout chauffeur déjà sélectionné ne détenant pas ce rôle est retiré de la sélection
   **And** dès qu'aucun véhicule n'est sélectionné ou qu'au moins un véhicule non-VPSP est présent dans la sélection, tous les chauffeurs de la liste sont proposables.

4. **Affichage conditionnel des étapes « Matériel » et « Oxygène »**
   **Given** un utilisateur remplit un rapport de mission
   **When** au moins un véhicule est sélectionné et que tous les véhicules sélectionnés sont des véhicules extérieurs (« VL extérieure » ou « VPSP extérieur »)
   **Then** les étapes « Matériel » et « Oxygène » sont masquées du parcours
   **And** si aucun véhicule n'est sélectionné ou si au moins un véhicule de la flotte interne est présent, les étapes « Matériel » et « Oxygène » restent affichées.

5. **Affichage sur la fiche détail du rapport de mission**
   **Given** un rapport de mission comporte plusieurs véhicules et/ou plusieurs chauffeurs
   **When** un utilisateur autorisé consulte la fiche détail du rapport
   **Then** la section « Informations mission » affiche tous les véhicules renseignés (libellé « Véhicule » au singulier pour un seul, « Véhicules » au pluriel à partir de deux) et tous les chauffeurs renseignés (libellé « Chauffeur » pour un seul, « Chauffeurs » à partir de deux)
   **And** les lignes « Véhicule(s) » et « Chauffeur(s) » restent masquées lorsqu'aucun élément n'est renseigné.

6. **Modification après envoi et historique des modifications**
   **Given** un utilisateur autorisé ouvre un rapport existant en modification
   **When** il modifie la liste des véhicules et/ou des chauffeurs (ajout, retrait ou remplacement) et enregistre
   **Then** les nouvelles listes sont persistées et une entrée d'historique journalise l'ancien et le nouveau contenu sous forme de libellés lisibles figés (noms de véhicules et noms de chauffeurs, ou « — » si vide)
   **And** un véhicule ou chauffeur déjà enregistré mais absent des listes courantes de l'UL reste affiché et conservé tant que l'éditeur ne le retire pas explicitement
   **And** enregistrer sans changement réel ne crée aucune entrée d'historique.

7. **Compatibilité avec les rapports existants, les brouillons et les payloads simples**
   **Given** des rapports créés avant cette évolution existent en base (avec un seul véhicule et/ou un seul chauffeur) ou un brouillon local antérieur est restauré dans le navigateur
   **When** ces rapports sont consultés, modifiés ou qu'un brouillon antérieur est repris
   **Then** le véhicule et le chauffeur existants apparaissent sans perte de données comme premier élément de leurs listes respectives
   **And** les routes de création et de modification acceptent les listes d'identifiants et rejettent en `400` tout identifiant vide ou mal formé.

8. **Intégrité lors de la suppression d'un utilisateur ou d'un rapport**
   **Given** un utilisateur figure parmi les chauffeurs d'un rapport de mission
   **When** cet utilisateur est supprimé par un administrateur
   **Then** sa référence est retirée des chauffeurs du rapport sans supprimer le rapport ni altérer les entrées d'historique déjà figées
   **And** la suppression d'un rapport de mission supprime également toutes ses associations de véhicules et de chauffeurs.

## Boundaries

- Must not change: le tableau de liste des rapports de mission (qui n'affiche pas de colonne véhicule ni chauffeur).
- Must not change: le modèle PDF du rapport de mission signé dans l'application (qui ne comporte pas de champ véhicule ni chauffeur).
- Must not change: les règles de contrôle d'accès aux rapports de mission (lecture, création, modification, suppression, accès QR code d'UL), le rattachement UL / DT, les photos de communication et le rapport signé.
- Must not change: la gestion des emprunts de véhicules (trajets, conducteur principal et second conducteur sur les trajets).

## References

- issue — https://github.com/jndev-42/CRF-Fleet-management/issues/211, demande initiale

## Notes

- Assumption: l'issue #211 ne comportant pas de description détaillée, « CH » désigne les chauffeurs (champ « Chauffeur » existant dans l'étape « Équipage » des rapports de mission).
- Assumption: les véhicules et les chauffeurs sont gérés comme deux listes indépendantes (et non des paires strictes véhicule ↔ chauffeur), afin de couvrir naturellement les missions avec 1 véhicule et plusieurs chauffeurs en relais, ou plusieurs véhicules pour un seul chauffeur, ou 0 véhicule.
- Assumption: chaque liste interdit les doublons (un même véhicule ou un même chauffeur ne peut apparaître qu'une seule fois sur un même rapport), y compris pour les véhicules extérieurs génériques (« VL extérieure », « VPSP extérieur »).
- Assumption: la règle de filtrage `CHVPSP` s'applique uniquement lorsque tous les véhicules sélectionnés sont des VPSP (comportement identique au cas mono-véhicule) ; dès qu'un véhicule non-VPSP est présent dans la sélection ou qu'aucun véhicule n'est choisi, tous les chauffeurs sont proposables (CHVL et CHVPSP).
- Assumption: les étapes « Matériel » et « Oxygène » sont masquées uniquement lorsque tous les véhicules sélectionnés sont extérieurs ; la présence d'au moins un véhicule interne (ou l'absence de véhicule) conserve ces étapes.
- Assumption: l'interface de sélection multiple dans l'étape « Équipage » reprend les composants existants (liste déroulante véhicule + combobox chauffeur avec boutons d'ajout/retrait ou puces), sans nouvelle maquette UX dédiée ; le builder choisira la mise en page cohérente avec le style du wizard.
- Assumption: risque évalué à `medium` car la fonctionnalité introduit une évolution de schéma de base de données (stockage multi-valeurs avec rétrocompatibilité des rapports existants) et touche la création, le parcours QR code, l'édition, l'historique des modifications et les suppressions utilisateur/rapport.
