---
title: 'Rattachement automatique à l''UL à la connexion (annuaire buildingId)'
type: feature
ticket: ''
created: '2026-12-21'
status: built
baseline_revision: 'a8743a87aaa348a8c2e8dfc41709f2de3501663a'
route: full
route_source: auto
risk: medium
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Un compte `@croix-rouge.fr` qui se connecte pour la première fois (ou qui n'a aucune UL) arrive sans UL et doit attendre qu'un administrateur le rattache à la main.

**Approach:** À la connexion d'un compte sans UL, interroger l'annuaire Apps Script (`…/exec?email=<email>`) qui renvoie un `buildingId`, le traduire via la table fournie (889 → Paris 1er & 2ème … 908 → Paris 20ème) en une UL réelle de la DT de Paris, et rattacher le compte à cette UL (UL principale, aucun rôle), puis rafraîchir la page. En cas d'échec, le compte reste sans UL et une entrée d'erreur est écrite au journal d'audit.

**Decisions (2026-12-21, user):**
- Réponse de l'annuaire : JSON `{"email":"…","buildingId":"906"}` — `buildingId` est une **chaîne** numérique (accepter aussi un nombre). Tout autre format (HTML de connexion Google, JSON sans `buildingId`) = échec annuaire.
- Si l'UL correspondant au `buildingId` n'existe pas encore, **la créer automatiquement** avec les mêmes règles de nommage que les UL existantes de la DT 75 : id `ul-paris-<n>`, nom `Paris <n>`, slug `paris-<n>` (`<n>` = clé de la table, ex. `1-2`), `dtId` = la DT de Paris, `isDtStructure = 0`, budgets analytiques par défaut (`seedDefaultBudgets`) dans la même transaction, comme `POST /api/ul`. Création tracée au journal d'audit (« Création automatique d'une UL »). UL existantes en prod au 2026-12-21 : Paris 1-2, 4, 5, 7, 13, 15, 16, 17, 18 et « Paris 3-10 » (id `ul-paris-10`, slug `paris-10`) — la correspondance se fait sur la clé numérique du nom **ou** du slug, donc 898 (Paris X) → « Paris 3-10 » via son slug.

Success signal: un nouveau compte dont l'annuaire renvoie `903` voit « Paris 15 » comme UL active sans action d'un admin ; un `buildingId` inconnu laisse le compte sans UL avec une ligne « Rattachement automatique à l'UL : échec » dans le journal d'audit.

## Boundaries & Constraints

**Always:** n'agir que pour un compte `@croix-rouge.fr` réel (ni `@dev.local`, ni `@preview.local`, ni impersonation, ni session MCP) qui n'a **aucune** ligne `UserUL` ; écriture gardée (`INSERT … WHERE NOT EXISTS`) pour ne jamais créer de 2ᵉ UL ni écraser un rattachement fait entre-temps ; `UserUL.is_home = 1`, `roles = NULL` et aucun `UserRole` ajouté ; identité écrite sur `prodDb` (comme `src/auth.ts`) ; appel externe borné par un délai (8 s) et jamais bloquant pour la connexion elle-même ; l'email n'est jamais journalisé hors de `actorEmail`.

**Never:** modifier les rôles ; rattacher un compte qui a déjà une UL ; deviner une UL quand la correspondance est absente ou ambiguë ; faire l'appel dans le callback `signIn`/`jwt` (latence de connexion).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| HAPPY_PATH | compte sans UL, annuaire → `903`, UL « Paris 15 » dans la DT 75 | `UserUL(user, ul-paris-15, 1, NULL)`, 200 `{ assigned: true, ulName }`, page rafraîchie | audit « Rattachement automatique à l'UL » 200 |
| ALREADY_HAS_UL | compte avec ≥ 1 UL | aucun appel externe, 200 `{ assigned: false, reason: 'already-assigned' }` | aucun |
| UNKNOWN_BUILDING | annuaire → `123` ou réponse sans buildingId | compte sans UL, 200 `{ assigned: false }` | audit erreur (status 422, entityId = buildingId ou `null`) |
| UL_MISSING | buildingId connu (ex. `908`), aucune UL « Paris 20 » | UL `ul-paris-20` / « Paris 20 » / `paris-20` créée dans la DT 75 avec ses budgets, compte rattaché | audit « Création automatique d'une UL » + rattachement 200 |
| UL_AMBIGUOUS | plusieurs UL réelles de la DT 75 ont la même clé | compte sans UL, aucune création | audit erreur 422 |
| UL_CREATE_CONFLICT | UL à créer mais nom/slug/id déjà pris hors correspondance, ou DT de Paris introuvable | compte sans UL, aucune création | audit erreur 422 |
| API_DOWN | timeout, HTTP ≠ 2xx, réponse HTML (page de connexion Google) | compte sans UL | audit erreur 502 |
| RACE | admin rattache entre la lecture et l'écriture | aucune 2ᵉ ligne (`rowsAffected = 0`) | `{ assigned: false, reason: 'already-assigned' }` |

