---
id: SPEC-vehicle-fleet-metadata
companions:
  - domain-model.md
  - dt75-inventory-migration.md
sources: []
---

> **Canonical contract.** This SPEC and the files in `companions:` are the complete, preservation-validated contract for what to build, test, and validate. Source documents listed in frontmatter are for traceability — consult them only if you need narrative rationale or prose color this contract intentionally omits.

# Enrichissement des fiches véhicules, suivi pollution et synchronisation du parc DT75

## Why

**Douleur opérationnelle.** Le gestionnaire de flotte de la DT75 maintient aujourd'hui hors de Martine un classeur Excel contenant l'inventaire actualisé des véhicules (indicatifs officiels, marque, modèle, date de mise en circulation, nombre de places, assurance, N° de série BAUS, échéances de contrôle technique et de contrôle pollution, affectations DT vers UL). Ces métadonnées manquent dans Martine, les véhicules existants n'utilisent pas uniformément leur indicatif, le contrôle pollution n'est ni calculé ni suivi, et un véhicule DT confié à une UL ne peut pas être géré par cette UL depuis son tableau de bord. Centraliser ces données, automatiser les contrôles au retour d'emprunt et synchroniser le parc DT75 font de Martine la source de vérité unique de la flotte.

## Capabilities

- **CAP-1**
  - **intent:** Un responsable consulte et renseigne les métadonnées enrichies de chaque véhicule sur la fiche détail et les modales Ajouter/Éditer : Indicatif (remplaçant le libellé « Nom du véhicule »), Marque, Modèle, Date de MEC (1ère immatriculation), Nombre de places, Assurance (`Tous risques` ou `Tiers`) et N° Série BAUS (VPSP uniquement).
  - **success:** Créer ou modifier un VPSP avec l'ensemble de ces champs les persiste et les affiche sur `/vehicles/[id]` ; sur un VL, le champ N° Série BAUS n'apparaît ni en lecture ni en édition ; aucun de ces champs n'est ajouté aux cartes de `/vehicles` ni à `/qr/[token]`.
- **CAP-2**
  - **intent:** Les gestionnaires et utilisateurs classent et filtrent les véhicules selon 8 types (`VL`, `VPSP`, `Utilitaire`, `Moto`, `Minibus`, `Remorque`, `PCM`, `Quad`) partout dans l'application (création, édition, filtres de flotte, Vue DT) tout en conservant la règle d'habilitation de conduite actuelle.
  - **success:** Un véhicule de chacun des 4 nouveaux types (`Minibus`, `Remorque`, `PCM`, `Quad`) peut être créé, édité, filtré sur `/vehicles` et affiché dans la Vue DT ; seul un `VPSP` exige le rôle `CHVPSP`, tandis qu'un conducteur `CHVL` est autorisé sur les 7 autres types.
- **CAP-3**
  - **intent:** Le système calcule automatiquement le prochain Contrôle Technique selon le type du véhicule (`Remorque` sans CT, `Quad`/`Moto` 5 ans puis 3 ans, `VPSP` 1 an, autres 4 ans puis 2 ans) et le prochain Contrôle Pollution (activé par défaut sur `Utilitaire`, `PCM` et `VPSP` thermiques, activable manuellement par véhicule), tout en permettant à un gestionnaire d'ajuster manuellement chacune de ces deux dates.
  - **success:** Les échéances calculées respectent les périodicités définies dans `domain-model.md` pour chaque catégorie (dont `null` pour `Remorque` et véhicules électriques sans suivi pollution) ; une date saisie manuellement par `canManageVehicles` prévaut sur le calcul automatique jusqu'à l'enregistrement d'un nouveau passage correspondant ou sa réinitialisation manuelle.
- **CAP-4**
  - **intent:** Un conducteur emprunte un véhicule pour le motif « Révision / Contrôle technique » (depuis la fiche véhicule ou le QR code) et coche au rendu les opérations réalisées (Contrôle technique, Révision, Contrôle pollution) afin de mettre à jour automatiquement l'historique et les prochaines échéances.
  - **success:** Clore un trajet « Révision / Contrôle technique » avec une ou plusieurs cases cochées crée les `VehicleMaintenanceRecord` correspondants à la date du jour et au kilométrage retour, efface les éventuelles surcharges manuelles associées et recalcule les échéances ; clore le trajet sans rien cocher réussit sans altérer l'historique d'entretien.
