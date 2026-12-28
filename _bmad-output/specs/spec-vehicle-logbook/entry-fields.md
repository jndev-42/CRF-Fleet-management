# Contenu des entrées

## Sortie

| Groupe | Données | Champs `Trip` | Liste |
|---|---|---|---|
| Résumé | conducteur, second conducteur | `driverId`, `secondDriverId` ; « Conducteur inconnu » si le compte n'existe plus | oui |
| | type, nom et responsable de la mission | `missionType`, `missionName`, `missionLeadName` | type et nom |
| | état : En cours ou Terminé, durée | `checkOutAt`, `checkInAt` | oui, sans durée |
| Départ et retour | date et heure | `checkOutAt`, `checkInAt` | oui |
| | kilométrage, km parcourus | `mileageOut`, `mileageIn` | km parcourus |
| | carburant ou batterie, en % | `fuelOut`, `fuelIn` | non |
| | état, propreté, place | `conditionOut/In`, `cleanlinessOut/In`, `parkingOut/In` | non |
| | DSA vérifié au départ, si le véhicule a un DSA | `dsaChecked` | non |
| Checklists | points du départ et du retour, cochés ou non | `checklistOut`, `checklistIn` | cochés / total |
| Désinfection | type, lot, responsable | `desinfType`, `desinfLotNumber`, `desinfResponsable` | type |
| Textes | incident saisi au retour, commentaires | `incident`, `commentsOut`, `commentsIn` | non |
| Photos | départ et retour, stationnement, mentions « Départ sans photo » et « Retour sans photo » | `driveFolderId`, `parkingPhoto`, `photosSkipped`, `photosSkippedIn` | non |

Une donnée absente s'affiche « — ». Kilométrage et carburant de retour non encore confirmés par Renault (`renaultDataValidated = 0`) gardent la mention « Vérification… » de la fiche.

## Checklist

Seuls les points présents dans la réponse enregistrée sont montrés : un point ajouté depuis n'est pas compté comme non coché. Le total additionne départ et retour.

| Réponse enregistrée | Libellé affiché |
|---|---|
| Sortie créée après cette livraison | libellé figé |
| Ancienne sortie, point toujours présent | libellé actuel |
| Ancienne sortie, point supprimé | « Point supprimé » |
| Aucune réponse | « Pas de checklist enregistrée » |

Une sortie en cours au moment du déploiement peut avoir un départ sans libellés figés et un retour avec.

## Incident

Type (Accident, Flash radar, Non défini), date et heure, lieu, statut (Validé, Brouillon), déclarant, accès au PDF si le rapport est soumis.

## Entretien et immobilisation

| Entrée | Données |
|---|---|
| Contrôle technique, révision, les deux, pollution | type (`CT`, `REVISION`, `CT_REVISION`, `POLLUTION`), date, km |
| Immobilisation | motif, début, fin ou « en cours » |
