---
id: SPEC-missions-photos-communication
companions:
  - brownfield.md
sources: []
---

> **Contrat canonique.** Ce SPEC et les fichiers de `companions:` forment le contrat complet de ce qu'il faut construire, tester et valider.

# Missions › Photos : photos de communication des postes de secours

## Why

Pain à résoudre. Les photos de communication prises sur les postes de secours sont aujourd'hui enfouies dans chaque compte rendu de mission (`/missions/[id]`), lisible seulement par l'auteur et les gestionnaires. Le responsable communication de l'UL n'a ni rôle ni écran pour les récupérer. Il faut un point d'accès unique, sous le menu Missions, qui ne lui ouvre que les photos, pas le compte rendu.

## Capabilities

- **CAP-1**
  - **intent:** Le menu Missions offre deux entrées : « Rapports » (l'écran actuel de soumission et de consultation) et « Photos ».
  - **success:** Un CI/RPAPS voit seulement « Rapports » ; un RESP_COMMUNICATION voit seulement « Photos » ; un ADMIN, PRESIDENT, CADRE ou RESP_MISSION voit les deux ; un INACTIF ne voit aucune.
- **CAP-2**
  - **intent:** L'écran Photos liste les postes de secours de l'UL active ayant des photos de communication, du plus récent au plus ancien.
  - **success:** Chaque ligne affiche nom du poste, date, heure de début, heure de fin et nombre de photos ; un poste d'une autre UL n'apparaît jamais.
- **CAP-3**
  - **intent:** Depuis un poste, l'utilisateur consulte ses photos de communication en vignettes et en grand.
  - **success:** Toutes les photos du dossier `mission-com-photos` du poste s'affichent ; aucune photo de rapport signé n'apparaît.
- **CAP-4**
  - **intent:** L'utilisateur télécharge une photo à l'unité ou toutes les photos d'un poste en une seule action.
  - **success:** Le téléchargement unitaire rend le fichier d'origine ; le téléchargement groupé rend une archive contenant toutes les photos du poste.
- **CAP-5**
  - **intent:** Un nouveau rôle « Responsable communication » (`RESP_COMMUNICATION`) s'attribue par UL dans Gestion des utilisateurs et ouvre Missions › Photos de son UL, rien d'autre.
  - **success:** Un compte portant seulement ce rôle obtient 200 sur la liste et les fichiers photo de son UL, 403 sur `/api/missions`, `/api/missions/[id]`, le rapport signé et les photos d'une autre UL.
- **CAP-6**
  - **intent:** L'utilisateur filtre la liste Photos par période et la recherche par nom de poste, les deux combinables.
  - **success:** Avec une période (bornes incluses) et « marathon », seuls les postes dont le nom contient « Marathon » (casse et accents ignorés) et dont la date tombe dans la période s'affichent.

## Constraints

- Accès à Photos : SUPER_ADMIN, ADMIN, PRESIDENT, CADRE, RESP_MISSION, RESP_COMMUNICATION ; INACTIF bloque toujours ; périmètre = UL active.
- Le réglage de visibilité du menu `missions` gouverne aussi Photos (même règle `canSeeMissionsMenu` que Rapports) : en « admin uniquement », seuls ADMIN+ et RESP_MISSION voient Photos ; menu désactivé, Photos est masqué.
- RESP_COMMUNICATION ne reçoit jamais le contenu du compte rendu (victimes, interventions, observations, équipage, rapport signé) : l'API de Photos n'expose que id, nom, type, date, horaires, UL et dossier photo.
- Droits vérifiés côté serveur pour la liste comme pour chaque fichier : l'accès média accorde à RESP_COMMUNICATION le seul préfixe `mission-com-photos` de son UL, jamais `mission-report-photo`.
- Rapports inchangé : mêmes rôles, URL `/missions`, liens profonds `/missions/[id]`, `/missions/new` et QR UL intacts.
- Rôle créé par un script de migration idempotent (`role-resp_communication` ; dry-run, `--apply`, `--env`) à exécuter avant déploiement ; ajouté à `ROLES` / `ROLE_LABELS`.
- Lecture seule : aucune écriture en base ni sur R2.
- Conventions du dépôt : nouvelle route API testée (401, 403, 400, 200), catalogue MCP régénéré, version incrémentée, changelog français orienté utilisateur.

## Non-goals

- Envoyer, supprimer, renommer ou retoucher des photos depuis Photos.
- Publier vers les réseaux sociaux ou un Drive.
- Photos d'emprunt, de rendu ou d'incident véhicule.
- Notifier le responsable communication à l'arrivée de nouvelles photos.
- Rappel ou acceptation du droit à l'image au téléchargement.

## Success signal

- Un compte portant uniquement RESP_COMMUNICATION ouvre Missions › Photos, retrouve le DPS du week-end par son nom, sa date et ses horaires, télécharge ses photos en une action, et obtient 403 en tentant d'ouvrir le compte rendu correspondant.

## Assumptions

- Postes de secours = rapports DPS et PAPS ; missions Réseaux exclues.
- Seuls les postes ayant au moins une photo de communication sont listés.
- Le téléchargement groupé produit une archive ZIP nommée d'après le poste et sa date.
- Les rapports rattachés à une DT (`ulId` NULL) n'apparaissent pas, comme dans `scope=all`.
