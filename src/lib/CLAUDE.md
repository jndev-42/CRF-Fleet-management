# Lib — Singletons & Integrations

## db.ts
Single exported `db` client. Import it everywhere with `import { db } from '@/lib/db'`.
`db` is a router: each call resolves to the shared demo DB for a demo request (`x-crf-demo: 1` header set by
`src/proxy.ts` from the `crf_demo_mode=1` cookie + `TURSO_DEMO_DATABASE_URL`), else to prod (also outside a request: crons, scripts, tests). `prodDb`
(always prod — `src/auth.ts`, crons, demo refresh) and `demoDb` (or `null`) are exported too. See `src/lib/demo/AGENTS.md`.
Never instantiate another client. Never use template literals in SQL — always `{ sql, args }`.

## licenseStatus.ts / licenseGuard.ts / licenseLifecycle.ts
Only CHVL and CHVPSP are subject to the driving-papers validation and borrow vehicles (no manager exemption; the QR
checkout stays open to every active account, papers only checked for a driver). `holdsDriverRole` reads **`UserRole` only**
(invariant: a driver of a secondary UL is also a driver in their home UL; the `UserUL.roles` CSV is not read). `isLicenseBlocked`
returns `false` for a non-driver, `true` for an unknown account. Routes that write roles apply `applyDriverRoleTransition`
inside their transaction (non-driver → driver: grace starts today; driver → non-driver: state cleared).
`getLicenseStatus` is the single rule for the banner, the borrow guard and the reminders. An expired validation starts its
14 days **only** in the daily check (`alerts/papersCheck.ts`, `/api/cron/daily-alerts`); no read, visit or checkout writes.
Until then `validated: false`, `daysLeft: null`, `blocked: false`. All "today" values are Paris days (`parisDay`).

## renault.ts
**Pure fetch client — knows nothing about the domain.** Gigya → Kamereon auth from a
`ConnectionContext` (declared here, imported by `vehicle-connection.ts` — never the reverse).
Reads no account credentials from the environment: only `GIGYA_API_KEY`, a public brand constant.
Sessions are cached per `credentialId` — module-level `Map` + a `RenaultSession` row upserted with
`ON CONFLICT(credentialId) WHERE credentialId IS NOT NULL`. That write is the only one this module
performs, and it is non-fatal.
**Never add a status write here.** Error classification is strict and load-bearing:
`BrandAuthError` **only** on `errorCode !== 0`; missing personId/JWT/MYRENAULT account, network
failures and 5xx are `BrandTransientError`, which must never change a status — otherwise a Renault
outage turns the whole fleet red. `VinNotOnAccountError` (cockpit 404) is vehicle-specific.
Errors are non-fatal in most contexts — wrap calls in try/catch and degrade gracefully.

## vehicle-connection.ts
Resolution + business side effects, and the **only** layer allowed to write `VehicleConnection.status`.
`getRenaultVehicleData(vehicleId)` takes the vehicle **UUID**, never a VIN and never a name.
`resolveVehicleConnection(vehicleId)` joins `VehicleConnection` → `BrandCredential`, decrypts the
password in memory (never logged) and rewraps opportunistically — a failed rewrap is non-fatal.
Status is written at **credential grain** (`WHERE credentialId = ?`, never `WHERE vehicleId = ?`):
the credential is what breaks, so all its vehicles flip together. The write itself is non-fatal.
`isConnectedInDb(vehicleId)` is the **server** predicate (`status IN ('CONNECTED','ERROR')`); its
client mirror is `isVehicleConnected(vehicle)` in `src/app/vehicles/[id]/utils.ts`. This module
imports `@/lib/db` — importing it from a Client Component would pull `@libsql/client` into the browser bundle.
Callers that loop over the fleet (the cron) must create a `failedCredentials` Set **per run** and pass
it in: at module level it would survive on a warm lambda and keep a credential blocked after the
password was fixed.
`VehicleNotConnectedError` is a normal business state — a 400, never a 500.

