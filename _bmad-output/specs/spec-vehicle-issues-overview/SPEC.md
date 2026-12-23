---
id: SPEC-vehicle-issues-overview
companions:
  - issue-rules.md
  - brownfield.md
  - ../../planning-artifacts/ux-designs/ux-Martine-2026-12-23-points-attention/DESIGN.md
  - ../../planning-artifacts/ux-designs/ux-Martine-2026-12-23-points-attention/EXPERIENCE.md
sources: []
---

> **Canonical contract.** This SPEC and the files in `companions:` are the complete, preservation-validated contract for what to build, test, and validate. Source documents listed in frontmatter are for traceability — consult them only if you need narrative rationale or prose color this contract intentionally omits.

# Points d'attention : vue consolidée des véhicules

## Why

**Douleur opérationnelle.** Un responsable véhicule doit croiser les dossiers et les contrôles du suivi technique pour savoir quels véhicules demandent son attention. La DT ne peut pas le faire du tout pour son territoire : le suivi technique est cloisonné par UL et absent de la vue globale. Il faut une vue factuelle, véhicule par véhicule, des incidents déclarés encore ouverts et des contrôles dépassés, proches ou sans date connue, sur l'UL ou sur toute la DT.

## Capabilities

- **CAP-1**
  - **intent:** Un responsable ouvre depuis `/vehicles` une vue « Points d'attention », en plus de la vue UL et de la vue globale, qui liste les véhicules ayant au moins un point d'attention ; le bouton de la vue en porte le nombre.
  - **success:** Dans une UL de trois véhicules, l'un avec un CT dépassé, l'un avec un incident au dossier ouvert, le dernier sans incident et aux contrôles tous datés au-delà de 30 jours, la vue liste les deux premiers, une fois chacun, et annonce « 2 véhicules » ; le bouton affiche 2 depuis la vue UL. Sans aucun point d'attention, elle le dit explicitement.
- **CAP-2**
  - **intent:** Un responsable voit sous chaque véhicule les déclarations d'incident dont le dossier de suivi technique n'est pas clos, et ouvre leur PDF.
  - **success:** Une déclaration envoyée apparaît ; clore son dossier la retire, le rouvrir la ramène ; un brouillon n'apparaît jamais.
- **CAP-3**
  - **intent:** Un responsable voit sous chaque véhicule les contrôles (technique, pollution, révision, désinfection) dépassés ou dus sous 30 jours, avec le rendez-vous s'il est fixé.
  - **success:** Un contrôle dû dans 30 jours apparaît, un contrôle dû dans 31 jours non ; un contrôle dépassé avec rendez-vous reste affiché avec les deux dates ; pour une UL, les contrôles datés sont exactement ceux du filtre « Sous 30 jours » de l'onglet Contrôles.
- **CAP-4**
  - **intent:** Un responsable véhicule ou un admin d'UL voit les points d'attention des seuls véhicules de son UL, y compris ceux que la DT lui a attribués.
  - **success:** Un véhicule de DT attribué à l'UL apparaît ; un véhicule d'une autre UL de la même DT n'apparaît pas, même si la requête est modifiée à la main.
- **CAP-5**
  - **intent:** Un porteur du rôle DT, sa DT active, voit les points d'attention des véhicules propres de la DT et de ceux de toutes ses UL, avec l'UL de chaque véhicule.
  - **success:** Un véhicule propre de la DT, un véhicule de chacune de deux UL et un véhicule attribué apparaissent une seule fois chacun, avec leur UL ; aucun véhicule d'une autre DT n'apparaît.
- **CAP-6**
  - **intent:** Un responsable passe d'un véhicule de la vue à sa fiche.
  - **success:** Depuis la DT active, la ligne d'un véhicule d'une UL ouvre sa fiche avec les actions de gestion, pas la version en lecture seule.
