# Catalogue des notifications

Destinataires : toujours ceux de l'UL du véhicule, de la note, du stock ou du rapport. « Admins » = ADMIN et SUPER_ADMIN de l'UL. Pour un véhicule propre d'une DT, tout envoi par rôle va aux porteurs du rôle DT.

## Catégories de mail

| Catégorie | Visible dans les réglages de |
|---|---|
| Réservations | tous |
| Notes de frais | tous |
| Papiers | CHVL, CHVPSP |
| Véhicules | ADMIN, SUPER_ADMIN, PRESIDENT, RESP_VEHICULE, DT |
| Missions | ADMIN, SUPER_ADMIN, RESP_MISSION |
| Inventaire | ADMIN, SUPER_ADMIN, RESP_INVENTAIRE |

Une catégorie est montrée si un rôle de l'utilisateur, dans n'importe laquelle de ses UL, y donne droit.

## Destinataires des mails

Les colonnes « Destinataires » plus bas valent pour l'appli et le push. Le mail d'une notification adressée à des rôles ne part qu'au responsable de la fonction ; si l'UL n'en a pas, au rang suivant. Les personnes nommées (chauffeur, demandeur, assigné) reçoivent toujours le leur.

| Fonction | Notifications | Mail à | À défaut | En dernier recours |
|---|---|---|---|---|
| Véhicules et réservations | N1, N2, N14 à N19, N21, N22, N28, N33, N34, N36 à N38, N43, N44 | RESP_VEHICULE | PRESIDENT | Admins |
| Missions | N23, N41 | RESP_MISSION | Admins | |
| Inventaire | N24 | RESP_INVENTAIRE | Admins | |
| Note de frais à valider | N7, N39 | RESPO | PRESIDENT | ADMIN |
| Note de frais, étape du président | N8, N39 | PRESIDENT | ADMIN | |
| Note de frais à payer | N9, N39 | TRESORIER | PRESIDENT et ADMIN, par un mail à part (N40) | |

Un responsable désigné suffit, même s'il est l'auteur de l'action ou a coupé ses mails : le rang suivant ne reçoit rien. Pour les notes de frais, un super admin qui n'est pas aussi admin n'est jamais remplaçant ; un admin relaie l'alerte, même s'il ne peut pas valider. Exception : l'auteur d'une note de frais, qui ne peut pas valider la sienne.

## Contenu des mails

Un mail contient le type de notification, une phrase neutre et un lien vers l'appli.

| Autorisé | Interdit |
|---|---|
| Nom du véhicule, dates de réservation, échéances | Nom ou adresse d'une personne (demandeur, chauffeur, auteur, contact) |
| Articles de stock, nombres d'éléments | Montant, motif de refus, motif de réservation |
| État de la demande (validée, refusée, à payer) | Texte libre : problème décrit, titre de tâche, nom de mission |
| | Nature d'un incident de mission |

Exemples :

| N° | Mail |
|---|---|
| N1 | Une demande de réservation de VL 18, du 05/01/2027 au 06/01/2027, attend une validation. |
| N12 | Votre note de frais a été refusée. Le motif est dans l'appli. |
| N16 | Un incident a été signalé au retour de VL 18. |
| N20 | Une tâche du suivi technique vous a été attribuée. |
| N23 | Un incident de mission a été déclaré. |
| N41 | Un nouveau rapport de mission a été enregistré. Le détail est dans l'appli. |
| N43 | La vérification mécanique mensuelle de VL 18 signale un ou plusieurs problèmes. Le détail est dans l'appli. |
| N44 | La vérification mécanique mensuelle de VL 18 n'a pas été effectuée au retour. |

Les colonnes ci-dessous décrivent la notification de l'appli et du push, dont le texte ne change pas.

## Existantes (24)

| N° | Notification | Déclencheur | Destinataires | Catégorie |
|---|---|---|---|---|
| N1 | Nouvelle demande de réservation | Réservation créée en attente | Admins, PRESIDENT, CADRE, RESP_VEHICULE | Réservations |
| N2 | Nouvelle réservation récurrente | Série créée en attente (un envoi par série) | Comme N1 | Réservations |
| N3 | Réservation validée | Validation par un tiers | Chauffeur | Réservations |
| N4 | Réservations récurrentes validées | Validation d'une série par un tiers | Chauffeur | Réservations |
| N5 | Réservation annulée | Suppression par un tiers, réservation non terminée | Chauffeur | Réservations |
| N6 | Réservation annulée (série) | Suppression par un tiers des occurrences futures | Chauffeur | Réservations |
| N7 | Note de frais à valider | Soumission | RESPO, PRESIDENT | Notes de frais |
| N8 | Note de frais à valider (président) | Validation par le responsable d'activité | PRESIDENT | Notes de frais |
| N9 | Note de frais à payer | Validation par le président | TRESORIER | Notes de frais |
| N10 | Note validée par le responsable | Validation par le responsable d'activité | Demandeur | Notes de frais |
| N11 | Note de frais validée | Validation par le président | Demandeur | Notes de frais |
| N12 | Note de frais refusée | Refus, motif inclus | Demandeur | Notes de frais |
| N13 | Note de frais payée | Paiement | Demandeur | Notes de frais |
| N14 | Données incorrectes | Kilométrage ou niveau corrigé à la prise | PRESIDENT, RESP_VEHICULE, Admins | Véhicules |
| N15 | Incident signalé à la prise | État « Dégradé » ou « Problème signalé » | PRESIDENT, RESP_VEHICULE | Véhicules |
| N16 | Incident signalé au retour | État « Problème signalé » ou texte d'incident | PRESIDENT, RESP_VEHICULE | Véhicules |
| N17 | Accident, amende flash ou incident déclaré | Déclaration envoyée (anonyme) | PRESIDENT, RESP_VEHICULE | Véhicules |
| N18 | Mise à jour du véhicule | Kilométrage ou niveau modifié à la main | Admins, RESP_VEHICULE | Véhicules |
| N19 | Utilisation suspecte | Véhicule connecté déplacé de plus de 2 km sans emprunt (contrôle de nuit) | Admins, RESP_VEHICULE | Véhicules |
| N20 | Nouvelle tâche attribuée | Ajout comme assigné d'une tâche du suivi technique | Nouveaux assignés | Véhicules |
| N21 | Désinfection bientôt due | 14 jours avant l'échéance (contrôle du matin) | Admins, RESP_VEHICULE, CHVPSP | Véhicules |
| N22 | Désinfection dépassée | Échéance dépassée (contrôle du matin) | Admins, RESP_VEHICULE, CHVPSP | Véhicules |
| N23 | Incident déclaré (mission) | Case d'incident cochée : accident bénévole, ACR, hémorragie, prise en charge complexe, suivi nécessaire | RESP_MISSION | Missions |
| N24 | Inventaire : alertes du jour | Lots périmés ou à moins d'un mois, produits sous le minimum (résumé par UL) | Admins, RESP_INVENTAIRE | Inventaire |

