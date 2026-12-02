# Référence de disposition et règles de la timeline matrice

Complément contractuel de `SPEC.md` pour `SPEC-vehicle-calendar-matrix`. Regroupe la table des échelles, les règles de placement/bornage/chevauchement des 5 états d'événements et la surface brownfield existante.

## 1. Échelles horizontales (Jour / Semaine / Mois)

| Échelle (`view`) | Fenêtre affichée (heure locale) | Colonnes d'en-tête | Navigation (`◀` / `▶`) | Interaction d'en-tête | Repères visuels |
| --- | --- | --- | --- | --- | --- |
| **Jour** (`day`) | `00:00` → `24:00` du jour courant | 24 tranches horaires (`00h` → `23h`) | ± 1 jour | — | Ligne verticale « maintenant » si aujourd'hui |
| **Semaine** (`week`, **défaut**) | Lundi `00:00` → Dimanche `24:00` (ISO) | 7 colonnes (`Lun 2` → `Dim 8`) | ± 7 jours | Clic sur un jour → ouvre **Jour** sur cette date | Colonne aujourd'hui surlignée + ligne « maintenant » si dans la semaine ; week-end subtilement différencié |
| **Mois** (`month`) | 1er `00:00` → dernier jour `24:00` | 28 à 31 colonnes (`Lun 1` … `31`, format court jour + numéro) | ± 1 mois | Clic sur un jour → ouvre **Jour** sur cette date | Colonne aujourd'hui surlignée + ligne « maintenant » si dans le mois ; week-ends différenciés |

### Calcul proportionnel et changement d'heure (DST)

- Sur chaque vue, la position horizontale d'un horodatage `t` est calculée par **jour local + fraction de la durée réelle de ce jour** (ou interpolation sur les bornes locales de chaque jour) afin qu'un jour de 23 h ou 25 h aligne exactement `00:00` et `24:00` sur les bordures de sa colonne sans décalage des colonnes suivantes.
- Largeur minimale de piste en scroll horizontal : dimensionnée pour que chaque colonne reste lisible (en particulier les 24 h en Jour et les 28–31 jours en Mois) tandis que la colonne véhicule reste `position: sticky; left: 0`.

## 2. Placement, bornage et styles des 5 états d'événements

| Type / État | Début effectif | Fin effective | Style visuel | Libellé principal / secondaire (selon largeur) |
| --- | --- | --- | --- | --- |
| **Réservation** (`RESERVATION`) | `startTime` | `endTime` | Jaune (`eventReservation`), bordure pleine | Chauffeur (`userName` ou préfixe email) · plage horaire (`HH:MM–HH:MM`) |
| **Emprunt terminé** (`TRIP`, `isOngoing: false`) | `checkOutAt` | `checkInAt` | Vert (`eventTripCompleted`), bordure pleine | Conducteur (`driverName` + `& secondDriverName`) · plage horaire |
| **Emprunt en cours** (`TRIP`, `isOngoing: true`) | `checkOutAt` | `now` (instant courant ; ignoré si `now < windowStart`) | Vert (`eventTripOngoing`), bordure pointillée | `⏳ En cours` · conducteur |
| **Maintenance bornée** (`MAINTENANCE`, `isEndDateUnknown: false`) | `startDate` à `00:00` local | `endDate` à `24:00` local (fin de journée inclusive) | Rouge (`eventMaintenanceCompleted`), bordure pleine | `🔧` + motif (`reason`) |
| **Maintenance fin inconnue** (`MAINTENANCE`, `isEndDateUnknown: true`) | `startDate` à `00:00` local | Fin de la fenêtre affichée (`windowEnd`) si `start <= windowEnd` | Rouge (`eventMaintenanceOngoing`), bordure pointillée | `🔧` + motif (`reason`) + indicateur `→` |

### Règles de bornage, continuation et chevauchement

