---
id: 4
type: story
title: "Choisir le nombre de lignes affichées dans le tableau des utilisateurs"
parent: none
sources: []
companions: []
after: []
refined: true
hitl: false
risk: low
---

# Choisir le nombre de lignes affichées dans le tableau des utilisateurs

## Description

Permettre à toute personne consultant le tableau des utilisateurs dans la partie Administration de choisir dynamiquement le nombre de lignes affichées par page parmi `5`, `10`, `15`, `20` et `50` (en remplacement de la limite fixe actuelle de 6 lignes). Le tableau, le compteur de résultats et la pagination s'adaptent immédiatement au choix sélectionné, tout en restant compatibles avec la recherche, les filtres par UL et les actions sur les comptes.

## Requirements

1. **Affichage par défaut à 10 lignes et options disponibles**
   **Given** un utilisateur autorisé ouvre la page Administration sur l'onglet « Utilisateurs » alors que la liste contient plus de 10 comptes
   **When** le tableau des utilisateurs s'affiche
   **Then** le tableau affiche 10 utilisateurs sur la première page
   **And** un sélecteur de taille de page visible dans le pied de tableau propose exactement les options `5`, `10`, `15`, `20` et `50`, avec `10` sélectionnée par défaut

2. **Changement dynamique du nombre de lignes par page**
   **Given** le tableau des utilisateurs affiche une liste de 55 comptes sur la page 1 avec `10` lignes par page
   **When** l'utilisateur sélectionne successivement `5`, `15`, `20` puis `50` lignes par page
   **Then** le tableau affiche immédiatement au plus le nombre de lignes choisi (`5`, `15`, `20`, puis `50`)
   **And** le compteur de plage (« Affichage de 1 à X sur 55 utilisateur(s) ») et le nombre total de pages (« Page 1 sur Y ») se mettent à jour en conséquence (`11`, `4`, `3`, puis `2` pages)
   **And** les boutons « Précédent » et « Suivant » reflètent immédiatement les nouvelles bornes de pagination

3. **Retour à la page 1 lors d'un changement de taille de page**
   **Given** l'utilisateur consulte la page 3 du tableau des utilisateurs avec `5` lignes par page sur une liste de 25 comptes
   **When** il change la taille de page pour `20` lignes
   **Then** le tableau revient à la page 1 et affiche les 20 premiers utilisateurs
   **And** la pagination indique « Page 1 sur 2 »

4. **Combinaison avec la recherche et les filtres par UL**
   **Given** l'utilisateur a choisi d'afficher `20` lignes par page dans le tableau des utilisateurs
   **When** il saisit une recherche par nom ou email ou active un filtre par UL (« Tous les utilisateurs », « Seulement mon UL », « Utilisateurs sans UL »)
   **Then** le choix de `20` lignes par page reste actif
   **And** le nombre de lignes affichées, la plage et le nombre total de pages sont calculés sur la liste filtrée à partir de la page 1
   **And** si aucun utilisateur ne correspond, le message « Aucun utilisateur trouvé. » s'affiche avec une plage « 0 à 0 sur 0 » et « Page 1 sur 1 », sans réinitialiser la taille de page choisie

5. **Ajustement de page après modification de la liste**
   **Given** l'utilisateur affiche `5` lignes par page sur le filtre « Utilisateurs sans UL » et se trouve sur la dernière page contenant un seul compte
   **When** ce compte est rattaché à une UL ou supprimé
   **Then** la taille de page choisie (`5`) est conservée
   **And** la pagination revient automatiquement à une page existante sans afficher de page vide

6. **Disponibilité pour tous les rôles et ergonomie responsive**
   **Given** un utilisateur ayant accès au tableau des utilisateurs en lecture seule (par exemple Président ou Cadre) ou en administration (`ADMIN`, `SUPER_ADMIN`)
   **When** il ouvre l'onglet « Utilisateurs » sur ordinateur ou sur écran mobile
   **Then** le sélecteur de nombre de lignes est accessible au clavier et au toucher, porte un libellé explicite en français, et fonctionne de la même manière quel que soit le rôle
   **And** le pied de tableau reste lisible sans débordement horizontal sur mobile

## Constraints

- Les valeurs sélectionnables sont strictement `5`, `10`, `15`, `20` et `50`.
- La pagination reste côté client sur la liste d'utilisateurs déjà chargée ; aucune évolution d'API serveur ni migration de base de données n'est nécessaire.
- Le sélecteur respecte la charte et l'accessibilité du tableau existant (libellé associé, contraste et taille tactile cohérents sur mobile).

## Boundaries

- Must not change: les colonnes du tableau des utilisateurs, le filtrage par recherche (nom/email), les filtres par UL (« Tous les utilisateurs », « Seulement mon UL », « Utilisateurs sans UL ») et le contrôle d'accès par rôle.
- Must not change: toutes les actions disponibles sur les lignes et au-dessus du tableau (ajout d'utilisateur, affectation d'UL, validation et annulation des papiers, gestion des droits UL, suppression, impersonnalisation).
- Must not change: la présentation responsive des lignes en blocs sur écran mobile.
- Non-goal: mémoriser le choix de taille de page entre deux rechargements ou deux sessions (ni en base de données, ni dans le navigateur).
- Non-goal: ajouter un sélecteur de taille de page aux autres onglets de la page Administration ou aux autres tableaux de l'application.
- Non-goal: permettre la saisie d'une quantité libre en dehors des 5 choix `5`, `10`, `15`, `20`, `50`, ou passer le tableau en pagination côté serveur.

## References

- issue — https://github.com/jndev-42/CRF-Fleet-management/issues/236, demande initiale
- spec — _bmad-output/specs/spec-users-filters-papers-revocation/SPEC.md, CAP-1 et Assumptions

## Notes

- Assumption: la taille par défaut est fixée à `10` lignes par page (au lieu de 6 précédemment, valeur absente des choix demandés `5 / 10 / 15 / 20 / 50`), par cohérence avec la valeur par défaut déjà utilisée dans le tableau des notes de frais.
- Assumption: le choix de taille de page vit uniquement dans l'état courant de l'écran et n'est pas persisté d'une visite à l'autre, par cohérence avec le comportement des filtres par UL du même tableau.
- Assumption: le sélecteur est placé dans le pied de tableau à côté des informations de pagination, conformément à l'ergonomie déjà en place sur le tableau des notes de frais.
- Assumption: le risque est évalué à `low` car la modification porte uniquement sur la pagination côté client d'un tableau existant, sans modification d'API, sans migration de base de données et sans impact sur les permissions ni les actions métier.