</frozen-after-approval>

## Code Map

- `src/auth.ts` -- `jwt` callback (l. 268-443) : flux « utilisateurs normaux » l. 410-441 recharge `availableULs` à CHAQUE appel ; ajouter `token.ulLookupPending` posé quand `user` est présent (connexion), email `@croix-rouge.fr`, pas d'impersonation, `availableULs.length === 0` ; effacé quand `availableULs` n'est plus vide ou sur `update({ ulLookupDone: true })`. Exposer `session.user.ulLookupPending` dans `session` (l. 212). Déclarations de types l. 16-55.
- `src/lib/user-uls.ts` -- `fetchUserULs` (réutiliser pour le contrôle « aucune UL »).
- `src/lib/fleetSync/dt75.ts` -- `ulKey`, `findDt75`, `resolveUlCode` : réutiliser `ulKey`/`findDt75` pour résoudre l'UL (clé numérique « 1-2 », « 15 » sur nom ou slug, UL réelles `isDtStructure = 0` de la DT de Paris).
- `src/lib/audit/log.ts` -- `recordAudit` (entrée d'erreur détaillée) et `withAudit` (obligatoire sur tout export mutant, test d'exhaustivité `src/__tests__/unit/audit-log.test.ts`).
- `src/lib/db.ts` -- `prodDb`.
- `src/lib/demo/readOnly.ts` -- `EXEMPT_API_PATHS` : ajouter la route (identité = prod, comme `/api/auth/`).
- `src/app/layout.tsx` l. 111 -- monter le composant client à côté de `LicenseBanner`.
- `src/app/api/me/fleet-view/route.ts` -- modèle de route `/api/me/*`.
- `src/lib/expenses/budgets.ts` -- `seedDefaultBudgets(tx, ulId, now)` : à appeler dans la transaction de création d'UL (cf. `src/app/api/ul/route.ts` l. 92-110, modèle de création).
- Ne pas toucher : `resolveSessionRoles`, `syncDtAndActiveUl`, routes `/api/users/*`.

## Tasks & Acceptance

