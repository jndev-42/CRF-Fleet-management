# Existant et points d'attention

## Envoi

- Toutes les notifications passent par `sendPushNotification` (par rôle) et `notifyUsers` (par personne) dans `src/lib/push.ts` : appli (`Notification`), puis Web Push. C'est le point d'ajout du canal mail et du paramètre de catégorie.
- Un compte INACTIF n'est filtré que dans la sélection par rôle ; `userIds` et `notifyUsers` ne filtrent rien.
- Les appelants attendent la fin de l'envoi push dans leur requête. Le mail ne doit pas allonger ce délai.
- Aucun envoi de mail n'existe et aucune bibliothèque mail n'est installée.
- `isDemoRequest()` coupe déjà le push en démo. `src/lib/env.ts` et `previewLogin.ts` distinguent preview, dev et production.
- L'envoi doit savoir si la notification vient d'une action ou d'une tâche planifiée (`/api/cron/*`) : hors production, seules les premières partent, vers l'adresse de test.
- Vercel bloque le port SMTP 25 ; 465 et 587 sont ouverts.

## Compte Gmail

- L'envoi SMTP demande un mot de passe d'application, donc la validation en deux étapes sur `crf.martine@gmail.com`. Changer le mot de passe Google révoque ce mot de passe d'application : les mails s'arrêtent jusqu'à son remplacement dans Vercel.
- Le propriétaire du compte crée ce secret et le pose lui-même dans Vercel, pour la production et la preview, et dans son `.env` local pour le dev.

## Alertes quotidiennes

- `/api/cron/daily-alerts` (6h UTC) porte la désinfection et le stock. La table `ScheduledAlert` garantit un envoi unique par clé (réservation, libération en cas d'échec, purge à 400 jours) : à réutiliser pour N29 à N31 et N33 à N39.
- `/api/cron/daily-mileage-check` (23h59 UTC) supprime toute réservation terminée, demandes en attente comprises. N37 doit retenir ce dont il a besoin avant cette suppression.
- Une sortie (`Trip`) n'a ni heure de retour prévue ni lien vers sa réservation : le rapprochement se fait par véhicule et chauffeur (`Reservation.userEmail`).
- Au premier passage, toutes les échéances déjà dépassées partent d'un coup, sauf N30 et N31 pour les chauffeurs déjà en période de grâce ou bloqués (CAP-6).

## Journal d'audit

- `/api/audit-logs` et `AuditLogTab.tsx` : SUPER_ADMIN seulement, toutes UL confondues, rétention 30 jours, une ligne par action. Le compteur est un total par jour (Europe/Paris) affiché dans l'onglet, pas une ligne par mail.

## Papiers

- `getLicenseStatus` (`src/lib/licenseStatus.ts`) porte la règle : validité 182 jours, puis 14 jours avant blocage. `GET /api/me/license-check` est aujourd'hui seul à enregistrer le début de ce délai, à la visite du chauffeur : cette écriture passe au contrôle quotidien et la route devient une lecture. Les transitions de rôle (`licenseLifecycle.ts`) continuent de démarrer le délai d'un nouveau chauffeur.
- Sont concernés les porteurs de CHVL ou CHVPSP (`holdsDriverRole`). La validation est `PATCH /api/users/[email]/validate-papers`.

## Contrôles

- Échéances, seuil de 30 jours et rendez-vous : `src/lib/fleetTracking/controls.ts`. Aucune seconde règle.
- Un véhicule de DT attribué à une UL relève du suivi technique de cette UL.

## Réservations

- `POST /api/vehicles/[id]/reservations` : un responsable réserve pour un chauffeur, directement validé, sans prévenir.
- `PATCH /api/reservations/[id]` : un changement de dates remet en attente, même fait par un valideur ; ni lui ni un changement de chauffeur ne prévient personne.

## Préférences

- Aucune page de profil. Le seul réglage est la bascule push de la cloche (`NotificationBell.tsx`), mémorisée par appareil ; c'est l'emplacement naturel de l'accès aux réglages de mail.
- `User.fleetViewPreference` et `/api/me/fleet-view` donnent le modèle d'une préférence de compte : JSON, NULL = valeurs par défaut, modification champ par champ.
- La page de désinscription est publique : `src/proxy.ts` et `auth.config` doivent la laisser passer. Des filtres de messagerie ouvrent les liens tout seuls, d'où la confirmation exigée par CAP-3.

## Livraison

- Migration `scripts/add-*.ts` idempotente, à exécuter avant le déploiement, et documentée dans `CLAUDE.md`.
- `npm run mcp:catalog` après l'ajout de routes ; `withAudit` sur les écritures.
- Tests exigés pour chaque route, module et composant ; une entrée de changelog en français par PR.
