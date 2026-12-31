---
id: 4
type: story
title: "Ajouter une vérification mécanique mensuelle optionnelle par véhicule"
parent: none
sources: []
companions: []
after: []
refined: true
hitl: false
risk: medium
---

# Ajouter une vérification mécanique mensuelle optionnelle par véhicule

## Description

Permettre aux gestionnaires d'activer ou de désactiver une option de « Vérification mécanique mensuelle » pour chaque véhicule. Lorsqu'elle est activée, le chauffeur est informé au premier emprunt du mois qu'il doit réaliser une checklist de vérifications mécaniques basiques (au départ, pendant l'emprunt ou au retour), avec possibilité d'esquiver au retour moyennant un motif obligatoire. Les vérifications (réalisées ou esquivées) sont conservées dans un historique consultable depuis une carte dédiée sur la fiche du véhicule, sur le trajet concerné et dans le carnet de bord complet, et déclenchent une notification aux responsables véhicule en cas de problème signalé ou d'esquive.

## Requirements

1. **Activation ou désactivation de l'option par véhicule**
   **Given** un gestionnaire autorisé à gérer les véhicules (`ADMIN`, `SUPER_ADMIN`, `RESP_VEHICULE`, ou porteur `DT` dans son périmètre) ouvre la création ou l'édition d'un véhicule
   **When** il active ou désactive l'option « Vérification mécanique mensuelle » et enregistre le véhicule
   **Then** le réglage est persisté pour ce véhicule et immédiatement pris en compte pour les emprunts suivants
   **And** un utilisateur sans droit de gestion des véhicules (ex. `CHVL`) ne peut pas modifier cette option

2. **Signalement au chauffeur au premier emprunt du mois**
   **Given** un véhicule pour lequel l'option de vérification mécanique mensuelle est activée et aucune vérification mécanique n'a encore été réalisée pour le mois calendaire courant (heure de Paris)
   **When** un chauffeur ouvre le formulaire d'emprunt (depuis la fiche véhicule ou via QR code) et emprunte le véhicule
   **Then** un message clair indique au chauffeur qu'une vérification mécanique mensuelle est attendue pour ce véhicule et qu'il peut la réaliser au départ, pendant l'emprunt ou au retour
   **And** lorsque l'option est désactivée ou qu'une vérification a déjà été effectuée pour ce véhicule dans le mois courant, aucune vérification n'est demandée à l'emprunt ni au retour

3. **Réalisation de la vérification au départ, pendant l'emprunt ou au retour**
   **Given** une sortie pour laquelle la vérification mécanique mensuelle est due
   **When** le chauffeur (conducteur principal, second conducteur ou gestionnaire) remplit et valide la checklist au moment de l'emprunt, depuis le bandeau de sortie en cours (ou la page QR du véhicule), ou lors du retour
   **Then** la vérification est enregistrée et liée à ce véhicule et à cette sortie, avec la date/heure et l'identité de la personne ayant effectué la vérification
   **And** si la vérification a déjà été complétée au départ ou pendant l'emprunt, elle apparaît comme déjà effectuée au moment du retour et n'est pas redemandée
   **And** les emprunts ultérieurs du même mois calendaire ne redemandent plus la vérification mensuelle

