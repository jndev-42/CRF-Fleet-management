<!-- Parent: ../../AGENTS.md -->
<!-- Generated: 2026-08-11 | Updated: 2026-08-11 -->

# vehicles/[id]/reservations

## Purpose
Manages vehicle reservations: single-slot and recurring. Supports conflict detection (no overlapping VALIDATED or PENDING), automatic status based on role (`canManageReservations` users auto-validate), and on-behalf-of/unassigned-driver options. Sends push notifications to ADMIN, PRESIDENT, CADRE and RESP_VEHICULE on pending reservations. Touches `Reservation` table.

## Key Files
| File | Description |
|------|-------------|
| `route.ts` | GET (any auth) list reservations; POST (any auth) create single or recurring |

## For AI Agents

### Working In This Directory
**UL scope (GET and POST):** Cross-UL (`isOutsideUl` from `@/lib/apiAuth`, resolved via the vehicle's `ulId`) → **404**, indistinguishable from an unknown id; a session without UL (`'default'`) is refused too. SUPER_ADMIN only escapes it.

**GET /api/vehicles/[id]/reservations** — Any authenticated user of the vehicle's UL. Lists all reservations for this vehicle ordered by `startTime ASC`. Fields: `id`, `vehicleId`, `userEmail`, `userName`, `startTime`, `endTime`, `reason`, `status`, `createdAt`, `recurrenceGroupId`.

**POST /api/vehicles/[id]/reservations** — Any authenticated user of the vehicle's UL. Creates reservation(s) with two flows:

1. **Simple single reservation**: `{ startTime, endTime, reason?, onBehalfOfUserId?, isUnassignedDriver? }`
   - Validates: startTime < endTime, startTime in future
   - Status: VALIDATED if `canManageReservations` (SUPER_ADMIN/ADMIN/RESP_VEHICULE/PRESIDENT/CADRE), else PENDING
   - Conflict check: blocks on any VALIDATED or PENDING overlap
   - Users failing `canManageReservations` cannot use `onBehalfOfUserId` or `isUnassignedDriver`
   - Returns `{ success: true, id, status }` 201

2. **Recurring reservation**: `{ recurrence: { daysOfWeek: [0-6], startHour: "HH:mm", endHour: "HH:mm", firstOccurrenceDate: "YYYY-MM-DD", recurrenceEndDate: "YYYY-MM-DD", reason?, onBehalfOfUserId?, isUnassignedDriver? } }`
   - Generates occurrences for each day-of-week in range (max 6 months from today)
   - Skips dates with conflicts
   - Creates all in single `groupId`
   - Sends grouped notification if any created
   - Returns `{ success: true, groupId, status, created: N, skipped: [...dates] }` 201 or 409 if none created

**Key business rules:**
- Status auto-set: VALIDATED if `canManageReservations` (SUPER_ADMIN, ADMIN, RESP_VEHICULE, PRESIDENT, CADRE), else PENDING
- Conflict detection includes both VALIDATED and PENDING (blocks both)
- `isUnassignedDriver` or `onBehalfOfUserId === 'UNASSIGNED'` → userName = "Chauffeur non décidé"
- Only `canManageReservations` users can reserve on behalf or mark unassigned
- Push notifications sent to the ADMIN, PRESIDENT, CADRE and RESP_VEHICULE roles of the vehicle's UL in a single `sendPushNotification` call (Web Push) — no duplicate for users holding several of them
- Reservation or series made for another driver → that driver gets one « Réservation faite à votre nom » (N25, `notifyReservationCreated`), with its real status; one per series; never for oneself or « Chauffeur non décidé »
- Recurring: limit 6 months from today; first date must be future; at least one DOW required
- Occurrence dates auto-skipped if already conflicted

## Dependencies

### Internal
- `@/lib/db` — `Reservation`, `Vehicle`, `User` tables
- `@/lib/push` — `sendPushNotification()` (lazy import)
- `@/lib/reservationNotifications` — `notifyReservationCreated()`, `RESERVATION_VALIDATOR_ROLES`
- `@/lib/roles` — `canManageReservations`
- `@/auth` — NextAuth v5 session

<!-- MANUAL: Any manually added notes below this line are preserved on regeneration -->
