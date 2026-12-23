<!-- Parent: ../AGENTS.md -->
<!-- Generated: 2026-08-11 | Updated: 2026-08-11 -->

# me

## Purpose
User-context endpoints for authenticated session. Currently includes the license/papers validity check, which only concerns drivers (CHVL / CHVPSP, read from the DB by `holdsDriverRole` in `@/lib/licenseLifecycle`): any other account, admins included, gets `{ required: false, … blocked: false }`. The check is a pure read: visiting the app never starts nor shifts the 14 days. Planned future use for fetching user profile, settings, and preferences. Requires NextAuth authentication.

## Subdirectories
- `license-check` — GET endpoint to verify license/papers validity and blocking status of the session account (drivers only; non-drivers get `required: false`)
- `mail-preferences` — GET / PATCH the account's mail settings (master switch and categories visible to the roles held in any UL); 403 for an INACTIF account

## For AI Agents

### Working In This Directory
Container directory for user-specific endpoints. All routes require authentication. If adding new user endpoints (profile, preferences, etc.), follow this pattern: auth check first, then role-specific logic, then database queries. Papers only concern CHVL / CHVPSP drivers, read from the DB (`holdsDriverRole`).

## Dependencies

### Internal
- `@/auth` — session
- `@/lib/db` — User table queries

<!-- MANUAL: Any manually added notes below this line are preserved on regeneration -->
