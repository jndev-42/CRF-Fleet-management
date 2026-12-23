<!-- Parent: ../AGENTS.md -->
<!-- Generated: 2026-11-18 | Updated: 2026-11-18 -->

# fleet-tracking

## Purpose
API of the "🔧 Suivi technique" view of `/vehicles` (spec `_bmad-output/specs/spec-vehicle-action-tracking/SPEC.md`). Every route goes through `requireFleetManager()` (`src/lib/fleetTracking/access.ts`): 401 without session, 403 without `canManageVehicles` (INACTIF included), 400 without an active UL. The UL is always the session's; ownership uses `ownsResource()` (strict equality, a SUPER_ADMIN acts as a manager of their active UL).

## Subdirectories
| Path | Methods | Notes |
|------|---------|-------|
| `contacts/` | GET `{own, shared}`, POST | Provider directory; `shared` contacts of other ULs are read-only |
| `contacts/[id]/` | PATCH, DELETE | Owner UL only (403 otherwise) |
| `contacts/vcard/` | GET | `.vcf` export (own + shared) |
| `tasks/` | GET (filters `dossier=<id>\|none`, `vehicle`, `assignee=me\|<id>`, `pinned=1`, `priority`, `status=A,B`, `q`, `due=soon`: not done and due ≤ today + 30 d Europe/Paris), POST | Enriched tasks (assignees, resolved links, attachment count) |
| `tasks/[id]/` | GET (with `attachments`), PATCH (partial; `assigneeIds` / `links` replace the lists), DELETE | Other UL → 403. `completedAt` set on DONE, cleared on reopen |
| `tasks/[id]/attachments/` | POST multipart `file` | At most 20 per task (400), PDF/JPEG/PNG/WebP by magic bytes, ≤ 4 MB (413), R2 `fleet-tracking/<UL>/tasks/<taskId>/` then DB (R2 cleaned if the insert fails) |
| `tasks/[id]/attachments/[attachmentId]/` | GET (`inline`, `?download=1`, sandbox CSP), DELETE | Other UL → 403; row deleted first, then R2 best-effort (failure logged) |
| `dossiers/` | GET (filters `status=OPEN\|CLOSED`, `vehicle=<vehicleId>` = folders carrying it, `pinned=1`), POST `{ vehicleIds, title, … }` (legacy `vehicleId` accepted) | Folders with `vehicles[]` and counters; a vehicle of another UL → 400 |
| `dossiers/[id]/` | GET (items, tasks, attachments), PATCH (partial; `vehicleIds` replaces the list — each vehicle in the UL or already on the folder, else 400; `vehicleId` → 400; `closedAt` set on close / cleared on reopen), DELETE | Other UL → 403. DELETE removes items and attachments (DB then R2), keeps tasks with `dossierId = NULL` |
| `dossiers/[id]/items/` | POST `{ label }` | At most 50 per folder |
| `dossiers/[id]/items/[itemId]/` | PATCH (`received`, `receivedValue`, `attachmentId` of this folder), DELETE | Value/file only on a received item (400); unchecking clears value, file, date and author |
| `dossiers/[id]/attachments/` and `[attachmentId]/` | POST multipart / GET / DELETE | Same rules as task attachments (shared `attachmentRoutes.ts`), R2 `fleet-tracking/<UL>/dossiers/<dossierId>/` |
| `controls/` | GET | `{ today, controls, counts }`: due controls of the UL vehicles (CT, revision, VPSP disinfection) computed from vehicle data, with appointment and state, sorted by due date; `counts` per filter (`all`, `to_schedule`, `soon`, `overdue`, `scheduled`) |
| `controls/appointments/` | PUT `{ vehicleId, controlType, appointmentDate, contactId?, notes?, createTask? }` | Create or replace (one per vehicle and type) → 200. 400: vehicle outside the UL, unknown type or a type with no due date for that vehicle, malformed date or outside [today, today + 5 years] (Europe/Paris), new contact outside the UL (the contact already on the appointment is accepted without re-validation). `createTask`: task « Rendez-vous <contrôle> — <véhicule> » created **once** (`taskId` stored), due = appointment date, linked to the vehicle and the garage, assigned to the author only if assignable in the UL (no notification); while the linked task exists the flag is ignored and its `dueDate` follows the appointment date. Task failure → still 200 with `taskError` |
| `controls/appointments/[id]/` | DELETE | Owned by the vehicle's **current** UL (other UL → 403), unknown → 404; the linked task is kept |
| `attention/` | GET (no parameter) | `{ today, scope: 'ul'\|'dt', uls, vehicles }`: vehicles with at least one « point d'attention », most urgent first. Scope from the session only: active DT (own vehicles + all its ULs, each with `owner`), else the active UL. Feeds both the view and its button count. Cross-UL data limited to incident, folder status and appointment date |
| `overview/` | GET | `{ today, counters, nextActions, nextActionsTotal, priority: { pinned, fallback }, vehicles, tabCounts }` — read-only aggregate of the session UL (`loadUlOverview`); also feeds the sub-tab badges |
| `vehicles/[name]/history/` | GET | Vehicle by **name** looked up in the session UL first (names are not unique across ULs); 403 if only another UL has it, 404 if none; the folders carrying it + tasks linked to it outside those folders, newest first |
| `assignees/` | GET | Active members of the UL whose roles **in that UL** (same cascade as the session, `computeSessionRoles`) satisfy `canManageVehicles` |
| `link-targets/` | GET `?type=VEHICLE\|CONTACT\|INCIDENT\|MAINTENANCE&q=` | Targets visible from the UL (incidents/maintenances via `Vehicle.ulId`; contacts own + shared). Without `type`: all four types |

## For AI Agents

### Working In This Directory
- Writes are wrapped in `withAudit`; any added/renamed route needs `npm run mcp:catalog`.
- Assignment notifications go through `notifyNewAssignees()` (`src/lib/fleetTracking/taskGuards.ts`): only newly added assignees, never the author, deep link `/vehicles?vue=suivi&onglet=taches&tache=<id>`.
- On PATCH, assignees and links **already on the task** are accepted without re-validation (the client resends full lists; a contact may have been unshared since). New ones are validated against the UL scope → 400.
- Attachments write to R2 only through `src/lib/r2.ts` (demo writes land under `demo/`), so these routes do not belong in `DEMO_EXTERNAL_WRITE_ROUTES`.
- Tests: `src/__tests__/integration/fleet-tracking-contacts.test.ts`, `fleet-tracking-tasks.test.ts`, `fleet-tracking-tasks-attachments.test.ts`, `fleet-tracking-dossiers.test.ts`, `fleet-tracking-dossiers-attachments.test.ts`, `fleet-tracking-controls.test.ts`, `fleet-tracking-overview.test.ts`, `fleet-tracking-attention.test.ts` (node environment, in-memory R2).