- **CAP-5**
  - **intent:** Un gestionnaire suit l'échéance de Contrôle Pollution à la fois sur la carte Entretien de la fiche véhicule et dans **Suivi technique › Contrôles**, avec prise de rendez-vous et tâche liée.
  - **success:** Tout véhicule dont le suivi pollution est actif apparaît avec sa ligne « Contrôle pollution » dans **Suivi technique › Contrôles**, alimente les compteurs (« À dater », « Sous 30 jours », « Dépassées ») et accepte un rendez-vous garage avec tâche liée, identiquement au CT et à la révision.
- **CAP-6**
  - **intent:** Un utilisateur portant le rôle `DT` attribue, réattribue ou retire l'attribution d'un véhicule DT vers une UL de la même DT ; le véhicule reste visible sur le dashboard DT avec le badge « Attribué à l'UL \<UL\> » tout en apparaissant dans le tableau de bord de l'UL attributaire avec le badge « Attribué par la DT » pour y être géré au quotidien.
  - **success:** Un véhicule DT attribué à l'UL Paris 15 apparaît dans `/vehicles`, le calendrier et le suivi technique de Paris 15 avec le badge « Attribué par la DT » (emprunt, réservation, édition, entretien, documents/photos et incidents autorisés ; suppression et réattribution refusées en `403`), reste visible sur le dashboard DT avec le badge « Attribué à l'UL Paris 15 » et n'apparaît qu'une seule fois en Vue DT ; seul un utilisateur `hasDTRole` peut modifier l'attribution (`403` sinon).