**Execution:**
- [x] `src/lib/ulDirectory.ts` -- module : table `BUILDING_ID_TO_UL_KEY` (889 → `1-2`, 892 → `4` … 908 → `20`), `parseBuildingId(body)` (JSON `{buildingId}` / nombre / texte nu), `fetchBuildingId(email, {fetchImpl, timeoutMs})` (URL `UL_DIRECTORY_URL` sinon constante fournie, `redirect: 'follow'`), `resolveUlForBuilding(id, uls, dts)` (UL existante, à créer, ou erreur), `autoAssignUl(userId, email)` qui orchestre (création d'UL + budgets + rattachement dans une transaction `prodDb`) et renvoie un résultat typé -- logique testable hors route.
- [x] `src/app/api/me/ul-lookup/route.ts` -- POST (withAudit « Rattachement automatique à l'UL ») : 401 sans session ; refuse impersonation / MCP / domaine non CRF (403) ; appelle `autoAssignUl` ; sur échec `recordAudit` avec action « Rattachement automatique à l'UL : échec », status 422/502, entityId = buildingId.
- [x] `src/components/UlAutoAssign.tsx` -- client : si `session.user.ulLookupPending`, POST une fois, puis `update({ ulLookupDone: true })` et, si `assigned`, `window.location.reload()`.
- [x] `src/auth.ts`, `src/app/layout.tsx`, `src/lib/demo/readOnly.ts` -- câblage décrit au Code Map.
- [x] `src/lib/mcp/catalog.generated.ts`/`schemas.generated.ts` -- `npm run mcp:catalog`.
- [x] Tests : unit `ulDirectory` (matrice I/O, parse, timeout), intégration route (401, 403, happy, already-assigned, unknown, API down, race), test auth jwt (flag posé/effacé), composant RTL.
- [x] `package.json`/`package-lock.json` version mineure, `CHANGELOG.md` (fr, orienté utilisateur), `CLAUDE.md` (variable `UL_DIRECTORY_URL` facultative).

**Acceptance Criteria:**
- Given un compte avec une UL, when il se connecte, then aucun appel à l'annuaire n'est fait.
- Given un échec quelconque, when le journal d'audit est ouvert, then une ligne d'échec indique le motif sans exposer d'autre donnée que l'email de l'auteur.

## Implementation Notes

## Plan Change Log

## Review Triage Log

Pass 1 (quick) — high 0 · medium 2 · low 4 · false 1 · maybe-false 1
| # | Verdict | Route | Evidence / action |
|---|---------|-------|-------------------|
| 1 | medium | patch | Échecs renvoyés en 200 → ligne `withAudit` « Rattachement automatique à l'UL » 200 trompeuse. Patch : la route renvoie 422/502/500 sur échec ; test « aucune ligne 200 sur échec ». Déjà rattaché reste 200 (aucun changement, ligne neutre). |
| 2 | medium | patch | Panne base hors try → 500 sans ligne d'échec ; erreur sur UL existante étiquetée « conflit » ; `detail` jamais journalisé. Patch : `auditFailure(..., 'erreur technique', 500)` dans le catch, raison `database-error`, détail de `DirectoryError` (messages maîtrisés, sans URL/email) ajouté au libellé. |
| 3 | low | patch | `entityType: 'ul'` + buildingId affiché `ul/123`. Patch : `entityType: 'building'`. |
| 4 | false | reject | AC2 vise à ne pas exposer de donnée tierce ; `actorUserId`/`actorName`/IP sont les champs d'auteur standard de toute ligne d'audit. |
| 5 | low | patch | `UL_DIRECTORY_URL` vide désactivait l'annuaire (`??`). Patch : `||` + test. |
| 6 | maybe-false | defer | URL `/a/macros/croix-rouge.fr/` peut renvoyer la page de connexion Google à un appel serveur anonyme ; à vérifier par un appel réel depuis Vercel (non fait : enverrait un email réel). Échec alors journalisé 502. |
| 7 | low | reject | Rechargement pendant la fenêtre POST→update relance un appel : rare, idempotent, borné à la session. |
| 8 | low | patch | Tests 400 et `@preview.local` manquants : ajoutés. |
| 9 | low | reject | `countUserULs` vs `fetchUserULs` : divergence seulement si une `UserUL` pointe une UL supprimée ; renvoie `already-assigned`, sans dégât. |

## Design Notes

Appel déclenché côté client après connexion plutôt que dans `jwt` : la connexion n'attend jamais Apps Script, et `update()` réutilise le rechargement d'`availableULs` déjà fait par le callback. Le drapeau est dans le JWT (posé uniquement à la connexion) : un échec n'est pas retenté à chaque page, seulement à la prochaine connexion — exactement « à la connexion ».

Correspondance par clé numérique (`ulKey`) plutôt que par id codé en dur : les ids prod (`ul-paris-18`…) ne sont pas garantis pour toutes les UL ; une UL nommée « Paris Centre » ne correspondrait pas → échec journalisé, jamais de devinette.

## Verification

**Commands:**
- `npx vitest run src/__tests__/unit/ulDirectory.test.ts src/__tests__/integration/me-ul-lookup.test.ts` -- expected: vert
- `npm run lint` -- expected: 0 erreur, 0 avertissement
- `npm run test` -- expected: vert (dont mcp-catalog, audit exhaustivité)
