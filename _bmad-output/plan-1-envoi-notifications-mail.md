---
title: 'Envoi des notifications par mail'
type: feature
ticket: ''
created: '2026-12-23'
status: built
baseline_revision: '56a90ee5636512fcbc0acb510a6686e8e756979b'
route: 'full'
route_source: 'auto'
risk: 'high'
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context:
  - _bmad-output/specs/spec-email-notifications/SPEC.md
  - _bmad-output/specs/spec-email-notifications/notification-catalog.md
  - _bmad-output/plan-1-envoi-notifications-mail-textes.md
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** CAP-1, CAP-4, CAP-10

**Problem:** Une notification n'atteint que ceux qui ouvrent l'appli ou ont activé le push. Personne n'est joint par mail.

**Approach:** Les 24 notifications existantes partent aussi par mail neutre depuis `crf.martine@gmail.com`. Hors production, seuls les mails sur action partent, vers l'adresse de test.

**Success signal:** En preview, valider la réservation d'un autre envoie un mail neutre à `jeannoel.durand@croix-rouge.fr`, et à personne d'autre.

## Boundaries & Constraints

**Always:**
- Le texte du mail vient de `plan-1-envoi-notifications-mail-textes.md`, jamais du titre ou du message du push. Ni nom de personne, ni montant, ni motif, ni texte libre.
- Production = `VERCEL_ENV=production` et `NODE_ENV=production`, sans `NEXT_PUBLIC_APP_ENV=preview`. Tout autre cas est un environnement de test.
- L'envoi se fait après la réponse et n'influence ni l'action, ni l'appli, ni le push.
- Un mail par destinataire, aucune adresse visible d'un autre ni écrite dans les logs.
- Une notification sans texte de mail ne compile pas.
- Même PR, même version et même entrée de changelog pour les 7 stories.

**Never:**
- Réglages et lien de désinscription (story 2), compteur (story 3), nouvelles notifications (stories 4 à 7).
- Changer les destinataires ou les textes du push et de l'appli.
- Demander, afficher ou écrire le mot de passe d'application. Réessayer un mail refusé.
- Mettre en production avant la story 2 : les mails n'auraient pas de lien de désinscription.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|---------------|----------------------------|----------------|
| CAP-1 | Envoi par rôle | Production, demande de réservation, un valideur à deux rôles | Un mail par valideur, lien absolu vers la page | Aucune erreur |
| CAP-1 | Compte bloqué | Destinataire nommé INACTIF ou GUEST, en global ou dans l'UL | Pas de mail ; appli et push inchangés | Aucune erreur |
| CAP-1 | Un refus isolé | Une adresse refusée sur trois | Les deux autres partent | Code d'erreur journalisé |
| CAP-1 | Compte Gmail bloqué | Authentification refusée ou quota atteint | Le reste du lot est abandonné | Une ligne de log avec la cause |
| CAP-1 | Secret absent | Variables Gmail non posées | Appli et push comme aujourd'hui | Un avertissement |
| CAP-4 | Note refusée | Motif et montant présents | Absents de l'objet, du texte et du HTML | Aucune erreur |
| CAP-4 | Incident de mission | « ACR » coché | Ni « ACR » ni nom de mission | Aucune erreur |
| CAP-10 | Preview ou dev, action | Trois destinataires prévus | Un seul mail à l'adresse de test, objet « [TEST] », « Destinataires prévus : 3 » | Aucune erreur |
| CAP-10 | Preview ou dev, tâche planifiée | N19, N21, N22 ou N24 | Aucun mail | Aucune erreur |
| CAP-10 | Aucun destinataire | Tous exclus | Aucun mail, même en test | Aucune erreur |
| CAP-10 | Démo ou tests automatiques | Requête démo, ou `NODE_ENV=test` | Aucun mail | Aucune erreur |

</frozen-after-approval>

## Code Map

- `src/lib/push.ts` -- `sendPushNotification` et `notifyUsers`, seuls points de passage. Après `insertNotifications`, brancher le mail avant `deliverWebPush`. `NOT_GLOBALLY_INACTIVE_SQL` est à réutiliser. Le contrat « ne lève jamais » et la valeur de retour restent identiques.
- 21 appels à compléter : `src/app/api/reservations/[id]/route.ts` (2), `reservations/recurrence/[groupId]/route.ts` (2), `vehicles/[id]/reservations/route.ts` (2), `vehicles/[id]/metrics/route.ts` (1), `expenses/route.ts` (1), `expenses/[id]/route.ts` (3, plus `notifyRequester` appelé 3 fois), `trips/[id]/checkin/route.ts` (1), `cron/daily-alerts/route.ts` (2), `cron/daily-mileage-check/route.ts` (1), `src/lib/checkout.ts` (2), `src/lib/incidentNotifications.ts` (1), `src/lib/missions/incident-alert.ts` (1), `src/lib/fleetTracking/taskGuards.ts` (1).
- `src/lib/audit/log.ts` `schedule()` -- modèle d'usage de `after()` : hors requête, `after()` lève et rien ne part.
- `src/lib/mcp/tools.ts` `internalOrigin()` -- modèle d'origine tirée de l'environnement, jamais de l'en-tête Host.
- `src/lib/demo/server.ts` `isDemoRequest()` -- à lire avant `after()`.
- `src/lib/env.ts` -- `isProd` est vrai par défaut : ne pas l'utiliser ici.
- `src/lib/alerts/detect.ts` `buildStockDigestMessage` -- déjà neutre, réutilisable pour N24.
- `src/__tests__/integration/push.test.ts` -- modèle de test ; les tests qui vérifient les arguments exacts d'un envoi sont à adapter.

