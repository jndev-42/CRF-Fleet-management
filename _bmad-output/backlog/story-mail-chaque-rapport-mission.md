---
id: 3
type: story
title: "Envoyer un mail à chaque nouveau rapport de mission"
parent: none
sources: []
companions: []
after: []
refined: true
hitl: false
risk: low
---

# Envoyer un mail à chaque nouveau rapport de mission

## Description

Étendre les notifications de mission afin qu'un mail (accompagné de sa notification dans l'appli et du push, conformément au système de notifications existant) soit envoyé à chaque création d'un compte rendu de mission, même lorsqu'aucun incident n'est déclaré. L'envoi couvre tous les types de mission (Réseaux, DPS, PAPS) et les deux points d'entrée de création (formulaire connecté et QR code d'UL), tout en évitant un double mail lorsqu'une alerte d'incident est déjà déclenchée à la création.

## Requirements

1. **Notification et mail à chaque création de rapport de mission sans incident**
   **Given** une Unité Locale disposant d'au moins un responsable mission actif (`RESP_MISSION`) dont les mails de la catégorie « Missions » sont activés
   **When** un utilisateur crée un rapport de mission sans case d'incident cochée (type Réseaux, DPS ou PAPS), depuis le formulaire connecté ou via le QR code de l'UL
   **Then** les responsables mission de cette UL (autres que l'auteur) reçoivent une notification dans l'appli, une notification push (s'ils sont abonnés) et un mail signalant qu'un nouveau rapport de mission a été enregistré

2. **Absence de doublon lorsqu'un incident est déclaré dès la création**
   **Given** une Unité Locale disposant d'au moins un responsable mission actif
   **When** un utilisateur crée un rapport de mission avec au moins une case d'incident cochée (accident bénévole, ACR, hémorragie grave, prise en charge complexe ou suivi nécessaire)
   **Then** seule l'alerte d'incident de mission existante (N23) est envoyée (appli, push et mail)
   **And** aucun second mail « nouveau rapport de mission » n'est envoyé pour cette même création

3. **Destinataires par rôle, repli mail et exclusion de l'auteur**
   **Given** un rapport de mission sans incident est créé pour une UL
   **When** les destinataires du mail sont résolus
   **Then** le mail part aux porteurs du rôle `RESP_MISSION` de cette UL, à l'exclusion de l'auteur du rapport
   **And** si l'UL n'a aucun `RESP_MISSION`, le mail part en repli aux `ADMIN` et `SUPER_ADMIN` de cette UL (auteur exclu)
   **And** si l'UL possède un `RESP_MISSION` désigné qui est l'auteur du rapport ou qui a coupé ses mails, aucun repli n'est envoyé aux admins
   **And** un compte `INACTIF` ou `GUEST` ne reçoit jamais de notification ni de mail

4. **Résolution de l'UL pour un rapport rattaché à une Direction Territoriale (DT)**
   **Given** un utilisateur crée un rapport de mission sans incident rattaché à une Direction Territoriale (sans UL directe)
   **When** la notification est préparée
   **Then** les destinataires sont résolus sur l'UL de rattachement principale de l'auteur (à défaut sa première UL)
   **And** si aucune UL ne peut être résolue pour l'auteur, aucune notification et aucun mail ne sont envoyés (aucune diffusion à toutes les UL)

5. **Contenu neutre du mail, confidentialité et lien vers le rapport**
   **Given** un mail de nouveau rapport de mission est généré
   **When** son objet et son contenu sont inspectés
   **Then** le mail est rédigé en français avec un objet et une phrase neutres annonçant qu'un nouveau rapport de mission a été enregistré et renvoyant vers l'appli pour le détail
   **And** le mail ne contient aucun nom de personne (auteur, chauffeur, bénévole, responsable ou organisateur), aucun nom de mission, aucun lieu, aucun texte libre saisi dans le rapport et aucune pièce jointe (ni PDF, ni photo)
   **And** le mail contient un lien ouvrant directement la fiche du rapport créé dans l'appli ainsi que le lien de désinscription pour la catégorie « Missions »

6. **Respect des préférences mail et désinscription**
   **Given** un destinataire a désactivé la catégorie « Missions » ou l'interrupteur général des mails dans ses réglages (ou via le lien de désinscription d'un mail précédent)
   **When** un nouveau rapport de mission est créé pour son UL
   **Then** il ne reçoit pas le mail
   **And** s'il est `RESP_MISSION`, il continue de recevoir la notification dans l'appli et le push

7. **Pas d'envoi à la modification ultérieure d'un rapport**
   **Given** un rapport de mission déjà enregistré
   **When** un utilisateur autorisé modifie ce rapport sans lever de nouvelle case d'incident
   **Then** aucun mail ni aucune notification de nouveau rapport n'est renvoyé
   **When** la modification fait passer une case d'incident de faux à vrai
   **Then** seule l'alerte d'incident de mission existante (N23) est envoyée

8. **Non-blocage de la création et garde-fous d'environnement**
   **Given** l'envoi de mail ou de push échoue (ou la configuration Gmail est absente)
   **When** un utilisateur soumet un rapport de mission valide
   **Then** le rapport est enregistré normalement (HTTP 201) sans retard ni erreur retournée à l'utilisateur, et aucune adresse mail n'apparaît dans les journaux d'erreur
   **And** en preview ou en développement, seul un mail unique de test part vers l'adresse de test avec le nombre de destinataires prévus ; en mode démo et en tests automatisés, aucun mail ni push ne part
   **And** en production, chaque mail envoyé ou refusé est comptabilisé dans le compteur quotidien consultable par le Super Admin dans le journal d'audit

## Constraints

- Le mail respecte strictement les règles de confidentialité du catalogue des notifications : aucune donnée nominative, aucun texte libre (nom de mission, lieu, commentaires) et aucune pièce jointe.
- La nouvelle notification est rattachée à la catégorie existante « Missions » (visible dans les réglages des rôles `ADMIN`, `SUPER_ADMIN` et `RESP_MISSION`) et documentée dans le catalogue des notifications.
- Un échec d'envoi ne fait jamais échouer ni attendre la création du rapport de mission et ne journalise jamais l'adresse du destinataire.
- Aucune migration de base de données n'est nécessaire.

## Boundaries

- Must not change: le déclenchement, les destinataires, le texte et le comportement de l'alerte d'incident de mission existante (N23), tant à la création qu'à la modification lorsqu'une case d'incident passe de faux à vrai.
- Must not change: les règles d'accès des deux points de création d'un rapport de mission (formulaire connecté réservé aux rôles autorisés, QR code d'UL ouvert à tout compte actif, et blocage complet lorsque la fonctionnalité « Missions » est désactivée pour l'UL).
- Must not change: le fonctionnement des réglages de mails, de la désinscription sans connexion, des garde-fous preview/démo et du compteur quotidien de mails.
- Non-goal: joindre le PDF du rapport signé ou les photos de mission aux mails.
- Non-goal: créer une sous-catégorie de réglage mail distincte entre « nouveau rapport de mission » et « incident de mission ».
- Non-goal: envoyer un mail lors de la modification ou de la suppression d'un rapport de mission existant.

## References

- issue — https://github.com/jndev-42/CRF-Fleet-management/issues/229, demande initiale
- spec — _bmad-output/specs/spec-email-notifications/SPEC.md, Capabilities et Constraints
- catalog — _bmad-output/specs/spec-email-notifications/notification-catalog.md, Catégories de mail, Destinataires des mails et Contenu des mails

## Notes

- Assumption: conformément à la contrainte de `SPEC-email-notifications` (« Les nouvelles notifications partent sur les trois canaux : appli, push et mail »), la création d'un rapport sans incident déclenche une notification sur les trois canaux (appli, push et mail) plutôt qu'un mail seul ; dans l'appli et le push le titre peut mentionner le nom de la mission, tandis que le mail reste strictement neutre.
- Assumption: les destinataires suivent la règle déjà établie pour la fonction Missions dans le catalogue (`RESP_MISSION` de l'UL du rapport ; à défaut, repli mail sur `ADMIN` et `SUPER_ADMIN` de l'UL ; pour un rapport rattaché à une DT, résolution via l'UL de rattachement principale de l'auteur ; auteur exclu).
- Assumption: lorsqu'un rapport créé comporte déjà au moins une case d'incident cochée, seule l'alerte d'incident existante (N23) est envoyée afin d'éviter qu'une même soumission génère deux mails simultanés aux mêmes destinataires.
- Assumption: la nouvelle notification réutilise la catégorie de réglage mail « Missions » existante sans ajouter de nouvelle catégorie ni modifier l'interface des réglages.
- Assumption: risque évalué à `low` car toute l'infrastructure d'envoi mail, de ciblage par rôle, de préférences, de désinscription, de garde-fous preview/démo et de compteur quotidien est déjà en place et éprouvée, et aucune évolution de schéma de base de données n'est requise.