- **Inclusion dans la fenêtre** : un événement est affiché sur la période `[windowStart, windowEnd]` si `effectiveStart < windowEnd` et `effectiveEnd > windowStart` (un événement se terminant pile à `windowStart`, ex. `00:00`, n'apparaît pas).
- **Clamping & indicateurs de bord** :
  - Si `effectiveStart < windowStart` : la barre démarre au bord gauche (bord plat) avec indicateur visuel `←`.
  - Si `effectiveEnd > windowEnd` (ou maintenance à fin inconnue) : la barre atteint le bord droit (bord plat) avec indicateur visuel `→`.
- **Sous-pistes (*lanes*) par véhicule** : au sein d'une même ligne véhicule, les événements filtrés sur la période sont triés par `effectiveStart` croissant (puis durée décroissante) et affectés de façon gloutonne à la première sous-piste libre (`prev.effectiveEnd <= next.effectiveStart`). La hauteur de la ligne du véhicule s'adapte au nombre de sous-pistes actives (minimum 1 piste pour les véhicules libres).
- **Largeur minimale** : une barre visible dont la durée produit une largeur inférieure au seuil cliquable conserve son ancrage gauche sur `effectiveStart` et reçoit une largeur minimale visuelle (ex. `6px`), sans masquer la plage réelle qui reste exposée dans `title` et `aria-label`.

## 3. Axe vertical (véhicules, regroupement DT et filtres)

- **Vue UL (`dtView = false`)** : toutes les lignes de véhicules correspondant aux filtres actifs, triées par `name` croissant.
- **Vue DT (`dtView = true`)** : véhicules regroupés sous des en-têtes de section par `ulName` (tri alphabétique, véhicules sans `ulName` regroupés en fin sous « Autre »), triés par `name` croissant dans chaque groupe. Les groupes devenus vides après filtrage sont masqués.
- **Cellule d'en-tête véhicule (colonne sticky)** : affiche le nom (`name`), l'immatriculation (`plate`) et le type (`type`, discret).
- **Filtres combinés (côté client)** :
  - Récupération des données de la période sur toute la flotte de l'UL/DT (sans restreindre l'appel API par `vehicleId`), afin de ne jamais vider les listes d'options des sélecteurs.
  - Sélecteur **Type** : « Tous les types » + types distincts triés présents dans `vehicles`.
  - Sélecteur **Véhicule** : « Tous les véhicules » + véhicules compatibles avec le type sélectionné. Si le changement de type exclut le `selectedVehicleId` courant, celui-ci repasse à `'ALL'`.
  - Changement d'`activeUL?.id` : réinitialise le filtre type et le filtre véhicule à `'ALL'`.

## 4. Surface brownfield existante

- **Point d'entrée** : `src/app/vehicles/page.tsx` monte `<VehicleCalendar dtView={isDtView} refreshKey={calendarRefreshKey} />`.
- **Composant principal** : `src/components/vehicle/VehicleCalendar.tsx` + `VehicleCalendar.module.css` (header, contrôles, légende, modale de détail, `EditMaintenanceEventModal`, `DeleteMaintenanceEventModal`).
- **Composants de vue actuels à remplacer/retirer** : grille mois inline dans `VehicleCalendar.tsx`, `CalendarWeekView.tsx`, `CalendarDayView.tsx`, `CalendarEventCard.tsx` (remplacés par le rendu matrice ; `CalendarViewSwitcher.tsx` et `useCalendarView.ts` restent réutilisables avec défaut `'week'`).
- **Logique partagée** : `src/lib/calendarEvents.ts` (ajouter `ulName?: string | null` à `CalendarVehicle`, déjà renvoyé par `/api/vehicles/calendar/route.ts` l.92) et `src/lib/calendarDaySpan.ts`.
- **API existante (inchangée)** : `GET /api/vehicles/calendar?month=YYYY-MM[&view=dt]` — renvoie `{ vehicles, reservations, trips, maintenances }` avec marge ±7 jours autour du mois, ce qui couvre déjà les semaines à cheval via `monthsToFetch` + `mergeCalendarData`.
- **Tests existants à adapter/étendre** : `src/__tests__/components/VehicleCalendar.test.tsx`, `src/__tests__/unit/calendarEvents.test.ts`, `src/__tests__/unit/calendarDaySpan.test.ts`.
