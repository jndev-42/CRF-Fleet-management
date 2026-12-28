<!-- Parent: ../AGENTS.md -->
<!-- Generated: 2026-08-11 | Updated: 2026-08-11 -->

# vehicles

## Purpose
Manages the fleet: list all vehicles for a user's UL (or DT if DT-role user), and create new vehicles. Returns vehicles with active trip and maintenance status. Enforces UL scope: users see only their UL's vehicles (or DT's assigned ULs). Touches `Vehicle`, `Trip`, `User`, `VehicleMaintenance`, and `UniteLocale` tables.

## Key Files
| File | Description |
|------|-------------|
| `route.ts` | GET (any auth) list vehicles for UL or DT; POST (ADMIN) create vehicle |

## Subdirectories
- `[id]` — Individual vehicle details, status, trips
- `[id]/checklist` — Vehicle checkout/checkin checklists
- `[id]/desinfections` — Disinfection records (VPSP + tracking-enabled vehicles)
- `[id]/incidents` — Incident reports
- `[id]/maintenance` — Maintenance records (historical log)
- `[id]/maintenance-events` — Active maintenance windows
- `[id]/metrics` — Update mileage/fuel for manual (non-connected) vehicles
- `[id]/qr-token` — QR code bypass token (lazy-create or regenerate)
- `[id]/reservations` — Reservation calendar (single + recurrence)
- `[id]/trips` — Clear trip history
- `calendar` — Month/DT-scoped calendar view (reservations, trips, maintenance)

## For AI Agents

### Working In This Directory
**GET /api/vehicles** — Any authenticated user. Returns vehicles for their UL (or DT's ULs if `?view=dt`). DT role requires the active UL to be attached to a DT (`UniteLocale.dtId`; 400 otherwise). Optional `?vehicleType=VPSP|VL` filters by type. Response includes active trip data and active maintenance status. Users without UL get empty list.

**POST /api/vehicles** — ADMIN only. Creates vehicle with name, type, plate, and optional fields (fuel type, capacity, DSA flag, VIN, registration date, revision intervals). Validates unique name/plate across all ULs (case-insensitive; the name is trimmed before being stored and compared with `UPPER(TRIM(name))`). Automatically assigns to user's UL if present. If `hasDSA=true`, creates DSA checkout checklist item. Returns `{ success: true, id, ... }` 201.

**Key business rules:**
- Vehicle status synced with active maintenance: if maintenance active and status ≠ IN_USE, sets to MAINTENANCE
- Trips grouped by vehicle; returns current (unchecked-in) trip if exists
- Non-SUPER_ADMIN admins (ADMIN) can only act on vehicles of their own UL
- UL scope: users see only their UL's vehicles; DT users see all ULs sharing their UL's `dtId`. DT active: `ulId` is the DT's backing UL (`isDtStructure`), so the default list = the DT's own vehicles, `?view=dt` = every UL of the DT + the DT; POST creates on the backing UL. Per-vehicle routes scope with `isOutsideUl(..., session.user.dtUlIds)`.
- **DT → UL assignment (v5.68.0, CAP-6).** `Vehicle.assignedUlId` = real UL (`isDtStructure = 0`, same `dtId`) that runs a DT-owned vehicle day to day; `ulId` never changes. `PATCH /api/vehicles/[id]/assignment` (`{ assignedUlId: string | null }`, `hasDTRole` else 403, other DT 403 except SUPER_ADMIN, vehicle not on a backing UL 400, bad target 400; `GET` lists the eligible ULs). Per-vehicle routes scope with `isOutsideVehicleAccess(roles, ulId, vehicle.ulId, vehicle.assignedUlId, dtUlIds)` (`@/lib/apiAuth`), reads with `isOutsideUlForRead(..., dtUlIds, assignedUlId)`, driver actions with `resolveDriverScope(..., dtUlIds, assignedUlId)` — always select `assignedUlId` with `ulId`. Exceptions: `DELETE /api/vehicles/[id]` (assignee → 403) and the brand connection (DT only). « Vehicles of my UL » queries use `vehicleUlScope(alias, ulId)` (`ulId OR assignedUlId`); DT / global views keep `v.ulId IN (ULs of the DT)` (never a duplicate). GET list adds `assignedUlId`, `assignedUlName`, `assignedByDt` (session = assignee). Borrow rules (`minFuelReturnPercent`, `checkoutPhotosRequired`) come from `assignedUlId ?? ulId`. Notifications unchanged (DT holders).
- DSA tracking initializes checklist for checkout flow
- Desinfection tracking activates lot-number recording in trips

## Dependencies

### Internal
- `@/lib/db` — parameterized SQL via `@libsql/client`
- `@/lib/roles` — `canManageVehicles`, `canViewGlobalFleet` (lecture `view=dt`), `@/lib/dt/readScope` (`isOutsideUlForRead` : lecture de la fiche d'un véhicule d'une autre UL de la même DT)
- `@/auth` — NextAuth v5 session

<!-- MANUAL: Any manually added notes below this line are preserved on regeneration -->