## Tasks & Acceptance

**Execution:**
- [x] `package.json`, `package-lock.json` -- ajouter `nodemailer` 11 et `@types/nodemailer` 8 ; version 5.79.0 -- envoi SMTP.
- [x] `src/lib/mail/notices.ts` -- module pur : une entrée par notification, avec catégorie, origine (action ou planifiée) et fonction de texte typée n'acceptant que les données autorisées -- la neutralité est garantie par les types.
- [x] `src/lib/mail/mode.ts` -- module pur : mode `real`, `test` ou `off`, et origine des liens, selon l'environnement reçu en paramètre -- garde testable.
- [x] `src/lib/mail/render.ts` -- objet, texte et HTML échappé, lien, mention « Les réponses ne sont pas lues » -- un seul gabarit.
- [x] `src/lib/mail/send.ts` -- adresses des destinataires, filtre des comptes bloqués, envoi différé par `after()`, connexion fermée en fin de lot, logs sans adresse -- canal mail.
- [x] `src/lib/push.ts` -- paramètre `mail` obligatoire sur les deux fonctions -- branchement unique.
- [x] Les 13 fichiers d'appel -- passer la notification et ses données -- couverture des 24.
- [x] `src/__tests__/unit/mail-*.test.ts`, `src/__tests__/integration/mail.test.ts` -- couvrir la matrice, et les 24 textes avec des données piégées (nom, montant, motif, balises HTML) -- preuve de neutralité.
- [x] `CLAUDE.md`, `src/lib/AGENTS.md`, `CHANGELOG.md` -- variables d'environnement, fonctionnement, entrée utilisateur en français -- documentation.

**Acceptance Criteria:**
- CAP-1: WHEN une des 24 notifications est émise en production, the system shall envoyer un mail à chaque destinataire non bloqué, depuis `crf.martine@gmail.com`.
- CAP-1: WHEN Gmail ne répond pas, the system shall rendre la réponse de l'action sans l'attendre.
- CAP-4: The system shall produire pour chaque notification le texte du fichier de textes.
- CAP-10: IF l'environnement n'est pas reconnu, THEN the system shall n'écrire à aucun vrai destinataire.

## Implementation Notes

- `@types/nodemailer` retiré : `nodemailer` 11 fournit ses propres types.
- `src/lib/blockedAccounts.ts` ajouté : le filtre des comptes bloqués est partagé par `push.ts` et `mail/send.ts`.

## Plan Change Log

## Review Triage Log

Passe 1 (quick) : 1 high, 2 medium, 2 low. Correctifs appliqués directement, sans boucle de replanification.

| Constat | Verdict | Suite et preuve |
|---|---|---|
| Mails de N19 retardés, voire perdus, par la recopie démo du cron | high | patch : la recopie passe dans `after()`, la réponse n'attend plus ; test ajouté |
| Une seule erreur réseau abandonne tous les lots | medium | patch : abandon au sixième échec de connexion de suite ; deux tests ajoutés |
| Mentions légales muettes sur l'usage de l'adresse pour les mails et sur Gmail | medium | patch : texte ajouté à `src/app/mentions-legales/page.tsx`, formulation approuvée par JN |
| Documentation de `sendPushNotification` sans `mail` | low | patch : `CLAUDE.md` et `src/lib/CLAUDE.md` |
| Trois commentaires citant deux canaux | low | patch |

## Design Notes

- **Paramètre `mail` typé.** `mail: { kind: 'reservation-validated', vehicle, start, end }`. Un appelant ne peut pas transmettre un nom ou un motif : le type n'a pas de champ pour cela.
- **Origine portée par la notification.** N19, N21, N22 et N24 ne viennent que des crons ; aucun paramètre de plus aux appels.
- **Variables :** `GMAIL_USER` et `GMAIL_APP_PASSWORD`. L'adresse de test est une constante du code.
- **SMTP :** `smtp.gmail.com`, port 465 en TLS (Vercel bloque le 25), trois connexions au plus, délais de 10 secondes au lieu des 2 à 10 minutes par défaut, car certaines routes s'arrêtent à 30 secondes.
- **Liens :** domaine de production en production, adresse du déploiement en preview, `http://localhost:3000` en dev.

## Verification

**Commands:**
- `npx vitest run src/__tests__/unit/mail-*.test.ts src/__tests__/integration/mail.test.ts src/__tests__/integration/push.test.ts` -- expected: tout passe
- `npm run lint` -- expected: 0 erreur, 0 avertissement
- `npm run test` -- expected: suite complète, les 21 appels ayant changé
- `npm run build` -- expected: succès

**Manual checks (if no CLI):**
- En preview, une fois le secret posé par JN : valider la réservation d'un autre compte et vérifier le mail reçu, son texte et son lien.