4. **Checklist structurée avec trois états et précision obligatoire en cas de problème**
   **Given** un chauffeur ouvre la checklist de vérification mécanique mensuelle
   **When** il passe en revue les points de contrôle mécaniques et équipements de base (niveau de carburant/batterie, niveau d'huile, niveau de liquide lave-glace, niveau de liquide de refroidissement, état des essuie-glaces, état des pneumatiques, état de la carrosserie, état des vitres et rétroviseurs, feux et clignotants, radio opérationnelle, avertisseurs sonores et lumineux)
   **Then** chaque point propose exactement trois choix exclusifs : « OK », « Problème corrigé » et « Problème non corrigé »
   **And** si un point est marqué « Problème corrigé » ou « Problème non corrigé », un champ texte libre est affiché pour ce point et sa saisie non vide est requise avant validation
   **And** la soumission de la vérification est refusée tant que tous les points n'ont pas un état sélectionné ou qu'un point en problème n'a pas de description saisie

5. **Esquive de la vérification au moment du rendu avec motif obligatoire**
   **Given** une sortie en cours dont la vérification mécanique mensuelle est due et n'a pas encore été effectuée
   **When** le chauffeur ouvre le formulaire de retour (depuis la fiche véhicule ou via QR code)
   **Then** il ne peut pas valider le retour tant qu'il n'a ni complété la vérification mécanique ni coché la case « Je ne fais pas la vérification demandée » accompagnée d'une raison non vide dans le champ texte libre dédié
   **When** il coche « Je ne fais pas la vérification demandée », saisit une raison non vide et valide le retour
   **Then** le retour est enregistré, l'esquive est enregistrée dans l'historique des vérifications du véhicule (liée à la sortie, avec la date, l'auteur et la raison), et la vérification mensuelle reste due au prochain emprunt du même mois tant qu'elle n'a pas été effectivement réalisée

6. **Consultation de l'historique depuis une carte sur la fiche véhicule**
   **Given** un véhicule ayant l'option de vérification mécanique activée ou possédant au moins une vérification enregistrée dans son historique
   **When** un utilisateur consulte la fiche du véhicule
   **Then** une carte dédiée « Vérification mécanique » (analogue à la carte « Entretien ») affiche l'état du mois courant (effectuée avec date et synthèse des éventuels problèmes, ou à effectuer ce mois-ci)
   **When** l'utilisateur clique sur cette carte
   **Then** l'historique complet des vérifications mécaniques du véhicule s'ouvre du plus récent au plus ancien, en affichant pour chaque entrée la date, le nom de la personne qui a vérifié (ou esquivé), le statut global (OK, problème(s) signalé(s), ou non effectuée), l'état détaillé de chaque équipement avec son commentaire éventuel, ou la raison d'esquive

7. **Consultation de la vérification sur le trajet associé**
   **Given** une sortie au cours de laquelle une vérification mécanique a été effectuée ou esquivée
   **When** un utilisateur consulte cette sortie dans la liste des trajets de la fiche véhicule
   **Then** un indicateur visible sur la sortie signale le statut de la vérification mécanique (effectuée OK, effectuée avec problème(s), ou non effectuée / esquivée) et permet d'en consulter le détail (nom du vérificateur, état de chaque équipement et commentaires, ou raison d'esquive)

8. **Consultation de la vérification dans le carnet de bord complet**
   **Given** un gestionnaire autorisé ouvre le carnet de bord complet d'un véhicule contenant des sorties avec vérification mécanique effectuée ou esquivée
   **When** il parcourt la liste et ouvre le détail d'une sortie concernée
   **Then** la ligne de sortie indique la présence et le statut de la vérification mécanique, et le détail de la sortie affiche le nom du vérificateur, l'état de chaque équipement et ses commentaires (ou la mention d'esquive et la raison saisie)
   **And** le filtre « À vérifier » du carnet de bord inclut les sorties comportant une vérification mécanique avec au moins un problème non corrigé ou une vérification mécanique esquivée

9. **Notifications en cas de problème signalé ou de vérification esquivée**
   **Given** une vérification mécanique est soumise avec au moins un point marqué « Problème corrigé » ou « Problème non corrigé », ou est esquivée au retour
   **When** l'enregistrement aboutit
   **Then** une notification (appli, push et mail dans la catégorie « Véhicules ») est envoyée aux destinataires véhicules de l'UL du véhicule (selon la règle existante : `RESP_VEHICULE`, à défaut `PRESIDENT`, en dernier recours `ADMIN` et `SUPER_ADMIN` de l'UL ; pour un véhicule propre d'une DT, aux porteurs du rôle `DT` ; auteur exclu) pour signaler soit que la vérification mécanique comporte des problèmes, soit qu'elle n'a pas été effectuée
   **When** une vérification mécanique est soumise avec tous les points à « OK »
   **Then** aucune notification ni aucun mail n'est envoyé

