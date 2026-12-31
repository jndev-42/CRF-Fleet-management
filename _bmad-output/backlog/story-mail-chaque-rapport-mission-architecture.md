# Note d'architecture — Envoyer un mail à chaque nouveau rapport de mission

- **Story** : `_bmad-output/backlog/story-mail-chaque-rapport-mission.md`
- **Issue** : #229
- **Risque** : faible (aucune migration SQL, réutilisation complète du pipeline `sendPushNotification` → `findMailRecipients` → `scheduleNotificationMail`)

## Contexte et approche

Aujourd'hui, la création d'un compte rendu de mission (`POST /api/missions` et `POST /api/qr-ul/[token]/mission-report`) n'appelle que `notifyMissionIncident`, qui sort immédiatement lorsque `incidentFlags(data)` est vide. Lorsqu'au moins une case d'incident est cochée, elle envoie la notification `N23` (`mission-incident`) sur les trois canaux (appli, push, mail) aux `RESP_MISSION` de l'UL du rapport (ou, pour un rapport DT, de l'UL de rattachement de l'auteur), avec repli mail sur `ADMIN` / `SUPER_ADMIN` si l'UL n'a aucun `RESP_MISSION`.

L'approche retenue s'appuie intégralement sur l'infrastructure existante sans la dupliquer :

1. **Nouveau type de notification mail (`N41`, `mission-report-created`)** : déclaré dans `src/lib/mail/notices.ts` avec le payload `NoData` (garantie de confidentialité à la compilation : aucune donnée nominative, aucun nom de mission, aucun lieu, aucun texte libre), catégorie `missions` et origine `action`.
2. **Audience mail partagée** : associer `mission-report-created` dans `src/lib/mail/audience.ts` à la même règle que `mission-incident` (`ranks: [[ROLES.RESP_MISSION], [ROLES.ADMIN]]`, sans `authorCannotAct` ni `withoutSuperAdmins`). `findMailRecipients` applique alors automatiquement : `RESP_MISSION` de l'UL (auteur exclu) ; repli `ADMIN` + `SUPER_ADMIN` uniquement s'il n'existe aucun `RESP_MISSION` actif dans l'UL ; jamais de repli si un `RESP_MISSION` existe mais est l'auteur ou a coupé ses mails ; exclusion systématique de `INACTIF` et `GUEST`.
3. **Orchestrateur unique de création (`notifyMissionReportCreated`)** : ajouté dans `src/lib/missions/incident-alert.ts` à côté de `notifyMissionIncident` (qui reste inchangée pour `PATCH /api/missions/[id]` et les tests directs). Si `flags.length > 0`, `notifyMissionReportCreated` délègue à `notifyMissionIncident` (un seul envoi `N23`, zéro doublon) ; sinon, elle résout l'UL via `resolveAlertUlId` (retour silencieux si aucune UL résoluble) et appelle `sendPushNotification` avec `mail: { kind: 'mission-report-created' }`, `roles: ['RESP_MISSION']`, `url: /missions/${report.id}` et `excludeUserId: actorUserId`, le tout dans un `try/catch` non bloquant.
4. **Câblage des deux points d'entrée de création** : remplacer l'appel `notifyMissionIncident` par `notifyMissionReportCreated` dans `POST /api/missions` et `POST /api/qr-ul/[token]/mission-report`. Ne **pas** modifier `PATCH /api/missions/[id]`.
5. **Catalogue des notifications** : documenter `N41` dans `_bmad-output/specs/spec-email-notifications/notification-catalog.md`.

> **Note sur `.graphifyignore`** : le fichier `.graphifyignore` est présent et restreint le graphe au code de `/src/` (`/*` puis `!/src/`) tout en excluant `*.md`, `*.pdf` et les images ; les extensions vidéo (`*.mp4`, `*.webm`, etc.) ne sont pas listées explicitement si un média vidéo venait à être ajouté sous `/src/`.

### Hypothèses retenues (mode sans questions)

