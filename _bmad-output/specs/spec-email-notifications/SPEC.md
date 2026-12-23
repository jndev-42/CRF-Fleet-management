---
id: SPEC-email-notifications
companions:
  - notification-catalog.md
  - brownfield.md
sources: []
---

> **Canonical contract.** This SPEC and the files in `companions:` are the complete, preservation-validated contract for what to build, test, and validate. Source documents listed in frontmatter are for traceability — consult them only if you need narrative rationale or prose color this contract intentionally omits.

# Notifications par mail

## Why

**Douleur et opportunité.** Une notification n'atteint aujourd'hui que les personnes qui ouvrent l'appli ou ont activé le push sur un appareil. Une demande de réservation ou une note de frais peut donc attendre sans que personne ne le sache. L'adresse `crf.martine@gmail.com`, créée pour l'appli, permet de joindre chaque compte par mail. Le recensement montre aussi des cas où personne n'est prévenu : réservation modifiée par un tiers, papiers expirés, contrôle technique dépassé, véhicule non rendu.

## Capabilities

- **CAP-1**
  - **intent:** Un utilisateur reçoit par mail, en plus de l'appli et du push, chaque notification dont il est destinataire ; une notification adressée à des rôles ne part par mail qu'au responsable de la fonction, ou à son remplaçant (tableau « Destinataires des mails » du catalogue).
  - **success:** Une demande de réservation envoie un mail à chaque valideur de l'UL du véhicule, une seule fois même s'il cumule des rôles, avec `crf.martine@gmail.com` comme expéditeur ; son lien ouvre la page de la notification, après connexion si besoin. Un valideur sans push activé le reçoit aussi.
- **CAP-2**
  - **intent:** Un utilisateur coupe ou rétablit ses mails, en totalité ou par catégorie.
  - **success:** Un compte qui n'a rien réglé reçoit tous ses mails. Couper « Notes de frais » arrête ces mails sur tous ses appareils et laisse les autres catégories, le push et l'appli intacts. Couper l'interrupteur général arrête tout ; le rétablir retrouve les choix par catégorie. Un chauffeur sans autre rôle ne voit pas « Inventaire ».
- **CAP-3**
  - **intent:** Un destinataire se désinscrit depuis le mail, sans se connecter.
  - **success:** Le lien en bas du mail propose de couper cette catégorie ou tous les mails ; après confirmation, le réglage de l'appli le reflète. Ouvrir le lien sans confirmer ne change rien ; un lien altéré ou celui d'un autre compte ne modifie aucun réglage tiers.
- **CAP-4**
  - **intent:** Un destinataire comprend ce qui l'attend, sans que le mail contienne de donnée sur une personne ; le détail se lit dans l'appli.
  - **success:** Le mail d'une note de frais refusée ne contient ni nom, ni montant, ni motif ; celui d'un rapport de mission où « ACR » est coché ne contient ni « ACR » ni le nom de la mission, objet compris. Le lien ouvre la page concernée. Le push et l'appli gardent leur texte actuel.
- **CAP-5**
  - **intent:** Un chauffeur apprend ce qu'un tiers fait de ses réservations, et les valideurs qu'une réservation est revenue en attente.
  - **success:** Chaque cas N25 à N28 du catalogue notifie les destinataires prévus ; personne n'est notifié de sa propre action ; « Chauffeur non décidé » n'est jamais notifié.
- **CAP-6**
  - **intent:** Un chauffeur suit l'état de ses papiers sans ouvrir l'appli, avant d'être bloqué.
  - **success:** Un chauffeur qui n'ouvre jamais l'appli reçoit N29 à l'expiration, N30 trois jours avant le blocage et N31 le jour du blocage ; la date annoncée est celle où l'emprunt est réellement refusé, 14 jours après le constat quotidien de l'expiration. La validation envoie N32 et arrête les rappels. Un compte non chauffeur ne reçoit rien. À la mise en service, un chauffeur déjà en période de grâce ou déjà bloqué ne reçoit rien et garde sa date de blocage ; un chauffeur aux papiers expirés dont le délai n'a jamais démarré reçoit N29 au premier contrôle et sera bloqué 14 jours plus tard.
- **CAP-7**
  - **intent:** Un responsable véhicule est prévenu des contrôles techniques, contrôles pollution et révisions proches ou dépassés.
  - **success:** Un CT dû dans 30 jours figure une fois dans le résumé du jour de l'UL, puis une fois à son dépassement ; dû dans 31 jours, il n'y figure pas. Une nouvelle échéance relance le cycle. Les contrôles cités sont ceux de l'onglet Contrôles.
