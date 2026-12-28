<!-- Parent: ../AGENTS.md -->
<!-- Generated: 2026-08-11 | Updated: 2026-08-11 -->

# cron

## Purpose
Container for cron jobs. Scheduled tasks run via Vercel's cron service (configured in `vercel.json`). Protected by `CRON_SECRET` env var to prevent unauthorized access. Currently includes daily mileage check which alerts admins of suspicious vehicle usage. No NextAuth auth checks; relies on Vercel cron header authorization.

## Subdirectories
- `daily-mileage-check` — GET endpoint (runs daily) to check Renault mileage and alert admins of unauthorized usage
- `daily-alerts` — GET endpoint (06:00 UTC) alerting on desinfection deadlines (one message per UL to ADMIN + RESP_VEHICULE + CHVPSP) and stock (one digest per UL to ADMIN), and running the daily driving-papers check (`src/lib/alerts/papersCheck.ts`: starts the 14 days of an expired validation, then sends the reminders, 300 per run at most), and one digest per UL of the CT / pollution / revision controls due within 30 days or overdue (`src/lib/alerts/controlsCheck.ts`, ADMIN + RESP_VEHICULE; a DT vehicle goes to its assigned UL, else to the DT). Then the reminders N35–N39 (`src/lib/alerts/remindersCheck.ts`: task due tomorrow, appointment tomorrow, vehicle not returned, pending reservation, waiting expense report, or N40 to PRESIDENT + ADMIN when the UL has no treasurer to pay it). Order: papers check, desinfection and stock, controls, reminders N35–N39, papers reminders last (largest volume). The steps are isolated; a failed one makes the response 500 without stopping the others. Old keys are purged only if every step returned its full list of active keys: a new step must add its own. Sent keys remembered in `ScheduledAlert` (`src/lib/alerts/`). Requires `scripts/add-scheduled-alerts.ts` migration

## For AI Agents

### Working In This Directory
Container directory for cron jobs. All cron endpoints require the `Authorization: Bearer ${CRON_SECRET}` header or return 401. Do not add NextAuth auth here; use header-based security only. If adding a new cron job, register it in `vercel.json` and create a GET endpoint in a subdirectory. Remember to set `CRON_SECRET` in Vercel environment.

## Dependencies

### Internal
- `process.env.CRON_SECRET` — Authorization header value
- `@/lib/db` — Database queries
- `@/lib/renault` — Renault telemetry integration

<!-- MANUAL: Any manually added notes below this line are preserved on regeneration -->
