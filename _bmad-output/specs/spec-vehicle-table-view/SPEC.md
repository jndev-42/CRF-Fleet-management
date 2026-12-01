---
id: SPEC-vehicle-table-view
companions:
  - table-columns.md
  - ../spec-vehicle-fleet-metadata/SPEC.md
sources: []
---

> **Canonical contract.** This SPEC and the files in `companions:` are the complete, preservation-validated contract for what to build, test, and validate. Source documents listed in frontmatter are for traceability — consult them only if you need narrative rationale or prose color this contract intentionally omits.

# Vue tableau triable de la flotte pour gestionnaires véhicules et DT

## Why

**Douleur opérationnelle.** Les cartes de `/vehicles` conviennent aux chauffeurs, mais un responsable véhicule, un admin ou un porteur DT qui pilote une flotte de dizaines de véhicules a besoin de la lecture dense de l'inventaire Excel DT75 (onglet « Véhicules ») : une ligne par véhicule, échéances CT/pollution, métadonnées et tri par colonne. Sans cette vue, l'Excel reste l'outil de pilotage et Martine n'est pas la source de vérité de la flotte, objectif posé par `spec-vehicle-fleet-metadata`.

## Capabilities

- **CAP-1**
  - **intent:** Un gestionnaire véhicules (`canManageVehicles`) ou un porteur DT (`hasDTRole`) bascule l'affichage de la flotte entre « Cartes » et « Tableau », en Vue UL comme en Vue DT / Vue globale.
  - **success:** Ces rôles voient la bascule et passent d'un affichage à l'autre sans rechargement ni perte des filtres actifs ; tout autre rôle ne voit ni la bascule ni le tableau.
- **CAP-2**
  - **intent:** Le tableau présente une ligne par véhicule filtré avec les colonnes de `table-columns.md` (colonnes de l'Excel DT75 + statut, kilométrage, carburant, révision et désinfection Martine).
  - **success:** Pour un même filtre, le tableau liste exactement les mêmes véhicules que les cartes ; chaque colonne affiche la valeur Martine du véhicule (ou une cellule vide) ; la colonne UL apparaît en Vue DT / Vue globale ; cliquer une ligne ouvre `/vehicles/[id]`.
- **CAP-3**
  - **intent:** L'utilisateur trie le tableau en cliquant sur un en-tête de colonne, alternant ascendant et descendant.
  - **success:** Chaque colonne trie selon son type (texte insensible à la casse et aux accents, nombre, date, ordre de statut) ; l'en-tête actif indique le sens (`aria-sort`) ; les cellules vides restent en fin de liste dans les deux sens.
- **CAP-4**
  - **intent:** L'utilisateur choisit les colonnes visibles du tableau.
  - **success:** Masquer puis réafficher une colonne la retire et la remet sans recharger ; l'Indicatif reste toujours visible ; « Réinitialiser » restaure le jeu par défaut.
- **CAP-5**
  - **intent:** Le choix d'affichage (cartes ou tableau) et les colonnes visibles sont mémorisés sur le compte utilisateur et appliqués par défaut à chaque ouverture de `/vehicles`, sur tout poste.
  - **success:** Un utilisateur qui choisit « Tableau » et masque « VIN » sur un ordinateur retrouve, après déconnexion ou depuis un autre ordinateur, le tableau sans VIN ; un nouvel utilisateur ou une préférence absente donne les cartes.
- **CAP-6**
  - **intent:** Sur téléphone, la flotte s'affiche toujours en cartes.
  - **success:** Sous 768 px de large, la bascule est masquée et les cartes s'affichent même si la préférence enregistrée est « Tableau », sans que cette préférence soit modifiée.
- **CAP-7**
  - **intent:** L'utilisateur exporte le tableau affiché en fichier CSV ouvrable dans Excel.
  - **success:** Le fichier contient exactement les lignes filtrées, dans l'ordre de tri courant, avec les seules colonnes visibles et leurs en-têtes ; ouvert dans Excel en français, accents, colonnes et dates (`jj/mm/aaaa`) s'affichent correctement.

## Constraints

- Les filtres existants (statut en Vue UL ; disponibilité, type et période en Vue DT) s'appliquent à l'identique aux cartes et au tableau : un seul ensemble filtré alimente les deux affichages.
- Les champs ajoutés à `GET /api/vehicles` pour le tableau (métadonnées et échéances) ne sont renvoyés qu'aux rôles ayant accès au tableau ; la réponse destinée aux chauffeurs reste inchangée.
- Les échéances affichées (CT, pollution, révision, désinfection) proviennent des calculs existants (`maintenanceUtils`, `vehicleMetadata`, surcharges manuelles comprises), jamais d'un recalcul propre au tableau.
- Le N° BAUS n'est affiché que pour un `VPSP` (règle de `spec-vehicle-fleet-metadata`).
- La préférence est stockée en base sur l'utilisateur, via `ALTER TABLE` idempotent (`PRAGMA table_info`) et un script de migration prod dry-run / `--apply` / `--env` à exécuter avant le déploiement ; une valeur absente ou invalide retombe sur « Cartes » et le jeu de colonnes par défaut.
- Seul l'utilisateur lui-même lit et écrit sa préférence d'affichage.
- L'export n'est proposé qu'avec le tableau (mêmes rôles, jamais sur téléphone) et ne contient que des données déjà affichées : aucun champ que le rôle ne reçoit pas.

## Non-goals

- Tableau sur téléphone, ou vue tableau pour les rôles chauffeur (`CHVL`, `CHVPSP`) et autres rôles non gestionnaires.
- Édition en ligne des cellules, actions d'emprunt / réservation / retour depuis le tableau.
- Export au format `.xlsx`, export planifié ou envoyé par e-mail.
- Mémorisation du tri ou des filtres d'une visite à l'autre.
- Reprise des colonnes Excel `Opérationnel Mécanique`, `Raison Indispo`, `Carte Grise`, `Nom Synthétique` et `Instructions pour récupérer le véhicule` (déjà hors périmètre de `spec-vehicle-fleet-metadata`).
- Vue tableau dans `Suivi technique` ou sur toute autre page que `/vehicles`.

## Success signal

- Un responsable véhicule de Paris 15 ouvre `/vehicles` sur son ordinateur et retrouve directement son tableau, trie par « Prochain CT » pour voir les échéances les plus proches en tête, sans colonne VIN qu'il avait masquée la veille sur un autre poste, puis l'exporte en CSV qu'il ouvre dans Excel ; le même compte sur téléphone voit les cartes ; un chauffeur CHVL ne voit aucune bascule.

## Assumptions

- Seuil téléphone : 768 px, breakpoint existant de `globals.css` ; tablette et au-delà ont le tableau.
- Tri par défaut : Indicatif ascendant en Vue UL, UL puis Indicatif en Vue DT ; le tri n'est pas mémorisé.
- Les échéances dépassées ou à moins de 30 jours sont mises en évidence dans leurs colonnes, avec les seuils de `Suivi technique › Contrôles`.
- Cliquer une ligne ouvre la fiche `/vehicles/[id]` ; les actions restent sur les cartes et la fiche.
- Export CSV généré dans le navigateur : UTF-8 avec BOM, séparateur point-virgule, fichier `flotte-<UL ou DT>-<aaaa-mm-jj>.csv`.
