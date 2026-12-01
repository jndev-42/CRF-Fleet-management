# Colonnes du tableau de la flotte

Ordre d'affichage par défaut. « Excel » = colonne correspondante de l'onglet « Véhicules » de l'inventaire DT75. « Tri » = type de comparaison.

| # | Colonne | Champ Martine | Excel | Tri | Visible par défaut | Masquable |
|---|---|---|---|---|---|---|
| 1 | UL | `ulName` (UL d'appui DT affichée comme la DT ; véhicule attribué : badge « Attribué à … ») | DT 75 / UL | texte | oui (Vue DT / globale uniquement) | oui |
| 2 | Indicatif | `name` | Indicatif | texte | oui | **non** |
| 3 | Immat | `plate` | Immat | texte | oui | oui |
| 4 | Type | `type` | Type | texte | oui | oui |
| 5 | Statut | `status` + maintenance active (même prédicat que le filtre « Maintenance ») | — (remplace Opérationnel Mécanique) | ordre : Disponible, En mission, Maintenance | oui | oui |
| 6 | Prochain CT | échéance CT calculée ou surchargée | Prochain Controle Technique | date | oui | oui |
| 7 | Prochain pollution | échéance pollution (vide si suivi inactif) | Prochain Controle Pollution | date | oui | oui |
| 8 | Prochaine révision | échéance révision (date ; seuil km affiché en complément si connu) | — | date | oui | oui |
| 9 | Prochaine désinf. | `nextDesinfMaxDate` (VPSP suivis seulement) | — | date | oui | oui |
| 10 | Marque | `brand` | Marque | texte | oui | oui |
| 11 | Modèle | `model` | Modèle | texte | oui | oui |
| 12 | Date MEC | `firstRegistrationDate` | Date de MEC | date | oui | oui |
| 13 | Places | `seats` | # de Place | nombre | oui | oui |
| 14 | Kilométrage | `mileage` | — | nombre | oui | oui |
| 15 | Carburant | `fuelLevel` (%) | — | nombre | oui | oui |
| 16 | Stationnement | `parkingSpot` | Lieu de Stationnement | texte | oui | oui |
| 17 | Assurance | `insurance` | Assurance | texte | non | oui |
| 18 | N° BAUS | `bausSerialNumber` (VPSP seulement) | N° Serie BAUS | texte | non | oui |
| 19 | VIN | `vin` | VIN | texte | non | oui |

Règles de cellule :

- Valeur absente : cellule vide, triée en fin de liste dans les deux sens.
- Dates au format `jj/mm/aaaa` ; échéance dépassée et échéance sous 30 jours distinguées visuellement (seuils de `Suivi technique › Contrôles`).
- Export CSV : mêmes colonnes visibles, même ordre, mêmes valeurs ; statut en libellé (« Disponible »…) ; carburant en nombre sans « % » ; badges d'attribution réduits au nom de l'UL.
- Texte : comparaison insensible à la casse et aux accents, numérique-naturelle (`VPSP 9` avant `VPSP 10`).
