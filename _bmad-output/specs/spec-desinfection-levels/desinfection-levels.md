# Niveaux de désinfection

## Niveaux

| Libellé | Valeur | Véhicules | Saisie | Lot |
|---|---|---|---|---|
| Pas de désinf | `aucune` | Tout véhicule suivi | Au retour | Non |
| Simple | `simple` | Tout véhicule suivi | Au retour | Obligatoire |
| Complète (quotidienne) | `complète` | Tout véhicule suivi | Au retour | Obligatoire |
| Trimestrielle | aucune, déduite de la mission | VPSP | Mission « Désinfection » seulement | Obligatoire, avec un responsable |

Véhicule suivi : `desinfTracking` activé hors VPSP, `desinfOnReturn` activé pour un VPSP. La mission « Désinfection » d'un VPSP ne dépend pas de cette option.

## Textes de l'infobulle

Repris du tableau de référence. Un VPSP affiche la colonne VPSP, tout autre véhicule la colonne VL.

| Niveau | VPSP | VL |
|---|---|---|
| Simple | **Après une mission logistique :** volant et surfaces touchées. **Entre chaque victime :** surfaces, instruments, brancard, éléments souillés, etc. | **Après une mission logistique :** volant et surfaces touchées. |
| Complète (quotidienne) | **À la fin d'une garde :** tout le camion. | **À la fin d'une maraude ou d'une mission de secours :** tout le véhicule, au Surfanios (surfaces, sièges, sol, etc.). |
| Trimestrielle | **Chaque trimestre :** on sort tout le matériel et on frotte tout. Elle ne se saisit pas ici : prenez le véhicule avec la mission « Désinfection ». | Non applicable, ligne absente |

## Reprise de l'existant

| Enregistré aujourd'hui | Affiché aujourd'hui | Affiché ensuite |
|---|---|---|
| `simple` | Simple | Simple |
| `complète`, hors mission « Désinfection » (y compris un ancien retour de VPSP) | Complète | Complète (quotidienne) |
| Mission « Désinfection » d'un VPSP, sans type en base | Complète | Trimestrielle |
| `aucune` | Pas de désinf | Pas de désinf |
| Lot sans type, hors mission « Désinfection » | Lot, sans niveau (« Effectuée » ou « — ») | Inchangé |
