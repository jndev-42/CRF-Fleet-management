---
id: SPEC-vehicle-calendar-matrix
companions:
  - timeline-layout.md
sources: []
---

> **Canonical contract.** This SPEC and the files in `companions:` are the complete, preservation-validated contract for what to build, test, and validate. Source documents listed in frontmatter are for traceability — consult them only if you need narrative rationale or prose color this contract intentionally omits.

# Calendrier véhicules : vue matrice véhicules × timeline

## Why

**Douleur utilisateur.** Sur `/vehicles` (en vue UL comme en vue DT), le calendrier actuel regroupe tous les véhicules dans des cases par date. Dès qu'une UL ou une DT compte plusieurs véhicules et plusieurs créneaux sur une même période, les cartes s'empilent verticalement : il devient difficile de repérer d'un coup d'œil quel véhicule est libre sur un créneau donné, de suivre la continuité d'une occupation multi-jours ou d'identifier les chevauchements entre réservations, emprunts et maintenances. Remplacer cette grille par une **matrice véhicules × timeline (Jour, Semaine, Mois)** permet aux chauffeurs, cadres et responsables véhicules de lire instantanément la disponibilité de toute la flotte sur la période choisie.

## Capabilities

- **CAP-1**
  - **intent:** Remplacer la grille calendrier actuelle par une matrice affichant une ligne par véhicule en vertical (colonne véhicule figée à gauche) face à une timeline horizontale défilable, en incluant les véhicules sans événement sur la période afin de rendre les véhicules libres immédiatement visibles.
  - **success:** Sur `/vehicles`, chaque véhicule de la flotte filtrée dispose de sa propre ligne identifiable (nom et immatriculation, triés par nom ; regroupés par UL en vue DT). La colonne véhicule reste fixe (`sticky`) lors du défilement horizontal, y compris sur mobile. Un véhicule sans événement sur la période conserve une ligne vide clairement lisible.
- **CAP-2**
  - **intent:** Afficher la timeline horizontale sur les trois échelles **Jour** (`00 h → 24 h`), **Semaine** (7 jours `Lun → Dim`) et **Mois** (tous les jours du mois) avec positionnement proportionnel à l'heure exacte, vue **Semaine** par défaut et navigation fluide entre périodes et échelles.
  - **success:** Sans préférence mémorisée dans `localStorage`, le calendrier s'ouvre sur la vue **Semaine** ; tout changement d'échelle est mémorisé. Les barres se positionnent proportionnellement aux horodatages réels dans les 3 vues (voir `timeline-layout.md`) : par exemple, une réservation du 30/10 à 07:00 au 31/10 à 07:00 forme une seule barre continue démarrant à 07:00 le 30 et se terminant à 07:00 le 31, sans déborder après 07:00. Cliquer un en-tête de jour en vue Semaine ou Mois ouvre la vue Jour sur cette date ; le jour courant (et le repère « maintenant » quand il tombe dans la période) est mis en évidence.
- **CAP-3**
  - **intent:** Représenter distinctement réservations, emprunts (terminés ou en cours) et maintenances (bornées ou à fin inconnue) par des barres continues sur la ligne du véhicule concerné, sans masquer aucun chevauchement et en signalant les débordements hors période.
  - **success:** Les 5 états conservent leur code couleur et style existants (jaune réservation, vert emprunt terminé, vert pointillés emprunt en cours, rouge maintenance, rouge pointillés maintenance fin inconnue). Deux événements qui se chevauchent sur un même véhicule s'empilent automatiquement sur des sous-pistes (*lanes*) distinctes sans se recouvrir. Tout événement qui commence avant ou se prolonge après la fenêtre affichée est borné au bord correspondant avec un indicateur de continuation (`←` / `→`). Un emprunt en cours s'étend de sa sortie jusqu'à maintenant ; une maintenance à fin inconnue s'étend de son début jusqu'au bord droit de la période affichée (`→`). Chaque barre porte un libellé adapté à sa largeur et une infobulle complète (détails dans `timeline-layout.md`).
- **CAP-4**
  - **intent:** Permettre de filtrer les lignes de la matrice côté client par type de véhicule (construit dynamiquement depuis la flotte affichée) en complément du sélecteur de véhicule existant, sans perdre l'accès aux autres options.
  - **success:** Un sélecteur de type (« Tous les types » + chaque type présent dans la flotte) et le sélecteur véhicule (« Tous les véhicules » + véhicules compatibles) fonctionnent conjointement côté client : choisir un type filtre immédiatement les lignes et restreint la liste du sélecteur véhicule (en le réinitialisant à « Tous les véhicules » si la sélection courante devient incompatible), choisir un véhicule n'efface pas les autres véhicules du sélecteur, et changer d'UL active réinitialise les deux filtres.
