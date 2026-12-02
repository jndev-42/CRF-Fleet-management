---
title: 'Calendrier véhicules : vue matrice véhicules × timeline'
type: feature
ticket: ''
created: '2026-12-02'
status: built
baseline_revision: '3f394bce9a8176a249bf78cb80cfdeaa37c1807f'
route: full
route_source: auto
risk: medium
review: quick
review_source: pinned
lenses_ran:
  - quick
review_loop_iteration: 0
context:
  - _bmad-output/specs/spec-vehicle-calendar-matrix/SPEC.md
  - _bmad-output/specs/spec-vehicle-calendar-matrix/timeline-layout.md
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Sur `/vehicles` (vues UL et DT), le calendrier empile tous les véhicules dans des cases par date, masquant les véhicules libres, la continuité multi-jours et les chevauchements.

**Approach:** Remplacer les vues grille Mois/Semaine/Jour de `VehicleCalendar` par une matrice véhicules × timeline (1 ligne par véhicule, colonne véhicule `sticky` à gauche, timeline proportionnelle Jour/Semaine/Mois, Semaine par défaut), avec filtre dynamique par type de véhicule couplé au sélecteur existant et regroupement par UL en vue DT.

**Success signal:** Sur une flotte chargée (`/vehicles`), un utilisateur repère immédiatement les véhicules libres sur les 3 échelles, lit la continuité horaire multi-jours sur une ligne dédiée, filtre par type, ouvre la modale en un clic et navigue en vue DT comme sur mobile.

## Boundaries & Constraints

**Always:**
- 100 % client : zéro changement à `/api/vehicles/calendar` ni au schéma DB (`vehicles` inclut déjà `type` et `ulName`, les maintenances `endDate IS NULL` futures sont déjà renvoyées).
- Zéro nouvelle dépendance : React + CSS Modules sur variables `globals.css` et `:global(.dark)`.
- Calculs en heure locale (`Europe/Paris`) justes aux changements d'heure (23 h / 25 h) et frontière `00:00`.
- Disposition matrice sur tous les écrans (y compris mobile) : colonne véhicule compacte `sticky` à gauche + scroll horizontal.
- Contrat `<VehicleCalendar dtView refreshKey />` préservé (`data-testid="vehicle-calendar"`, modale de détail, droits maintenance hors `dtView`, `refreshKey` silencieux, Masquer/Afficher en `localStorage`).
- Barres `<button>` accessibles au clavier (`aria-label` complet + `title` avec conducteur/motif/horaires) ; tests Vitest + `npm run lint` (0 erreur, 0 warning).

**Never:**
- Pas d'édition directe sur la timeline (drag & drop, redimensionnement, création au clic sur zone vide).
- Pas de maintien de l'ancienne grille par date ni de bascule « Grille ↔ Matrice ».
- Pas d'autres filtres (recherche, UL, type d'événement, libres uniquement), pas d'export, pas de refonte de la modale de détail ni de `ReservationSlotPicker`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Multi-jour exact | Résa 30/10 07:00 → 31/10 07:00 | Une barre continue de 07:00 le 30 à 07:00 le 31 | — |
| Fin pile à 00:00 | Résa 30/10 07:00 → 31/10 00:00 | S'arrête sur la frontière droite du 30, absente du 31 | — |
| Changement d'heure | 25/10/2026 (25 h) ou 29/03/2026 (23 h) | `00:00`/`24:00` alignés sur les bords de colonne ; 12:00 au centre visuel | — |
| Chevauchement | Résa 08:00–12:00 + Emprunt 10:00–14:00 sur `v-1` | Empilés sur 2 sous-pistes distinctes (`lane 0`, `lane 1`) | — |
| Débordement période | Début < `windowStart` et fin > `windowEnd` | Borné `[0 %, 100 %]`, bords plats + indicateurs `←` et `→` | — |
| Emprunt en cours | `isOngoing: true`, `checkInAt: null` | Pointillés verts de `checkOutAt` à `now` ; absent si `now <= windowStart` | Si `checkOutAt >= now`, largeur min cliquable |
| Maintenance fin inconnue | `startDate <= windowEnd`, `endDate: null` | Pointillés rouges de `startDate 00:00` à `windowEnd` + `→` | — |
| Créneau très court | Résa 15 min en vue Mois | Ancré sur l'heure réelle, `min-width: 6px`, horaire complet en `title`/`aria-label` | — |
| Filtres Type + Véhicule | `type="VPSP"` + `v-vpsp-1`, puis `type="VL"` | Lignes et options véhicule filtrées sur `VL`, `selectedVehicleId` → `'ALL'` | 0 match → message vide |
| Vue DT groupée | `dtView=true`, 2 ULs + 1 véhicule sans `ulName` | Sections alphabétiques par `ulName` (« Autre » en fin), groupes vides masqués | — |

