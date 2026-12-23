# Règles de la chronologie

## Date de référence d'une entrée

| Entrée | Début | Fin |
|---|---|---|
| Sortie | `checkOutAt` | `checkInAt`, ou maintenant si en cours |
| Incident | `occurredAt` (heure de Paris), à défaut `createdAt` (UTC) avec la mention « date de déclaration » | identique |
| Entretien (`VehicleMaintenanceRecord`) | jour `date`, sans heure | même jour |
| Immobilisation (`VehicleMaintenance`) | jour de `startDate` | jour de `endDate`, ou en cours si vide |

Les dates d'entretien et d'immobilisation sont des jours calendaires, même quand la base leur ajoute une heure en `Z` : elles ne sont jamais décalées par une conversion de fuseau.

Ordre : début décroissant. À jour égal, un entretien sans heure passe au-dessus des sorties de ce jour.

## Placement des incidents

1. **Lié** : `tripId` désigne une sortie existante du même véhicule. L'incident va sous cette sortie, même si son heure tombe hors de la sortie.
2. **Non lié** : tout autre cas. La sortie la plus proche est cherchée dans tout l'historique du véhicule, avant tout filtre.
   - Écart nul si l'incident tombe entre le début et la fin de la sortie.
   - Sinon, écart jusqu'à la borne la plus proche (retour de la sortie précédente ou départ de la suivante).
   - À égalité, la sortie qui a commencé en premier l'emporte.
3. L'incident non lié est collé à cette sortie : au-dessus s'il a eu lieu après, au-dessous s'il a eu lieu avant ou pendant. Aucun entretien ne s'intercale.
4. Véhicule sans sortie : l'incident est placé seul, à sa date.

| Sorties | Incident sans lien | Placement | Mention |
|---|---|---|---|
| 6 déc. 13:00 → 22:15 ; 12 déc. 07:45 → 19:20 | 8 déc. 11:05 | au-dessus du 6 déc. | Non lié · 37 h après le retour du 6 déc. |
| mêmes | 11 déc. 20:00 | au-dessous du 12 déc. | Non lié · 12 h avant le départ du 12 déc. |
| mêmes | 12 déc. 10:00 | au-dessous du 12 déc. | Non lié · pendant la sortie du 12 déc. |
| aucune | 8 déc. 11:05 | seul, au 8 déc. | Non lié · aucune sortie enregistrée |

Écart affiché : en minutes sous 1 h, en heures arrondies sous 48 h, en jours arrondis au-delà.

## Plage de dates

- Bornes incluses, de 00:00 le premier jour à la fin du dernier, heure de Paris. Une borne vide n'est pas limitée.
- Une sortie ou une immobilisation est retenue si elle chevauche la plage, un entretien si son jour y est.
- Un incident lié suit sa sortie. S'il est daté dans la plage alors que sa sortie n'y est pas, la sortie est retenue avec lui.
- Un incident non lié est retenu selon sa propre date. Si sa sortie la plus proche est hors plage, il est placé seul à sa date et garde sa mention.

## Filtres

| Filtre | Entrées retenues |
|---|---|
| Tout | toutes |
| Avec incident | sorties avec au moins un incident lié ou un texte d'incident saisi au retour (`Trip.incident`), et incidents non liés |
| À vérifier | sorties rendues avec au moins un point de checklist non coché, un état au retour « Problème signalé », un texte d'incident, ou un départ ou retour validé sans photo (`photosSkipped`, `photosSkippedIn`) |
| Désinfections | sorties rendues d'une mission « Désinfection » ou avec un type ou un lot de désinfection, sauf « aucune » |
| Entretien | entretiens et immobilisations |

Quand un filtre retient une sortie, ses incidents liés l'accompagnent.

## Pagination

Une page compte un nombre fixe de sorties. Les incidents suivent leur sortie, les autres entrées se rangent à leur date. Une entrée apparaît sur une seule page. Un filtre sans sortie (Entretien) pagine ses propres entrées.