- **CAP-7**
  - **intent:** Un responsable voit qu'un contrôle suivi n'a pas de date connue, au lieu de le croire en règle.
  - **success:** Un véhicule soumis au CT, sans première immatriculation, passage enregistré ni date saisie, apparaît avec « Contrôle technique · date inconnue » ; saisir la première immatriculation retire la mention ; une remorque n'affiche jamais de CT ni de pollution à date inconnue.
- **CAP-8**
  - **intent:** Un porteur du rôle DT, sa DT active, limite la vue à une UL ou aux véhicules propres de la DT.
  - **success:** Filtrer sur l'UL X donne les mêmes véhicules et les mêmes points d'attention que la vue ouverte par un responsable de X ; seules les UL de la DT sont proposées, et rien ne l'est hors DT active.
- **CAP-9**
  - **intent:** Le système refuse que deux véhicules portent le même nom, toutes UL confondues, à la création comme au renommage.
  - **success:** Si « 75-188 » existe dans une UL, créer ou renommer un véhicule en « 75-188 », ou en ce nom entouré d'espaces, est refusé dans toute autre UL avec « Un véhicule avec ce nom existe déjà. » ; « vl 18 » est refusé si « VL 18 » existe ; un nom est enregistré sans espace au début ni à la fin.

## Constraints

- Lecture seule et factuelle : la vue ne stocke rien, n'ajoute aucun état « réglé » et ne demande aucune migration. Un point d'attention disparaît parce que sa source a changé (dossier clos, contrôle fait, date renseignée).
- Accès `canManageVehicles` contrôlé côté API ; INACTIF bloqué ; périmètre tiré de la session, jamais du client.
- La vue est proposée à tout responsable, même sans accès à la vue globale (responsable non chauffeur, UL sans DT).
- Échéances, seuil de 30 jours et jours de Paris viennent du calcul existant de l'onglet Contrôles : aucune seconde règle.
- Vers la DT, seuls l'incident, le statut de son dossier et la date de rendez-vous traversent le cloisonnement du suivi technique : ni contenu du dossier, ni tâches, notes, pièces jointes ou contacts.
- Lecture des incidents et de leur PDF selon les règles d'`incidentAccess`.
- Le nombre de requêtes SQL ne dépend pas du nombre de véhicules ni d'UL.
- Interface en français, claire et sombre, utilisable sur téléphone selon `EXPERIENCE.md` ; l'urgence n'est jamais portée par la couleur seule.

## Non-goals

- Problèmes saisis à la prise ou au rendu (état « Dégradé » ou « Problème signalé », texte d'incident, points non cochés, commentaires, propreté, photos manquantes) : ils restent dans le carnet de bord du véhicule.
- Traiter, clore, commenter ou planifier depuis la vue.
- Déclarations sans dossier (antérieures à la création automatique, ou dossier supprimé).
- Immobilisations, tâches et dossiers ouverts à la main.
- Ouvrir la fiche d'un véhicule par identifiant : l'unicité du nom (CAP-9) suffit.
- Notifications, export, et accès des chauffeurs, cadres ou présidents.

## Success signal

- Un porteur du rôle DT active sa DT, ouvre « Points d'attention » et voit en tête un véhicule d'une UL au CT dépassé, puis un véhicule accidenté d'une autre UL dont il lit le PDF. L'UL clôt le dossier de l'accident : au rechargement, l'incident a disparu chez la DT comme dans l'UL.

## Assumptions

- Les admins y accèdent comme les responsables véhicule, puisqu'ils ont les mêmes droits sur les véhicules.
- Un porteur du rôle DT dont l'UL est active voit le périmètre de cette UL ; il active la DT pour voir le territoire.
- L'ordre d'urgence est celui d'`issue-rules.md` : contrôle dépassé, incident, contrôle à venir, date inconnue.
- Aucun doublon de nom n'existe déjà en production ; à vérifier en lecture seule avant la livraison, CAP-9 n'en corrige aucun.
