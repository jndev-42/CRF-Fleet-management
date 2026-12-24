---
id: 2
type: story
title: "Activer ou désactiver les fonctionnalités par Unité Locale"
parent: none
sources: []
companions: []
after: []
refined: true
hitl: false
risk: medium
---

# Activer ou désactiver les fonctionnalités par Unité Locale

## Description

Permettre aux administrateurs de chaque Unité Locale (et aux Super Admins) d'activer ou de désactiver indépendamment, pour leur UL, les quatre modules optionnels de l'application : Notes de frais, Missions, Inventaire et Uniformes. La partie Véhicules reste obligatoire et non désactivable, et toutes les fonctionnalités sont activées par défaut pour les UL existantes comme pour les nouvelles UL.

## Requirements

1. **Toutes les fonctionnalités activées par défaut**
   **Given** une Unité Locale existante avant la mise en production ou une nouvelle Unité Locale nouvellement créée
   **When** ses paramètres de fonctionnalités sont consultés
   **Then** les quatre fonctionnalités optionnelles (Notes de frais, Missions, Inventaire, Uniformes) sont activées par défaut
   **And** la fonctionnalité Véhicules est active et non désactivable

2. **Configuration des fonctionnalités par un administrateur d'UL ou un Super Admin**
   **Given** un utilisateur ayant le rôle ADMIN (pour son UL active) ou SUPER_ADMIN (pour n'importe quelle UL) ouvre l'onglet « Unités Locales » dans l'Administration et édite une UL
   **When** il consulte la section des fonctionnalités de l'UL
   **Then** il voit la fonctionnalité « Véhicules » indiquée comme obligatoire et non désactivable
   **And** il dispose de quatre réglages indépendants pour activer ou désactiver « Notes de frais », « Missions », « Inventaire » et « Uniformes »
   **When** il modifie un ou plusieurs de ces réglages et enregistre
   **Then** la configuration est persistée pour cette UL uniquement
   **And** l'action est enregistrée dans le journal d'audit

3. **Contrôle d'accès et validation des modifications**
   **Given** un utilisateur ayant le rôle ADMIN sur l'UL A tente de modifier les fonctionnalités d'une autre UL B
   **When** la requête de modification est envoyée
   **Then** elle est refusée avec une erreur d'autorisation (HTTP 403) et la configuration de l'UL B reste inchangée
   **Given** un utilisateur sans rôle ADMIN ni SUPER_ADMIN (par exemple CADRE, PRESIDENT ou CHVL) tente de modifier les fonctionnalités d'une UL
   **When** la requête de modification est envoyée
   **Then** elle est refusée avec une erreur d'autorisation (HTTP 403)
   **Given** un administrateur envoie une requête tentant de désactiver « Véhicules » ou contenant une clé de fonctionnalité inconnue
   **When** la requête est traitée
   **Then** elle est rejetée avec une erreur de validation (HTTP 400)

4. **Effet immédiat sur la navigation, la visite guidée et l'onglet Frais des statistiques**
   **Given** une ou plusieurs fonctionnalités optionnelles sont désactivées pour l'UL active d'un utilisateur (y compris un administrateur opérant sur cette UL)
   **When** l'interface principale s'affiche ou est rafraîchie après la modification
   **Then** les entrées de navigation correspondantes sont masquées (« Frais » pour Notes de frais, « Missions » pour Missions, « Inventaire / Stock » pour Inventaire, « Uniformes » pour Uniformes)
   **And** si Inventaire et Uniformes sont tous deux désactivés, le menu groupé qui les rassemble n'apparaît plus
   **And** l'entrée « Véhicules » reste toujours visible
   **And** si « Notes de frais » est désactivé pour l'UL active, l'onglet « Frais » n'est pas proposé sur la page Statistiques (seul l'onglet « Véhicules » reste accessible)
   **And** les étapes de la visite guidée liées aux fonctionnalités désactivées sont ignorées

