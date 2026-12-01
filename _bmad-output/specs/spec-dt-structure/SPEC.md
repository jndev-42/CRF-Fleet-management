---
id: SPEC-dt-structure
companions:
  - brownfield.md
sources: []
---

> **Contrat canonique.** Ce SPEC et les fichiers de `companions:` forment le contrat complet de ce qu'il faut construire, tester et valider.

# DT : structure à part entière, limitée aux véhicules

## Why

Vision et douleur. La Direction Territoriale (DT) n'existe aujourd'hui que comme code texte libre (`UniteLocale.dtCode`) : elle ne possède rien, n'a pas de tableau de bord, et ses responsables ne peuvent que consulter en lecture seule les véhicules des UL rattachées. Les responsables DT doivent piloter la flotte de leur territoire (véhicules des UL et véhicules propres à la DT) et en suivre les statistiques, sans hériter des autres modules d'une UL. Les chauffeurs, eux, ont besoin de voir la flotte voisine.

## Capabilities

- **CAP-1**
  - **intent:** Une DT est une structure identifiée à laquelle chaque UL est rattachée, en remplacement du code texte `dtCode`.
  - **success:** Après migration, chaque `dtCode` distinct existant correspond à une DT et chaque UL qui portait ce code y est rattachée ; une UL sans `dtCode` n'est rattachée à aucune DT.
- **CAP-2**
  - **intent:** Le rôle DT ne peut être accordé ou retiré que par un SUPER_ADMIN ou par un ADMIN portant lui-même le rôle DT.
  - **success:** Un ADMIN sans rôle DT qui tente d'attribuer ou de retirer DT reçoit 403 côté API et ne voit pas l'option dans l'UI ; SUPER_ADMIN et ADMIN+DT réussissent.
- **CAP-3**
  - **intent:** Un porteur du rôle DT choisit dans le sélecteur d'UL la DT de ses UL et arrive sur le tableau de bord de la DT, qui ne contient que les véhicules, leur suivi technique et les stats véhicules.
  - **success:** Sur la DT active, le menu et les pages n'offrent que Véhicules (liste, fiche, calendrier), Suivi technique (tâches, dossiers, contrôles, contacts) et Stats véhicules ; toute route d'un autre module appelée avec la DT active répond 403 ou est absente.
- **CAP-4**
  - **intent:** La DT possède ses propres véhicules, gérés comme ceux d'une UL (ajout, fiche, photo, documents, QR, réservations, trajets).
  - **success:** Un utilisateur DT crée un véhicule rattaché à la DT ; il apparaît dans la vue « DT » de la DT et dans la vue globale, et chaque parcours véhicule existant (prise, retour, réservation, QR) aboutit sur lui.
- **CAP-5**
  - **intent:** Un utilisateur DT a sur les véhicules de toutes les UL de sa DT les droits d'un responsable véhicule.
  - **success:** Un utilisateur DT modifie un véhicule d'une UL de sa DT avec succès ; la même action sur un véhicule d'une UL d'une autre DT répond 403.
- **CAP-6**
  - **intent:** La vue globale (ex-« Vue DT ») montre les véhicules de toutes les UL de la DT et ceux de la DT ; une bascule vue structure / vue globale existe côté UL comme côté DT, et les chauffeurs CHVL et CHVPSP y ont accès.
  - **success:** Un CHVL sans rôle DT voit la bascule sur `/vehicles` de son UL et la vue globale liste les véhicules des autres UL de la DT et de la DT ; sur la DT active, la vue « DT » ne liste que les véhicules propres.
- **CAP-7**
  - **intent:** Les stats véhicules d'une DT agrègent tous les véhicules de sa DT, avec filtre et ventilation par UL.
  - **success:** Sur la DT active, `/stats` affiche les indicateurs sur l'ensemble DT + UL ; filtrer une UL donne les mêmes chiffres que les stats de cette UL sur la même période ; une ventilation par UL est affichée.
- **CAP-8**
  - **intent:** Tout chauffeur éligible, quelle que soit son UL, peut emprunter ou réserver un véhicule propre à la DT ; les porteurs du rôle DT de cette DT valident.
  - **success:** Un CHVL d'une UL de la DT réserve un véhicule de la DT ; la demande apparaît à valider chez un porteur du rôle DT et non chez les responsables de l'UL du chauffeur ; la prise du véhicule par QR aboutit.
- **CAP-9**
  - **intent:** Les notifications d'un véhicule de DT (réservation, désinfection, incident, kilométrage, échéances) sont adressées aux porteurs du rôle DT de cette DT.
  - **success:** Un incident déclaré sur un véhicule de la DT notifie (in-app et push) chaque porteur du rôle DT de cette DT, et aucun porteur DT d'une autre DT.

## Constraints

- Migration prod idempotente (dry-run, `--apply`, `--env`) à exécuter avant le déploiement ; aucune route ne doit répondre 500 sur une base migrée, ni perdre le rattachement DT d'une UL.
- Le tableau de bord DT n'expose aucun module non-véhicule (missions, frais, inventaire, uniformes, référentiel, notifications d'UL hors véhicules).
- Les droits DT s'arrêtent aux UL rattachées à sa propre DT, jamais une autre DT ; contrôle appliqué côté API, pas seulement en UI.
- INACTIF bloque tout, rôle DT compris.
- Les mécanismes indexés par UL (rangement R2 par slug, notifications par `ulId`, réservations, trajets, suivi technique, QR, base démo en lecture seule, catalogue MCP) doivent fonctionner pour un véhicule de DT.
- La DT d'un utilisateur se déduit de ses UL de rattachement : aucun rattachement explicite utilisateur → DT.
- Toute nouvelle route API livrée avec ses tests d'intégration (401, 403, 400, cas nominal).

## Non-goals

- Missions, notes de frais, inventaire, uniformes, référentiel, comptes rendus au niveau DT.
- Hiérarchie au-delà de la DT (région, national).
- Écriture par les chauffeurs dans la vue globale.
- Stats de frais au niveau DT.
- Changement de DT d'une UL, transfert d'un véhicule entre une UL et sa DT (pas pour le moment).
- Vue globale nationale : elle se limite à la DT de l'UL active.

## Success signal

- Un responsable DT ouvre le sélecteur, choisit sa DT, ajoute un véhicule propre à la DT, corrige le kilométrage d'un véhicule d'une UL rattachée, puis lit sur `/stats` les chiffres de la DT ventilés par UL ; un CHVL d'une UL de cette DT voit ces deux véhicules dans la vue globale sans pouvoir les modifier, réserve le véhicule de la DT, et le responsable DT reçoit puis valide la demande.

## Assumptions

- Les DT sont créées, renommées et leurs UL rattachées par un SUPER_ADMIN, comme les UL.
- La vue globale reste en lecture seule pour les chauffeurs, comme la Vue DT actuelle.
- « N'importe qui » (CAP-8) = tout chauffeur éligible (CHVL/CHVPSP, papiers à jour) de n'importe quelle UL ; les règles d'éligibilité existantes s'appliquent.