- **CAP-5**
  - **intent:** Préserver la lecture du détail au clic sur une barre, les actions maintenance selon les droits, le mode DT lecture seule, le masquage du calendrier et le rafraîchissement silencieux.
  - **success:** Cliquer une barre ouvre la modale de détail existante avec les informations complètes (et les actions modifier/supprimer pour une maintenance éditable hors vue DT lecture seule) ; cliquer une zone vide de la timeline ne déclenche aucune action de création ; incrémenter `refreshKey` recharge les données sans réafficher l'écran de chargement ; le bouton Masquer/Afficher persiste son état dans `localStorage`.

## Constraints

- **100 % côté client** : `/api/vehicles/calendar` renvoie déjà `vehicles` (y compris `type` et `ulName`), `reservations`, `trips` et `maintenances` (y compris `endDate IS NULL` pour les périodes futures) — aucun changement d'API ni de schéma DB.
- **Zéro nouvelle dépendance externe** : implémentation maison en React + CSS Modules, cohérente avec le reste de Martine.
- **Heure locale (`Europe/Paris`) et DST** : tous les calculs de bornes de période et de ratios horizontaux se font en heure locale du navigateur et restent exacts les jours de changement d'heure (23 h / 25 h) ; un événement se terminant pile à `00:00` s'arrête sur la frontière de la veille sans déborder sur le jour suivant.
- **Responsive par scroll horizontal** : sur tous les écrans (y compris mobile), la matrice conserve sa disposition en lignes/colonnes avec une colonne véhicule compacte figée (`sticky`) à gauche et un défilement horizontal fluide sans écraser les créneaux.
- **Contrat du composant préservé** : `<VehicleCalendar dtView={...} refreshKey={...} />` conserve ses props, ses règles de droits (`canManageVehicles`, `dtView` lecture seule) et la modale de détail existante.
- **Thème clair/sombre et accessibilité** : s'appuie sur les variables CSS globales (`globals.css` / `next-themes`) ; chaque barre est activable au clavier (`button` / focus visible) avec un `aria-label` complet (véhicule, type d'événement, conducteur ou motif, plage horaire complète).
- **Exigence qualité du projet** : livré avec tests unitaires (calcul de placement, bornage, sous-pistes et filtres) et tests de composant dans `src/__tests__/`, plus `npm run lint` à 0 erreur et 0 warning.

## Non-goals

- Pas d'édition interactive sur la timeline : pas de glisser-déposer (drag & drop), pas de redimensionnement de barre, pas de création de réservation au clic sur une zone vide (la réservation reste dans « Réservation rapide » / fiche véhicule).
- Pas de maintien de l'ancienne vue grille par date ni de bascule « Grille ↔ Matrice ».
- Pas de filtres supplémentaires au-delà du type de véhicule et du sélecteur véhicule existant (pas de recherche texte, pas de filtre par UL en vue DT, pas de filtre par type d'événement ni de filtre « libres uniquement » dans cette itération).
- Pas de modification du backend (`/api/vehicles/calendar`), du schéma DB ni de la logique de disponibilité/conflit de réservation (`ReservationSlotPicker`, routes de réservation).
- Pas d'export (PDF, image, iCal/ICS) ni d'échelles supplémentaires (année, plage personnalisée).
- Pas de refonte de la modale de détail ni de ses actions maintenance.

## Success signal

- Sur `/vehicles` avec une flotte chargée (plusieurs véhicules, réservations multi-jours, emprunt en cours, chevauchement sur un même véhicule et maintenance à fin inconnue), un utilisateur identifie immédiatement sur une ligne dédiée quel véhicule est libre sur un créneau donné dans chacune des 3 échelles (**Semaine**, **Jour**, **Mois**), suit sans ambiguïté la continuité horaire des événements multi-jours, filtre par type de véhicule et ouvre la modale de détail en un clic — en vue UL comme en vue DT (groupée par UL) et sur mobile (colonne véhicule figée + scroll horizontal).

## Assumptions

- Pour les créneaux très courts en vue Semaine ou Mois (ex. 15–30 min), une largeur minimale cliquable est appliquée en gardant le bord gauche ancré sur l'heure de début réelle ; l'horaire exact reste lisible via infobulle et modale.
- Un emprunt en cours étant borné à l'instant présent (`now`), il n'apparaît pas sur les périodes entièrement futures, contrairement à une maintenance à fin inconnue qui se prolonge sur toute période affichée à partir de sa date de début.
- En vue DT, les groupes d'UL sont triés par ordre alphabétique de `ulName` (véhicules sans `ulName` en fin de liste), et les véhicules par ordre alphabétique de `name` dans chaque groupe.
- La clé `localStorage` existante (`vehicle_calendar_view`) est conservée : les utilisateurs ayant déjà une vue enregistrée la gardent ; l'absence de préférence bascule sur `week`.
