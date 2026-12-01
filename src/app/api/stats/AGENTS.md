<!-- Parent: ../AGENTS.md -->
<!-- Generated: 2026-08-11 | Updated: 2026-08-11 -->

# stats

## Purpose
Container directory for statistics and export endpoints. Provides aggregated data on trips, expenses, and related metrics for reporting and analysis. Supports filtered queries by date range, vehicle, driver, and mission type. Handles CSV and PDF export jobs.

## Subdirectories
- `csv/` — CSV export endpoint for trip data
- `expenses/` — Expense report statistics and exports
- `pdf/` — PDF export endpoint for trip stats
- `trips/` — Dedicated trip statistics query

## Key Files
| File | Description |
|------|-------------|
| `route.ts` | GET: fetch aggregated trip stats; denied to any account carrying INACTIF, even combined with active roles |

## For AI Agents

### Working In This Directory
- Parent GET route fetches stats data via `fetchStatsData()` lib function, with optional filters: vehicleId, driverId, missionType
- Date range validation: max 62 days, dateFrom must be before dateTo
- **DT active** (`session.user.dtId`): `resolveStatsScope()` (`src/lib/dt/statsScope.ts`) bounds the scope — `GET /api/stats`, `/trips`, `POST /csv`, `/pdf` aggregate `session.user.dtUlIds` (never client-provided); optional `ulId` restricts to one of them (outside the list → 400); `byUl[]` is returned (backing UL labelled « Véhicules de la DT »); DT role required (403 otherwise). Outside DT: `ulId` ignored, no `byUl`. `/api/stats/expenses/**` stays blocked by the DT proxy guard.
- Access denied by `isInactive()`, which is **dominant**: carrying INACTIF (or the legacy GUEST) is enough, and an empty role list is denied too
- Returns `{ success: true, data: ... }` or `{ success: false, error: '...' }`
- Subdirectories export stats as CSV/PDF via two-step job pattern: POST → jobId → GET with jobId to download

## Dependencies

### Internal
- `@/lib/stats` — `fetchStatsData()` function
- `@/lib/roles` — `isInactive()` check

<!-- MANUAL: Any manually added notes below this line are preserved on regeneration -->
