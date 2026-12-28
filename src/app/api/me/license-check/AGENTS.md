<!-- Parent: ../AGENTS.md -->
<!-- Generated: 2026-08-11 | Updated: 2026-08-11 -->

# license-check

## Purpose
Read-only GET: papers state of the logged-in account. Only CHVL / CHVPSP drivers (read from the DB by `holdsDriverRole`) are subject to it; any other account gets `required: false`. It never writes: the 14-day delay is started by the daily check (`/api/cron/daily-alerts`) or by a role transition.

## Key Files
| File | Description |
|------|-------------|
| `route.ts` | GET (papers state, no write) — requires auth |

## For AI Agents

### Working In This Directory
**GET** returns `{ required: boolean, validated: boolean, daysLeft: number | null, blocked: boolean }`, decided by `getLicenseStatus` (`@/lib/licenseStatus`) on the Paris day.

- Valid papers: `validated: true`, `daysLeft: null`.
- Expired, delay not started yet (between the expiry and the next daily check): `validated: false`, `daysLeft: null`, `blocked: false`. The banner asks for the validation without a date.
- Delay running: `daysLeft` from 14 to 1; `blocked: true` from the 14th day after the start.

Never add a write here.

Constants: `VALIDATION_VALIDITY_DAYS = 182` (6 months), `INVALIDATION_GRACE_DAYS = 14`.

## Dependencies

### Internal
- `User` table (select)
- `@/auth` — session

<!-- MANUAL: Any manually added notes below this line are preserved on regeneration -->
