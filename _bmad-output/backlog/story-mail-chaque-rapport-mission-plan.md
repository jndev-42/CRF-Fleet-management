---
title: 'Envoyer un mail à chaque nouveau rapport de mission'
type: feature
ticket: 'story-mail-chaque-rapport-mission'
created: '2026-12-27'
status: built
baseline_revision: '303657e158a88da7538c848d2032f13d9dd72f2c'
route: oneshot
route_source: auto
risk: low
review: none
review_source: pinned
lenses_ran: []
review_loop_iteration: 0
followup_review_recommended: false
context:
  - '_bmad-output/backlog/story-mail-chaque-rapport-mission.md'
  - '_bmad-output/backlog/story-mail-chaque-rapport-mission-architecture.md'
warnings: []
deferred: []
---

<intent-contract>

## Intent

**Problem:** Lors de la création d'un compte rendu de mission (formulaire connecté `POST /api/missions` ou QR code d'UL `POST /api/qr-ul/[token]/mission-report`), aucune notification ni aucun mail n'est envoyé lorsqu'aucune case d'incident n'est cochée ; les responsables mission ne sont donc pas prévenus des nouveaux comptes rendus ordinaires.

**Approach:** Ajouter le type de notification mail `N41` (`mission-report-created`, payload `NoData`, catégorie `missions`, origine `action`) partageant l'audience mail de `mission-incident` (`RESP_MISSION`, repli `ADMIN`/`SUPER_ADMIN`), introduire `notifyMissionReportCreated` dans `src/lib/missions/incident-alert.ts` (délégation à `notifyMissionIncident` si au moins une case d'incident est cochée afin d'éviter tout doublon, sinon envoi `N41` sur les 3 canaux via `sendPushNotification` sur l'UL résolue par `resolveAlertUlId`), câbler les deux routes `POST` sur `notifyMissionReportCreated` sans toucher `PATCH /api/missions/[id]`, et documenter `N41` dans le catalogue des notifications.

</intent-contract>

## Implementation Notes

- Route `oneshot` choisie (`route_source: auto`) : ~48 lignes de code applicatif réparties sur 5 fichiers source + mise à jour documentaire du catalogue, intégralement cadrées par la note d'architecture `story-mail-chaque-rapport-mission-architecture.md` sans ambiguïté ni migration SQL.
- `src/lib/mail/notices.ts` : ajout de `'mission-report-created': NoData` (`N41`), catégorie `'missions'`, origine `'action'`, objet `'Nouveau rapport de mission'`, phrase `"Un nouveau rapport de mission a été enregistré. Le détail est dans l'appli."`.
- `src/lib/mail/audience.ts` : factorisation de `MISSIONS = { ranks: [[ROLES.RESP_MISSION], [ROLES.ADMIN]] }` partagée par `'mission-incident'` et `'mission-report-created'`.
- `src/lib/missions/incident-alert.ts` : ajout de `notifyMissionReportCreated(report, flags, actorUserId?)` qui délègue à `notifyMissionIncident` quand `flags.length > 0` (zéro doublon) et envoie sinon `N41` via `sendPushNotification` sur l'UL résolue par `resolveAlertUlId` dans un `try/catch` non bloquant. `notifyMissionIncident` reste intacte pour `PATCH /api/missions/[id]`.
- `src/app/api/missions/route.ts` et `src/app/api/qr-ul/[token]/mission-report/route.ts` : remplacement de `notifyMissionIncident` par `notifyMissionReportCreated` dans les deux `postHandler`.
- `_bmad-output/specs/spec-email-notifications/notification-catalog.md` : documentation de `N41` (destinataires, exemple de contenu neutre et tableau des nouvelles notifications).
- `ob-ci-init` : `deploy.toml présent, gardé ; CI conforme, gardée : rien à écrire`.
- `ob-ci-check` : `ob-ci-check: PASS (gabarit, avec deploy.toml)`.
- Vérifications locales complémentaires : `npx tsc --noEmit` (exit 0) et `npx eslint --max-warnings=0` sur tous les fichiers modifiés (exit 0).

## Tests