- **CAP-8**
  - **intent:** La personne qui doit agir reçoit un rappel quand une échéance arrive ou qu'une action traîne.
  - **success:** Chaque cas N35 à N40 du catalogue part à son seuil, une seule fois par échéance ; rien ne part si l'action a été faite entre-temps. Un véhicule encore sorti après la fin de sa réservation déclenche N37 même si la réservation a été supprimée par le nettoyage nocturne.
- **CAP-9**
  - **intent:** Un super admin voit dans le journal d'audit combien de mails l'appli envoie chaque jour.
  - **success:** Après trois mails envoyés et un refusé aujourd'hui, l'onglet « Journal d'audit » affiche pour ce jour 3 envoyés et 1 refusé, à côté de la limite de 500, ainsi que les 30 derniers jours. Un admin d'UL n'y a pas accès.
- **CAP-10**
  - **intent:** Le testeur reçoit les mails déclenchés par une action en preview et en dev, sans qu'aucun vrai destinataire soit joint.
  - **success:** En preview, valider une réservation envoie un mail à `jeannoel.durand@croix-rouge.fr` et à personne d'autre, avec le nombre de destinataires prévus. Si tous ont coupé la catégorie, rien ne part. Exécuter les tâches planifiées en preview ou en dev n'envoie aucun mail.

## Constraints

- Le catalogue `notification-catalog.md` fait foi : chaque notification, existante ou nouvelle, porte une et une seule catégorie, et une notification sans catégorie ne compile pas.
- Les nouvelles notifications partent sur les trois canaux : appli, push et mail.
- Un échec d'envoi ne fait jamais échouer ni attendre l'action de l'utilisateur, ne bloque ni l'appli ni le push, et sa cause est journalisée sans l'adresse du destinataire.
- Gmail refuse les envois au-delà d'environ 500 mails par jour, pendant 1 à 24 heures. Les alertes calculées chaque jour sont regroupées (un mail par personne, UL et sujet), et un mail refusé n'est pas renvoyé en boucle.
- Un vrai destinataire n'est joint que depuis la production. Les bases de preview et de démo contiennent les vraies adresses : preview et dev n'écrivent qu'à `jeannoel.durand@croix-rouge.fr`, le mode démo et les tests automatiques n'envoient rien.
- Un environnement non reconnu se comporte comme une preview, jamais comme la production.
- Un mail ne contient que le type de notification, le véhicule, les dates, les articles de stock, des nombres et le lien (règles au catalogue). Jamais de nom de personne, de montant, de motif ni de texte saisi librement.
- Un contrôle automatique quotidien est seul à constater l'expiration des papiers et à démarrer les 14 jours. Ouvrir l'appli ne démarre ni ne décale rien.
- Un compte INACTIF ou GUEST ne reçoit aucun mail, même s'il est nommé destinataire.
- Chaque destinataire reçoit son propre mail : aucune adresse n'est visible d'un autre.
- Le secret du compte Gmail vit dans les variables d'environnement, jamais dans le dépôt ni en base. Sans lui, l'appli et le push fonctionnent comme aujourd'hui.
- Les noms de véhicule et d'article sont échappés dans le mail.
- Mails et réglages en français ; réglages utilisables sur téléphone, en clair et en sombre.

## Non-goals

- Régler le push ou les notifications de l'appli par catégorie.
- Lire ou traiter les réponses reçues sur `crf.martine@gmail.com`.
- Envoyer des annonces ou des mails rédigés à la main depuis l'appli.
- Joindre des fichiers (PDF de note de frais, rapport d'incident) aux mails.
- Changer les destinataires ou les textes des 24 notifications existantes dans l'appli et le push.
- Les cas examinés et écartés, listés en fin de catalogue.

## Success signal

- En production, un responsable qui n'a jamais activé le push reçoit le mail d'une demande de réservation, clique, se connecte et la valide ; le chauffeur reçoit « Réservation validée ». Le chauffeur coupe « Réservations » depuis le bas de ce mail : la validation suivante lui parvient dans l'appli, plus par mail.

## Assumptions

- Les seuils des rappels (veille, 3 jours, 48 heures, 7 jours) sont ceux du catalogue, communs à toutes les UL.
- Un chauffeur en période de grâce à la mise en service reçoit N30 et N31 si leur seuil est franchi ensuite.
- Un contrôle dont le rendez-vous est déjà fixé ne déclenche pas l'alerte « sous 30 jours », mais déclenche celle de dépassement.
- En preview et en dev, une notification donne un seul mail de test, quel que soit le nombre de destinataires ; son lien de désinscription vise le premier d'entre eux.
- Le compteur couvre l'environnement où il est affiché : les mails de preview comptent dans la limite Gmail, pas dans le compteur de production.
- Le réglage suit le compte, toutes UL confondues.
- Les mails indiquent que les réponses ne sont pas lues.
- Une vérification quotidienne, le matin, suffit pour les rappels et retards.