- **Identifiant interne du type de notification** : `'mission-report-created'` (numéro `N41` dans le catalogue).
- **Texte neutre du mail** : objet `'Nouveau rapport de mission'`, phrase `"Un nouveau rapport de mission a été enregistré. Le détail est dans l'appli."` (calqué sur le style de `N23` : `'Incident de mission déclaré'` / `"Un incident de mission a été déclaré. Le détail est dans l'appli."`).
- **Texte in-app et push** : titre `` `Nouveau rapport de mission — ${report.missionName}` `` et message `'Un nouveau compte rendu de mission a été enregistré.'`, cohérent avec `notifyMissionIncident` et la note de la story (le nom de mission reste cantonné à l'appli et au push, jamais au mail).
- **Emplacement de `notifyMissionReportCreated`** : co-localisé dans `src/lib/missions/incident-alert.ts` afin de partager `IncidentAlertReport`, `IncidentFlag`, `resolveAlertUlId` et `notifyMissionIncident` sans créer de nouveau fichier ni déplacer les imports existants.

---

## Nœuds du graphe

### Nœuds à modifier

- `src/lib/mail/notices.ts` :
  - `src_lib_mail_notices` (`notices.ts`)
  - `src_lib_mail_notices_noticedata` (`NoticeData`)
  - `src_lib_mail_notices_notices` (`NOTICES`)
  - `src_lib_mail_notices_mail_notice_kinds` (`MAIL_NOTICE_KINDS`)
  - `src_lib_mail_notices_mailnoticekind` (`MailNoticeKind`)
  - `src_lib_mail_notices_mailnotice` (`MailNotice`)
  - `src_lib_mail_notices_nodata` (`NoData`)
  - `src_lib_mail_notices_resolvenotice` (`resolveNotice()`)
- `src/lib/mail/audience.ts` :
  - `src_lib_mail_audience` (`audience.ts`)
  - `src_lib_mail_audience_audiences` (`AUDIENCES`)
  - `src_lib_mail_audience_mailaudience` (`MailAudience`)
  - `src_lib_mail_audience_mailaudience_b6907637aacf` (`mailAudience()`)
- `src/lib/missions/incident-alert.ts` :
  - `src_lib_missions_incident_alert` (`incident-alert.ts`)
  - `src_lib_missions_incident_alert_incidentalertreport` (`IncidentAlertReport`)
  - `src_lib_missions_incident_alert_incidentflag` (`IncidentFlag`)
  - `src_lib_missions_incident_alert_incidentflags` (`incidentFlags()`)
  - `src_lib_missions_incident_alert_resolvealertulid` (`resolveAlertUlId()`)
  - `src_lib_missions_incident_alert_notifymissionincident` (`notifyMissionIncident()`)
- `src/app/api/missions/route.ts` :
  - `src_app_api_missions_route` (`missions/route.ts`)
  - `src_app_api_missions_route_posthandler` (`postHandler()`)
  - `src_app_api_missions_route_post` (`POST`)
- `src/app/api/qr-ul/[token]/mission-report/route.ts` :
  - `src_app_api_qr_ul_token_mission_report_route` (`mission-report/route.ts`)
  - `src_app_api_qr_ul_token_mission_report_route_posthandler` (`postHandler()`)
  - `src_app_api_qr_ul_token_mission_report_route_post` (`POST`)
- Tests à modifier :
  - `src_tests_unit_mail_notices_test` / `src_tests_unit_mail_notices_test_texts` (`src/__tests__/unit/mail-notices.test.ts`)
  - `src_tests_integration_mail_audience_test` / `src_tests_integration_mail_audience_test_expected` (`src/__tests__/integration/mail-audience.test.ts`)
  - `src_tests_integration_mail_test` (`src/__tests__/integration/mail.test.ts`)
  - `src_tests_integration_mission_report_edits_test` (`src/__tests__/integration/mission-report-edits.test.ts`)

### Nœuds vérifiés (aucune modification requise)

- `src_app_api_missions_id_route` / `src_app_api_missions_id_route_patchhandler` (`src/app/api/missions/[id]/route.ts`) — continue d'appeler `notifyMissionIncident` avec `newlyRaisedFlags` uniquement ; aucun mail de nouveau rapport à la modification.
- `src_lib_missions_access_resolveauthorhomeulid` (`src/lib/missions/access.ts`) — résout déjà l'UL `is_home` (à défaut première UL) pour un rapport DT, retourne `null` si aucune UL.
- `src_lib_mail_categories` / `src_lib_mail_categories_definitions` / `src_lib_mail_categories_visiblemailcategories` (`src/lib/mail/categories.ts`) — catégorie `missions` déjà définie pour `ADMIN`, `SUPER_ADMIN` et `RESP_MISSION`.
- `src_lib_push_sendpushnotification` / `src_lib_push_findmailrecipients` / `src_lib_push_findrolerecipients` (`src/lib/push.ts`) — gère déjà les 3 canaux (in-app, Web Push, mail), le repli par rangs sans repli si le responsable désigné existe, l'exclusion de `excludeUserId`, `INACTIF` et `GUEST`.
- `src_lib_mail_send_schedulenotificationmail` / `src_lib_mail_send_findrecipients` / `src_lib_mail_send_sendbatch` (`src/lib/mail/send.ts`) — gère déjà l'exécution post-réponse via `after()`, les préférences `User.mailPreference`, le lien de désinscription, le mode preview/dev (`TEST_RECIPIENT` + `plannedRecipients`), le blocage démo/tests, le compteur quotidien et la journalisation sans adresse mail.
- `src_lib_mail_render_rendermail` / `src_lib_mail_render_absolutelink` (`src/lib/mail/render.ts`) — génère le bouton « Ouvrir dans Martine » vers `/missions/<id>` et le lien de désinscription.
- `src_tests_integration_qr_ul_mission_report_test` (`src/__tests__/integration/qr-ul-mission-report.test.ts`) — verrou des règles d'accès QR vs `/api/missions`, à relancer tel quel pour vérifier la non-régression.

---

## Fichiers à créer ou modifier

Aucun nouveau fichier à créer.

| Fichier | Modification |
| --- | --- |
| `src/lib/mail/notices.ts` | Ajouter `/** N41 */ 'mission-report-created': NoData;` dans `NoticeData` et sa définition dans `NOTICES` (`category: 'missions'`, `origin: 'action'`, objet et phrase neutres en français). |
| `src/lib/mail/audience.ts` | Factoriser `const MISSIONS: MailAudience = { ranks: [[ROLES.RESP_MISSION], [ROLES.ADMIN]] };` et l'affecter à `'mission-incident'` et `'mission-report-created'` dans `AUDIENCES`. |
| `src/lib/missions/incident-alert.ts` | Exporter `notifyMissionReportCreated(report, flags, actorUserId?)` qui délègue à `notifyMissionIncident` si `flags.length > 0`, et sinon notifie via `sendPushNotification` avec `mail: { kind: 'mission-report-created' }` sur l'UL résolue par `resolveAlertUlId` (sans jamais lever). Laisser `notifyMissionIncident` intacte. |
| `src/app/api/missions/route.ts` | Importer `notifyMissionReportCreated` au lieu de `notifyMissionIncident` et l'appeler dans `postHandler` après `insertMissionReport`. |
| `src/app/api/qr-ul/[token]/mission-report/route.ts` | Importer `notifyMissionReportCreated` au lieu de `notifyMissionIncident` et l'appeler dans `postHandler` après `insertMissionReport`. |
| `_bmad-output/specs/spec-email-notifications/notification-catalog.md` | Ajouter `N41` (`Nouveau rapport de mission`) dans « Destinataires des mails » (ligne `Missions`), « Contenu des mails » (exemple) et le tableau « Nouvelles ». |
| `src/__tests__/unit/mail-notices.test.ts` | Ajouter `'mission-report-created'` à `TEXTS` et passer le compteur attendu de `MAIL_NOTICE_KINDS` de `42` à `43`. |
| `src/__tests__/integration/mail-audience.test.ts` | Ajouter `'mission-report-created': ['RESP_MISSION', 'ADMIN']` à `EXPECTED` et couvrir les cas de repli / non-repli auteur pour `mission-report-created`. |
| `src/__tests__/integration/mission-report-edits.test.ts` | Mettre à jour les deux tests « sans incident » (création classique et QR) qui attendaient précédemment zéro appel à `sendPushNotification`, et ajouter les tests de non-doublon, types `RESEAU`/`DPS`/`PAPS`, rapport DT (UL home / aucune UL) et non-envoi sur `PATCH` sans nouvel incident. |
| `src/__tests__/integration/mail.test.ts` | Ajouter un test d'intégration complet sur `notifyMissionReportCreated` (mail neutre sans fuite de nom/lieu/mission, lien `/missions/<id>`, désinscription catégorie `missions`, respect de `mailPreference`, comportement preview/prod). |

---

## Interface et contrat

### Contrat `MailNotice` (`src/lib/mail/notices.ts`)

```ts
// Dans NoticeData :
/** N41 */ 'mission-report-created': NoData;

// Dans NOTICES :
'mission-report-created': {
    category: 'missions',
    origin: 'action',
    text: () => ({
        subject: 'Nouveau rapport de mission',
        sentence: "Un nouveau rapport de mission a été enregistré. Le détail est dans l'appli.",
    }),
},
```

### Contrat `notifyMissionReportCreated` (`src/lib/missions/incident-alert.ts`)

```ts
export async function notifyMissionReportCreated(
    report: IncidentAlertReport,
    flags: IncidentFlag[],
    actorUserId?: string | null,
): Promise<void>
```

- **Si `flags.length > 0`** : appelle `await notifyMissionIncident(report, flags, actorUserId)` et retourne (seule `N23` part, aucun doublon).
- **Si `flags.length === 0`** :
  1. `const ulId = await resolveAlertUlId(report);` — si `!ulId`, retourne sans envoi (pas de diffusion multi-UL).
  2. Appelle `await sendPushNotification({ roles: ['RESP_MISSION'], headings: { fr: \`Nouveau rapport de mission — ${report.missionName}\` }, contents: { fr: 'Un nouveau compte rendu de mission a été enregistré.' }, mail: { kind: 'mission-report-created' }, url: \`/missions/${report.id}\`, ulId, ...(actorUserId ? { excludeUserId: actorUserId } : {}) })`.
  3. Capture toute erreur dans un `try/catch` en journalisant uniquement `getErrorMessage(e)` (jamais d'adresse mail, jamais de rejet propagé à la route HTTP).

### Flux d'envoi à la création vs modification

```mermaid
flowchart TD
    A["POST /api/missions ou POST /api/qr-ul/:token/mission-report"] --> B["insertMissionReport()"]
    B --> C["notifyMissionReportCreated(report, incidentFlags(data), submittedBy)"]
    C --> D{"flags.length > 0 ?"}
    D -- Oui --> E["notifyMissionIncident() → N23 (mission-incident)"]
    D -- Non --> F["resolveAlertUlId(report)"]
    F --> G{"ulId trouvé ?"}
    G -- Non --> H["Aucun envoi"]
    G -- Oui --> I["sendPushNotification() → N41 (mission-report-created)"]
    I --> J["In-app + Push : RESP_MISSION (auteur exclu)"]
    I --> K["Mail : RESP_MISSION, sinon repli ADMIN/SUPER_ADMIN (auteur exclu)"]
    P["PATCH /api/missions/:id"] --> Q["notifyMissionIncident(..., newlyRaisedFlags)"]
```

---

## Tests à écrire et vérifications

1. **Unitaire (`src/__tests__/unit/mail-notices.test.ts`)** :
   - Vérifier que `MAIL_NOTICE_KINDS` contient `43` entrées dont `'mission-report-created'`.
   - Vérifier `resolveNotice({ kind: 'mission-report-created' })` : `category === 'missions'`, `origin === 'action'`, objet et phrase exacts, sans donnée libre.
2. **Intégration audience (`src/__tests__/integration/mail-audience.test.ts`)** :
   - `'mission-report-created'` mappé à `['RESP_MISSION', 'ADMIN']` dans `EXPECTED`.
   - UL sans `RESP_MISSION` → mail aux `ADMIN` et `SUPER_ADMIN` (auteur exclu), in-app vide.
   - UL avec `RESP_MISSION` unique qui est l'auteur (`excludeUserId`) → aucun mail, **aucun** repli vers `ADMIN`/`SUPER_ADMIN`.
   - Comptes `INACTIF` et `GUEST` exclus dans tous les cas.
3. **Intégration routes missions (`src/__tests__/integration/mission-report-edits.test.ts`)** :
   - `POST /api/missions` sans incident pour chacun des 3 types (`RESEAU`, `DPS`, `PAPS`) → `201` + 1 appel `sendPushNotification` avec `mail: { kind: 'mission-report-created' }`, `roles: ['RESP_MISSION']`, `ulId`, `url: /missions/<id>`, `excludeUserId: 'u-author'`.
   - `POST /api/missions` avec au moins une case d'incident cochée → `201` + **1 seul** appel `sendPushNotification` avec `mail: { kind: 'mission-incident' }` (pas de second appel `mission-report-created`).
   - `POST /api/missions` rattaché à une DT sans incident → résout l'UL `is_home` de l'auteur (à défaut sa première UL) ; si l'auteur n'a aucune UL, aucun appel `sendPushNotification`.
   - `POST /api/qr-ul/[token]/mission-report` sans incident → `201` + 1 appel `sendPushNotification` avec `mail: { kind: 'mission-report-created' }` vers l'UL du QR ; échec push toléré (`201`).
   - `PATCH /api/missions/[id]` sans nouvelle case d'incident → 0 appel `sendPushNotification` ; avec nouvelle case → 1 appel `mission-incident` uniquement.
4. **Intégration pipeline mail (`src/__tests__/integration/mail.test.ts`)** :
   - `notifyMissionReportCreated` sans incident : destinataires `RESP_MISSION`, sujet/texte neutres ne contenant ni le nom de mission, ni le lieu, ni de nom de personne, ni pièce jointe ; lien `https://.../missions/<id>` ; lien de désinscription portant `category: 'missions'` ; notification in-app créée avec `Nouveau rapport de mission — <missionName>`.
   - Préférences : destinataire ayant `missions: false` ou `enabled: false` ne reçoit pas le mail, mais reçoit toujours la notification in-app (et ne déclenche pas de repli vers les admins).
   - Garde-fous d'environnement : en preview, 1 seul mail `[TEST]` vers `TEST_RECIPIENT` avec `Destinataires prévus : N` ; en prod, incrémentation du compteur quotidien.
5. **Commande de vérification** :
   - `npx vitest run src/__tests__/unit/mail-notices.test.ts src/__tests__/integration/mail-audience.test.ts src/__tests__/integration/mail.test.ts src/__tests__/integration/mission-report-edits.test.ts src/__tests__/integration/qr-ul-mission-report.test.ts`

---

## Risques et points d'attention

- **Tests existants volontairement impactés** :
  - `src/__tests__/unit/mail-notices.test.ts` échoue tant que `MAIL_NOTICE_KINDS` est attendu à `42` au lieu de `43`.
  - `src/__tests__/integration/mail-audience.test.ts` échoue tant que `'mission-report-created'` manque dans `EXPECTED`.
  - `src/__tests__/integration/mission-report-edits.test.ts` possède deux tests (« aucune case cochée : aucune alerte » et « QR d'UL sans incident : aucune alerte ») qui vérifiaient l'ancien comportement (`expect(mockedPush).not.toHaveBeenCalled()`). Ils doivent être mis à jour pour vérifier l'envoi de `mission-report-created`.
- **Non-régression sur `qr-ul-mission-report.test.ts`** : cette suite ne mocke pas `@/lib/push` ; l'appel à `notifyMissionReportCreated` s'exécute donc réellement sur la base SQLite de test (sans `RESP_MISSION` ni mail actif, `mode === 'off'`). Vérifier que tous les tests passent sans erreur ni log parasite.
- **Double envoi sur création avec incident** : ne jamais appeler `notifyMissionIncident` ET `notifyMissionReportCreated` séquentiellement dans les routes ; passer exclusivement par `notifyMissionReportCreated` dans les deux routes `POST`, qui arbitre entre `N23` et `N41`.
- **Confidentialité des données** : conserver strictement `NoData` pour `'mission-report-created'` dans `notices.ts` afin qu'aucune évolution future ne puisse injecter `missionName`, `location` ou `volunteers` dans le mail.
- **Quota Gmail (500 mails/jour)** : chaque création de rapport sans incident consommera désormais un mail par `RESP_MISSION` de l'UL (ou par admin en repli). Le volume des comptes rendus de mission reste faible et compatible avec la limite, et chaque envoi est automatiquement suivi dans le compteur quotidien visible par le Super Admin.