5. **Blocage de l'accès direct aux pages, aux API métier et aux QR codes des modules désactivés**
   **Given** une fonctionnalité optionnelle (Notes de frais, Missions, Inventaire ou Uniformes) est désactivée pour l'UL active
   **When** un utilisateur saisit directement l'URL d'une page appartenant à cette fonctionnalité (y compris les sous-pages comme la création ou le détail d'un rapport de mission ou les photos de mission)
   **Then** il est redirigé vers la page Véhicules
   **When** un client appelle une route API métier de cette fonctionnalité pour cette UL (y compris les statistiques et exports de frais lorsque Notes de frais est désactivé)
   **Then** la requête est refusée avec une erreur HTTP 403 et un message indiquant que la fonctionnalité est désactivée pour cette UL
   **When** une personne accède à un QR code public associé à Missions, Inventaire ou Uniformes d'une UL dont la fonctionnalité correspondante est désactivée
   **Then** l'interface indique que la fonctionnalité est désactivée pour cette UL et toute action API associée est refusée (HTTP 403)

6. **Actualisation immédiate lors d'un changement d'UL active (multi-UL)**
   **Given** un utilisateur rattaché à l'UL A (où « Uniformes » est activé) et à l'UL B (où « Uniformes » est désactivé)
   **When** il bascule son UL active de l'UL A vers l'UL B via le sélecteur d'UL
   **Then** la navigation et les accès s'actualisent immédiatement sans reconnexion : « Uniformes » disparaît sur l'UL B et réapparaît lorsqu'il rebascule sur l'UL A

7. **Combinaison avec les réglages globaux des menus (Super Admin)**
   **Given** le Super Admin a restreint ou désactivé globalement un menu dans « Administration → Menus » (par exemple « Désactivé » ou « Super admin uniquement »)
   **When** une UL laisse la fonctionnalité correspondante activée dans ses réglages d'UL
   **Then** la restriction globale reste prioritaire : un utilisateur non autorisé par le réglage global ne voit pas la fonctionnalité et n'y a pas accès
   **And** inversement, si le réglage global autorise un menu mais que l'UL l'a désactivé, la fonctionnalité est masquée et bloquée pour cette UL

8. **Préservation des données lors d'une désactivation puis réactivation**
   **Given** une UL possède déjà des données dans une fonctionnalité (notes de frais, rapports de mission, stocks d'inventaire ou emprunts d'uniformes)
   **When** un administrateur désactive cette fonctionnalité pour l'UL puis la réactive ultérieurement
   **Then** aucune donnée existante n'a été supprimée ni altérée et toutes les données redeviennent immédiatement consultables et exploitables

## Constraints

- La partie Véhicules (emprunts, réservations, calendrier, suivi flotte, fiches et QR codes véhicules, statistiques véhicules) est obligatoire et ne peut en aucun cas être désactivée.
- Toute modification de la configuration des fonctionnalités d'une UL est journalisée dans le journal d'audit.
- Le schéma de base de données et sa migration garantissent une rétrocompatibilité complète : toutes les UL existantes et futures démarrent avec les quatre fonctionnalités optionnelles activées.

## Boundaries

- Must not change: l'accès, la navigation, les pages, les API, les QR codes et les statistiques de la partie Véhicules.
- Must not change: le fonctionnement de l'onglet global « Menus » réservé au Super Admin (visibilités `Activé`, `Admin uniquement`, `Super admin uniquement`, `Désactivé`), qui reste le plafond global au-dessus des réglages par UL.
- Must not change: le comportement en vue Direction Territoriale (DT), qui reste limité aux véhicules et aux statistiques DT selon les rôles existants.
- Must not change: les données métier existantes d'une UL lorsqu'une fonctionnalité est désactivée puis réactivée.
- Non-goal: permettre la désactivation granulaire de sous-fonctionnalités à l'intérieur d'un module (par exemple séparer les comptes rendus des photos dans Missions, ou désactiver le menu Statistiques dans son ensemble).

## References

- issue — https://github.com/jndev-42/CRF-Fleet-management/issues/227, demande initiale

## Notes

- Migrations : `scripts/add-*.ts`
- Assumption: la configuration des fonctionnalités par UL est intégrée dans l'onglet existant « Administration → Unités Locales » (modale d'édition d'une UL, déjà accessible aux `ADMIN` pour leur UL et aux `SUPER_ADMIN` pour toutes les UL), plutôt que dans un nouvel onglet d'administration séparé.
- Assumption: les réglages globaux « Administration → Menus » (Super Admin) et les réglages par UL (Admin d'UL) se combinent par intersection (ET logique) : une fonctionnalité n'est accessible que si le réglage global l'autorise pour le rôle de l'utilisateur ET qu'elle est activée sur l'UL active.
- Assumption: lorsqu'une fonctionnalité est désactivée pour une UL, elle est masquée et bloquée pour tous les utilisateurs opérant sur cette UL (y compris ses `ADMIN` et un `SUPER_ADMIN` ayant sélectionné cette UL), afin que l'état vu reflète fidèlement la configuration de l'UL ; la réactivation reste accessible à tout moment depuis « Administration → Unités Locales ».
- Assumption: le menu « Statistiques » n'est pas listé parmi les fonctionnalités désactivables par UL car les statistiques véhicules font partie de la partie véhicules obligatoire ; lorsque « Notes de frais » est désactivé pour une UL, seul l'onglet « Frais » (et ses endpoints dédiés) est masqué/bloqué dans Statistiques.
- Assumption: les accès QR publics rattachés aux modules optionnels (rapport de mission par QR d'UL, ajustement de stock par QR, emprunt/retour d'uniformes par QR) respectent également l'activation du module sur l'UL propriétaire du QR code ; les QR codes véhicules restent toujours actifs.
- Assumption: l'interface de configuration suit les composants et le style existants de l'onglet « Unités Locales » sans maquette UX dédiée ; le builder choisit la présentation détaillée (interrupteurs ou cases à cocher avec état verrouillé pour Véhicules).
- Assumption: risque évalué à `medium` car la fonctionnalité introduit une évolution de schéma en base de données (migration requise) et ajoute un contrôle transverse sur la navigation, les pages, les routes API métier et les accès QR de quatre modules (mitigé par une valeur par défaut « tout activé » qui préserve le comportement existant).