- **CAP-7**
  - **intent:** Un administrateur exécute une migration production idempotente (avec mode aperçu sans écriture par défaut et ciblage d'environnement) qui fait évoluer le schéma, synchronise les véhicules déjà présents en base depuis l'onglet `Véhicules` du classeur DT75, importe les 24 véhicules actifs de la DT75 (avec leurs pré-attributions) et permet d'importer à la demande les véhicules manquants d'autres UL.
  - **success:** Sur une base contenant des véhicules existants, l'exécution en `--apply` met à jour les véhicules appariés par immatriculation normalisée (renommage en indicatif + sync `InvLocation`, ajout des commentaires à la suite des notes, `parkingSpot` complété seulement si vide, métadonnées et amorçage CT/pollution sans jamais écraser une échéance Martine plus récente qui est explicitement signalée dans le rapport), crée les 24 véhicules actifs DT75 avec `VPSP 753` attribué à Paris 15 et `VPSP 754` à Paris 7, ignore `NAT` et `Sorti du parc auto`, et une seconde exécution `--apply` n'effectue aucune écriture supplémentaire ; le flag `--import-ul` importe sur demande les véhicules actifs manquants des UL ciblées.

## Constraints

- Conserver la colonne SQL `Vehicle.name` et le routage `/vehicles/[id]` par `name` ; la bascule vers « Indicatif » est un changement de libellé UI combiné au renommage des valeurs existantes lors de la migration (avec mise à jour de `InvLocation` si lié).
- Réserver l'attribution, la réattribution et le retrait d'attribution d'un véhicule propre de la DT (`UniteLocale.isDtStructure = 1`) au rôle `DT` (`hasDTRole`, soit `DT` ou `SUPER_ADMIN`), uniquement vers une UL réelle (`isDtStructure = 0`) partageant le même `dtId` ; refuser à l'UL attributaire la suppression du véhicule et toute modification d'attribution (`403`).
- Limiter l'affichage des nouveaux champs à `/vehicles/[id]` et aux modales Ajouter/Éditer ; ne modifier ni `/qr/[token]` (hors motif d'emprunt et cases entretien au retour) ni les cartes de `/vehicles` (seul le badge d'attribution DT/UL y est ajouté).
- N'afficher et ne persister `N° Série BAUS` que pour les véhicules de type `VPSP`.
- N'exploiter que l'onglet `Véhicules` du classeur Excel DT75 ; ne lire ni copier aucune donnée personnelle des 29 autres onglets (annuaire DT/UL et bénévoles).
- Garder la règle de conduite inchangée : parmi les 8 types, seul `VPSP` exige `CHVPSP`, les 7 autres types restent sous `CHVL`.
- Garantir la non-destruction et l'idempotence de la migration prod : dry-run par défaut, `parkingSpot` complété uniquement s'il est vide, `Commentaires` concaténés aux `notes` sans écrasement ni doublon, et aucun passage ou surcharge CT/pollution appliqué si Martine dispose déjà d'une donnée plus récente (cas explicitement signalé dans le rapport) ou si le rétrocalcul tombe dans le futur.
- Faire évoluer la base Turso/libSQL par `ALTER TABLE ... ADD COLUMN` idempotent (`PRAGMA table_info`) sans recréation de table ni contrainte SQL `CHECK` bloquante, uniquement en SQL paramétré `@libsql/client`.

## Non-goals

- Import des colonnes Excel `Opérationnel Mécanique`, `Raison Indispo`, `Carte Grise`, `Nom Synthétique` et `Instructions pour récupérer le véhicule (lien vers Google Docs)`.
- Import par défaut des véhicules manquants des autres UL hors DT75 (seule la capacité opt-in par flag CLI est livrée).
- Import des lignes `NAT` et `Sorti du parc auto`, ou de tout contenu des 29 onglets annuaire/bénévoles du classeur Excel.
- Refonte visuelle des cartes de `/vehicles` ou affichage des nouvelles métadonnées sur la page QR `/qr/[token]`.
- Déplacement physique immédiat des objets R2 après renommage d'un véhicule en indicatif (couvert séparément par `scripts/move-r2-objects-to-ul-folders.ts`).
- Refonte de la matrice des habilitations de conduite (ex. permis remorque dédié).

## Success signal

- Après exécution du script en dry-run puis `--apply`, chaque véhicule déjà en base porte son indicatif normalisé et ses métadonnées actualisées sans perte de notes ni de stationnement, les 24 véhicules actifs de la DT75 sont disponibles (avec `VPSP 753` gérable depuis le dashboard Paris 15 et `VPSP 754` depuis Paris 7 sous le badge « Attribué par la DT », sans doublon en Vue DT), un emprunt « Révision / Contrôle technique » coché au rendu met à jour immédiatement les échéances CT/révision/pollution sur la fiche véhicule et dans **Suivi technique › Contrôles**, et une date CT ou pollution ajustée manuellement par un gestionnaire prévaut jusqu'au prochain passage enregistré.

## Assumptions

- Les nouveaux véhicules importés depuis l'Excel reçoivent `mileage = 0`, `fuelLevel = 100`, `hasDSA = false`, `fuelType = 'Électrique'` pour les modèles électriques identifiés (`E 2008`, `4 E-TECH`, `Goupil G4`), `fuelType = 'Non applicable'` et `transmission = null` pour les `Remorque`, et `fuelType = null` / `transmission = null` sinon ; un `Utilitaire`, `PCM` ou `VPSP` sans `fuelType` renseigné est considéré thermique par défaut pour activer `pollutionTracking`.
- Lorsqu'une attribution DT→UL est retirée, les dossiers, tâches et rendez-vous de suivi technique créés par l'UL attributaire sont conservés dans son historique sans suppression en cascade ; le véhicule sort simplement de son dashboard et des contrôles à planifier.
- Les règles d'emprunt propres à l'UL (`minFuelReturnPercent`, `checkoutPhotosRequired`) appliquées sur un véhicule attribué sont celles de l'UL attributaire (`assignedUlId`) si présente, sinon celles de l'UL propriétaire (`ulId`).
- Aucune contrainte d'unicité n'est posée sur `bausSerialNumber` et aucun checksum strict n'est appliqué au `vin`, car l'Excel source comporte un doublon BAUS (`P04371-06` sur `75 102` et `75 044`) et un VIN atypique (`VR3UKZKXZPJ6S9944` sur `VL 753`).
- Lors de l'amorçage CT depuis l'Excel, aucun `VehicleMaintenanceRecord` fictif n'est créé pour un véhicule neuf avant son premier CT ; pour une date CT aberrante qui rétrocalculerait un passage dans le futur (ex. `UL 08 / 75 088`, CT `2030-01-16` sur VL de 2016), le script journalise un avertissement et renseigne `nextCtDateOverride` au lieu d'insérer un passage futur.
