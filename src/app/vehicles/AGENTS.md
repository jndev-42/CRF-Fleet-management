<!-- Parent: ../AGENTS.md -->
<!-- Generated: 2026-08-11 | Updated: 2026-08-11 -->

# vehicles

## Purpose
Fleet overview (`/vehicles`) — the app's main landing surface for drivers. Shows the borrow / reserve / return actions, the reservation calendar, four counters (tous / disponibles / en mission / maintenance) that are also the list's status filters, and a grid of vehicle cards with plate, type, status badge, current driver when in use, DSA and fuel-type flags, mileage, parking spot, and a fuel/battery gauge that prefers **live Renault Connect telemetry** over the stored manual value. Admins can add a vehicle; drivers (CHVL/CHVPSP) and DT-role users can switch to a read-only cross-UL "Vue globale" (`canViewGlobalFleet`).

## Key Files
| File | Description |
|------|-------------|
| `page.tsx` | `VehiclesPage` — vehicle fetch + per-vehicle Renault fetch, UL/DT view toggle, stats, filters, card grid, add-vehicle modal. |
| `FleetStatsRow.tsx` | The four counters. With `onFilter` (Vue UL) they are buttons that filter the list below; in Vue DT they are plain figures above the calendar. |
| `FleetScopeToggle.tsx` | View group « Vue UL / Vue globale / Points d'attention » (count on the last button), hidden in Suivi technique. |
| `AttentionView.tsx`, `AttentionVehicleBlock.tsx`, `attention.module.css` | « Points d'attention » view (v5.78.0): loading, error, empty states, UL filter (active DT only), one block per vehicle. The block header opens the vehicle page **without** `?dtView=true`. |
| `useAttentionView.ts` | URL state: `?vue=attention&ul=<UL id>` (`ul=dt` = the DT's own vehicles). `useDtFilters` and `useFleetTrackingView` drop `ul` when leaving the view. |
| `useAttention.ts` | Loads `GET /api/fleet-tracking/attention` apart from the fleet: one response for the count and the view. A failed load leaves the button without a count. |

## Subdirectories
| Directory | Purpose |
|-----------|---------|
| `[id]/` | Vehicle detail page, plus the shared `types.ts` / `utils.ts` imported across `components/vehicle/` (see `[id]/AGENTS.md`) |

## For AI Agents

### Working In This Directory
**Minimum role: any authenticated user** — unauthenticated users are pushed to `/login` and the page returns `null`. Capability gates:
- `isAdmin` (`canManageVehicles`: ADMIN+, RESP_VEHICULE, DT) → "Ajouter un véhicule" button, hidden while in DT view.
- `isAdmin` also opens « Points d'attention », even without global view (`?vue=attention` is ignored otherwise).
- `canAccessDtView` = `canViewGlobalFleet(userRoles) && Boolean(activeUL?.dtId ?? activeUL?.dtCode)` → the UL/DT toggle. **Both conditions matter:** a DT-role user whose active UL has no DT gets no toggle.

**DT active (sélecteur d'UL).** Quand `session.user.dtId` est posé, `session.user.ulId` est l'UL d'appui de la DT (jamais un id de DT) et `activeUL` (ULContext) la représente. La page propose « Véhicules de la DT » (vue normale : ajout, suivi technique) et « Vue globale » (`isDtView`, toutes les UL + la DT) ; en DT active les fiches s'ouvrent en gestion (`manageable` → pas de `?dtView=true`, `isDtManager` sur la fiche). Le menu se limite à Véhicules (`Navbar`) et `src/proxy.ts` refuse les autres routes (403 / redirection).

**DT view is read-only by contract.** `isDtView` changes the fetch to `/api/vehicles?view=dt`, shows an info banner, adds a `UL {ulName}` badge to each card, appends `?dtView=true` to the detail links, and suppresses the add button. If you add a mutating control here, gate it on `!isDtView`.

Data flow: `fetchVehicles(dtMode)` fetches with `cache: 'no-store'` **and** a `t=${Date.now()}` cache-buster — vehicle status must never be stale. It then fires a parallel `GET /api/renault/{vin}` per vehicle that has a VIN, merging each result into `renaultData` keyed by **`vehicle.name`, not id**. Individual Renault failures are logged and skipped; the page still renders with stored values.

The refetch effect depends on `[status, session, isDtView, activeUL?.id]`, so switching the active UL via `ULContext` reloads the fleet.

The fuel gauge has two branches: with live Renault data it shows battery `%` for electric or litres for combustion (fill percentage assumes a **50 L tank**, `Math.min(val/50*100, 100)`) plus an autonomy line; without it, it falls back to the stored `fuelLevel` percentage. It lives in `VehicleFuelGauge.tsx`; below 25 % the gauge turns red.

**Detail links use `vehicle.name`, not `vehicle.id`** (`/vehicles/{name}`) — the detail route resolves either, but keep the name form consistent with the rest of the app.

Note the duplication: `statusLabels`, `statusClass`, and `getFuelClass` are re-declared locally here even though identical exports exist in `./[id]/utils.ts`. If you touch either copy, consider consolidating on the `[id]/utils` export that `components/vehicle/` already imports.

**Vignette photo (`VehicleCard.tsx`).** Si `photoUpdatedAt` est renseigné, la carte affiche `VehiclePhoto`, en vue UL comme en Vue DT : un clic l'agrandit, le reste de la carte ouvre la page du véhicule. La vignette est la **sœur** de `a.vehicle-card` (pas de `<button>` dans un `<a>`), posée dessus en absolu dans `.vehicle-card-slot` ; le décalage du contenu dépend de `:has(.vehicle-card-photo button)`, donc disparaît si l'image échoue. L'enfant direct de `.vehicle-grid` est désormais `.vehicle-card-slot` : c'est lui qui porte le survol et les `:nth-child` des thèmes saisonniers (`src/styles/seasons/`).

**Accès DT à la photo.** `GET /api/vehicles/[id]/photo` sert aussi le rôle DT pour une UL de sa DT (même `dtId` non nul), en lecture seule. Cet élargissement ne vaut ni pour `POST`/`DELETE` de la photo, ni pour `GET /api/vehicles/[id]`.

`data-tour` attributes (`stats`, `filters`, `vehicle-card`, `fuel-bar`) drive the onboarding tour — the `fuel-bar` marker is attached only to the first filtered card. Don't drop them when refactoring the markup.

## Dependencies

### Internal
- `@/components/vehicle/modals/AddVehicleModal`, `@/components/vehicle/VehicleCalendar`
- `@/components/ui/Skeleton` — `DashboardSkeletons`
- `@/lib/contexts/ULContext` — `useUL` (`activeUL.name`, `activeUL.dtCode` = nom de la DT, `activeDT`)
- `@/lib/roles` — `isAdminOrAbove`, `canViewGlobalFleet`
- `@/lib/renault` — `RenaultVehicleData` type
- `GET /api/vehicles` (+ `?view=dt`), `GET /api/renault/{vin}`

<!-- MANUAL: Any manually added notes below this line are preserved on regeneration -->