L'auteur de l'action est exclu, sauf N1 et N2 où il n'est pas valideur.

## Nouvelles (17)

| N° | Notification | Déclencheur | Destinataires | Catégorie |
|---|---|---|---|---|
| N25 | Réservation faite à votre nom | Un responsable crée une réservation ou une série pour un chauffeur, ou le désigne sur une réservation existante | Chauffeur désigné | Réservations |
| N26 | Réservation modifiée | Un tiers change les dates ou le motif ; la notification dit si elle est repassée en attente | Chauffeur | Réservations |
| N27 | Réservation retirée | Un tiers remplace le chauffeur ou le retire | Ancien chauffeur | Réservations |
| N28 | Réservation à revalider | Un changement de dates remet la réservation en attente | Comme N1, auteur exclu | Réservations |
| N29 | Papiers à faire revalider | Validation expirée ; annonce la date de blocage | Chauffeur | Papiers |
| N30 | Papiers : blocage dans 3 jours | 3 jours avant le blocage | Chauffeur | Papiers |
| N31 | Emprunt bloqué | Jour du blocage | Chauffeur | Papiers |
| N32 | Papiers validés | Validation des papiers | Chauffeur | Papiers |
| N33 | Contrôles à prévoir | CT, pollution ou révision dus sous 30 jours (résumé par UL) | Admins, RESP_VEHICULE | Véhicules |
| N34 | Contrôles dépassés | CT, pollution ou révision dépassés, kilométrage de révision compris (même résumé que N33) | Admins, RESP_VEHICULE | Véhicules |
| N35 | Tâche pour demain | Veille de l'échéance d'une tâche non terminée | Assignés | Véhicules |
| N36 | Rendez-vous garage demain | Veille d'un rendez-vous de contrôle ; s'il a une tâche liée avec assignés, seul N35 part | Admins, RESP_VEHICULE | Véhicules |
| N37 | Véhicule non rendu | Réservation terminée, véhicule toujours sorti par ce chauffeur | Chauffeur, RESP_VEHICULE | Réservations |
| N38 | Demande de réservation sans réponse | En attente depuis 48 heures, ou début le lendemain | Comme N1 | Réservations |
| N39 | Note de frais en attente | 7 jours à la même étape | Acteurs de l'étape (N7, N8 ou N9) | Notes de frais |
| N40 | Note de frais en attente : trésorier à définir | Note à payer dans une UL sans trésorier : à la validation (mail seul, validateur compris), puis un rappel à 7 jours (appli, push et mail) | PRESIDENT et ADMIN (pas SUPER_ADMIN) | Notes de frais |
| N41 | Nouveau rapport de mission | Création d'un compte rendu de mission sans case d'incident (formulaire connecté ou QR code d'UL ; si une case d'incident est cochée, seul N23 part) | RESP_MISSION | Missions |
| N43 | Vérification mécanique : problème signalé | Soumission d'une vérification mécanique mensuelle comportant au moins un point « Problème corrigé » ou « Problème non corrigé » | PRESIDENT, RESP_VEHICULE | Véhicules |
| N44 | Vérification mécanique non effectuée | Esquive au retour d'une vérification mécanique mensuelle due (avec motif) | PRESIDENT, RESP_VEHICULE | Véhicules |

La désinfection reste portée par N21 et N22 : N33 et N34 ne la reprennent pas.

## Cas examinés et écartés

| Cas | Raison |
|---|---|
| Connexion d'un véhicule en échec (compte constructeur) | Visible sur la fiche ; à revoir si les coupures durent sans être vues |
| Nouveau compte sans rôle après sa première connexion | Pas demandé ; utile si des comptes restent bloqués faute de rôle |
| Uniforme non rendu | Aucune date de retour prévue dans les données |
| Tâche en retard | N35 et la vue d'ensemble du suivi technique suffisent |
| Chaque prise ou retour sans problème | Trop fréquent, aucune action attendue |
