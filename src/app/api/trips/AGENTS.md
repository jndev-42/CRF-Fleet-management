<!-- Parent: ../AGENTS.md -->
<!-- Generated: 2026-08-11 | Updated: 2026-08-11 -->

# trips

## Purpose
Container directory for trip (vehicle checkout/checkin) lifecycle management. Provides endpoints to create trips (checkout), manage active trips, check-in vehicles, and handle special operations (desinfection, Renault data refresh, second driver assignment).

## Subdirectories
- `[id]/` — Individual trip operations by trip ID

## Key Files
| File | Description |
|------|-------------|
| `route.ts` | POST: create trip (vehicle checkout); roles: based on vehicle type (CHVPSP for a VPSP, CHVL otherwise — no manager exemption) |

## For AI Agents

### Working In This Directory
- **POST /api/trips:** Create a new trip (checkout)
  - `missionType` : `missionTypeSchema` (`schema.ts`) — uniquement une valeur de `MISSION_TYPES` (`@/lib/mission-types`, source unique des types de mission ; ne jamais repasser en texte libre ni dupliquer la liste) ; sinon 400 « Type de mission inconnu ».
  - Accepts checkOutSchema with: vehicleId, missionType, missionName, conditionOut, cleanlinessOut, parkingOut, dsaChecked, commentsOut, secondDriverId, driveFolderId, checklistOut, dataIncorrect, correctedMileage, correctedFuel, confirmMileageDecrease
  - Verifies vehicle exists and is AVAILABLE
  - Guard order: vehicle exists/AVAILABLE, maintenance (400), Désinfection-on-VPSP (400), then **role** (CHVPSP for a VPSP, CHVL otherwise, **no manager exemption**: ADMIN, RESP_VEHICULE, SUPER_ADMIN without a driver role → 403), then third-party reservation (403; managers keep this bypass), then **papers** (`isLicenseBlocked` from `@/lib/licenseGuard`, only meaningful for drivers, fail-closed: missing `User` row → 403) on the driver and on the `secondDriverId`. Only CHVL/CHVPSP are subject to the papers and borrow here; the QR route stays open to every active account (no role check, papers only checked for a driver).
  - Validates role+vehicle type permissions: CHVPSP only VPSP vehicles, CHVL only non-VPSP (CHVL + CHVPSP: both); managers (`canManageVehicles`) get no role exemption, only the third-party reservation bypass
  - Désinfection mission only allowed on VPSP vehicles
  - Fetches live Renault data if the vehicle is connected (`isConnectedInDb(vehicle.id)`); auto-detects mileage and fuel level
  - Allows driver to override with `correctedMileage`/`correctedFuel` for non-connected vehicles (sends push notification to PRESIDENT, RESP_VEHICULE and ADMIN)
  - A `correctedMileage` below the known mileage (stored or telemetry) requires `confirmMileageDecrease: true`, else 400 with `code: 'MILEAGE_DECREASE_CONFIRM_REQUIRED'` (`applyCheckoutCorrection` in `@/lib/checkout`, shared with `POST /api/qr/[token]/checkout`; baseline from `readCheckoutBaseline`, alerts from `sendCheckoutAlerts` — the « Données incorrectes » push is sent only when a value actually changes). The forms ask for confirmation and resend.
  - `secondDriverId` is checked by `secondDriverError()` (`@/lib/eligibleDrivers`): distinct from the borrower, active (no INACTIF/GUEST), holding CHVL/CHVPSP for the vehicle type — else 400. Candidates come from `GET /api/vehicles/[id]/drivers`.
  - Creates Trip record, updates Vehicle status to IN_USE, auto-deletes active reservation if user is taking reserved vehicle; the end of a VALIDATED one is kept after the commit (`rememberTripReturn`, `@/lib/alerts/markers`) for the « Véhicule non rendu » reminder
  - Sends push notifications for incident conditions or data discrepancies
  - Returns 201 with Trip object including updated Vehicle details
- No authentication required path (but auth checked inside handler)
- Transaction: creates Trip, updates Vehicle status, optionally deletes Reservation

### Non-obvious Details
- Renault data fetch is wrapped in try-catch (non-blocking if API fails)
- Vehicle status validation happens before role check
- Uses `crypto.randomUUID()` for tripId

## Dependencies

### Internal
- `@/lib/db` — Vehicle, Trip, Reservation tables
- `@/lib/vehicle-connection` — `getRenaultVehicleData(vehicleId)` for connected vehicles
- `@/lib/push` — push notifications (lazy imported)
- `@/lib/roles` — `canManageVehicles()` check

<!-- MANUAL: Any manually added notes below this line are preserved on regeneration -->