- **Commande** : `ob-verdict -- npx vitest run src/__tests__/unit/mail-notices.test.ts src/__tests__/integration/mail-audience.test.ts src/__tests__/integration/mail.test.ts src/__tests__/integration/mission-report-edits.test.ts src/__tests__/integration/qr-ul-mission-report.test.ts src/__tests__/integration/missions.test.ts` (6/6 fichiers, 313/313 tests)
- **Verdict** : `VERDICT: PASS (exit 0)`
- **Tests ajoutés / mis à jour** :
  - `src/__tests__/unit/mail-notices.test.ts` — ajout de `'mission-report-created'` (`N41`), vérification du texte neutre, de la catégorie `'missions'` (2 notifications), de l'origine `'action'`, de l'absence de fuite de données piégées (`TRAPS`) et du compteur `MAIL_NOTICE_KINDS` (`43`).
  - `src/__tests__/integration/mail-audience.test.ts` — ajout de `'mission-report-created': ['RESP_MISSION', 'ADMIN']`, vérification du repli mail aux `ADMIN`/`SUPER_ADMIN` sans `RESP_MISSION` (auteur exclu, `INACTIF`/`GUEST` exclus) et de l'absence de repli lorsque le seul `RESP_MISSION` est l'auteur.
  - `src/__tests__/integration/mission-report-edits.test.ts` — couverture de `POST /api/missions` sans incident sur `RESEAU`/`DPS`/`PAPS` (`N41`), non-doublon avec incident (`N23` seul), non-blocage en cas d'échec push (`201`), rapport DT sans incident (UL principale de l'auteur ; aucun envoi sans UL), `POST /api/qr-ul/[token]/mission-report` sans incident (`N41` + échec push toléré), et `PATCH /api/missions/[id]` sans nouvelle case d'incident (0 appel).
  - `src/__tests__/integration/mail.test.ts` — test end-to-end de `notifyMissionReportCreated` : mail neutre sans nom/lieu/mission/pièce jointe, lien `/missions/<id>`, lien de désinscription catégorie `missions`, exclusion de l'auteur, respect de `mailPreference` (`missions: false` / `enabled: false`) sans repli aux admins et avec maintien de l'in-app, mode preview (`[TEST]` + `Destinataires prévus : 2`) et incrémentation du compteur quotidien `MailDailyCount` en production.

## Version

- **Version** : `5.80.0` → `5.81.0` (`package.json`, `package-lock.json`)
- **Entrée `CHANGELOG.md`** :
  - `## [5.81.0] — 27 décembre 2026` — `### ✨ Ajouté` : notification (appli, push et mail neutre renvoyant vers le rapport) aux responsables mission — ou aux admins par mail à défaut — à chaque création de rapport de mission (Réseaux, DPS ou PAPS, depuis l'appli ou le QR code d'UL), sans doublon lorsqu'un incident est déclaré dès la création.

## Auto Run Result

- Status: built
- Summary: Ajout de la notification `N41` (`mission-report-created`) envoyée sur les 3 canaux (appli, push et mail neutre) à chaque création d'un rapport de mission sans incident (formulaire connecté et QR code d'UL), avec délégation exclusive à `N23` lorsqu'un incident est déclaré dès la création.
- Files changed:
  - `src/lib/mail/notices.ts` — ajout de `N41` (`mission-report-created`, `NoData`, catégorie `missions`).
  - `src/lib/mail/audience.ts` — partage de l'audience `MISSIONS` entre `mission-incident` et `mission-report-created`.
  - `src/lib/missions/incident-alert.ts` — ajout de `notifyMissionReportCreated`.
  - `src/app/api/missions/route.ts` — appel à `notifyMissionReportCreated` dans `POST`.
  - `src/app/api/qr-ul/[token]/mission-report/route.ts` — appel à `notifyMissionReportCreated` dans `POST`.
  - `_bmad-output/specs/spec-email-notifications/notification-catalog.md` — documentation de `N41`.
  - `src/__tests__/unit/mail-notices.test.ts`, `src/__tests__/integration/mail-audience.test.ts`, `src/__tests__/integration/mission-report-edits.test.ts`, `src/__tests__/integration/mail.test.ts` — tests unitaires et d'intégration de `N41`.
  - `package.json`, `package-lock.json`, `CHANGELOG.md` — version `5.81.0` et entrée utilisateur.
- Review: none, no lenses launched
- Verification performed: `ob-verdict -- npx vitest run ...` (6/6 fichiers, 313/313 tests, `VERDICT: PASS (exit 0)`), `npx tsc --noEmit` (exit 0), `npx eslint --max-warnings=0` sur les fichiers modifiés (exit 0), `ob-ci-init` + `ob-ci-check` (`ob-ci-check: PASS (gabarit, avec deploy.toml)`).
- Residual risks: Aucun risque majeur ; la suite complète `npm test` (484 fichiers) sera exécutée en CI.

## Plan Change Log

## Review Triage Log

## Verification

**Commands:**
- `ob-verdict -- npx vitest run src/__tests__/unit/mail-notices.test.ts src/__tests__/integration/mail-audience.test.ts src/__tests__/integration/mail.test.ts src/__tests__/integration/mission-report-edits.test.ts src/__tests__/integration/qr-ul-mission-report.test.ts src/__tests__/integration/missions.test.ts` -- expected: `VERDICT: PASS (exit 0)`
- `ob-ci-check /data/worktrees/github.com/jndev-42/CRF-Fleet-management/feature-issue-229` -- expected: `ob-ci-check: PASS (gabarit, avec deploy.toml)`
