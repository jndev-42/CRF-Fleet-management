# Règles des points d'attention

## Ce qui compte

| Point | Présent si | Absent si |
|---|---|---|
| Incident | déclaration envoyée (`SUBMITTED`) dont le dossier créé automatiquement est Nouveau, En cours ou En attente | dossier clos ou supprimé, déclaration sans dossier, brouillon |
| Contrôle | échéance dépassée ou au plus à aujourd'hui + 30 jours, ou révision au kilométrage atteint | échéance plus lointaine, ou contrôle non suivi |
| Date inconnue | contrôle suivi dont l'échéance n'est pas calculable (tableau suivant) | échéance calculable, ou contrôle non suivi |

| Contrôle | Suivi si | Date inconnue si, sans date saisie à la main |
|---|---|---|
| Contrôle technique | tout type sauf remorque | ni passage, ni première immatriculation |
| Pollution | suivi activé, sauf remorque | aucun passage utile au calcul, ni première immatriculation |
| Révision | intervalle en années renseigné | ni révision, ni première immatriculation |
| Désinfection VPSP | suivi activé | aucune prochaine date |

Une révision suivie au seul kilométrage n'est pas traitée, comme dans l'onglet Contrôles.

- Contrôles : contrôle technique, pollution, révision, désinfection VPSP.
- Un incident appartient au véhicule de sa déclaration, même si son dossier porte sur plusieurs véhicules.
- Un rendez-vous fixé ne retire pas le contrôle ; un rendez-vous passé n'est plus affiché comme fixé.

## Contenu d'une ligne

| Ligne | Données |
|---|---|
| Véhicule | nom, plaque, type ; en périmètre DT : UL propriétaire (ou « Véhicules de la DT ») et UL attributaire s'il y en a une |
| Incident | type (Accident, Flash radar, Non défini), date de l'incident, à défaut date de déclaration signalée comme telle, lieu, statut du dossier, accès au PDF |
| Contrôle | type, échéance, « dépassée de N j », « aujourd'hui » ou « dans N j », kilomètres restants d'une révision s'ils sont connus, date du rendez-vous à venir |
| Date inconnue | type de contrôle, « date inconnue », date du rendez-vous à venir |

## Ordre

Niveaux, du plus au moins urgent :

1. contrôle dépassé, ou révision au kilométrage atteint ;
2. incident ;
3. contrôle à venir sous 30 jours ;
4. date inconnue.

- Dans un véhicule : par niveau, puis échéance la plus ancienne d'abord pour les contrôles, incident le plus récent d'abord.
- Entre véhicules : par niveau le plus urgent ; à égalité, au niveau 1 ou 3 l'échéance la plus ancienne d'abord, au niveau 2 l'incident le plus récent d'abord ; puis par nom. Le niveau 4 se range par nom.
- Un rendez-vous ne change pas le niveau.

| Véhicule | Points | Rang |
|---|---|---|
| 75-188 | CT dépassé de 4 j, accident du 12/12 | 1 |
| 75-190 | révision dépassée de 1 j, rendez-vous fixé | 2 |
| 75-186 | flash du 20/12 | 3 |
| 75-184 | pollution dans 21 j | 4 |
| 75-182 | CT à date inconnue | 5 |

## Filtre par UL (DT active)

Choix : toutes, « Véhicules de la DT », puis chaque UL de la DT. Une UL retient ses véhicules et ceux que la DT lui a attribués ; « Véhicules de la DT » retient tous les véhicules propres, attribués ou non. Un véhicule attribué répond donc aux deux filtres, mais n'apparaît qu'une fois sans filtre. Le nombre en tête de la vue suit le filtre ; celui du bouton compte tout le périmètre.