10. **Confidentialité des mails, préférences et non-blocage**
    **Given** un mail de vérification mécanique (problème signalé ou vérification non effectuée) est généré
    **When** son contenu et son envoi sont vérifiés
    **Then** le mail est en français, neutre, mentionne le nom du véhicule et un lien vers la fiche véhicule ainsi que le lien de désinscription de la catégorie « Véhicules », et ne contient aucun nom de personne ni aucun texte libre (ni détail de problème, ni motif d'esquive)
    **And** les préférences mail, garde-fous preview/démo/tests et compteur quotidien de mails en production s'appliquent à l'identique des autres notifications véhicules, et un échec d'envoi ne bloque jamais l'enregistrement de la vérification ou du retour

## Constraints

- Migrations : `scripts/add-*.ts` — toute évolution de schéma (option d'activation sur `Vehicle`, tables/colonnes d'historique des vérifications mécaniques et de leurs points de contrôle) doit être livrée par un script de migration idempotent conforme aux règles du projet.
- Les libellés des points de contrôle sont figés lors de l'enregistrement de chaque vérification afin que l'historique reste fidèle même si la liste des points évolue ultérieurement.
- L'accès aux routes de lecture et d'écriture respecte les règles de périmètre UL/DT et les rôles existants (un utilisateur `INACTIF` ou hors périmètre est refusé, et la modification de l'option véhicule est réservée aux rôles de gestion).
- Les nouvelles notifications respectent les règles de confidentialité, de ciblage par rôle et de non-blocage du catalogue des notifications et y sont documentées.
- L'interface est en français, compatible thèmes clair et sombre, et utilisable sur mobile (fiche véhicule et parcours QR code).

## Boundaries

- Must not change: le parcours d'emprunt et de retour (fiche et QR code) pour les véhicules dont l'option « Vérification mécanique mensuelle » est désactivée, ou lorsqu'une vérification a déjà été effectuée dans le mois courant.
- Must not change: les checklists de départ/retour existantes, les déclarations d'incident, la carte et l'historique d'entretien (CT, révision, pollution), ni le suivi de désinfection.
- Must not change: les règles d'accès, de pagination et de filtrage existantes du carnet de bord complet pour les autres types d'entrées.
- Must not change: les règles existantes de ciblage, préférences, désinscription et garde-fous des notifications véhicules.
- Non-goal: permettre aux gestionnaires de personnaliser la liste des points de contrôle mécaniques par véhicule ou par UL dans cette itération.
- Non-goal: créer automatiquement un dossier de suivi technique ou un rapport d'incident PDF à partir d'un problème relevé dans la checklist mécanique.
- Non-goal: déclencher un rappel périodique automatique (cron) tant qu'aucun emprunt n'a lieu dans le mois.

## References

- issue — https://github.com/jndev-42/CRF-Fleet-management/issues/237, demande initiale
- spec — _bmad-output/specs/spec-vehicle-logbook/SPEC.md, Capabilities et Constraints
- rules — _bmad-output/specs/spec-vehicle-logbook/timeline-rules.md, Filtres et Pagination
- spec — _bmad-output/specs/spec-email-notifications/SPEC.md, Capabilities et Constraints
- catalog — _bmad-output/specs/spec-email-notifications/notification-catalog.md, Catégories de mail, Destinataires des mails et Contenu des mails

## Notes

- Assumption: l'option « Vérification mécanique mensuelle » est désactivée par défaut sur les véhicules existants et lors de la création d'un nouveau véhicule, afin de ne pas activer la contrainte sans action volontaire d'un gestionnaire.
- Assumption: la période mensuelle correspond au mois calendaire courant en heure de Paris (du 1er au dernier jour du mois) ; une vérification esquivée au retour est tracée dans l'historique mais ne valide pas la vérification du mois, qui reste donc demandée au prochain emprunt du même mois jusqu'à réalisation effective.
- Assumption: la liste des points de vérification est fixe dans cette itération et couvre les points cités dans la demande ainsi que les vérifications basiques standard du permis (carburant/batterie, huile, lave-glace, liquide de refroidissement, essuie-glaces, pneumatiques, carrosserie, vitres/rétroviseurs, feux/clignotants, radio, avertisseurs sonores et lumineux), avec libellés figés à l'enregistrement.
- Assumption: la notification en cas de problème se déclenche dès qu'au moins un point est marqué « Problème corrigé » ou « Problème non corrigé » (les deux indiquant qu'un problème a été constaté), et ne se déclenche pas lorsque tous les points sont « OK ».
- Assumption: conformément au catalogue des notifications existant pour la fonction « Véhicules et réservations », le repli mail suit l'ordre `RESP_VEHICULE` → `PRESIDENT` → `ADMIN`/`SUPER_ADMIN` de l'UL (et `DT` pour un véhicule propre d'une DT), dans la catégorie de réglage « Véhicules », avec un mail neutre sans nom de personne ni texte libre.
- Assumption: le risque est évalué à `medium` car la fonctionnalité ajoute une migration de base de données, intervient sur les parcours critiques d'emprunt et de retour (fiche véhicule et QR code), enrichit la fiche véhicule et le carnet de bord, et ajoute de nouvelles notifications véhicules.