</frozen-after-approval>

## Code Map

- `src/lib/calendarEvents.ts` -- Ajouter `ulName?: string | null` sur `CalendarVehicle` ; réutiliser `buildCalendarEvents`, `mergeCalendarData`, `weekDays`, `monthsToFetch`, `shiftCalendarDate`, `calendarRangeLabel` ; garder `eventsForDay` pour ses tests.
- `src/lib/calendarMatrix.ts` *(nouveau)* -- Logique pure : fenêtres/colonnes `day`/`week`/`month`, projection DST-safe `[0, 1]`, résolution 5 états, clamping `←`/`→`, `assignLanes`, filtres type+véhicule, regroupement DT et libellés/`aria-label`.
- `src/components/vehicle/useCalendarView.ts` -- Défaut `'month'` → `'week'` (conserver `vehicle_calendar_view`).
- `src/components/vehicle/CalendarMatrixView.tsx` *(nouveau)* -- Matrice véhicules × timeline (colonne `sticky`, en-têtes cliquables vers Jour, repères aujourd'hui/maintenant, groupes DT, barres `<button>` + infobulles).
- `src/components/vehicle/VehicleCalendar.tsx` -- Retirer `&vehicleId=` du fetch, ajouter `selectedVehicleType` + sélecteur de type, monter `CalendarMatrixView`, conserver `data-testid="vehicle-calendar"`, header, légende, modale détail + maintenance modals, `dtView`, `refreshKey`, Masquer/Afficher.
- `src/components/vehicle/VehicleCalendar.module.css` -- Conserver shell, header, `viewSwitcher`, `legend`, `gridContainer`, 5 couleurs + `:global(.dark)`, `modal*` ; remplacer les anciennes classes grille/week/day/card par les styles matrice.
- `src/components/vehicle/CalendarWeekView.tsx`, `CalendarDayView.tsx`, `CalendarEventCard.tsx` -- Supprimer (seul appelant : `VehicleCalendar.tsx`).
- `src/components/vehicle/CalendarViewSwitcher.tsx` & `src/lib/calendarDaySpan.ts` -- Réutiliser / ne pas modifier.
- `src/__tests__/unit/calendarMatrix.test.ts` *(nouveau)* & `src/__tests__/components/VehicleCalendar.test.tsx` -- Tests unitaires I/O Matrix + tests composant complets.

## Tasks & Acceptance

**Execution:**
- [x] `src/lib/calendarEvents.ts` -- Ajouter `ulName?: string | null` sur `CalendarVehicle` -- Exposer l'UL renvoyée par l'API pour la vue DT.
- [x] `src/lib/calendarMatrix.ts` -- Créer le moteur pur (fenêtres, projection DST-safe, 5 états, bornage, sous-pistes, filtres, regroupement DT, libellés ARIA) -- Isoler géométrie et règles avant l'UI.
- [x] `src/components/vehicle/useCalendarView.ts` -- Passer la vue par défaut à `'week'` -- Honorer CAP-2.
- [x] `src/__tests__/unit/calendarMatrix.test.ts` -- Tester en `TZ='Europe/Paris'` tous les cas de l'I/O Matrix -- Prouver la justesse des calculs.
- [x] `src/components/vehicle/CalendarMatrixView.tsx` & `src/components/vehicle/VehicleCalendar.module.css` -- Créer la matrice responsive (sticky mobile/desktop, 3 échelles, barres `<button>` clair/`:global(.dark)`, flèches `←`/`→`, repères, groupes DT) -- Livrer CAP-1, CAP-2, CAP-3.
- [x] `src/components/vehicle/VehicleCalendar.tsx` -- Intégrer `CalendarMatrixView`, charger toute la flotte côté client, ajouter le filtre type couplé au sélecteur véhicule (reset sur type/UL), préserver modale/droits/`refreshKey`/Masquer, supprimer `CalendarWeekView.tsx`, `CalendarDayView.tsx`, `CalendarEventCard.tsx` -- Livrer CAP-4 et CAP-5.
- [x] `src/__tests__/components/VehicleCalendar.test.tsx` -- Adapter et étendre les tests (défaut `week`, persistance `'month'`, 3 échelles, clic jour → Jour, véhicules libres, lanes, `aria-label`, filtres combinés, DT lecture seule, modale, `refreshKey`) -- Valider tout le contrat UI.

**Acceptance Criteria:**
- Given aucun `vehicle_calendar_view` en `localStorage`, when `VehicleCalendar` monte, then `Semaine` est active (`aria-pressed="true"`), chaque véhicule (y compris libre) a sa ligne avec colonne véhicule `sticky`, et le filtre type ne liste que les types présents.
- Given un événement multi-jours ou chevauchant, when on bascule `Jour`/`Semaine`/`Mois`, then la barre suit les horaires exacts, les chevauchements s'empilent en sous-pistes, et cliquer un en-tête de jour en Semaine/Mois ouvre `Jour` sur cette date.
- Given une barre affichée, when on l'active au clic ou au clavier, then la modale de détail s'ouvre (édition/suppression maintenance uniquement si `canManageVehicles` et hors `dtView` lecture seule) ; cliquer une zone vide ne crée rien.
- Given `refreshKey` incrémenté, when les données rechargent, then la matrice reste visible sans écran de chargement et se met à jour.

## Implementation Notes

- Moteur pur créé dans `src/lib/calendarMatrix.ts` (projection wall-clock DST-safe avec découpage `[h, h+0.5)` / `[h+0.5, h+1)` sur l'heure répétée d'automne, format `24:00` pour les fins pile à minuit du lendemain, 5 états, clamping `←`/`→`, sous-pistes gloutonnes, orphelins, filtres normalisés par `trim()`, regroupement DT).
- UI découpée en `CalendarMatrixView.tsx` (131 lignes), `CalendarMatrixRow.tsx` (124 lignes) et hook `useNowTick` dans `useCalendarView.ts`, avec colonne véhicule `sticky` (`z-index: 3`, `.timelineTrack` isolé avec `overflow: hidden`), ordre CSS week-end avant aujourd'hui, et `.barContent` interne garantissant `min-width: 6px`.
- Anciennes vues grille supprimées (`CalendarWeekView.tsx`, `CalendarDayView.tsx`, `CalendarEventCard.tsx`) ; filtres `VehicleCalendar` réinitialisés sur `[activeUL?.id, dtView]` et bornés aux options courantes.
- Suite complète vérifiée après correctifs de revue : 419 fichiers / 6042 tests Vitest passés, `tsc --noEmit` 0 erreur, `eslint --max-warnings=0 src/` 0 erreur / 0 warning.

## Plan Change Log

## Review Triage Log

### Pass 1 (`quick`) — counts: 1 high, 5 medium, 4 low, 0 false, 0 maybe-false
- `VehicleCalendar.tsx:65-68,141-144` — **high** | **patch** — Verified: `page.tsx:203` keeps `VehicleCalendar` mounted across `dtView` toggles while `activeUL?.id` is unchanged, leaving stale type/vehicle selections that empty the matrix while `<select>` visually falls back to `'ALL'`. Fix: reset filters on `[activeUL?.id, dtView]` and clamp effective type/vehicle to current options.
- `VehicleCalendar.module.css:404-427,484-488,537-575` — **medium** | **patch** — Verified: `.timelineTrack` has no stacking context so `.timelineBar:hover` (`z-index: 2`) and `:focus-visible` (`z-index: 3`) paint over sticky `.vehicleCell` (`z-index: 2`). Fix: isolate `.timelineTrack` (`z-index: 0; isolation: isolate`) and raise sticky `.vehicleCell`/`.cornerCell`/`.ulGroupLabel` above it.
- `VehicleCalendar.module.css:346-360,506-522` — **medium** | **patch** — Verified: `.colWeekendHeader`/`.colWeekend` appear after `.colTodayHeader`/`.colToday` with identical specificity, hiding today's highlight on Sat/Sun. Fix: declare weekend rules before today rules.
- `calendarMatrix.ts:166-178,207-224` — **medium** | **patch** — Verified: `msSinceLocalMidnight / actualDayDurationMs` puts `12:00` at `13/25=0.52` (25/10) and `11/23=0.4783` (29/03), violating frozen I/O Matrix (`12:00` at visual center) and shifting Day-view bars against `00h`–`23h` columns. Fix: wall-clock projection `(h*3600+m*60+s+ms/1000)/86400` per local day, splitting only the repeated 02:00 DST hour into `[2, 2.5)` / `[2.5, 3)` for monotonicity.
- `calendarMatrix.ts:121-139,245-246,274-275` — **low** | **patch** — Verified: `30/10 00:00 → 31/10 00:00` formats as `00:00–00:00` and `07:00 → 31/10 00:00` as `07:00–00:00`. Fix: render exact next-day midnight end as `24:00` when `endsOnSameVisualDay && !isSameLocalDay`.
- `calendarMatrix.ts:508-530` & `VehicleCalendar.tsx:146-154` — **low** | **patch** — Verified: `getAvailableVehicleTypes` trims `v.type` while `filterVehicles` and `handleVehicleTypeChange` compare untrimmed `v.type`. Fix: normalize with `v.type?.trim()` consistently.
- `VehicleCalendar.module.css:484-488,537-545` — **medium** | **patch** — Verified: `padding: 0 0.4rem` + borders under `border-box` force ~17–19px minimum bar width instead of `6px`, and `.timelineTrack` lacks `overflow: hidden` so late-day short bars overflow right. Fix: add `overflow: hidden` on `.timelineTrack` and move bar horizontal padding onto an inner wrapper (hidden when `@container (max-width: 24px)`) so `.timelineBar` honors `min-width: 6px`.
- `calendarMatrix.ts:83,88,92` — **low** | **patch** — Verified: `startOfLocalDay`, `nextLocalDayStart`, `isSameLocalDay` are exported despite being internal-only and have no direct unit tests (`src/lib/AGENTS.md:53`). Fix: un-export internal-only helpers.
- `calendarMatrix.test.ts:21-28` — **medium** | **patch** — Verified: `process.env.TZ = previousTz` coerces `undefined` to `"undefined"`, polluting subsequent tests in the worker. Fix: `delete process.env.TZ` when `previousTz === undefined`.
- `CalendarMatrixView.tsx:1-247` — **medium** | **patch** — Verified: 247 lines with inline `now` timer violates `src/components/CLAUDE.md` (<150 lines target + extract stateful logic to custom hook). Fix: extract `useNowTick` hook and `CalendarMatrixRow.tsx` component so each component stays under 150 lines.

## Design Notes

- **Projection DST-safe** : projeter chaque instant en `(dayIndex + msSinceLocalMidnight / actualDayDurationMs) / totalDays` pour éviter toute dérive sur les jours de 23 h / 25 h et aligner `00:00`/`24:00` pile sur les colonnes.
- **Événements orphelins** : si un événement référence un `vehicleId` absent de `vehicles`, synthétiser une ligne de secours depuis `vehicleName`/`vehiclePlate` pour ne jamais perdre de créneau.
- **Sticky + scroll** : conteneur `.gridContainer` (`overflow-x: auto`), `min-width` par échelle (Jour `24*52px + col`, Semaine `7*130px + col`, Mois `days*46px + col`), colonne véhicule `position: sticky; left: 0; z-index: 2; background: var(--bg-card)` (compacte `< 640px`).
- **Sous-pistes & `data-testid`** : `assignLanes` utilise les bornes effectives clampées (`prev.end <= next.start` partage la même piste) ; conserver `data-testid="vehicle-calendar"`, `calendar-week-view`, `calendar-day-view`, `calendar-month-view` et ajouter `calendar-matrix`.

## Verification

**Commands:**
- `npx vitest run src/__tests__/unit/calendarMatrix.test.ts src/__tests__/unit/calendarEvents.test.ts src/__tests__/unit/calendarDaySpan.test.ts src/__tests__/components/VehicleCalendar.test.tsx` -- expected: tous les tests calendrier verts.
- `npm run test` -- expected: suite Vitest complète verte.
- `npm run lint` -- expected: 0 erreur, 0 warning.
- `npx tsc --noEmit` -- expected: 0 erreur TypeScript.
