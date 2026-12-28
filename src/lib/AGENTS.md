<!-- Parent: ../AGENTS.md -->
<!-- Generated: 2026-08-11 | Updated: 2026-08-11 -->

# lib

## Purpose
Singleton service clients and integration wrappers — DB, auth-adjacent role helpers, and third-party integrations (Renault Connect, Web Push, R2).

## Key Files
| File | Description |
|------|-------------|
| `db.ts` | Single exported `db` client (`@libsql/client`). Import everywhere via `import { db } from '@/lib/db'` — never instantiate another client |
| `renault.ts` | Pure fetch client for Renault Connect (Gigya → Kamereon). Takes a `ConnectionContext` (declared here), reads no account credentials from the environment, writes **no** status. Sessions cached per `credentialId` (module `Map` + `RenaultSession` upsert). Typed errors: `BrandAuthError`, `BrandTransientError`, `VinNotOnAccountError` |
| `vehicle-connection.ts` | Resolves a vehicle's connection and owns every `VehicleConnection.status` write. `getRenaultVehicleData(vehicleId)` (**UUID**, never a VIN), `resolveVehicleConnection`, `isConnectedInDb`, `VehicleNotConnectedError`. Server-only — imports `@/lib/db` |
| `brands.ts` | Supported-brand registry (`BRANDS`, `Brand`, `BRAND_LABELS`, `isBrand`). Import-free so both server routes and Client Components can use it |
| `crypto.ts` | AES-256-GCM for `BrandCredential.passwordEncrypted` (`iv:authTag:ciphertext`). `encryptSecret`, `decryptSecret`, `needsRewrap`, `keyFingerprint`. Key read inside the functions, never at module load |
| `push.ts` | Web Push (VAPID) notifications, targets users by role (and UL). Lazy-import in API routes to avoid cold-start cost. Also create a `Notification` DB row alongside every push. `sendPushNotification({roles, userIds?, excludeUserId?})` dédoublonne les destinataires (un utilisateur cumulant ADMIN+PRESIDENT reçoit une seule notification ; `RESPO` ne cible que les responsables d'activité (notes de frais) — pour joindre présidents et cadres, les nommer explicitement ; `RESP_VEHICULE` reçoit les notifications véhicule — incidents, problèmes au départ/retour, alertes flotte —, CADRE n'est plus visé que par les nouvelles demandes de réservation) ; `notifyUsers({userIds,…})` cible des utilisateurs nommés. Liens toujours relatifs (`/vehicles/<nom encodé>`) |
| `mail/` | Canal mail des notifications, appelé par `push.ts` seulement (paramètre `mail` obligatoire). `notices.ts` (pur : catégorie, origine et texte neutre de chaque notification, données autorisées fixées par les types), `mode.ts` (`real` / `test` / `off`, origine des liens, et `staysInApp` : une tâche planifiée n'envoie ni mail ni push hors production), `render.ts` (pur : gabarit texte + HTML échappé), `categories.ts` (pur : libellé et rôles de chaque catégorie), `preference.ts` (pur : lecture de `User.mailPreference`), `preferenceStore.ts` (serveur : lecture et écriture atomique du réglage), `unsubscribe.ts` (serveur : jeton et lien de désinscription), `send.ts` (serveur : adresses, comptes bloqués et catégories coupées exclus, envoi par `after()`, logs sans adresse), `dailyCount.ts` (serveur : compteur des mails envoyés et refusés par jour de Paris ; DDL dans `dailyCountSchema.ts`). Règles et variables : section « Notifications par mail » de `CLAUDE.md` |
| `reservationNotifications.ts` | Réservation créée ou modifiée par un tiers (N25 à N28) : `planReservationUpdate` (pur : qui prévenir, d'après la ligne avant et après écriture), `notifyReservationCreated`, `notifyReservationUpdated` (ne lèvent jamais, à appeler après l'écriture), `RESERVATION_VALIDATOR_ROLES` (valideurs, partagés avec les demandes N1 et N2) |
| `blockedAccounts.ts` | `NOT_GLOBALLY_INACTIVE_SQL` : exclut un compte INACTIF ou GUEST par ses rôles globaux (alias `u` sur "User"), partagé par `push.ts`, `mail/send.ts` et `alerts/papersCheck.ts` ; `HOME_INACTIVE_SQL` : compte bloqué par son UL de rattachement |
| `stats.ts` | Pure computation functions — no DB, no side effects. Unit-tested |
| `roles.ts` | Role hierarchy/permission helpers. **Every authorization predicate is wrapped in `denyWhenInactive`**: an account carrying INACTIF (or the legacy GUEST) gets `false` everywhere, so the block reaches the ~47 API routes whose guards call `isAdminOrAbove`/`canAccessAdminPanel`/`canManageVehicles`/`isSuperAdmin` and never `isInactive` — `/api` is outside the middleware matcher (`src/proxy.ts:8`). A new predicate added without the wrapper fails the enumeration test in `__tests__/unit/roles.test.ts`. `isInactive` / `isQrBlocked` are **dominant**: carrying INACTIF (or the legacy GUEST) is enough, even alongside active roles. They diverge on one point only, deliberately — the empty role list is denied by `isInactive`, allowed by `isQrBlocked` |
| `session-roles.ts` | `resolveSessionRoles(exec, userId, activeUlId)` — the single role resolution shared by both `auth.ts` callbacks. INACTIF is a property of the ACCOUNT (home UL row ∪ global roles), not of the active UL. The cascade is `active UserUL row → global roles` and **nothing else**: it never reads `token.roles`, which would make roles sticky and prevent revocation |
| `alerts/` | Daily deadline alerts: `detect.ts` (pure detection + keys + messages), `store.ts` (`ScheduledAlert` keys), `schema.ts` (DDL), `papers.ts` (pure: driving-papers reminder stages, keys and cycles), `papersCheck.ts` (the only place that starts the 14 days of an expired validation; reminders N29–N31, validation notice N32), `controls.ts` (pure: N33–N34 stages, keys and digest text; due dates and 30-day threshold come from `fleetTracking/controls.ts`), `controlsCheck.ts` (one digest per UL, read with `loadUlControls`), `reminders.ts` (pure: N35–N39 thresholds, keys and selection), `remindersCheck.ts` (sends N35–N39; every claim re-checks its condition in SQL through `claimKeysIf` / `sendOnce`; `DEFERRABLE_RECIPIENTS_PER_RUN` caps N38 and N39), `markers.ts` (markers kept in `ScheduledAlert` because the source row disappears or has no date: `trip-return:` end of a validated reservation deleted while the vehicle is out, `reservation-since:` last change of dates; these writes never throw). Used by `/api/cron/daily-alerts` |
| `licenseStatus.ts` / `licenseGuard.ts` | Driving-papers decision. `getLicenseStatus` is pure (no writes) and shared by the banner, the borrow guard and the daily check; `isLicenseBlocked(userId)` is the server guard shared by every borrow and driver-designation route (`POST /api/trips`, `POST /api/qr/[token]/checkout`, `PATCH /api/trips/[id]/checkout`, `PATCH /api/trips/[id]/second-driver`). Only drivers (CHVL / CHVPSP, `holdsDriverRole`) are subject to it — a non-driver is never blocked here — and it is fail-closed (missing id or `User` row → blocked). |
| `licenseLifecycle.ts` | `holdsDriverRole(exec, userId)` (`UserRole` only, raw presence — a driver of a secondary UL is also a driver in their home UL, so the `UserUL.roles` CSV is not read) and `applyDriverRoleTransition(exec, userId, wasDriver, isDriver, today)` — the single rule for the papers state on role changes. |
| `env.ts` | Environment variable access/validation |
| `imageCompression.ts` | Client-side photo compression before upload |
| `maintenanceUtils.ts` | Maintenance schedule/threshold helpers — CT (`getCtSchedule`/`getNextCtDate`, per-type periodicity, `Remorque` = none) and pollution (`getPollutionSchedule`/`getNextPollutionDate`, `defaultPollutionTracking`) with manual overrides (`isManualOverride`); `parisDay`, `addYears`. Pure, client-safe |
| `maintenanceRecords.ts` | **Server only** — `insertMaintenanceRecord(exec, …)`: the single entry point to add a `VehicleMaintenanceRecord`; clears the due-date overrides it supersedes (CT/CT_REVISION → `nextCtDateOverride`, + `nextPollutionDateOverride` on a VPSP; POLLUTION → `nextPollutionDateOverride`). `exec` = `db` or a write transaction |
| `mission-supplies.ts` | Mission supply-list logic |
| `bugReportLogger.ts` | Bug report persistence |
| `preview-accounts.ts` | Demo/preview account seeding helpers |
| `stamp.ts` | PDF stamping/signature helpers |

## Subdirectories
| Directory | Purpose |
|-----------|---------|
| `contexts/` | React context providers (see `contexts/AGENTS.md`) |
| `demo/` | Demo-mode data/logic (see `demo/AGENTS.md`) |
| `fleetTracking/` | Suivi technique de la flotte : contacts prestataires… (see `fleetTracking/AGENTS.md`) |
| `inventory/` | Inventory domain logic (see `inventory/AGENTS.md`) |
| `utils/` | Generic utility functions (see `utils/AGENTS.md`) |

## For AI Agents

### Working In This Directory
- **db.ts**: never use template literals in SQL — always `{ sql, args }` parameterized queries.
- **renault.ts**: errors are non-fatal in most contexts — wrap calls in try/catch and degrade gracefully. Never add a domain write (status, `Vehicle`, …) to this module — it is imported by seven routes including a cron, and the `src/lib/CLAUDE.md` contract depends on it staying a fetch client. `BrandAuthError` is raised **only** on `errorCode !== 0`; everything else is transient and must not change any status.
- **vehicle-connection.ts**: `getRenaultVehicleData` takes the vehicle **UUID**. Status writes are at credential grain (`WHERE credentialId = ?`) and are non-fatal (log `[vehicle-connection] …`, never throw). A caller that iterates the fleet creates its own `failedCredentials` Set per run — never at module level. Do **not** import this module from a Client Component.
- **crypto.ts**: never log plaintext, key, or ciphertext; a decryption fallback onto `_PREVIOUS` is always logged so corruption stays visible.
- **push.ts**: lazy-import (`await import('@/lib/push')`) in API routes.
- **stats.ts**: if you add a new stats calculation, add it here and write a unit test (not inline in a component).
- Catch blocks: use `catch (e: unknown)` + `getErrorMessage(e)` from `src/lib/utils/error.ts`.

### Testing Requirements
New lib module → unit tests for all exported functions.

## Dependencies

### External
- `@libsql/client`, `@remscodes/renault-api`, `web-push` (server-side send), `nodemailer` (Gmail SMTP, `mail/send.ts`)

<!-- MANUAL: Any manually added notes below this line are preserved on regeneration -->

## dt/ (Directions Territoriales)
`schema.ts` (DDL partagé migration / setup-dev / fixtures : table `DirectionTerritoriale`, colonne `UniteLocale.dtId`), `slug.ts` (nom → slug → id `dt-<slug>`), `validation.ts` (Zod du nom). L'UL pointe sa DT par `dtId` ; `UniteLocale.dtCode` est conservée mais plus écrite, l'API expose `dtCode` = nom de la DT (jointure). `backing.ts` (id `ul-<dtId>`, nom, slug de l'UL d'appui), `guard.ts` (liste blanche API / pages d'une DT active, utilisée par `src/proxy.ts`). `fetchUserDTs` (`user-uls.ts`) alimente `session.user.availableDTs`.

**UL d'appui (v5.64.0).** Chaque DT a une UL cachée (`UniteLocale.isDtStructure = 1`, `dtId` = la DT, jamais de `UserUL`) qui porte ses véhicules propres : créée/renommée/supprimée avec la DT (`/api/dt`), exclue de `GET /api/ul`, `/api/vcard`, `ulCount` et des listes d'UL, incluse dans les filtres véhicules par `dtId`. DT active : `session.user.ulId` = UL d'appui, rôles = ceux de l'UL porteuse du rôle DT (`token.dtAnchorUlId`), `session.user.dtUlIds` = UL de la DT (UL d'appui comprise). `isOutsideUl(roles, ulId, resourceUlId, dtUlIds)` (`apiAuth.ts`) élargit le périmètre à `dtUlIds` quand il est non vide : toujours passer `session.user.dtUlIds` en 4e argument. `canManageVehicles` inclut le rôle DT (hors `canViewStatsPage`).

**Emprunt, réservation et notifications d'un véhicule de DT (v5.67.0).** Tout chauffeur CHVL / CHVPSP, de n'importe quelle UL, emprunte et réserve un véhicule dont l'UL est une UL d'appui : `resolveDriverScope` (`driverScope.ts`) remplace `isOutsideUl` sur ces actions (réservation, prise, ses propres réservations, liste des conducteurs, photos d'emprunt) et renvoie `roles` réduits aux rôles de chauffeur (`driverOnlyRoles`, `driverRoles.ts`, pur) : les droits de gestion de l'UL n'y valent rien, valider ou réserver pour autrui reste aux porteurs DT en DT active. `isOutsideUlForRead` ouvre aussi la lecture. `recipients.ts` : `sendPushNotification` avec un `ulId` d'UL d'appui vise les porteurs du rôle DT de cette DT quels que soient les rôles demandés (in-app rangée sous l'UL d'appui) ; les autres destinataires (`notifyUsers`, `userIds`) sont rangés sous leur UL de rattachement principal.