## checkout.ts
Règles communes aux **deux** parcours d'emprunt (`POST /api/trips` et `POST /api/qr/[token]/checkout`) :
`readCheckoutBaseline` (km/carburant stockés, remplacés par la télémétrie si connecté),
`applyCheckoutCorrection` (correction déclarée ; une baisse du km exige `confirmMileageDecrease`,
sinon corps du 400 `MILEAGE_DECREASE_CONFIRM_REQUIRED`) et `sendCheckoutAlerts` (« Données
incorrectes » si une valeur change, « Incident signalé à la prise » si l'état est dégradé ; non
bloquant, ciblé sur l'UL du véhicule). Toute évolution de ces règles se fait ici, jamais dans une
seule des deux routes. Côté interface, le pendant est `src/components/vehicle/DataCorrectionFields.tsx`
+ `submitWithMileageDecreaseConfirm.ts`.

## eligibleDrivers.ts
Candidats « 2ème conducteur » (`listEligibleDrivers`) et contrôle serveur du choix
(`secondDriverError`) — même prédicat SQL pour les deux : rôle de conduite du type de véhicule,
ni INACTIF ni GUEST. Utilisé par les deux routes `drivers` et les deux routes d'emprunt.
`listMissionDrivers` : chauffeurs (CHVL/CHVPSP, toutes UL, avec leurs rôles de conduite) de
l'étape « Équipage » des rapports de mission — routes `/api/missions/drivers` et `/api/qr-ul/[token]/drivers`.

## ulMembers.ts
`listActiveUlMembers(ulId)` : comptes actifs rattachés à une UL (`UserUL`), hors INACTIF/GUEST
globaux ou propres à l'UL — candidats « Responsable de la désinfection » des deux routes
`desinf-responsables`. Ne jamais faire appeler `GET /api/users` (réservé aux gestionnaires) par un
écran ouvert aux chauffeurs : la liste y serait vide.

## crypto.ts
AES-256-GCM for `BrandCredential.passwordEncrypted`. Format frozen by the spec: exactly
`iv:authTag:ciphertext`, three non-empty base64 segments, no key-id and no version — a corrupted
ciphertext and one wrapped with the previous key are therefore indistinguishable, which is why every
fallback onto `_PREVIOUS` is logged.
`encryptSecret` / `decryptSecret` / `needsRewrap(payload)` / `keyFingerprint()`.
The key is read **inside** the functions, never at module load: `next build` imports modules without
runtime secrets, and a throw at load time would break the build.
Decryption tries at most two keys — `CREDENTIALS_ENCRYPTION_KEY`, then
`CREDENTIALS_ENCRYPTION_KEY_PREVIOUS` when declared. There is no plaintext fallback: a lost key means
the credentials must be re-entered.
Rotation exit mechanism is `scripts/rewrap-credentials.ts --apply`, **not** the opportunistic rewrap
in `vehicle-connection.ts`, which only touches credentials that happen to be read.
**Never log plaintext, key, or ciphertext.**

## brands.ts
Supported-brand registry (`BRANDS`, `Brand`, `BRAND_LABELS`, `isBrand`). **Import-free on purpose** —
it is read by both server routes (Zod enums) and Client Components (brand `<select>`).

## push.ts
Web Push natif (W3C, VAPID) : cible les utilisateurs par rôle (et UL), envoie aux appareils de la table `PushSubscription`.
Sans `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT`, aucun push n'est envoyé (l'in-app fonctionne).
**Lazy-import** in API routes to avoid penalizing cold starts when push isn't needed:
```ts
const { sendPushNotification } = await import('@/lib/push');
```
Also create a `Notification` DB row alongside every push so the in-app bell shows it.
Le paramètre `mail` est obligatoire : chaque notification part aussi par mail neutre (`mail/`), voir « Notifications par mail » dans le `CLAUDE.md` racine.

## stats-trips.ts / stats-expenses.ts
Split by domain: trip stats (`buildTripWhere`, `fetchStatsData`) vs expense-report stats (`fetchExpenseStatsData`).
Filtering/aggregation helpers live here and are unit-tested.
If you add a new stats calculation, add it to the matching file and write a unit test.
