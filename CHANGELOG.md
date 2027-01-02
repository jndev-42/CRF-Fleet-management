# Changelog

## [5.87.0] — 2 janvier 2027

> Cette version nécessite une mise à jour de la base de données avant sa mise en ligne.

### Ajouté

- Sur la création ou la modification d'un véhicule, les gestionnaires peuvent activer l'option « Vérification mécanique mensuelle » (désactivée par défaut).
- Lorsque cette option est activée, un message prévient le chauffeur au premier emprunt du mois (depuis la fiche véhicule ou par QR code) qu'une checklist de vérifications mécaniques est attendue. Il peut la réaliser au départ, pendant la sortie ou au retour, avec trois états par point (OK, Problème corrigé, Problème non corrigé) et une précision obligatoire en cas de problème.
- Au retour, si la vérification n'a pas encore été faite, le chauffeur peut l'esquiver en cochant « Je ne fais pas la vérification demandée » avec un motif obligatoire ; la vérification reste alors demandée au prochain emprunt du mois jusqu'à sa réalisation effective.
- Une carte « Vérification mécanique » apparaît sur la fiche du véhicule et ouvre l'historique complet des vérifications (réalisées ou esquivées). Le statut et le détail sont aussi consultables sur chaque trajet et dans le carnet de bord complet, où le filtre « À vérifier » inclut les problèmes non corrigés et les vérifications non effectuées.
- Dans la vue « Tableau » de la page « Véhicules », la colonne « Dernière vérif. méca. » affiche la date de la dernière vérification mécanique effectuée pour chaque véhicule (triable et exportable en CSV).
- En cas de problème signalé ou de vérification non effectuée, une notification (appli, push et mail dans la catégorie « Véhicules ») prévient les responsables véhicule. Aucun envoi n'a lieu lorsque tous les points sont OK.

## [5.86.0] — 1 janvier 2027

### Ajouté

- Super admin : dans « Administration → Journal d'audit », le bouton « M'envoyer un mail de test » envoie un mail à votre adresse et affiche tout de suite la réponse de Gmail (accepté, ou la cause du refus).
- Super admin : une notification apparaît dans la cloche quand des mails sont refusés ou quand l'envoi est interrompu (mot de passe refusé, limite quotidienne atteinte, Gmail injoignable), une fois par jour au plus pour chaque cas.

## [5.85.0] — 31 décembre 2026

### Ajouté

- Dans « Administration → Utilisateurs », vous pouvez désormais choisir le nombre de lignes affichées par page (5, 10, 15, 20 ou 50, avec 10 lignes par défaut) depuis le pied du tableau. Le choix reste actif avec la recherche et les filtres par UL.

## [5.84.0] — 31 décembre 2026

### Modifié

- Martine adopte la charte graphique de la Croix-Rouge française : logo officiel, polices et couleurs de la charte, titres surlignés. Tous les écrans sont refaits, sur ordinateur comme sur téléphone, en mode clair et en mode sombre.
- Les emojis disparaissent des écrans, des notifications et des mails. Des icônes dessinées dans le même style les remplacent, et chaque statut s'affiche avec une icône et un mot.
- Page « Véhicules » : les compteurs (Tous, Disponibles, En mission, Maintenance) servent maintenant de filtres. Cliquez sur l'un d'eux pour n'afficher que ces véhicules.
- Fiche véhicule : l'action principale (prendre ou rendre le véhicule) et la déclaration d'incident restent visibles. L'historique des incidents, la maintenance, la modification, la checklist et la suppression sont regroupés dans « Plus d'actions ».
- Planning des véhicules : les couleurs changent, chaque barre porte une icône, et les réservations en attente se distinguent des réservations validées.
- Les thèmes de saison (Vendanges, Halloween, Noël) sont conservés et redessinés : ils changent le fond, la couleur des titres, la guirlande et le décor des marges, sans toucher aux boutons ni aux statuts.
- Le QR code d'un véhicule porte le logo officiel au-dessus du code, et non plus au centre. Ceux des UL, des stocks et des uniformes le gardent au centre. Les QR codes déjà imprimés restent valables.
- Inventaire : un article sous son seuil affiche la mention « Stock faible », aussi sur la page ouverte par QR code.
- Page « Aide » : les contacts sont affichés en premier.
- Jauges de carburant et de batterie en couleurs : vert à partir de la moitié, orange entre le quart et la moitié, rouge en dessous.
- Le bouton pour signaler un incident est rouge partout.
- Véhicules : les compteurs et l'icône de chaque carte prennent la couleur du statut (vert disponible, violet en mission, rouge en maintenance).
- Fiche véhicule : la carte d'une échéance (entretien, désinfection) est verte, orange si elle approche, rouge si elle est dépassée.
- Inventaire : la quantité s'affiche en vert, en orange quand le stock est faible, en rouge quand il est épuisé.
- Statistiques : les graphiques sont en couleurs.
- Martine a sa propre icône : une fiche marquée d'un « M » sur fond rouge Croix-Rouge, dans l'onglet du navigateur, sur l'écran d'accueil du téléphone et dans les notifications. Si l'appli est déjà installée sur votre téléphone, l'ancienne icône peut rester affichée jusqu'à une réinstallation.

### Corrigé

- Sur téléphone, les boutons flottants ne recouvrent plus « Déconnexion » dans le menu.
- Sur téléphone, le haut des fenêtres (prendre ou rendre un véhicule, réserver…) reste toujours accessible. Le titre et le bouton « Fermer » restent visibles quand vous faites défiler.
- Sur téléphone, la fenêtre de réservation et les filtres des statistiques ne dépassent plus de l'écran.
- Le titre « Statistiques » ne perd plus sa dernière lettre à la ligne sur l'onglet « Frais ».
- Les montants, les consommations et les tailles de photos s'affichent avec une virgule (584,56 €). Les dates des papiers, des missions et de l'inventaire s'affichent dans l'ordre jour/mois/année.
- Notes de frais : les adresses mail ne sont plus coupées au milieu d'un mot, et les boutons d'action restent visibles sur tablette.
- Sur les petits téléphones, le nom de l'UL s'affiche en entier en haut de l'écran.
- Guide de bienvenue : « Passer » ne recouvre plus les points de progression.

## [5.83.0] — 31 décembre 2026

### ✨ Ajouté

- Dans « Administration → Utilisateurs », trois filtres au-dessus du tableau : « Tous les utilisateurs », « Seulement mon UL » (les personnes rattachées à votre unité) et « Utilisateurs sans UL » (les comptes à rattacher). Ils se combinent avec la recherche.
- Les personnes qui valident les papiers des chauffeurs de leur unité peuvent désormais annuler cette vérification, avec le bouton « Annuler la vérification ». Le chauffeur passe aussitôt en période de grâce : il peut encore emprunter pendant 14 jours, puis il est bloqué si ses papiers ne sont pas revalidés. Il est prévenu tout de suite, dans l'appli, par notification push et par mail, avec la date de blocage.

## [5.82.0] — 31 décembre 2026

### ✨ Ajouté

- Au retour d'un véhicule dont la désinfection est suivie, « Quel niveau choisir ? », sous le type de désinfection, explique chaque niveau, quand il est attendu et ce qu'il faut nettoyer, avec des consignes propres aux VPSP et aux autres véhicules. L'aide est disponible depuis la fiche du véhicule comme par QR code.

### 🔧 Modifié

- La désinfection « Complète » s'appelle désormais « Complète (quotidienne) ». Elle est aussi proposée au retour des VPSP, à côté de « Simple » et « Pas de désinf », et ne repousse pas leur prochaine échéance.
- La désinfection périodique d'un VPSP, faite par la mission « 🧴 Désinfection », s'affiche désormais « 📅 Trimestrielle » au lieu de « ✨ Complète », y compris pour les désinfections déjà enregistrées.
- Le type de désinfection n'est plus rempli d'avance avec « Simple » : la personne qui rend le véhicule choisit ce qu'elle a réellement fait.
- La fiche du véhicule, l'historique des désinfections et le carnet de bord affichent maintenant les mêmes libellés.

## [5.81.0] — 27 décembre 2026

### ✨ Ajouté

- À chaque création d'un rapport de mission (Réseaux, DPS ou PAPS, depuis l'appli ou le QR code de l'unité locale), les responsables mission de l'unité reçoivent désormais une notification dans l'appli, une notification push et un mail neutre renvoyant vers le rapport (ou les admins par mail s'il n'y a pas de responsable mission). Si un incident est déclaré dès la création, seule l'alerte d'incident est envoyée pour éviter tout doublon.

## [5.80.0] — 23 décembre 2026

### ✨ Ajouté

- Chaque Unité Locale peut désormais activer ou désactiver indépendamment les quatre modules optionnels — Notes de frais, Missions, Inventaire et Uniformes — depuis « Administration → Unités Locales » (modification d'une UL). La partie Véhicules reste toujours active et obligatoire, et tous les modules sont activés par défaut pour les UL existantes comme pour les nouvelles.
- Lorsqu'un module est désactivé pour une UL, il disparaît immédiatement de la navigation et de la visite guidée (l'onglet « Frais » disparaît également des Statistiques lorsque Notes de frais est désactivé), l'accès direct aux pages redirige vers Véhicules, et les QR codes publics associés indiquent que la fonctionnalité est désactivée pour cette UL.
- Pour les comptes rattachés à plusieurs Unités Locales, la navigation et les accès s'actualisent immédiatement lors du changement d'UL active, sans reconnexion.
- Désactiver un module n'efface ni ne modifie aucune donnée existante : tout redevient consultable dès sa réactivation.

## [5.79.0] — 23 décembre 2026

### ✨ Ajouté

- Les notifications arrivent aussi par mail, en plus de l'appli et des notifications push : demandes et réponses de réservation, notes de frais, alertes véhicule, tâches du suivi technique, incidents de mission et alertes d'inventaire. Pas besoin d'avoir activé les notifications sur un appareil pour être prévenu.
- Pour ne pas encombrer les boîtes, une alerte ou une demande ne part par mail qu'au responsable concerné : responsable véhicule (véhicules et réservations), responsable mission, responsable inventaire, responsable d'activité, président ou trésorier (notes de frais). Si l'unité n'en a pas, le mail va au président pour les véhicules, les réservations et les notes de frais (aux admins s'il n'y a pas de président), et aux admins pour les missions et l'inventaire. Dans l'appli et par notification push, les mêmes personnes qu'avant restent prévenues.
- Quand une note de frais attend son paiement et que l'unité n'a pas de trésorier, le président et les admins reçoivent un mail qui leur demande d'en définir un, puis un rappel si elle attend toujours 7 jours plus tard.
- Ces mails restent neutres : ils disent ce qui se passe et pour quel véhicule, sans nom, montant ni motif. Le bouton « Ouvrir dans Martine » mène à la page concernée, où se trouve le détail.
- Vous choisissez les mails que vous recevez : dans la cloche, « Réglages des mails » permet de tout couper ou de choisir par sujet (réservations, notes de frais, papiers, véhicules, missions, inventaire, selon vos rôles). Sans réglage, vous recevez tout. Ces choix valent pour votre compte sur tous vos appareils et ne changent ni les notifications de l'appli, ni les notifications push.
- En bas de chaque mail, un lien permet de ne plus recevoir ce type de mails, ou aucun, sans se connecter. Rien ne change tant que vous n'avez pas confirmé.
- Les super admins voient, en haut du « Journal d'audit », combien de mails l'appli a envoyés et combien ont été refusés, aujourd'hui et sur les 30 derniers jours, à côté de la limite d'environ 500 mails par jour.
- Un chauffeur est désormais prévenu, dans l'appli, par notification push et par mail, quand quelqu'un d'autre fait une réservation ou une série à son nom, change les dates ou le motif de sa réservation, ou désigne un autre chauffeur à sa place. Le message précise si la réservation est validée ou en attente.
- Quand un changement de dates remet en attente une réservation déjà validée, les responsables qui valident les réservations sont prévenus qu'elle est à revalider.
- Un chauffeur est prévenu, dans l'appli, par notification push et par mail, quand ses papiers sont à faire revalider, avec la date à partir de laquelle il ne pourra plus emprunter de véhicule. Un rappel arrive trois jours avant, puis un message le jour du blocage. Un message confirme aussi la validation de ses papiers.
- Les admins et les responsables véhicule reçoivent le matin un seul résumé des contrôles techniques, contrôles pollution et révisions à prévoir sous 30 jours ou dépassés, dans l'appli et par notification push. Chaque contrôle y figure une fois quand il approche, sauf si son rendez-vous est déjà fixé, puis une fois s'il est dépassé. Pour un véhicule de la Direction Territoriale, c'est l'unité locale à qui il est attribué qui est prévenue, sinon la Direction Territoriale.
- Des rappels arrivent aussi le matin, une seule fois par échéance, dans l'appli et par notification push, et par mail au responsable concerné :
  - la veille, aux personnes chargées d'une tâche du suivi technique qui n'est pas terminée ;
  - la veille d'un rendez-vous garage, aux admins et aux responsables véhicule, sauf si une tâche liée au rendez-vous est déjà confiée à quelqu'un, qui est alors seul prévenu ;
  - au conducteur et aux responsables véhicule, quand une réservation validée est terminée et que le retour du véhicule n'est pas enregistré ;
  - à ceux qui valident les réservations, quand une demande attend depuis 48 heures ou commence le lendemain ;
  - à ceux qui doivent valider ou payer une note de frais, quand elle attend leur action depuis 7 jours.

### 🔧 Modifié

- Quand plusieurs désinfections d'une même unité sont à signaler le même matin, elles arrivent en un seul message au lieu d'un par véhicule.
- L'expiration des papiers d'un chauffeur est désormais constatée chaque matin, et non plus quand il ouvre l'appli : les 14 jours pour les faire revalider démarrent à ce moment-là, même s'il ne se connecte pas. Un chauffeur déjà dans ce délai ou déjà bloqué garde sa date de blocage.

## [5.78.0] — 23 décembre 2026

### ✨ Ajouté

- Nouvelle vue « ⚠️ Points d'attention » dans Véhicules, pour les responsables véhicule, les admins et la Direction Territoriale : elle réunit, véhicule par véhicule et du plus au moins urgent, les contrôles dépassés, les déclarations d'incident dont le dossier n'est pas clos, les contrôles à faire sous 30 jours et ceux dont aucune date n'est connue. Le bouton indique le nombre de véhicules concernés.
- Chaque point montre l'essentiel : échéance et retard, kilomètres restants avant une révision, date du rendez-vous s'il est fixé, lieu de l'incident, état de son dossier et accès au rapport PDF. L'en-tête d'un véhicule ouvre sa fiche.
- Quand la Direction Territoriale est active, la vue couvre ses propres véhicules et ceux de toutes ses unités locales. Un filtre la limite à une unité locale ou aux véhicules de la DT ; il reste en place quand on recharge ou partage la page.

### 🔧 Modifié

- Deux véhicules ne peuvent plus porter le même nom à une espace près : les espaces au début et à la fin du nom sont retirées à la création comme au renommage.

## [5.77.0] — 23 décembre 2026

### ✨ Ajouté

- Nouveau carnet de bord pour chaque véhicule : le bouton « 📖 Carnet de bord », dans « Historique des sorties » de la fiche, ouvre la liste de toutes les sorties du véhicule, de la plus récente à la plus ancienne. Choisir une sortie affiche son détail complet : départ et retour côte à côte (kilométrage, carburant, état, propreté, place), points de checklist cochés ou non, désinfection, commentaires et photos. Le carnet se consulte aussi sur téléphone et ne modifie rien.
- Les rapports d'incident y figurent : sous leur sortie s'ils y sont liés, avec l'accès au rapport PDF ; sinon à côté de la sortie la plus proche dans le temps, avec la mention « Non lié » et l'écart (par exemple « 37 h après le retour du 6 déc. »). Les rapports non terminés sont signalés « Brouillon ».
- Les entretiens (contrôle technique, révision, contrôle pollution) et les immobilisations y apparaissent à leur date, entre les sorties.
- Le carnet se limite à une période (30 jours, 3 mois par défaut, 12 mois, tout l'historique ou des dates au choix) et peut n'afficher que les sorties avec incident, les sorties à vérifier (point de checklist non coché, problème signalé, incident noté au retour ou photo manquante), les désinfections ou l'entretien. Ces choix restent en place quand on recharge ou partage la page.
- Il est réservé aux responsables véhicule et aux admins de l'unité locale, ainsi qu'à la Direction Territoriale, pour les véhicules qu'ils gèrent.
- À chaque prise et à chaque retour, depuis la fiche ou par QR code, l'intitulé des points de checklist est désormais conservé tel qu'il était : renommer ou supprimer un point ne fait plus perdre la trace de ce que le chauffeur a vérifié. Les sorties déjà enregistrées ne sont pas modifiées.

## [5.76.0] — 22 décembre 2026

### ✨ Ajouté

- Sur un rapport de mission (formulaire classique ou par QR code d'unité locale), l'étape « Équipage » permet désormais de renseigner plusieurs véhicules et plusieurs chauffeurs : chacun s'ajoute sans doublon et se retire individuellement, tout en laissant possible de n'en renseigner aucun ou un seul.
- La fiche détail d'un rapport de mission affiche tous les véhicules et chauffeurs renseignés (« Véhicule » / « Véhicules » et « Chauffeur » / « Chauffeurs » selon le nombre, masqués s'il n'y en a aucun), et l'historique des modifications trace désormais les ajouts, retraits et changements sur ces listes.

### 🔧 Modifié

- Sur un rapport de mission, le filtrage des chauffeurs aux seuls titulaires CHVPSP s'applique uniquement lorsque tous les véhicules sélectionnés sont des VPSP ; dès qu'un autre véhicule est ajouté (ou qu'aucun véhicule n'est sélectionné), tous les chauffeurs redeviennent proposables.
- Les étapes « Matériel » et « Oxygène » ne sont masquées que lorsque tous les véhicules sélectionnés sont externes ; elles restent affichées dès qu'un véhicule interne est présent ou qu'aucun véhicule n'est choisi.

## [5.75.0] — 22 décembre 2026

### ✨ Ajouté

- Au retour d'un véhicule dont la désinfection est suivie (VPSP ou autre véhicule), depuis la fiche ou par QR code, le type de désinfection propose désormais « 🚫 Pas de désinf » : le numéro de lot n'est alors plus demandé, le trajet affiche « 🚫 Pas de désinf. » et ce retour n'apparaît pas dans l'historique des désinfections.

### 🔧 Modifié

- Il n'existe plus que deux types de désinfection : « 🧼 Simple » et « ✨ Complète ». Dans l'historique des désinfections, une mission « Désinfection » d'un VPSP s'affiche désormais « ✨ Complète » au lieu de « 📅 Trimestrielle », et les trajets d'une mission « Désinfection » rendue portent désormais le badge « ✨ Désinf. complète ».
- Au retour d'un VPSP, seuls « Simple » et « Pas de désinf » sont proposés : la désinfection complète d'un VPSP se fait par la mission « 🧴 Désinfection », comme le rappelle une aide sous le choix. Les autres véhicules gardent le choix entre simple et complète.

## [5.74.0] — 21 décembre 2026

### ✨ Ajouté

- Lors de l'ajout d'un véhicule, on peut désormais renseigner directement son VIN (numéro de châssis) : un champ « VIN » facultatif apparaît dans la fenêtre « Ajouter un véhicule », sous les informations d'identification. Le VIN saisi s'affiche aussitôt dans la carte « Identification » de la fiche du véhicule et dans la colonne « VIN » de la vue tableau. Laissé vide, le véhicule est créé sans VIN, qui reste modifiable plus tard depuis « Éditer l'identification ».

## [5.73.1] — 21 décembre 2026

### 🐛 Corrigé

- Sur les versions de test (preview), qui tournent sur une copie de la base réelle, les comptes de test (Super Admin, Admin, Président, Chauffeur…) sont désormais rattachés à la vraie unité locale Paris 18 et retrouvent exactement leurs rôles, au lieu d'être rattachés à une unité introuvable. Les fausses notes de frais de démonstration ne sont plus ajoutées.

## [5.73.0] — 21 décembre 2026

### ✨ Ajouté

- Sur une version de test (preview) qui tourne sur une copie de la base réelle, l'écran de connexion propose désormais « Se connecter avec un compte de la base » : on cherche un compte @croix-rouge.fr par son nom ou son email, puis on entre en un clic à sa place, sans mot de passe ni compte Google. On retrouve exactement ses droits, ses unités locales et sa DT ; un compte inactif reste bloqué. Pour changer de compte, il suffit de se déconnecter. Les boutons des comptes de test restent disponibles juste en dessous.
- Cette connexion n'existe jamais sur le site officiel, ni sur une version de test qui serait branchée sur la base réelle elle-même.

## [5.72.0] — 21 décembre 2026

### ✨ Ajouté

- Un VPSP peut désormais, lui aussi, demander le suivi de la désinfection à chaque retour : dans la création et la modification d'un VPSP, la case « 🧴 Activer le suivi de la désinfection » apparaît sous le choix de la périodicité (« Désinfection tous les… »). Une fois cochée, chaque retour du véhicule (depuis la fiche ou par QR code) demande le numéro de lot et le type de désinfection (simple ou complète), comme pour les autres véhicules. Ces retours apparaissent dans l'historique des désinfections du VPSP, à côté des missions « Désinfection », et le badge « 🧴 Suivi désinf. » s'affiche sur sa fiche.
- Lors d'une désinfection faite au rendu d'un véhicule (VPSP ou autre véhicule avec le suivi activé), le responsable est désormais renseigné automatiquement : c'est la personne qui rend le véhicule. Il apparaît dans la colonne « Responsable » de l'historique des désinfections.
- Dans l'historique des désinfections, les désinfections issues d'une mission « Désinfection » affichent désormais le type « 📅 Trimestrielle », pour les distinguer des désinfections faites au rendu (simple ou complète).
- La désinfection périodique des VPSP ne change pas : seule une mission « Désinfection » repousse la prochaine échéance, et son retour ne demande pas en plus le type de désinfection.

> Cette version nécessite une mise à jour de la base de données avant sa mise en ligne.

## [5.71.0] — 21 décembre 2026

### ✨ Ajouté

- À sa première connexion, un compte @croix-rouge.fr qui n'a encore aucune unité locale est rattaché automatiquement à son arrondissement de Paris, sans attendre un administrateur : la page se rafraîchit et l'UL apparaît. Si l'UL n'existe pas encore, elle est créée. En cas d'échec, le compte reste sans UL et une ligne d'échec avec son motif apparaît dans le journal d'audit.

## [5.70.0] — 3 décembre 2026

### ✨ Ajouté

- Le bouton flottant en bas à droite de l'écran permet désormais, en plus de signaler un bug, de proposer une évolution : un choix « Bug » / « Demande d'évolution » apparaît en haut de la fenêtre. Un bug part comme avant, avec les traces techniques (console et réseau) et l'étiquette « bug ». Une demande d'évolution crée un ticket étiqueté « feature request », sans aucune trace technique.

## [5.69.1] — 3 décembre 2026

### 🐛 Corrigé

- Sur la fiche d'un véhicule, les cartes (kilométrage, batterie, stationnement, sorties, identification…) ne sont plus anormalement hautes : dans la carte « Identification », le libellé « Date de MEC (1ère immatriculation) » occupait toute la largeur et les valeurs (marque, modèle…) s'affichaient une lettre par ligne, ce qui étirait toute la rangée. Les libellés passent désormais à la ligne et les valeurs restent lisibles.

## [5.69.0] — 1 décembre 2026

### ✨ Ajouté

- Les responsables véhicules, les administrateurs et la DT peuvent afficher les véhicules en tableau, comme dans l'inventaire Excel : une ligne par véhicule avec UL (en Vue globale), indicatif, immatriculation, type, statut, prochains contrôle technique, contrôle pollution, révision et désinfection, marque, modèle, date de MEC, places, kilométrage, carburant et stationnement. Un clic sur un en-tête trie la colonne (un second clic inverse l'ordre, les cases vides restent en fin de liste), un clic sur une ligne ouvre la fiche du véhicule, et les échéances dépassées ou à moins de 30 jours sont signalées. La bascule « Cartes / Tableau » se trouve au-dessus de la liste, en Vue UL comme en Vue globale, avec les mêmes filtres. Sur téléphone, les véhicules restent affichés en cartes.
- En mode tableau, le bouton « Colonnes » permet de choisir les colonnes affichées (assurance, N° Série BAUS et VIN sont masqués d'office ; l'indicatif reste toujours visible) ; « Réinitialiser » revient à la sélection d'origine. Le choix est mémorisé sur votre compte.
- En mode tableau, « Exporter (CSV) » télécharge le tableau tel qu'il est affiché (mêmes véhicules filtrés, même ordre de tri, mêmes colonnes) dans un fichier qui s'ouvre directement dans Excel, accents et dates compris (`flotte-<UL>-<date>.csv`).
- La page Véhicules mémorise sur votre compte votre affichage préféré de la flotte (cartes ou tableau) et les colonnes que vous choisissez de voir : vous le retrouvez à chaque visite, sur n'importe quel ordinateur. Cette préférence prépare la vue tableau réservée aux responsables véhicules, aux administrateurs et à la DT.
- Pour les responsables véhicules, les administrateurs et la DT, la liste des véhicules transmet désormais la marque, le modèle, la date de MEC, le nombre de places, l'assurance, le N° Série BAUS (VPSP) et les prochaines échéances (contrôle technique, contrôle pollution, révision, désinfection), calculées comme dans Suivi technique › Contrôles. Les chauffeurs reçoivent la même liste qu'avant.

### 🔧 Modifié

- Sur ordinateur, les pages de l'application s'élargissent jusqu'à 1600 px au lieu de 1200 px : plus de place pour le tableau des véhicules et les autres listes.

## [5.68.0] — 1 décembre 2026

### ✨ Ajouté

- La fiche d'un véhicule affiche une carte « Identification » : marque, modèle, date de MEC (1ère immatriculation), nombre de places, assurance (« Tous risques » ou « Tiers »), VIN et, pour un VPSP uniquement, le N° Série BAUS. Ces informations se renseignent à l'ajout et à la modification du véhicule, ou directement depuis le crayon de la carte pour un gestionnaire. Le VIN d'un véhicule connecté (MyRenault…) reste géré par sa connexion.
- Le contrôle pollution est suivi : une case « Suivi du contrôle pollution » (cochée d'office pour un Utilitaire, un PCM ou un VPSP non électrique, activable sur tout autre véhicule sauf une remorque) fait apparaître son échéance sur la carte Entretien et dans Suivi technique › Contrôles, avec les compteurs, le rendez-vous garage et la tâche liée comme pour le contrôle technique. L'historique d'entretien accepte le passage « Contrôle pollution ».
- Un gestionnaire peut ajuster à la main la date du prochain contrôle technique ou du prochain contrôle pollution depuis le crayon de la carte Entretien. La date ajustée est signalée sur la carte et prévaut jusqu'à l'enregistrement du passage correspondant ; « Revenir au calcul automatique » rétablit la date calculée.
- Nouveau motif d'emprunt « Révision / Contrôle technique », proposé pour tous les véhicules, depuis la fiche du véhicule comme depuis le QR code. Au retour, une section « Opérations effectuées » permet de cocher « Contrôle technique », « Révision » et, si le contrôle pollution est suivi, « Contrôle pollution » : chaque opération cochée est ajoutée à l'historique d'entretien, datée du jour au kilométrage de retour, et les échéances se recalculent (une date ajustée à la main est remplacée). Ne rien cocher reste possible (rendez-vous reporté, simple dépôt).
- Quatre nouveaux types de véhicule : Minibus, Remorque, PCM (Poste de Commandement Mobile) et Quad. Ils se créent, se modifient et se filtrent sur la page Véhicules et dans la Vue globale comme les autres. La conduite reste inchangée : seul un VPSP exige le rôle CHVPSP, les autres types sont ouverts aux chauffeurs CHVL.
- Un porteur du rôle DT peut attribuer un véhicule de la DT à une unité locale de sa DT (« Attribution à une UL », sur la fiche du véhicule, dans la fenêtre de modification et sur les cartes de la page Véhicules), le réattribuer ou retirer l'attribution (« Aucune (géré par la DT) »). Le véhicule reste un véhicule de la DT, marqué « Attribué à l'UL … » sur son tableau de bord.
- L'unité locale attributaire retrouve le véhicule sur sa page Véhicules, dans son calendrier et dans son suivi technique (contrôles, tâches, dossiers), marqué « Attribué par la DT » : elle l'emprunte, le réserve, le modifie, gère son entretien, ses documents, sa photo et ses incidents comme ses propres véhicules, avec ses propres règles d'emprunt (seuil de carburant au retour). Seule la DT peut le supprimer ou changer son attribution ; en Vue globale, le véhicule n'apparaît qu'une fois.
- Le parc de la DT 75 est repris de l'inventaire tenu jusqu'ici dans un classeur à part : les véhicules existants prennent leur indicatif officiel et leurs informations (marque, modèle, date de MEC, places, assurance, N° Série BAUS, VIN), sans perdre leurs notes ni leur lieu de stationnement ; les véhicules de la DT qui manquaient sont ajoutés, le VPSP 753 confié à Paris 15 et le VPSP 754 à Paris 7 ; les échéances de contrôle technique et de contrôle pollution sont reprises, sauf quand une date plus récente est déjà connue dans l'application.

### 🔧 Modifié

- « Nom du véhicule » devient « Indicatif » dans les fenêtres d'ajout et de modification. Renommer un véhicule renomme aussi son emplacement dans l'inventaire.
- Un véhicule dont le type n'est pas reconnu demande de choisir un type à la prochaine modification.
- Le prochain contrôle technique tient compte du type : aucun pour une remorque, 5 ans puis tous les 3 ans pour une moto ou un quad, chaque année pour un VPSP, 4 ans puis tous les 2 ans pour les autres.

## [5.67.0] — 1 décembre 2026

### ✨ Ajouté

- Les véhicules propres d'une DT peuvent être empruntés et réservés par tout chauffeur éligible (CHVL ou CHVPSP, papiers à jour), quelle que soit son unité locale, avec les mêmes règles qu'un véhicule de son unité locale. Depuis la « Vue globale », les boutons « Emprunter » et « Réserver » sont actifs pour ces véhicules ; ceux des autres unités locales restent en consultation.
- Les demandes de réservation d'un véhicule de la DT sont validées par les porteurs du rôle DT de cette DT, avec la DT active, depuis la fiche du véhicule ou son calendrier. Un responsable d'unité locale n'a aucun droit sur ces véhicules, et le chauffeur retrouve la validation ou le refus dans les notifications de son unité locale.
- Les notifications d'un véhicule de la DT (réservation, prise, retour, incident, kilométrage, désinfection, échéances quotidiennes) sont envoyées aux porteurs du rôle DT de cette DT, en notification dans l'application et en notification push.

## [5.66.0] — 1 décembre 2026

### ✨ Ajouté

- Les statistiques des véhicules sont ouvertes aux porteurs du rôle DT avec la DT active. L'onglet « Véhicules » de Statistiques cumule les emprunts de toutes les unités locales de la DT et de ses véhicules propres, avec un filtre par unité locale et un tableau « Par unité locale » (emprunts, part du total, kilomètres). Filtrer une unité locale donne les mêmes chiffres que ses propres statistiques sur la même période.
- Les exports CSV et PDF suivent le même périmètre (toute la DT, ou l'unité locale choisie) ; le PDF ajoute un tableau par unité locale.

### 🔧 Modifié

- Avec une DT active, le menu propose désormais « Véhicules » et « Statistiques » ; les statistiques de frais restent inaccessibles.

## [5.65.0] — 1 décembre 2026

### ✨ Ajouté

- La « Vue globale » (ex-« Vue DT ») est ouverte aux chauffeurs CHVL et CHVPSP dont l'unité locale est rattachée à une DT. Sur `/vehicles`, un bouton « Vue globale » affiche les véhicules des autres unités locales de leur DT et ceux de la DT, avec leurs disponibilités sur une période, et leur calendrier. Cette vue est en lecture seule : aucun bouton de gestion, et la fiche d'un véhicule voisin s'ouvre en consultation.

### 🔧 Modifié

- « Vue DT » et « Vision DT » deviennent « Vue globale » dans toute l'interface : les chauffeurs VL et VPSP ainsi que les porteurs du rôle DT y accèdent. Dans cette vue, les adresses e-mail des membres des autres unités locales ne sont pas affichées, et les véhicules d'une autre DT restent inaccessibles.

## [5.64.0] — 1 décembre 2026

### ✨ Ajouté

- Chaque Direction Territoriale possède désormais ses propres véhicules. Dans le sélecteur d'unité locale, en choisissant sa DT, un porteur du rôle DT arrive sur « Véhicules de la DT » : il y ajoute des véhicules (photo, documents, QR, réservations, trajets) et dispose du suivi technique de ces véhicules, comme une unité locale. Ces véhicules n'apparaissent dans aucune unité locale.
- Un bouton « Vue globale » affiche les véhicules de toutes les unités locales de la DT et ceux de la DT. Le porteur du rôle DT peut gérer ces véhicules depuis leur fiche (kilométrage, maintenance, documents, connexion…), sans la mention « lecture seule ». Les véhicules d'une autre DT restent inaccessibles.
- Avec une DT active, seuls les véhicules, leur suivi technique et le strict nécessaire de l'interface sont accessibles : les autres écrans (frais, inventaire, uniformes, missions…) renvoient vers la liste des véhicules, et leurs fonctions sont refusées côté serveur.

### 🔧 Modifié

- Le rôle DT donne les droits d'un responsable véhicule (hors DT active, sur sa propre unité locale). Il reste sans effet pour un compte inactif.
- Créer, renommer ou supprimer une DT (Administration › DT) tient compte de ses véhicules : une DT qui possède encore des véhicules ne peut pas être supprimée.

## [5.63.0] — 30 novembre 2026

### ✨ Ajouté

- Les Directions Territoriales (DT) deviennent de vraies structures : un Super Administrateur les crée, les renomme et les supprime dans Administration › DT. Une DT ne peut pas être supprimée tant qu'une unité locale y est rattachée.
- Chaque unité locale se rattache à sa DT par une liste déroulante (Administration › Unités Locales), réservée au Super Administrateur. Les anciens codes DT saisis à la main sont repris automatiquement : une DT par code, et chaque unité locale qui en portait un y est rattachée.
- Les porteurs du rôle DT retrouvent leur DT dans le sélecteur d'unité locale, sous « Directions territoriales ». En la choisissant, le menu se limite à Véhicules et la liste affiche les véhicules de toutes les unités locales de la DT, en lecture seule.

### 🔧 Modifié

- Le rôle DT ne peut plus être attribué ni retiré que par un Super Administrateur ou un administrateur qui porte lui-même le rôle DT. Pour les autres administrateurs, l'option n'est plus proposée et la modification est refusée.

## [5.62.1] — 30 novembre 2026

### 🐛 Corrigé

- Accès IA (MCP) : les assistants IA qui ne déclarent pas lire les réponses en flux (certains agents généralistes et ponts HTTP) recevaient une erreur serveur en production. Ils se connectent désormais normalement.

## [5.62.0] — 30 novembre 2026

### 🐛 Corrigé

- Accès IA (MCP) : l'IA peut désormais réserver un véhicule pour un autre chauffeur ou pour un « chauffeur non décidé », comme dans l'appli. Ces options étaient déjà permises aux gestionnaires des réservations, mais l'IA ne les connaissait pas.

### ✨ Ajouté

- Accès IA (MCP) : l'IA peut consulter les champs qu'accepte chaque action de l'application, options facultatives comprises, avant de l'utiliser. Elle se trompe moins et découvre toutes les possibilités (réservations, suivi technique, inventaire, missions, notes de frais…).

## [5.61.0] — 30 novembre 2026

### ✨ Ajouté

- Accès IA (MCP) : les assistants IA généralistes, comme OpenClaw, peuvent désormais se connecter à l'application avec un jeton d'accès, en plus de Claude Code, Claude Desktop et Cursor. L'onglet « Accès IA (MCP) » d'Administration donne un exemple de configuration.

### 🔄 Modifié

- Accès IA (MCP) : les outils proposés à l'IA sont décrits de façon à être acceptés par davantage de modèles (Gemini, GPT…). Une erreur de saisie de l'IA est désormais expliquée clairement au lieu d'échouer sans détail.
- Accès IA (MCP) : avec un jeton en lecture seule, l'IA ne se voit plus proposer que les consultations, et plus les actions qu'elle n'a pas le droit de faire.
- Accès IA (MCP) : l'IA connaît désormais tous les domaines de l'application, dont le suivi technique, les déclarations d'incident, les photos des postes de secours, les budgets et le référentiel secourisme.

## [5.60.0] — 30 novembre 2026

### ✨ Ajouté

- Menu Missions : il s'ouvre désormais sur deux entrées, « Rapports » (les comptes rendus, comme avant) et « Photos ». Chacun ne voit que les entrées auxquelles il a accès.
- Missions › Photos : la liste des postes de secours (DPS et PAPS) de votre UL qui ont des photos de communication, du plus récent au plus ancien, avec le nom du poste, la date, les horaires et le nombre de photos. Vous pouvez chercher un poste par son nom et filtrer par période.
- Depuis un poste, consultez ses photos de communication, téléchargez-les une par une ou toutes d'un coup dans une archive ZIP.
- Nouveau rôle « Responsable communication », attribuable par UL dans Gestion des utilisateurs : il donne accès à Missions › Photos de son UL et à rien d'autre (ni comptes rendus, ni rapports signés).
- Missions › Photos est aussi ouvert aux administrateurs, présidents, cadres et responsables mission. Si le menu Missions est réservé aux administrateurs, seuls les administrateurs et les responsables mission le voient.

## [5.59.3] — 29 novembre 2026

### 🐛 Corrigé

- Photo d'un véhicule : une image PNG ou WebP à fond transparent garde sa transparence au lieu d'apparaître sur fond noir. Elle s'affiche sur le fond de l'appli, clair en thème clair et sombre en thème sombre, dans la vignette, l'aperçu et l'agrandissement. Les photos déjà déposées ne changent pas : redéposez l'image pour en profiter.

## [5.59.2] — 25 novembre 2026

### 🔄 Modifié

- Cloche de notifications : elle se met à jour toutes les 5 minutes quand l'appli est affichée, et dès que vous y revenez après une pause. Quand l'appli n'est pas affichée, elle n'interroge plus le serveur. Les notifications push ne changent pas.
- Changement d'Unité Locale : la cloche n'affiche plus, même un instant, les notifications de l'Unité Locale précédente.

## [5.59.1] — 25 novembre 2026

### 🔄 Modifié

- Tutoriel : il présente maintenant les notes de frais et les uniformes, l'emprunt par QR code et les photos obligatoires dans certaines UL. La cloche est expliquée à tout le monde.
- Tutoriel : il ne montre que les menus auxquels vous avez accès. Les responsables inventaire et mission, les présidents et les cadres voient désormais les étapes qui les concernent.

### 🐛 Corrigé

- À la prise et au retour d'un véhicule, le texte sous les photos n'annonce plus un envoi sur Google Drive : les photos sont jointes à la sortie.

## [5.59.0] — 23 novembre 2026

### ✨ Ajouté

- Photos obligatoires au retour : dans les UL qui exigent des photos, le retour d'un véhicule depuis sa fiche suit la même règle qu'à la prise. Sans photo, une fenêtre propose de « Prendre des photos » ou de « Continuer sans photo ». Le réglage de l'UL est le même pour la prise et le retour (le retour par QR code n'a pas de photos).
- Dans l'historique des sorties, « 📷 Départ sans photo » et « 📷 Retour sans photo » distinguent les deux cas.

### 🔄 Modifié

- La pastille « 📷 Sans photo » de l'historique devient « 📷 Départ sans photo ».
- Dans « Unités Locales », la case « Photos obligatoires (prise et retour) » précise que l'obligation vaut à la prise et au retour.

## [5.58.0] — 22 novembre 2026

### ✨ Ajouté

- Calendrier des véhicules : un sélecteur « Mois / Semaine / Jour ». La vue Semaine affiche les sept jours en colonnes, la vue Jour toutes les réservations d'une journée chargée. Un clic sur un numéro de jour ouvre la vue Jour ; votre choix de vue est retenu.
- Photos de départ obligatoires : chaque UL peut exiger au minimum 4 photos (avant, arrière, côté gauche, côté droit) à la prise d'un véhicule depuis sa fiche, dans l'onglet « Unités Locales ». Sans photo, une fenêtre propose de « Prendre des photos » ou de « Continuer sans photo » ; dans ce cas la sortie est marquée « 📷 Sans photo » dans l'historique.
- Suivi technique : une déclaration d'incident envoyée (accident, avis de contravention) crée automatiquement un dossier « Nouveau », visible des responsables véhicule de l'UL et muni d'un lien vers la déclaration (les déclarations envoyées avant la mise à jour n'en ont pas). Les dossiers ont maintenant les statuts Nouveau, En cours, En attente et Clos ; clore un dossier demande un motif (Sans suite, Réparé, Pris en charge par l'assurance, Autre).

### 🔄 Modifié

- Dans le suivi technique, le statut « Ouvert » des dossiers existants devient « En cours ».
- Dans le suivi technique, un dossier est « ouvert » tant qu'il n'est pas clos : les dossiers Nouveau, En cours et En attente apparaissent dans « Ouverts » et dans le point sur la flotte.

## [5.57.0] — 22 novembre 2026

### ✨ Ajouté

- Responsable de la mission : un champ facultatif « Responsable de la mission » (CI, CDPE…) à la prise du véhicule, depuis la fiche véhicule comme depuis le QR code, modifiable dans « Modifier la prise ». Quand il est renseigné, il apparaît sur chaque ligne de l'historique des sorties.
- Seuil de carburant au retour par UL : chaque UL peut fixer son propre seuil (par défaut 25 %) dans l'onglet « Unités Locales ». Les textes d'aide à la prise et au retour des véhicules thermiques reprennent ce seuil.

### 🐛 Corrections

- Les fenêtres de réservation (et quatre autres : QR codes des véhicules, des UL, des uniformes, des stocks) défilent désormais : le bas de la fenêtre, donc « Valider », reste accessible sur un petit écran.
- Carte « Entretien » : elle nomme l'échéance affichée (« Révision dans 18 jours », « CT dans 9 mois ») et détaille sur deux lignes le contrôle technique et la révision. Sans révision connue, plus de kilomètres restants inventés.

## [5.56.1] — 19 novembre 2026

### 🐛 Corrections

- Sur téléphone, les fenêtres (tâche, dossier, contact, rendez-vous…) passent désormais au-dessus des boutons flottants « Guide » et « Signaler un bug » : la croix de fermeture, « Annuler » et « Enregistrer » ne sont plus masqués. Cela vaut pour toutes les fenêtres de l'application. Les messages de confirmation restent visibles par-dessus une fenêtre ouverte.
- Suivi technique sur téléphone :
  - les onglets tiennent sur une seule ligne qui défile, et l'onglet ouvert reste visible ;
  - la page laisse de la place en bas, pour que les derniers boutons ne restent pas sous les boutons flottants.
- Vue d'ensemble sur téléphone :
  - les quatre compteurs s'affichent deux par deux ;
  - dans « Prochaines actions », le titre et les véhicules d'une tâche occupent toute la largeur, et « Modifier » passe en dessous ;
  - les boutons de « À confirmer en priorité » sont réalignés à gauche.
- Tâches sur téléphone :
  - les filtres par véhicule et par personne sont côte à côte ;
  - les filtres rapides tiennent sur une ligne qui défile ;
  - la première tâche apparaît sans avoir à faire défiler la page.
- Dossiers sur téléphone : le nom d'une pièce à récupérer s'affiche en entier, au lieu d'être coupé en plein mot, et ses boutons passent en dessous.
- Contrôles sur téléphone : l'échéance et les kilomètres restants s'affichent l'un sous l'autre, et les filtres tiennent sur une ligne qui défile.

## [5.56.0] — 19 novembre 2026

### ✨ Nouveautés

- Dossiers : un dossier peut désormais concerner plusieurs véhicules à la fois (par exemple une commande de pneus pour trois VL). Dans la fenêtre du dossier, on coche les véhicules concernés, avec une recherche quand l'UL en compte beaucoup. La liste des véhicules reste modifiable ensuite : on peut en ajouter ou en retirer, il en faut au moins un.
- Un dossier sur plusieurs véhicules apparaît dans le filtre « Dossiers » de chacun d'eux, dans la section « Suivi technique » de leur fiche et dans leur nombre de dossiers ouverts sur la vue d'ensemble. Sa page liste tous ses véhicules, chacun avec un lien vers sa fiche, et une tâche ajoutée au dossier est rattachée à tous ses véhicules.

### 🐛 Corrections

- Dossiers : quand la liste est filtrée sur un véhicule, « Nouveau dossier » coche directement ce véhicule ; il n'est plus nécessaire de le choisir à nouveau. Depuis la fiche véhicule, « + Dossier pour ce véhicule » le coche aussi, et d'autres véhicules peuvent être ajoutés.
- Tâches : de même, quand le tableau est filtré sur un véhicule, une nouvelle tâche est rattachée d'office à ce véhicule.

## [5.55.0] — 18 novembre 2026

### ✨ Nouveautés

- Page Véhicules : les responsables véhicule et les administrateurs disposent d'une nouvelle vue « 🔧 Suivi technique », à côté de la vue « 🚗 Flotte ». Elle s'ouvre sur l'onglet « Vue d'ensemble », suivi des onglets « Tâches », « Dossiers », « Contrôles » et « Contacts ». Les onglets « Tâches » et « Dossiers » affichent le nombre de tâches non terminées et de dossiers ouverts.
- Vue d'ensemble « Le point sur la flotte » : quatre compteurs résument l'UL — dossiers ouverts (sur le nombre de véhicules), échéances à traiter (tâches à échéance dans les 30 jours ou dépassée et contrôles sous 30 jours, détaillées en « N tâches · M contrôles » ; un rendez-vous et sa tâche liée ne comptent qu'une fois), pièces à récupérer des dossiers ouverts et contrôles à dater (sans rendez-vous à venir). Chaque compteur ouvre l'onglet correspondant, déjà filtré ; le filtre quitte l'adresse de la page dès qu'on le change.
- Prochaines actions : les cinq premières tâches non terminées, prioritaires d'abord puis par échéance (« Date à fixer » en dernier), avec le nombre total à suivre et un lien vers toutes les tâches. Cocher une tâche la termine ; le message « Annuler », affiché quelques secondes (le décompte s'interrompt tant qu'il est survolé ou sélectionné), la remet dans son état précédent. « Modifier » ouvre la tâche sans quitter la vue.
- Encart « À confirmer en priorité » : toutes les tâches et tous les dossiers épinglés, échéance la plus proche d'abord ; sans épingle, la tâche prioritaire à l'échéance la plus proche. L'encart disparaît quand il n'y a rien à confirmer.
- La vue d'ensemble liste aussi les véhicules de l'UL avec leur type, leur immatriculation et leur nombre de dossiers ouverts : un clic ouvre les dossiers du véhicule. Les boutons « + Tâche » et « + Nouveau dossier » y sont directement accessibles.
- Tâches : les responsables de l'UL suivent ensemble ce qui doit avancer sur leurs véhicules (devis, références, rendez-vous…). Chaque tâche a un titre, une description, une priorité (« Prioritaire »), une échéance facultative (« Date à fixer » sinon) et un état : À faire, En cours, En attente ou Terminé. Toutes les tâches de l'UL sont visibles et modifiables par tous ses responsables.
- Tableau à colonnes ou liste : on fait glisser une carte d'une colonne à l'autre pour changer son état, ou, sur téléphone et au clavier, on touche la pastille d'état de la carte pour choisir « Déplacer vers… ». Les tâches terminées restent consultables : au-delà de cinq, la colonne se replie (« Afficher les N autres »).
- Une tâche peut être attribuée à un ou plusieurs responsables véhicule ou administrateurs de l'UL, rattachée à des véhicules, des contacts (y compris ceux proposés par une autre UL, appelables depuis la tâche), un incident ou une maintenance, et épinglée. Filtres par véhicule, par personne, « Mes tâches », « Épinglées », « Prioritaires », « Échéances à traiter » (échéance dans les 30 jours ou dépassée) et recherche.
- Pièces jointes : on joint à une tâche des devis, PDF ou photos (4 Mo au plus par fichier), consultables par les seuls responsables de l'UL ; supprimer la tâche supprime ses pièces jointes.
- Notification : la personne à qui un autre responsable attribue une tâche reçoit une notification (cloche et push) qui ouvre directement la tâche. S'attribuer soi-même une tâche ne notifie personne.
- Dossiers : un nouvel onglet « Dossiers » regroupe, pour un sujet technique (sinistre, panne…), tout ce qui concerne un véhicule : ses tâches, les pièces à récupérer et des pièces jointes. Un dossier est ouvert puis clos (il peut être rouvert), s'épingle, et reste consultable une fois clos. La liste se filtre par état (Ouverts, Clos, Tous), par véhicule et sur les dossiers ayant encore des pièces à récupérer.
- Pièces à récupérer : dans un dossier, on liste les documents attendus (constat, référence du sinistre, devis, facture…) et on les marque reçus, avec si besoin la valeur reçue (par exemple le numéro de sinistre) ou le fichier correspondant. Le dossier indique combien de pièces manquent encore (« 1 sur 2 manquantes »).
- Une tâche peut être rangée dans un dossier ouvert depuis sa fenêtre ; une tâche créée depuis un dossier y est rattachée d'office, avec le véhicule du dossier. Supprimer un dossier (après confirmation) supprime ses pièces à récupérer et ses pièces jointes, mais conserve ses tâches, qui sortent simplement du dossier.
- Fiche véhicule : les responsables véhicule et les administrateurs y trouvent une section « Suivi technique » qui retrace la vie technique du véhicule — ses dossiers, ouverts comme clos, et ses tâches, du plus récent au plus ancien, filtrables entre « En cours » et « Clos / terminé » —, et un bouton « + Dossier pour ce véhicule ».
- Contrôles : un nouvel onglet « Contrôles » liste, pour chaque véhicule de l'UL, ses prochaines échéances de contrôle technique, de révision (avec les kilomètres restants quand un intervalle kilométrique est configuré ; une révision dont le kilométrage est atteint est signalée dépassée) et de désinfection pour les VPSP suivis, calculées à partir des informations déjà saisies sur le véhicule. Chaque échéance indique son état : « À dater », « Dépassée » ou « RDV fixé ». Filtres Toutes, À dater (toute échéance sans rendez-vous à venir, dépassées comprises), Sous 30 jours, Dépassées et RDV fixé, avec leur nombre ; tri par échéance la plus proche. Sur téléphone, chaque échéance s'affiche en carte.
- Rendez-vous : « Fixer un RDV » enregistre la date du rendez-vous, le garage choisi parmi les contacts de l'UL ou ceux proposés par d'autres UL, et des notes ; « Modifier » le change ou le supprime. La date se choisit d'aujourd'hui à cinq ans au plus. Une case « Créer une tâche » ajoute en même temps la tâche « Rendez-vous … » à la date du rendez-vous, rattachée au véhicule et au garage et attribuée à vous-même ; une seule tâche est créée par rendez-vous (« Tâche liée »), et son échéance suit les changements de date du rendez-vous. Un rendez-vous passé reste affiché (« RDV passé le … ») et l'échéance redevient à dater tant que les informations du véhicule ne sont pas mises à jour.
- Contacts : chaque unité locale tient son annuaire de prestataires (garages, carrossiers, assureurs, dépanneurs…) avec nom, catégorie, un à cinq téléphones, e-mail, adresse et notes. Recherche par nom, catégorie ou ville, et filtres par catégorie. Les numéros s'appellent d'un simple appui sur téléphone.
- Un contact peut être partagé aux autres unités locales : elles le retrouvent en lecture seule dans « Prestataires proposés par d'autres UL », avec la mention « Proposé par l'UL … ». Retirer le partage le fait disparaître chez elles.
- Bouton « Exporter vers le téléphone » : télécharge un fichier de contacts à importer dans le téléphone, avec les contacts de l'UL et ceux proposés par les autres UL (reconnaissables à la mention « UL … » dans leur nom).

## [5.54.2] — 16 novembre 2026

### 🔧 Modifications

- Sélecteurs de personnes : « Mon UL » ne garde plus que les personnes dont c'est l'unité locale principale. Une personne seulement rattachée à titre secondaire à votre UL n'y apparaît plus.

## [5.54.1] — 16 novembre 2026

### 🐛 Corrections

- Sélecteurs de personnes : le passage de « Toutes les UL » à « Mon UL » se voit désormais immédiatement. Le bouton actif est mis en évidence, le nombre de personnes affichées s'actualise et la liste revient en haut.

## [5.54.0] — 16 novembre 2026

### ✨ Ajouts

- Tous les champs où l'on choisit une personne (2ème conducteur, chauffeur d'une réservation ou d'un rapport de mission, responsable de désinfection) proposent un sélecteur « Toutes les UL / Mon UL » (dès qu'une unité locale active est sélectionnée) : « Mon UL » ne garde que les personnes rattachées à votre unité locale active, et la recherche par nom ou email s'applique parmi elles. Un message « Aucune personne trouvée » s'affiche quand rien ne correspond.

### 🔧 Modifications

- Le chauffeur d'un rapport de mission et le 2ème conducteur ajouté depuis le trajet en cours utilisent désormais la même liste avec recherche que les autres écrans, à la place d'une liste déroulante simple.

## [5.53.0] — 16 novembre 2026

### ✨ Ajouts

- Pour un DPS ou un PAPS, l'étape « Rapport signé » du compte rendu de mission propose désormais trois choix : prendre en photo le rapport papier signé (comme avant), signer le rapport directement dans l'appli, ou ne pas fournir de rapport. Choisir « Ne pas fournir de rapport » affiche l'avertissement « L'UL est responsable de l'absence de rapport de mission signé ».
- Signé dans l'appli : le rapport de mission officiel « Dispositif Prévisionnel de Secours » est rempli automatiquement avec les informations du compte rendu, les observations Croix-Rouge et organisateur, et les deux signatures datées (responsable de l'équipe, puis organisateur sur le même appareil). Le PDF est rangé avec les autres rapports signés et s'ouvre depuis la fiche du compte rendu.
- Pour un DPS ou un PAPS, l'étape « Général » demande maintenant les heures de début et de fin, d'arrivée sur place et de départ des lieux, ainsi que le responsable de la mission (pré-rempli avec votre nom) et son téléphone. Ces champs sont facultatifs, sauf si le rapport est signé dans l'appli.
- La fiche d'un compte rendu affiche le mode du rapport signé, les horaires, le responsable de la mission, l'organisateur et les observations.

### 🔧 Modifications

- Un compte rendu Réseaux peut désormais être modifié en DPS ou PAPS : il est alors enregistré sans rapport signé, avec l'avertissement correspondant. Les horaires, le responsable, les observations et l'organisateur sont modifiables après l'envoi et apparaissent dans l'historique des modifications.

## [5.52.0] — 15 novembre 2026

### ✨ Ajouts

- Dans le récapitulatif « Stock faible » de l'inventaire, chaque article affiche désormais s'il a déjà été commandé, avec la date. Les responsables de l'inventaire (et les administrateurs) peuvent marquer un article « commandé » ou retirer ce repère d'un clic ; les autres utilisateurs le voient en lecture seule. Cela ne modifie ni les quantités, ni les lots, ni l'historique.
- Le repère « commandé » disparaît automatiquement lors du contrôle quotidien, une fois l'article repassé au-dessus de son stock minimum : une nouvelle baisse repart sans repère.

## [5.51.0] — 12 novembre 2026

### 🔧 Modifications

- La validation des papiers ne concerne plus que les chauffeurs (CHVL et CHVPSP). Un compte qui n'a aucun de ces deux rôles, administrateur compris, n'a plus de bandeau « Validation des papiers requise » ni de colonne ou de bouton « Papiers » dans la gestion des utilisateurs.
- Seuls les chauffeurs peuvent emprunter un véhicule : un administrateur ou un responsable véhicule doit avoir le rôle CHVL (véhicule léger) ou CHVPSP (VPSP) pour en prendre un. Ils gardent la possibilité d'emprunter un véhicule réservé par quelqu'un d'autre. L'emprunt par QR code reste ouvert à tous, sans contrôle des papiers pour un compte qui n'est pas chauffeur.
- Lors de la modification d'un trajet en cours, le nouveau conducteur doit être un chauffeur actif habilité à ce type de véhicule.
- Ajouter le rôle CHVL ou CHVPSP à un compte efface sa validation des papiers et démarre un nouveau délai de grâce de 14 jours à partir de ce jour. Retirer son dernier rôle chauffeur efface tout état de validation. Ajouter CHVPSP à un chauffeur CHVL ne change rien.
- Un nouveau compte ne démarre le délai de grâce des papiers que s'il est créé avec un rôle chauffeur.

### 🐛 Corrections

- Un compte qui n'est pas chauffeur ne se voit plus bloquer ni relancer pour des papiers qu'il n'a pas à présenter, et retirer le rôle chauffeur ne laisse plus de délai de grâce ou de blocage orphelin.

## [5.50.0] — 9 novembre 2026

### 🔒 Sécurité

- Un compte inactif ne peut plus consulter les photos des trajets, des incidents et des comptes rendus de mission, ni les rapports de mission signés.

### 🔧 Modifications

- Google Drive n'est plus utilisé : toutes les photos (emprunt, rendu, incident, mission) et les rapports de mission signés sont lus depuis le nouveau stockage.
- Dans le détail d'une note de frais, le panneau des anciens justificatifs Google Drive, devenu vide, disparaît.
- Si un trajet, un incident ou un compte rendu pointe encore vers un ancien dossier Google Drive, aucune photo n'est affichée et aucune erreur n'apparaît. Le rendu d'un tel trajet range ses photos dans un nouveau dossier, et sa suppression se fait normalement.

## [5.49.0] — 9 novembre 2026

### 🔒 Sécurité

- Une note de frais n'accepte plus que les justificatifs que vous avez vous-même déposés pour cette note : un justificatif déposé par quelqu'un d'autre, ou provenant d'une autre unité locale, est refusé sans être ni lu ni supprimé. Les justificatifs déjà enregistrés dans un brouillon sont vérifiés de la même façon.

### 🔧 Modifications

- Lorsqu'un justificatif est refusé, le message indique combien l'ont été : il suffit de les ajouter de nouveau puis de réessayer.
- Vos brouillons existants restent modifiables et soumettables, y compris lorsque vous modifiez un brouillon d'une autre unité locale que celle où vous êtes connecté.
- La photo et les documents d'un véhicule ne peuvent plus être déposés tant que ce véhicule n'est rattaché à aucune unité locale.

## [5.48.0] — 8 novembre 2026

### ✨ Nouveautés

- **Photos rangées par unité locale** — les photos prises à l'emprunt et au rendu d'un véhicule, celles d'une déclaration d'incident, les photos de communication d'une mission et le rapport de mission signé sont désormais rangés par unité locale, dans un dossier dont le nom indique clairement le véhicule ou la mission, la date et l'heure. Elles s'affichent comme avant dans l'historique du véhicule, sur la fiche de la mission et dans le PDF d'incident.
- **Anciennes photos reprises** — les photos et rapports signés enregistrés avant cette version sont repris dans le nouveau rangement ; ils restent visibles pendant toute la transition. Un véhicule emprunté avant la mise à jour et rendu après garde ses photos d'emprunt, reprises avec celles du rendu.
- **Notes de frais : un dossier lisible par note** — la copie de chaque note de frais signée est rangée dans un dossier au nom du demandeur, daté du jour de création de la note, ce qui rend chaque note facile à retrouver. Le dossier ne change pas d'une signature à l'autre, et deux homonymes n'écrasent jamais la note l'un de l'autre.

### 🔧 Modifications

- En mode démo, les photos d'emprunt, de rendu, d'incident et de mission sont réellement enregistrées (dans l'espace de démonstration, effacé chaque nuit) au lieu d'être simulées.
- Supprimer un incident, un compte rendu de mission ou un véhicule supprime aussi ses photos (et le rapport signé), sauf si elles servent encore ailleurs.
- Les photos d'une mission sont rangées sous votre unité locale lorsque vous n'êtes pas membre de l'unité choisie.

### 🔒 Sécurité

- Les photos d'un trajet, d'un incident ou d'une mission ne peuvent être rattachées qu'à un enregistrement de la même unité locale, et jamais à deux enregistrements à la fois.

## [5.47.0] — 8 novembre 2026

### ✨ Nouveautés

- **Notes de frais classées par unité locale** — le PDF signé de chaque note est désormais déposé dans le dossier de son unité locale, sous un nom unique (une seule copie par note). Cette copie est mise à jour à chaque nouvelle signature, ce qui permet à la synchronisation vers Google Drive de ranger chaque note au bon endroit et de la tenir à jour.

## [5.46.1] — 6 novembre 2026

### 🔧 Modifications

- Nettoyage interne : retrait d'un module d'envoi d'e-mails qui n'était utilisé nulle part. Aucun changement pour les utilisateurs.

## [5.46.0] — 6 novembre 2026

### ✨ Nouveautés

- **Recopier la base de démonstration à la demande** — sur la page Aide, sous le bouton d'entrée en démo, les super-administrateurs disposent d'un bouton « Recopier la base démo ». Il remet la démo à zéro à partir des vraies données sans attendre la nuit, par exemple après une séance de formation ou après une recopie nocturne qui a échoué.
- **La démo redevient accessible sans recharger la page** — une fois la recopie terminée, son résultat s'affiche et le bouton d'entrée en démo apparaît aussitôt. Une confirmation prévient avant le lancement : les changements faits en démo sont perdus et la démo reste indisponible pendant la copie.

### 🔧 Modifications

- Une seule recopie de la démo peut tourner à la fois : si celle de la nuit ou un autre clic est déjà en cours, un message le signale et la recopie en cours continue normalement.

### 🔒 Sécurité

- Correction de failles connues dans des composants utilisés par l'application (validation des données, signature des documents et connexion aux services Google).

### 🐛 Corrections

- **Aperçus de photos** — les aperçus sont libérés de la mémoire dès qu'ils ne servent plus, ce qui évite de ralentir le navigateur après de nombreuses photos. Un fichier qui n'est pas une image n'est plus jamais affiché comme une image.

## [5.45.0] — 6 novembre 2026

### ✨ Nouveautés

- **Reconnaître un véhicule d'un coup d'œil sur le tableau de bord** — la photo du véhicule s'affiche à gauche de son nom sur chaque carte. Un clic sur la photo l'agrandit en plein écran.
- **Les photos aussi en Vue DT** — les responsables de DT voient la photo des véhicules de toutes les unités locales de leur DT, sans pouvoir la modifier.

## [5.44.1] — 6 novembre 2026

### 🐛 Corrections

- **Consignes de déclaration d'incident** — l'écran « Consignes incident » affiche désormais le texte définitif en français à la place du texte provisoire : numéros d'urgence cliquables (15, 18, 17, 112), conduite à tenir après un accident (sécuriser, secourir, prévenir Onyx au 01 84 83 28 00, constat amiable, photos), rappel pour les flashs radar et infractions, et délai de déclaration de 24 heures.

## [5.44.0] — 6 novembre 2026

### ✨ Nouveautés

- **Plusieurs documents par véhicule** — le « guide de vérification » devient « Documents liés au véhicule » : les gestionnaires peuvent joindre plusieurs PDF (carte grise, procédures, etc.) depuis les fenêtres de création et de modification, en sélectionnant plusieurs fichiers d'un coup, et en retirer un sans toucher aux autres.
- **Chaque document se lit ou se télécharge séparément** — la page du véhicule et la page ouverte en scannant son QR code listent chaque document avec son nom, sa taille et sa date, avec les boutons « Lire » et « Télécharger ».
- **Pas de limite sur le nombre de documents** — chaque fichier est limité à 4 Mo, mais le total par véhicule ne l'est pas.

### 🔧 Modifications

- Si un fichier est refusé (trop lourd ou qui n'est pas un PDF), les autres sont tout de même enregistrés et le message indique précisément quel fichier pose problème.
- Les guides de vérification déjà enregistrés sont conservés : ils apparaissent comme premiers documents du véhicule.
- La liseuse PDF n'emploie plus le mot « guide » dans ses textes (« Télécharger le document », « Chargement du document »).

## [5.43.0] — 6 novembre 2026

### ✨ Nouveautés

- **Une photo pour chaque véhicule** — les gestionnaires peuvent déposer, remplacer ou retirer la photo d'un véhicule depuis les fenêtres de création et de modification, à l'appareil photo ou depuis la galerie.
- **Vérifier d'un coup d'œil qu'il s'agit du bon véhicule** — la photo s'affiche en petite vignette à côté du nom, sur la page du véhicule comme sur la page ouverte en scannant son QR code. Un clic l'agrandit en plein écran ; on la referme avec le bouton, un clic à côté ou la touche Échap.

### 🔒 Sécurité

- La position GPS et les autres informations enregistrées par le téléphone sont retirées de la photo avant son enregistrement.
- L'emplacement interne des guides de vérification n'est plus transmis au navigateur lors d'une prise de véhicule, d'une restitution ou d'une mise à jour du kilométrage.

## [5.42.0] — 6 novembre 2026

### ✨ Nouveautés

- **Mode démo pour s'entraîner pour de vrai** — en mode démo, vos actions sont désormais réellement enregistrées dans une base de démonstration : vous pouvez réserver un véhicule, voir apparaître la réservation, la valider, déclarer un emprunt, etc., et suivre tout le parcours à l'écran.
- **Base de démonstration partagée** — tous les utilisateurs en mode démo travaillent sur la même base, remise à zéro chaque nuit à partir des vraies données. Rien de ce qui est fait en démo n'atteint jamais la base réelle.

### 🔧 Modifications

- En mode démo, les notifications restent visibles dans la cloche de l'application, mais aucune notification push ni aucun e-mail n'est envoyé.
- Seules les actions qui touchent un service extérieur restent simulées en démo (envoi de photos, guide de vérification, connexion et actualisation d'un véhicule connecté, import du référentiel, abonnement aux notifications) : le message « Action simulée » ne s'affiche plus que pour elles.
- Le mode démo n'est proposé dans la page Aide que lorsque la base de démonstration est disponible.

### 🔒 Sécurité

- En mode démo, aucune suppression de photos ou de documents partagés avec les vraies données n'est effectuée.
- En mode démo, les notes de frais peuvent être créées, signées et validées jusqu'au bout : leurs documents sont rangés dans un espace de démonstration séparé, vidé chaque nuit, et jamais mélangés aux documents réels. Aucune connexion n'est faite aux véhicules connectés, et les identifiants constructeur, jetons d'accès IA et abonnements aux notifications ne sont jamais recopiés dans la base de démonstration.
- Ouvrir une page QR dans un autre onglet ne fait plus sortir de la démo les onglets restés en mode démo, et les pages QR utilisent toujours les vraies données.
- Pendant la remise à zéro nocturne (ou si elle échoue), le mode démo est temporairement indisponible plutôt que d'afficher une base incomplète.

## [5.41.0] — 6 novembre 2026

### ✨ Nouveautés

- **Mode démo avec vos vraies données** — le mode démo (Aide) affiche désormais vos véritables véhicules, trajets, missions, frais, inventaire et uniformes, au lieu d'un jeu de données fictif.
- **Actions simulées** — en mode démo, valider un formulaire va jusqu'au bout du parcours et affiche « Action simulée : rien n'a été enregistré » ; aucune donnée n'est jamais modifiée.

### 🔒 Sécurité

- En mode démo, le serveur refuse lui aussi toute écriture (erreur « Mode démo : lecture seule »), même si une action échappait à la simulation. Les pages QR publiques ne sont pas concernées : la démo y est désactivée.

### 🔧 Modifications

- Le bouton « Réinitialiser » du bandeau démo disparaît : il n'y a plus de données fictives à remettre à zéro.
- Les exports (CSV et PDF des statistiques) restent utilisables en mode démo.

## [5.40.0] — 6 novembre 2026

### ✨ Nouveautés

- **Recherche dans l'inventaire par QR Code** — une barre de recherche en haut de la liste permet de retrouver un article par son nom ou sa catégorie, sans tenir compte des majuscules ni des accents. La recherche porte sur tout le stock, même sur les articles pas encore affichés.
- **Liste chargée au fil du défilement** — les articles s'affichent par lots de 30 et la suite se charge automatiquement en arrivant en bas de la liste, ce qui accélère l'ouverture de la page sur les gros stocks. En cas d'échec d'un chargement, un bouton « Réessayer » apparaît sans perdre les articles déjà affichés.

## [5.39.0] — 1er novembre 2026

### ✨ Nouveautés

- **Réserver pour un chauffeur sans conduire soi-même** — les cadres, présidents, administrateurs et responsables véhicule peuvent désormais réserver n'importe quel véhicule de leur UL depuis le tableau de bord, pour un chauffeur ou en « Chauffeur non décidé », même sans rôle CHVL ou CHVPSP et même si leurs propres papiers ne sont pas validés.
- **Formulaire de réservation adapté** — quand vous ne pouvez pas conduire le type de véhicule, l'option « Moi-même » n'est plus proposée (création et modification) et « Chauffeur non décidé » est présélectionné.

### 🔒 Sécurité

- Réserver à son propre nom exige le rôle de conduite du type de véhicule (administrateurs et responsables véhicule exceptés) : sans lui, la réservation, simple ou récurrente, ou la réassignation à soi est refusée avec un message invitant à choisir un chauffeur ou « Chauffeur non décidé ».

## [5.38.0] — 1er novembre 2026

### ✨ Nouveautés

- **Accident bénévole dans le compte rendu de mission** — l'étape « Incidents » demande désormais si un bénévole a été victime d'un accident pendant la mission (Oui / Non). Si c'est le cas, une description est obligatoire ; elle apparaît sur la fiche du compte rendu.
- **Nouveau rôle « Responsable mission »** — dans son unité locale, il a sur les comptes rendus de mission les mêmes droits qu'un administrateur : il voit tous les comptes rendus de l'UL et peut les corriger. Il n'a aucun autre droit d'administration. Le rôle s'attribue à la main depuis la liste des utilisateurs ; il accède aussi au menu Missions quand celui-ci est réglé sur « Admin uniquement ».
- **Alertes d'incident** — le responsable mission reçoit une notification (sur son téléphone et dans l'application) quand un compte rendu de son UL déclare un accident bénévole, un arrêt cardio-respiratoire, une hémorragie grave, une prise en charge complexe ou un besoin de suivi. Une correction ultérieure ne prévient que pour une case nouvellement cochée. Pour un compte rendu rattaché à une Direction Territoriale, l'alerte part vers l'UL de l'auteur.
- **Corriger un compte rendu après envoi** — un bouton « Modifier » permet à l'auteur, au responsable mission ou à un administrateur de l'UL de corriger un compte rendu déjà envoyé. Le rattachement, les photos et le rapport signé restent inchangés.
- **Comptes rendus d'une Direction Territoriale** — un compte rendu rattaché à une DT est désormais visible, corrigeable et listé dans « Tous les rapports » pour le responsable mission et l'administrateur de l'UL de son auteur (les cadres et présidents ne le voient toujours pas).
- **Liste des comptes rendus** — les cadres, présidents et responsables mission, qui ne rédigent pas de compte rendu, arrivent directement sur « Tous les rapports » de leur UL au lieu d'une liste « Mes rapports » vide.
- **Accident bénévole signalé dans la liste** — un compte rendu qui déclare un accident bénévole porte, comme les autres incidents, le pictogramme d'alerte dans la liste.
- **Historique des modifications** — chaque correction est conservée : qui l'a faite, à quelle date et heure, et pour chaque champ l'ancienne et la nouvelle valeur. Un onglet « Historique des modifications » apparaît sur la fiche dès la première correction. Les modifications s'affichent deux par page, de la plus récente à la plus ancienne.

## [5.37.0] — 1er novembre 2026

### ✨ Nouveautés

- **Nouveau rôle « Responsable inventaire »** — dans son unité locale, il a sur l'inventaire les mêmes droits qu'un administrateur : nouvel article, quantités, lots, stocks (création, renommage, duplication, suppression), import CSV et régénération du QR code d'un stock. Il n'a aucun autre droit d'administration. Le rôle s'attribue à la main depuis la liste des utilisateurs. Il accède aussi au menu Inventaire quand celui-ci est réglé sur « Admin uniquement ».
- **Résumé quotidien des stocks** — le résumé des péremptions et des stocks minimum est aussi envoyé aux responsables inventaire de l'unité locale, en plus des administrateurs.

### 🔧 Changements

- **Légende des rôles** — elle décrit le nouveau rôle.
- **Réglage des menus** — la description du menu Inventaire précise que les responsables inventaire y gardent accès en « Admin uniquement », et ne mentionne plus un onglet de la fiche véhicule qui n'existe pas.

### 🐛 Corrections

- **Notifications des comptes inactifs** — un compte marqué « Inactif » ne reçoit plus les notifications adressées à un rôle (résumé quotidien des stocks, alertes véhicule, incidents…), même s'il cumule ce rôle avec un autre.

## [5.36.0] — 1er novembre 2026

### ✨ Nouveautés

- **Type de mission « Entraînement »** — lors de l'emprunt d'un véhicule (depuis la fiche du véhicule ou en scannant son QR code), on peut désormais choisir « Entraînement » comme type de mission. Ce type peut aussi être sélectionné en modifiant les informations d'une prise déjà faite, et il apparaît dans l'historique des trajets et dans les statistiques par type de mission.
- **Mêmes types de mission partout** — la prise depuis la fiche du véhicule, la prise par QR code et la modification d'une prise proposent désormais exactement la même liste : DPS, PAPS, Réseaux, Urgence, Opération, Formation, Entraînement, Logistique, Maraude, Administratif, Autre (et Désinfection pour les VPSP). Le filtre « Type de mission » de la page Statistiques propose aussi cette liste complète, au lieu de quatre types seulement.

### 🐛 Corrections

- **Modification d'une prise : le type de mission n'est plus remplacé par « DPS »** — modifier une prise faite par QR code avec un type comme Formation, Opération, Administratif ou Autre affichait « DPS » et pouvait l'enregistrer à la place du vrai type. Le type d'origine est désormais conservé, y compris pour un ancien type qui ne figure plus dans la liste.
- **Types de mission contrôlés** — un type de mission inconnu (par exemple « Entrainement » sans accent) est désormais refusé avec le message « Type de mission inconnu », pour que les statistiques par type ne se retrouvent pas coupées en deux. La désinfection reste réservée aux VPSP, y compris lors d'une prise par QR code ou d'une modification de la prise.

## [5.35.0] — 24 octobre 2026

### ✨ Nouveautés

- **Accès IA (MCP)** — un nouvel onglet d'Administration permet à un administrateur de connecter un assistant IA à l'application. Cela fonctionne avec les outils où l'on peut saisir soi-même le jeton (Claude Code, Claude Desktop, Cursor…) — l'onglet fournit un exemple de configuration prêt à copier pour chacun ; les connecteurs des sites web claude.ai et ChatGPT ne sont pas pris en charge. Il génère un jeton personnel en choisissant un nom, une portée (« Lecture seule » ou « Lecture et écriture ») et une durée de validité (30 jours, 90 jours ou 1 an). Le jeton ne s'affiche qu'une seule fois, avec un bouton pour le copier, l'adresse du serveur et un exemple de configuration qui garde le jeton hors des fichiers partagés. L'IA agit en votre nom, avec exactement vos droits, sur votre unité locale d'attache : elle peut consulter et, si la portée le permet, modifier tout ce que vous pouvez consulter ou modifier vous-même. Un jeton expire automatiquement, se révoque à tout moment, et cesse de fonctionner si son propriétaire perd son rôle d'administrateur ou devient inactif. Dix jetons actifs au plus par personne ; un super administrateur voit et révoque les jetons de tout le monde.
- **Journal d'audit : badge « MCP »** — une action faite par une IA reste au nom de la personne propriétaire du jeton, mais porte un badge « MCP » et le nom du jeton utilisé. Les actions faites dans le navigateur n'ont pas ce badge.

## [5.34.0] — 23 octobre 2026

### ✨ Nouveautés

- **Onglet « Historique » dans Uniformes** — un journal des emprunts, des rendus et des lavages de l'unité locale, du plus récent au plus ancien. Un emprunt regroupe les pièces d'un même panier, un « Tout rendre » reste un seul rendu (état propre ou sale et commentaire), un lavage indique qui a lavé la pièce. On filtre par type, on cherche par emprunteur ou par pièce, et « Charger plus » affiche les 50 événements suivants. Les articles et tailles archivés y figurent toujours.
- **Nouveau rôle « Responsable uniforme »** — dans son unité locale, il a sur les uniformes les mêmes droits qu'un administrateur : Historique, Emprunts, Gestion (articles, tailles, quantités, archivage) et QR code. Il n'a aucun autre droit d'administration. Le rôle s'attribue à la main depuis la liste des utilisateurs. Il accède aussi au menu Uniformes quand celui-ci est réglé sur « Admin uniquement ».

### 🔧 Changements

- **Onglet « Emprunts »** — il ne montre plus que les emprunts en cours ; le filtre « Tout l'historique » est remplacé par le nouvel onglet Historique, réservé aux administrateurs et aux responsables uniforme. Les cadres et les présidents gardent l'onglet Emprunts et le QR code Uniformes.
- **Légende des rôles** — elle décrit le nouveau rôle.

## [5.33.0] — 23 octobre 2026

### ✨ Nouveautés

- **Nouveau rôle « Responsable véhicule »** — dans son unité locale, il gère les véhicules comme un administrateur : édition et suppression, maintenance, checklist, guide de vérification, QR code, connexion constructeur, validation des réservations, clôture des trajets et suivi des incidents. Il n'a aucun autre droit d'administration (utilisateurs, notes de frais, inventaire, uniformes, missions, réglages).
- **Notifications véhicule au responsable véhicule** — les incidents déclarés, les problèmes signalés au départ ou au retour, les données incorrectes, les mises à jour manuelles du kilométrage, les alertes de désinfection et les alertes d'utilisation suspecte lui sont envoyés. Il reçoit aussi les nouvelles demandes de réservation.
- **Statistiques véhicules** — le responsable véhicule et le cadre ouvrent désormais la page Statistiques, onglet véhicules ; l'onglet notes de frais leur reste fermé.

### 🔒 Sécurité

- **Papiers de conduite contrôlés pour tous** — quiconque prend le volant doit avoir des papiers validés, administrateur et responsable véhicule compris. Le contrôle s'applique aussi à l'emprunt par QR code, au second conducteur et au conducteur désigné à la place d'un autre sur un trajet en cours. Si les papiers sont bloqués, le bouton d'emprunt l'est aussi et la prise est refusée. Un administrateur peut toujours prendre un VPSP sans être chauffeur VPSP, à condition que ses papiers soient valides. **À faire dès la mise à jour :** faites valider les papiers des administrateurs et des responsables véhicule qui conduisent ; sans cela, ils ne pourront plus emprunter une fois le délai de grâce de 14 jours écoulé. Leur ligne dans la liste des utilisateurs affiche désormais l'état de leurs papiers et le bouton « Valider les papiers ». Personne ne peut valider ses propres papiers.
- **Gestion limitée à son unité locale** — réservations et récurrences, trajets (suppression, modification de la prise, désinfection, retour, second conducteur), incidents, checklist, kilométrage, QR code et exports de statistiques (CSV et PDF) ne portent plus que sur les véhicules de l'unité locale active. Un véhicule d'une autre unité locale y apparaît comme introuvable. Seul le super administrateur garde la main sur toutes les unités locales.
- **Validation des papiers limitée à son unité locale** — un administrateur, un président ou un cadre ne valide plus que les papiers des membres de son unité locale active, qu'ils y soient rattachés ou simplement inscrits, ainsi que ceux des comptes qui n'appartiennent encore à aucune unité locale. Pour un membre d'une autre unité locale seulement, la validation est refusée avec un message explicite : « Ce membre n'appartient pas à votre unité locale ». La page Utilisateurs liste toujours tous les comptes.
- **Le parcours QR reste ouvert** — un bénévole qui scanne le QR code d'un véhicule d'une autre unité locale peut toujours l'emprunter, le rendre et déclarer un incident ; le conducteur d'un trajet et l'auteur d'un incident gardent la main sur ce qu'ils ont créé.

### 🔧 Changements

- **Le cadre gère les réservations, plus les véhicules** — il valide, annule, supprime et réassigne toujours les réservations, et reçoit toujours les nouvelles demandes. En revanche, il ne modifie plus le kilométrage ni le QR code d'un véhicule et ne reçoit plus les notifications d'incident ni de problème au départ ou au retour : ces actions passent au responsable véhicule. Pour emprunter un véhicule, il lui faut toujours le rôle Chauffeur VL ou Chauffeur VPSP. Les cadres actuels reçoivent aussi le rôle « Responsable véhicule » lors de la mise à jour : ils gardent donc ces accès et ces notifications tant qu'un administrateur ne leur retire pas ce rôle.
- **Reprise des cadres existants** — chaque cadre reçoit aussi le rôle « Responsable véhicule » dans les unités locales où il est cadre : personne ne perd l'accès qu'il avait aux véhicules.
- **Légende des rôles** — elle décrit le nouveau rôle et le périmètre révisé du cadre.

## [5.32.5] — 23 octobre 2026

### Corrections

- **Rapport de mission : liste des chauffeurs vide** — à l'étape « Équipage », la liste « Chauffeur » ne proposait personne aux CI / RPAPS, ni à quiconque déposant un rapport via le QR code d'une unité locale. Elle propose désormais les chauffeurs actifs.
- **Rapport de mission par QR code d'unité locale : bons véhicules** — la liste « Véhicule utilisé » affiche maintenant les véhicules de l'unité locale du QR code, et non ceux de l'unité locale de la personne connectée.

## [5.32.4] — 23 octobre 2026

### Corrections

- **Retour d'un véhicule après une désinfection : liste des responsables vide** — pour les chauffeurs, la liste « Responsable de la désinfection » ne proposait personne, alors que ce champ est obligatoire : le véhicule ne pouvait pas être rendu. Elle propose désormais les membres actifs de l'unité locale du véhicule, depuis la fiche véhicule comme depuis le QR code.

## [5.32.3] — 23 octobre 2026

### Améliorations

- **Correction du kilométrage et du carburant identique partout** — le bloc « Le kilométrage et/ou le niveau d'essence est erroné » est désormais le même dans la fiche véhicule et après le scan du QR code (même présentation, mêmes contrôles, mêmes alertes).
- **Moins de notifications inutiles** — signaler des données incorrectes sans rien changer aux valeurs n'envoie plus de notification « Données incorrectes » aux responsables, y compris depuis la fiche véhicule.

## [5.32.2] — 23 octobre 2026

### Corrections

- **Prise d'un véhicule depuis sa fiche : kilométrage réel effacé** — effacer le champ « Kilométrage réel » le laisse désormais vide (et la validation est bloquée tant qu'il n'est pas rempli), au lieu d'y inscrire 0 et de risquer d'enregistrer un compteur à 0 km.

## [5.32.1] — 23 octobre 2026

### Corrections

- **Emprunt par QR code : alerte d'incident** — prendre un véhicule via son QR code en indiquant l'état « Dégradé » ou « Problème signalé » prévient désormais le président et les cadres de l'unité locale du véhicule, comme une prise depuis la fiche véhicule.

## [5.32.0] — 23 octobre 2026

### ✨ Nouveautés

- **Kilométrage corrigé à la baisse : confirmation demandée** — à la prise d'un véhicule (fiche véhicule ou QR code), si le kilométrage réel saisi est inférieur au kilométrage connu, un avertissement s'affiche sous le champ et une confirmation est demandée avant d'enregistrer. Une faute de frappe (1 200 au lieu de 12 000 km) ne fait plus reculer le compteur du véhicule par mégarde.

### Corrections

- **2ème conducteur : seuls les chauffeurs actifs et habilités sont acceptés** — à la prise d'un véhicule, le 2ème conducteur doit être différent de vous, actif et habilité au type de véhicule (VL ou VPSP), y compris si la demande ne passe pas par l'écran.
- **Ajout d'un 2ème conducteur à un trajet en cours** — sur la fiche véhicule, l'encadré « Ajouter 2nd cond. » propose désormais la liste des chauffeurs habilités aux chauffeurs eux-mêmes (elle était vide).
- **Correction du kilométrage d'un véhicule connecté via le QR code** — ressaisir la valeur affichée comme « réelle » est désormais bien pris en compte, même si la valeur lue en direct sur le véhicule diffère.
- **Page du QR code d'un véhicule emprunté** — si le conducteur n'a pas de nom renseigné, son email est affiché.

## [5.31.1] — 23 octobre 2026

### Corrections

- **Prise d'un véhicule depuis sa fiche : la liste du 2ème conducteur était vide** — pour les chauffeurs (CHVL, CHVPSP) et les autres rôles non gestionnaires, la liste déroulante « 2ème Conducteur » ne proposait personne. Elle affiche désormais les chauffeurs habilités au type de véhicule.
- **Page du QR code d'un véhicule emprunté : 2ème conducteur affiché** — l'encadré « En mission avec… » indique désormais aussi le nom du 2ème conducteur.

## [5.31.0] — 23 octobre 2026

### ✨ Nouveautés

- **Emprunt par QR code : 2ème conducteur** — le formulaire d'emprunt affiché après le scan du QR code permet désormais d'ajouter un 2ème conducteur, choisi parmi les chauffeurs habilités au type de véhicule (VL ou VPSP), toutes unités locales confondues. Le 2ème conducteur peut ensuite rendre le véhicule lui-même.

### Corrections

- **Emprunt par QR code : corriger le kilométrage et le carburant** — après le scan du QR code d'un véhicule, le formulaire d'emprunt propose désormais la case « Le kilométrage et/ou le niveau d'essence est erroné », comme la fiche véhicule. Une fois cochée, elle permet de saisir le kilométrage réel et le niveau réel ; ces valeurs sont enregistrées au départ et le président, les cadres et les administrateurs reçoivent la notification « Données incorrectes ».

## [5.30.1] — 22 octobre 2026

### Corrections

- **Consignes en cas d'incident** — la marche à suivre invite désormais à prévenir son responsable de mission ou le cadre de permanence, au lieu d'un « RESPO de permanence » qui ne correspond plus à aucune fonction de garde.

## [5.30.0] — 22 octobre 2026

### ✨ Nouveautés

- **Notes de frais : validation par le responsable d'activité, puis par le président** — un nouveau rôle « Responsable d'activité » (RESPO) valide en premier les notes de frais de son unité locale : il signe dans la colonne « Le responsable » du PDF officiel, et la note passe au statut « Validée par le responsable ». Le président signe ensuite : sa signature et le tampon de l'unité locale (s'il est configuré) sont apposés ensemble dans la colonne « Tampon de la structure ». Le paiement par le trésorier ne change pas.
- **Tampon de l'unité locale plus grand et lisible** — sur le PDF validé, le tampon est environ 30 % plus grand qu'avant et placé à côté de la signature du président, sans plus jamais la chevaucher.
- **Le président peut signer à la place du responsable** — sur une note soumise, le bouton « Signer pour le responsable et valider » pose les deux signatures d'un coup et valide les deux étapes.
- **Refus à chaque étape** — le responsable d'activité comme le président peuvent refuser une note, avec un commentaire et une signature ; le refus reste définitif.
- **Notifications** — à la soumission, les responsables d'activité et le président de l'unité locale sont prévenus ; après la validation du responsable, seul le président l'est, et le demandeur reçoit « Note de frais validée par le responsable ».

### 🔒 Sécurité

- **Personne ne valide sa propre note de frais** — une note créée par un responsable d'activité est validée par un autre responsable de l'unité locale ou par le président.
- **Un président ne crée plus de note de frais à son nom** — le bouton « Nouvelle note de frais » ne lui est plus proposé.
- **Le tampon de l'unité locale n'apparaît plus qu'une fois la note validée par le président** — il n'est plus imprimé dès la soumission.

### 🔧 Changements

- Les notes déjà soumises avant cette version suivent l'ancien circuit : le président les valide en une seule étape, comme avant.
- Le responsable d'activité n'a de droits que sur les notes de frais : les anciens accès « responsable » aux réservations, aux statistiques et à l'édition manuelle du kilométrage sont retirés.

## [5.29.1] — 22 octobre 2026

### 🐛 Corrections

- **Notifications lisibles sur mobile** — sur téléphone, la cloche ouvre désormais ses notifications dans une fenêtre qui occupe le bas de l'écran, au lieu d'un petit menu illisible coincé dans le menu latéral. On la ferme avec la croix, en touchant le fond ou avec Échap ; toucher une notification ouvre la page concernée et referme aussi le menu. Sur ordinateur, le menu reste le même et se ferme aussi avec Échap.

## [5.29.0] — 22 octobre 2026

### ✨ Nouveautés

- **Alertes automatiques de désinfection** — chaque matin, les administrateurs et les chauffeurs VPSP de l'unité locale reçoivent une notification quand la prochaine désinfection d'un véhicule suivi est à 14 jours ou moins, puis une seconde quand l'échéance est dépassée. Chaque étape n'est signalée qu'une seule fois ; une nouvelle échéance après une désinfection relance le cycle.
- **Alertes automatiques d'inventaire** — chaque matin, les administrateurs de l'unité locale reçoivent un résumé unique des nouveautés : lots qui arrivent à un mois de leur péremption, lots périmés et produits passés sous leur stock minimum, avec les premiers noms concernés. Rien n'est envoyé s'il n'y a rien de nouveau.

## [5.28.0] — 22 octobre 2026

### ✨ Nouveautés

- **Vous êtes prévenu des décisions qui vous concernent** — quand votre réservation est validée, vous recevez désormais aussi une notification sur votre appareil (et non plus seulement dans l'application). Si un responsable annule votre réservation (ou une série de réservations récurrentes), vous en êtes informé avec le véhicule et les dates. Pour une note de frais, vous êtes prévenu à chaque étape : validée, validée en attente de paiement, payée, ou refusée avec le motif.
- **Les responsables sont prévenus des incidents déclarés** — dès qu'un accident ou une amende flash est soumis, le Président et les Cadres de l'unité locale reçoivent une notification indiquant le type d'incident et le véhicule, sans le nom de la personne qui l'a déclaré.

### 🐛 Corrigé

- **Plus de notifications en double** — une personne cumulant plusieurs rôles (par exemple Administrateur et Président) ne reçoit plus qu'une seule notification pour une même demande de réservation.
- **Les notifications ouvrent la bonne application** — le lien d'une notification pointait toujours vers la version officielle du site ; il ouvre maintenant l'application depuis laquelle vous l'avez reçue (aperçu ou local compris).
- Vous ne recevez jamais de notification pour une action que vous avez faite vous-même (par exemple valider votre propre réservation).

## [5.27.0] — 22 octobre 2026

### ✨ Nouveautés

- **Notifications push natives, sans service tiers** — les alertes (réservations, incidents, notes de frais, utilisation suspecte…) arrivent désormais directement sur votre appareil via le standard du navigateur, sans passer par un prestataire externe. Si vous aviez déjà autorisé les notifications, votre appareil se réabonne tout seul au prochain chargement de l'application ; sinon, un bandeau discret « Activer les notifications » vous le propose (« Plus tard » le masque pendant 30 jours). L'interrupteur de la cloche reste disponible.

### 🔧 Modifié

- **Déconnexion** — l'appareil est désabonné des notifications push au moment de la déconnexion : vous ne recevez plus les alertes d'un compte sur un appareil partagé après vous être déconnecté.
- **Un clic sur une notification** ouvre ou met au premier plan l'onglet de l'application sur la bonne page.

## [5.26.1] — 22 octobre 2026

### 🐛 Corrections

- **Planning des véhicules : horaires justes pour les réservations sur plusieurs jours** — une réservation du 30 à 7h au 31 à 7h affichait « 07:00 » les deux jours, laissant croire que le véhicule était pris le 31 à 7h alors qu'il y redevient libre. Chaque case indique désormais la portion du jour : « 07:00 → » le premier jour, « Journée » les jours intermédiaires et « → 07:00 » (heure de rendu) le dernier jour. Sur une seule journée, l'heure de début et l'heure de fin s'affichent (« 07:00 → 18:00 »). Même chose pour les emprunts terminés. Une réservation qui se termine à minuit pile n'apparaît plus sur le lendemain et s'affiche « 07:00 → 00:00 ».
- **Planning des véhicules à jour sans recharger la page** — après une réservation, un emprunt ou un retour fait depuis la page Véhicules, le calendrier se met à jour tout seul.

## [5.26.0] — 22 octobre 2026

### ✨ Nouveautés

- **Périodicité de désinfection des VPSP réglable** — la prochaine désinfection d'un VPSP est désormais prévue 3 mois après la dernière (au lieu de 42 jours). Le choix « Désinfection tous les… 1, 2 ou 3 mois » est disponible pour chaque VPSP dans les fenêtres de création et d'édition du véhicule ; modifier la périodicité met aussitôt à jour la date de prochaine désinfection. Les échéances existantes sont recalculées à 3 mois après la dernière désinfection : un VPSP affiché « En retard » peut donc redevenir à jour.

## [5.25.2] — 17 octobre 2026

### 🐛 Corrections

- **Papiers de conduite : nombre de jours restants exact autour du changement d'heure** — quand le délai de grâce de 14 jours englobait un passage à l'heure d'hiver ou d'été, le bandeau annonçait un jour de trop (« 15 jours restants »). Le décompte est désormais toujours juste.

## [5.25.1] — 17 octobre 2026

### 🔒 Sécurité

- **Mise à jour de sécurité de l'application** — plusieurs failles signalées dans des composants utilisés par Martine ont été corrigées, dont une faille critique dans la génération d'images et des failles de l'envoi d'e-mails et du traitement des photos. Aucun changement visible pour vous : l'application fonctionne comme avant.

## [5.25.0] — 17 octobre 2026

### ✨ Nouveautés

- **Scanner de document pour le compte rendu de mission** — à l'étape « Compte rendu signé », le bouton « Appareil photo » ouvre désormais un vrai scanner : le contour du document est détecté en direct, la photo se déclenche toute seule quand le cadre est stable (ou à la main), et vous pouvez ajuster les quatre coins avant validation. Le document est redressé à ses vraies proportions (une feuille A4 reste une feuille A4, même photographiée de biais) et son contraste amélioré, en couleur ou en noir & blanc. La détection des bords est plus fiable et le contour affiché plus stable. Un choix « Original / Couleur / Noir & blanc » est proposé : par défaut, la page est simplement redressée, sans aucun traitement de couleur.
- **Plusieurs pages en un seul fichier** — enchaînez les pages d'un compte rendu : elles sont réunies dans un seul PDF, avec vignettes et suppression possible d'une page (10 pages maximum par scan).
- Vous pouvez à tout moment passer à l'appareil photo du téléphone (bouton dans le scanner, tant qu'aucune page n'a été scannée) ; c'est aussi la solution proposée automatiquement si la caméra est refusée ou indisponible.

## [5.24.0] — 16 octobre 2026

### ✨ Nouveautés

- **Nouveau thème saisonnier « Noël »** — le super admin peut désormais le programmer depuis **Administration → Thèmes**, à côté de la Fête des vendanges de Montmartre et d'Halloween (sur une plage de dates qui ne recouvre pas celle d'un autre thème activé). Ambiance Noël traditionnel en vert sapin, or et crème : une guirlande d'ampoules colorées s'illumine sous la barre de navigation, ses ampoules s'allumant tour à tour avec un halo lumineux, le logo est entouré d'un cadre doré et de brins de houx, « Martine » et les titres passent dans une élégante police à empattements, soulignés d'un filet doré et suivis d'un brin de houx enneigé. Les boutons principaux deviennent vert sapin avec un liseré doré et une petite étoile, les cartes prennent un liseré doré, un bandeau vert ou or et un brin de houx dans un coin, et une neige légère tombe doucement sur le fond de la page, derrière les cartes et le texte, sans jamais gêner la lecture. Sur les grands écrans, un sapin décoré entouré de cadeaux et des boules suspendues s'installent dans les marges. La croix rouge du logo, les boutons de suppression et les alertes restent inchangés, et rien ne se décale. Si vous avez demandé à votre appareil de limiter les animations, la neige n'apparaît pas et la guirlande reste allumée sans clignoter. À l'impression, la neige, la guirlande et les décors des marges disparaissent.
- **Icône du thème selon la saison** — le bouton qui masque ou réaffiche le thème dans la barre de navigation montre désormais un sapin pendant Noël (un fantôme pendant Halloween, une grappe pendant les vendanges).

## [5.23.0] — 16 octobre 2026

### ✨ Nouveautés

- **Nouveau thème saisonnier « Halloween »** — un second habillage s'ajoute dans l'onglet « Thèmes » de l'administration, à activer comme celui des vendanges (activation, plage de dates, UL concernées). L'ambiance est ludique : citrouilles souriantes, chauves-souris, petits fantômes et toiles d'araignée, en orange citrouille, violet nuit et vert slime. Une guirlande pend de la barre de navigation, le logo et les titres sont décorés, les cartes portent un coin de toile d'araignée, et une maison hantée et un chaudron illustrent les marges des grands écrans. Le rendu existe en mode clair et en mode sombre, sans rien déplacer dans l'application, et le bouton de déconnexion et les boutons de suppression restent rouges.
- **Bouton du thème aux couleurs de la saison** — le bouton de la barre de navigation qui masque ou réaffiche le thème saisonnier montre désormais l'icône du thème en cours : une grappe de raisin pour les vendanges, un petit fantôme pour Halloween.
## [5.22.2] — 16 octobre 2026

### 🐛 Corrections

- **Compte rendu de mission : la saisie n'est plus perdue pendant la prise de photo** — sur certains téléphones Android, ouvrir l'appareil photo pour photographier le rapport signé (DPS, PAPS) ou les photos de communication faisait recharger la page et tout le compte rendu repartait de zéro. La saisie est désormais conservée en brouillon sur l'appareil : au retour, vous reprenez à l'étape où vous étiez, avec vos réponses et les photos déjà ajoutées. Un bandeau « Brouillon restauré » le signale, avec un bouton **Recommencer** pour repartir d'un formulaire vierge. Le brouillon est effacé dès l'envoi du compte rendu (et oublié au bout de 24 h).
- **Compte rendu DPS/PAPS : rapport signé toujours vérifié à l'envoi** — si le rapport signé manque au moment de soumettre, le formulaire revient sur l'étape « Rapport signé » au lieu d'envoyer un compte rendu incomplet.

## [5.22.1] — 16 octobre 2026

### 🐛 Corrections

- **Comptes rendus de mission : pièces jointes accessibles** — les personnes autorisées à consulter un compte rendu (administrateurs et responsables de l'UL, auteur du rapport) voient de nouveau le rapport signé et les photos de la mission. Jusqu'ici, l'affichage était refusé (« Forbidden ») pour tous sauf les super admins.

## [5.22.0] — 3 octobre 2026

### ✨ Nouveautés

- **Journal d'audit paginé** — l'onglet « Journal d'audit » affiche désormais les événements par pages de 10 lignes, au lieu d'une longue liste à rallonger avec « Charger plus ». On navigue page par page, ou directement vers la première ou la dernière page, et un champ « Aller à » ouvre la page de votre choix. La barre indique « Page X sur Y » et le nombre total d'événements. Changer de personne dans le filtre ramène à la première page.
- **Journal d'audit : liste stable** — la liste est figée au moment où vous l'ouvrez : de nouvelles actions pendant la consultation ne décalent plus les pages. Le bouton **Actualiser** affiche les événements arrivés entre-temps et revient à la première page.
- **Administration : vue conservée** — l'onglet ouvert est gardé dans l'adresse, ainsi que la page et la personne filtrée du journal d'audit : un rechargement ou un lien partagé rouvre exactement la même vue.

### 🎨 Améliorations

- **Pagination harmonisée** — les listes paginées (notes de frais, historique des trajets, historique d'entretien, réservations à venir, inventaire, journal d'audit) partagent désormais la même barre : flèches précédent / suivant et « Page X sur Y ».

## [5.21.0] — 3 octobre 2026

### ✨ Nouveautés

- **Thèmes saisonniers** — le super admin peut désormais habiller l'application pour un événement, depuis le nouvel onglet **Administration → Thèmes**. Chaque thème s'active sur une plage de dates précise (début et fin incluses, heure de Paris) ; la plage d'un thème activé ne peut pas recouvrir celle d'un autre thème activé sur les mêmes UL. Le premier thème est la **Fête des vendanges de Montmartre**, habillée comme l'affiche de la fête (sérigraphie pop : jaune, bleu, rose, vert feuille et violet raisin) avec du raisin et de la vigne partout : une branche de vigne chargée de grappes pend le long de la barre de navigation, soulignée d'un gros filet (noir en clair, jaune en sombre), « Martine » et les titres passent en grandes capitales condensées, soulignées d'un trait épais et suivies d'une grappe et d'une feuille, le logo est entouré d'un cadre et de feuilles de vigne, les boutons principaux deviennent violet raisin avec une ombre jaune et une petite grappe, les cartes prennent un trait d'encre, une ombre décalée jaune, bleue ou rose et une feuille avec une grappe dans un coin, et le fond de page reçoit une fine trame de points. Sur les grands écrans (à partir de 1400 px de large et 720 px de haut), le Sacré-Cœur, la vigne chargée de grappes, des enceintes et un casque s'installent dans les marges, sans jamais empiéter sur le contenu. La croix rouge du logo, les boutons de suppression et les alertes restent inchangés. Rien ne se décale et aucun bandeau n'apparaît.
- **Thème réservé à certaines UL** — un thème peut être limité à une ou plusieurs unités locales, ou rester ouvert à toutes. Il s'affiche selon l'UL active dans le sélecteur d'UL : en passant de Paris 17 à Paris 18, l'habillage apparaît (ou disparaît) sans recharger la page. Deux thèmes ne sont en conflit que si leurs dates et leurs UL se recouvrent.
- **Afficher ou masquer le thème** — quand un thème est actif, une petite icône de grappe apparaît dans la barre de navigation, à côté du bouton clair/sombre, pour le masquer ou le réafficher. Le choix est mémorisé sur votre appareil.

## [5.20.1] — 3 octobre 2026

### 🐛 Corrections

- **Retour d'un véhicule : pourcentage du niveau de batterie ou de carburant** — au moment de rendre un véhicule, le curseur du niveau de batterie (ou de carburant) n'indiquait aucune valeur. Le pourcentage choisi s'affiche désormais à côté du libellé et suit le curseur en temps réel.

## [5.20.0] — 2 octobre 2026

### ✨ Nouveautés

- **Journal d'audit (super admin)** — un nouvel onglet « Journal d'audit » dans Administration montre qui a fait quoi dans l'application : connexions, créations, modifications et suppressions (véhicules, trajets, réservations, notes de frais, rôles des utilisateurs…), avec la date, l'auteur, l'action, l'élément concerné et le résultat. Les actions refusées ou en erreur apparaissent aussi, signalées en couleur.
- **Filtre par personne** — choisissez un utilisateur pour ne voir que ses actions ; « Charger plus » remonte dans l'historique.
- Lors d'une impersonnalisation, l'action est attribuée au super admin qui l'a réalisée, avec la mention de la personne incarnée. Seules les actions des 30 derniers jours sont conservées ; aucune donnée saisie (contenu des formulaires, mots de passe, fichiers) n'est enregistrée.

## [5.19.1] — 2 octobre 2026

### 🐛 Corrections

- **Vue DT : badge d'UL déformé sur les cartes** — avec un statut long (« Potentiellement disponible ») ou un nom de véhicule long (« 176 - Renault Kangoo »), le badge de l'UL était écrasé à côté du nom. Le nom revient à la ligne entre ses mots et le badge d'UL passe proprement en dessous.

## [5.19.0] — 2 octobre 2026

### ✨ Nouveautés

- **Vue DT : trouver les véhicules libres, maintenant ou sur une période** — en Vue DT, un panneau de filtres remplace la barre de statut. Choisissez `Maintenant` ou une `Période` (début et fin, ou les raccourcis Aujourd'hui, Demain, Ce week-end, 7 prochains jours), puis filtrez par disponibilité et par type de véhicule : chaque puce indique combien de véhicules correspondent, et une phrase résume le résultat (« 4 véhicules · VPSP · disponibles du sam. 10 oct. 08:00 au sam. 10 oct. 20:00 »).
- **Cinq statuts de disponibilité** — Disponible, Potentiellement disponible (véhicule parti en mission sans retour saisi, pour une période à venir), Réservé, En mission et Maintenance. Un véhicule réservé affiche chaque réservation de la période : créneau, réservant, « en attente » ou « validée », et motif.
- **Lien partageable** — les filtres sont conservés dans l'adresse de la page : un lien copié ouvre exactement la même vue pour un autre cadre de la même DT.
- Une période déjà terminée est signalée avec un lien « Revenir à Maintenant » ; une période déjà commencée est calculée à partir de maintenant. Sur téléphone, les filtres se replient derrière un bouton « Filtres ».

## [5.18.4] — 2 octobre 2026

### 🐛 Corrections

- **Pages qui pouvaient rester bloquées sur de gros volumes** — l'affichage ou l'enregistrement de données volumineuses (longues listes, statistiques, exports) pouvait rester suspendu sans message jusqu'à l'expiration du délai. Ces opérations aboutissent désormais normalement.

## [5.18.3] — 2 octobre 2026

### 🔧 Améliorations

- **Fenêtre du chat du référentiel opaque** — la fenêtre n'est plus transparente : le contenu de la page ne se voit plus à travers, les réponses se lisent sans gêne en thème clair comme en sombre.

## [5.18.2] — 1er octobre 2026

### 🐛 Corrections

- **Fin d'import du référentiel bloquée** — la dernière étape de l'import (mise en service du nouveau guide) restait suspendue jusqu'à expiration du délai sur un guide de plusieurs centaines de pages. Elle se termine désormais en une seconde environ.

## [5.18.1] — 1er octobre 2026

### 🐛 Corrections

- **Import du référentiel qui n'aboutissait pas** — l'indexation d'un gros guide (plusieurs centaines de pages) pouvait échouer en fin de traitement sur un dépassement de délai. Elle est désormais bien plus rapide et va jusqu'au bout.
- **Reprendre une indexation interrompue** — si un import s'arrête en cours de route (onglet fermé, coupure réseau), l'onglet « Référentiel » affiche où il en était et propose « Reprendre l'indexation », sans avoir à renvoyer le fichier.

## [5.18.0] — 1er octobre 2026

### ✨ Nouvelles fonctionnalités

- **Interroger le guide pratique PSE** — un nouveau bouton flottant (livre), au-dessus du bouton « Signaler un bug », ouvre un chat : posez votre question (« hémorragie », « PLS », « RCP enfant », « DAE »…) et obtenez les 5 pages les plus pertinentes du guide, avec le titre de la fiche et un extrait où vos mots sont surlignés. La recherche ignore les accents et les mots courants, et comprend quelques abréviations (RCP, DAE, AVC, PLS).
- **Ouvrir la page dans le guide** — « Ouvrir p. X » affiche la page dans la liseuse plein écran, directement au bon endroit, sans télécharger tout le document.
- **Import du référentiel par le super admin** — un nouvel onglet « Référentiel » dans l'administration permet d'importer le PDF du guide, avec une barre de progression pour l'envoi puis pour l'indexation des pages. L'ancien référentiel reste consultable jusqu'à la fin de l'import du nouveau.
- Le chat n'affiche que le texte officiel du guide, rappelé en permanence : « Extraits du référentiel — ne remplace ni la formation ni la régulation (15) ».

## [5.17.1] — 1er octobre 2026

### 🔧 Améliorations

- **Guide de vérification en paysage sur téléphone** — un nouveau bouton « Pivoter » dans la liseuse affiche la page tournée pour la lire téléphone tenu en paysage, en plein écran. Le glissé du doigt suit le sens de lecture, et le choix est mémorisé sur l'appareil pour les prochaines ouvertures.

## [5.17.0] — 1er octobre 2026

### ✨ Nouvelles fonctionnalités

- **Guide de vérification du véhicule** — les administrateurs peuvent joindre un guide de vérification au format PDF (4 Mo maximum) depuis la création ou la modification d'un véhicule, puis le remplacer ou le retirer. Un fichier qui n'est pas un PDF, ou trop volumineux, est refusé avec un message explicite.
- **Lire le guide dans l'appli** — sur la page du véhicule, une carte « Guide de vérification » permet de l'ouvrir en plein écran, page par page : boutons précédent / suivant, flèches du clavier ou glissé du doigt sur téléphone, avec le numéro de page affiché. Il se ferme par la croix ou la touche Échap.
- **Télécharger le guide** — le fichier est enregistré sous son nom d'origine.
- **Aussi depuis le QR code du véhicule** — tout bénévole qui scanne le QR code peut lire et télécharger le guide, même s'il appartient à une autre unité locale.
- Si le véhicule est créé mais que le guide est refusé, le véhicule est bien conservé : un message l'indique, et le guide peut être joint à nouveau depuis la modification du véhicule.

## [5.16.0] — 24 septembre 2026

### ✨ Nouvelles fonctionnalités

- **Nouveau menu « Uniformes »** — empruntez les pièces d'uniforme de votre unité locale : choisissez les articles et les tailles disponibles, ajoutez-les à votre panier puis validez. Si une pièce n'est plus disponible entre-temps, l'emprunt est refusé et rien n'est enregistré.
- **Emprunter en scannant le QR code Uniformes de l'UL** — tout bénévole connecté peut s'en servir, même sans rôle attribué ou s'il appartient à une autre unité locale. L'emprunt est enregistré à son nom.
- **« Mes pièces empruntées »** — en haut de la page Uniformes, retrouvez les pièces que vous détenez. Rendez-les une par une ou toutes d'un coup, en indiquant si elles sont propres ou sales et en laissant un commentaire si besoin (bouton manquant, tache…).
- **Liste « À laver »** — une pièce rendue sale n'est pas reprêtée tant qu'elle n'a pas été lavée. N'importe quel bénévole peut la marquer propre, elle redevient alors disponible.
- **Suivi des emprunts** — les cadres, présidents et administrateurs voient qui a emprunté quoi parmi les pièces de leur UL, avec les dates, l'état au retour et les commentaires.
- **Gestion du catalogue** — les administrateurs ajoutent, renomment ou retirent des articles et des tailles, ajustent le nombre de pièces, et impriment le QR code Uniformes de leur UL.
- **Plus de réglages pour les menus** — les menus « Frais » et « Uniformes » peuvent maintenant être activés, réservés ou désactivés depuis l'administration, et une nouvelle option « Super admin uniquement » s'ajoute à « Admin uniquement ».

### 🐛 Corrections

- **Les réglages des menus s'appliquent à tous les utilisateurs** — un menu désactivé ou réservé restait jusqu'ici visible pour la plupart des utilisateurs. « Admin uniquement » concerne désormais tous les administrateurs, et plus seulement les super admins.

## [5.15.0] — 21 septembre 2026

### ✨ Nouvelles fonctionnalités

- **Générer et imprimer le QR code de son UL depuis l'écran des comptes rendus de mission** — un bouton « QR Code » apparaît en haut de la page Missions pour les cadres, présidents et administrateurs, ouvrant une fenêtre pour télécharger le QR code de leur UL active, copier son lien ou le régénérer (ce qui invalide aussitôt l'ancien code imprimé).

### 🔧 Améliorations

- **Reconnexion automatique en cas de session expirée** — si la session expire pendant la rédaction d'un compte rendu de mission (formulaire classique ou dépôt par QR code), l'application propose désormais de se reconnecter au lieu d'afficher une erreur générique.
- **Accessibilité des pages de scan** — les états de chargement et d'erreur des pages ouvertes par un QR code (véhicule, stock, UL) sont maintenant annoncés aux lecteurs d'écran.
- **Fiche d'un compte rendu de mission** — la consultation de sa propre fiche fonctionne désormais de façon fiable même dans certaines configurations où l'identifiant de session diffère de l'identifiant en base.
- **Modales de gestion du stock** — une double validation accidentelle (double-clic ou double-Entrée) sur un formulaire (article, lot, import CSV) n'envoie plus deux fois la même demande.

## [5.14.0] — 21 septembre 2026

### ✨ Nouvelles fonctionnalités

- **Déposer un compte rendu de mission en scannant le QR code de son UL** — chaque unité locale dispose désormais de son propre QR code. Le scanner ouvre directement le formulaire de compte rendu, déjà rattaché à l'UL : plus besoin de choisir la structure, l'étape « UL / DT » disparaît et un bandeau rappelle « Rattaché à … ». La génération et l'impression du QR code seront disponibles dans une prochaine version.
- **Ouvert à tous les bénévoles présents sur le poste** — contrairement au formulaire habituel, réservé aux CI/RPAPS et aux administrateurs, le dépôt par QR code est accessible à n'importe quel compte actif, y compris à un bénévole sans rôle attribué. Seuls les comptes inactifs sont refusés.
- **Confirmation sur place, sans quitter la page** — une fois le compte rendu envoyé, un message de confirmation s'affiche avec un bouton « Nouveau rapport » pour enchaîner un second dépôt. Aucune redirection vers un écran dont le bénévole n'aurait pas forcément l'accès.

## [5.13.0] — 18 septembre 2026

### ✨ Nouvelles fonctionnalités

- **Détailler les interventions d'un poste** — quand un compte rendu déclare au moins une intervention, une nouvelle étape « Répartition interventions » s'ajoute juste après « Général ». On y ventile le même total deux fois : par type de prise en charge (soins sans décharge ni évac, décharge, mise en oeuvre DAE, évac CRF, évac Autres) et par nature (petits soins, malaise, traumatisme, inconscience, arrêt cardiaque).
- **Un compteur en direct pour chaque grille** — chaque groupe affiche son total courant face au nombre d'intervention à atteindre (ex. « 2 / 3 »). Tant que l'une des deux grilles ne tombe pas juste, le passage à l'étape suivante est refusé avec un message explicite.
- **La répartition apparaît sur la fiche du compte rendu** — deux tableaux « Répartition des interventions » listent les catégories renseignées. Les comptes rendus déposés avant cette nouveauté continuent d'afficher leur total seul, sans section ni erreur.

### 🔧 Améliorations

- **« Nombre de victimes prises en charge » devient « Nombre d'intervention »** dans le formulaire et sur la fiche détaillée ; la colonne « Victimes » de la liste des comptes rendus s'intitule désormais « Interventions ». Le chiffre affiché est inchangé.

## [5.12.0] — 18 septembre 2026

### ✨ Nouvelles fonctionnalités

- **Choisir l'UL ou la DT du poste au début du compte rendu** — une première étape « UL / DT » s'ajoute au formulaire de compte rendu de mission. On y sélectionne l'unité locale qui héberge le poste, ou directement une Direction Territoriale (ex. « DT 75 ») pour un poste de niveau départemental. Le compte rendu reste rattaché à ce choix, et non plus à l'UL sur laquelle on se trouvait au moment de la saisie.
- **Toutes les ULs sont proposées, pas seulement la sienne** — la liste couvre l'ensemble des unités locales ainsi qu'une entrée par Direction Territoriale existante. On peut donc renseigner un poste tenu pour une autre UL sans changer d'UL active au préalable.
- **Onglet « Mes rapports »** — chacun retrouve l'intégralité des comptes rendus qu'il a déposés, toutes ULs et DT confondues, même après avoir changé d'UL active. Chaque ligne indique l'UL ou la DT de rattachement.
- **Onglet « Tous les rapports » pour les responsables** — les administrateurs, présidents et cadres disposent d'une seconde vue listant les comptes rendus de l'UL actuellement sélectionnée en haut de page. Changer d'UL avec le sélecteur existant change la liste affichée.

### 🔧 Améliorations

- **L'UL ou la DT du rapport est affichée sur sa fiche détaillée**, à côté de la date et du lieu.

## [5.11.0] — 17 septembre 2026

### ✨ Nouvelles fonctionnalités

- **Créer un stock complet depuis un fichier CSV** — un bouton « Importer un CSV » s'ajoute à côté de « Nouveau stock » sur la page Inventaire. On donne un nom au stock, on choisit son fichier, et tous les articles sont créés d'un coup, avec leurs quantités, catégories, dates de péremption, seuils d'alerte et notes. Fini la saisie article par article pour monter un nouveau stock.
- **Import tout ou rien, avec les erreurs listées ligne par ligne** — si une seule ligne du fichier est incorrecte (nom manquant, quantité qui n'est pas un nombre, date impossible), rien n'est importé et la liste des lignes à corriger s'affiche avec leur numéro et la colonne fautive. Aucun stock à moitié rempli à nettoyer derrière.

## [5.10.2] — 17 septembre 2026

### 🐛 Corrections

- **Scan de QR code avant connexion** — quand on scanne le QR code d'un véhicule ou d'un article de stock sans être connecté, on arrive maintenant directement sur la bonne page après s'être connecté, au lieu de retomber sur la page d'accueil et devoir re-scanner.

## [5.10.1] — 17 septembre 2026

### 🔒 Correctifs de sécurité

- **Envoi d'emails sécurisé** — les emails envoyés par l'application (notifications, réinitialisation de mot de passe...) ne peuvent plus être détournés vers un domaine malveillant, et l'application est protégée contre un ralentissement provoqué par une liste de destinataires malformée.

## [5.10.0] — 17 septembre 2026

### ✨ Nouvelles fonctionnalités

- **Réserver un véhicule en deux clics depuis le tableau de bord** — un bouton « 📅 Réserver » prend place aux côtés de « Emprunter » sur la page Véhicules. Il ouvre la liste des véhicules, puis le formulaire de réservation, sans jamais quitter la page ni passer par la fiche du véhicule.
- **Les véhicules en mission ou à l'atelier sont réservables** — contrairement à l'emprunt, qui exige un véhicule disponible tout de suite, la réservation porte sur un créneau futur : un véhicule sorti aujourd'hui peut être réservé pour la semaine prochaine. Seul le permis filtre la liste — un chauffeur VL ne voit pas les VPSP, et inversement.
- **L'occupation du véhicule est affichée pendant la réservation** — un mini-calendrier montre les jours déjà pris par une réservation, un emprunt ou une maintenance, et permet de choisir la plage de dates d'un clic à l'autre. La navigation d'un mois à l'autre permet de réserver au-delà du mois courant.
- **Le formulaire rapide est le même que celui de la fiche véhicule** — mêmes dates et heures, même motif, même choix du chauffeur pour les responsables, même option de récurrence, et le même avertissement lorsque des créneaux sont ignorés faute de place.

## [5.9.0] — 16 septembre 2026

### ✨ Nouvelles fonctionnalités

- **Un véhicule peut partir à l'atelier sans attendre d'être rendu** — c'est le cas le plus courant : quelqu'un prend le véhicule justement pour l'amener en révision. Jusqu'ici il fallait attendre son retour pour déclarer la maintenance, et une fois déclarée elle restait invisible — la fiche n'affichait que « En mission ». La maintenance se déclare désormais à tout moment, et le bandeau rouge s'affiche aux côtés du bandeau d'emprunt.
- **Celui qui a le véhicule peut toujours le rendre** — le passer en maintenance pendant qu'il est dehors ne le déclare plus rentré : le bouton « Rendre le véhicule » reste en place pour son emprunteur. Une fois rendu, le véhicule bascule de lui-même en maintenance.
- **Sur le tableau de bord, les deux états s'affichent ensemble** — « En mission » et « 🔧 Maintenance » cohabitent sur la même carte, au lieu que l'un masque l'autre. Le filtre « 🔴 Maintenance » liste lui aussi ces véhicules, alors qu'ils en disparaissaient.
- **Le compteur « Maintenance » inclut les véhicules partis à l'atelier** — un véhicule conduit en révision était compté « En mission », ce qui laissait croire la flotte plus mobilisable qu'elle ne l'est. Il est désormais compté en maintenance, et une seule fois : le compteur annonce exactement ce que le filtre affiche.
- **Corriger ou annuler une maintenance depuis le calendrier** — ouvrir la fiche d'un événement de maintenance permet d'en changer les dates ou le motif, ou de le supprimer, sans passer par la fiche du véhicule. Valable pour les maintenances à venir comme pour celles en cours ; les maintenances passées restent consultables sans être modifiables. La suppression demande confirmation, et le véhicule redevient disponible aussitôt.
- **Un véhicule en maintenance ne peut plus être emprunté par mégarde** — y compris lorsque la maintenance a été programmée à l'avance, cas qui passait jusqu'ici entre les mailles du filet, et y compris en scannant le QR code du véhicule.
- **« Remettre en service » n'apparaît plus tant que le véhicule est dehors** — le bouton pouvait déclarer disponible un véhicule physiquement en mission, et laisser quelqu'un d'autre l'emprunter au même moment.

### 🔒 Correctifs de sécurité

- **Chaque unité locale reste maîtresse de sa flotte** — il n'est plus possible de mettre en maintenance, de remettre en service ni d'emprunter un véhicule appartenant à une autre unité locale. L'emprunt par QR code reste quant à lui ouvert entre unités, comme auparavant : c'est tout son intérêt quand on croise un véhicule en déplacement.
- **Les messages d'erreur ne renseignent plus sur la flotte des autres unités** — tenter d'emprunter un véhicule d'une autre unité répond exactement comme pour un véhicule inexistant, sans laisser deviner s'il existe ni dans quel état il se trouve.

## [5.8.0] — 14 septembre 2026

### ✨ Nouvelles fonctionnalités

- **L'historique des incidents s'ouvre à toute l'unité locale** — jusqu'ici, un bénévole n'y voyait que ses propres déclarations, et seuls les administrateurs voyaient l'ensemble. Désormais, tout membre de l'UL consulte l'historique complet des véhicules de son unité : la liste, le détail d'un rapport et son PDF. L'intérêt est collectif — savoir qu'un véhicule a déjà eu trois flashs radar ou un accrochage change la façon de le confier.
- **Le déclarant reste anonyme** — sur le rapport d'une autre personne, la ligne Auteur affiche « Anonyme ». Sur les siens, le nom s'affiche avec un badge « Vous ». L'anonymat est appliqué par le serveur : le nom et l'adresse e-mail du déclarant ne sont tout simplement pas transmis au navigateur, ils ne sont donc pas récupérables. Les administrateurs continuent de voir qui a déclaré quoi.
- **Les brouillons restent privés** — seuls les rapports validés sont partagés. Un brouillon en cours de rédaction n'est visible que de son auteur (et des administrateurs) : une déclaration inachevée n'a pas à circuler.
- **Modifier et supprimer ne changent pas** — continuer ou supprimer un brouillon reste réservé à son auteur et aux administrateurs. Voir davantage ne signifie pas pouvoir toucher davantage.

### 🔒 Correctifs de sécurité

- **Cloisonnement entre unités locales sur l'historique des incidents** — la liste des incidents d'un véhicule était résolue par le nom du véhicule, sans vérifier l'unité locale. Deux ULs pouvant nommer un véhicule à l'identique, les incidents de l'homonyme d'une autre UL pouvaient remonter. La résolution est désormais bornée à l'UL de la personne connectée, et un véhicule d'une autre UL est traité comme inexistant.
- **Les comptes INACTIF sont refusés sur l'historique des incidents** — au même titre que partout ailleurs dans l'application.

## [5.7.0] — 14 septembre 2026

### ✨ Nouvelles fonctionnalités

- **Un QR code par stock d'inventaire** — un bouton QR apparaît sur chaque onglet de la page Inventaire, réservé aux administrateurs. Il produit une affichette à imprimer et à coller sur l'armoire. En la scannant, n'importe quel bénévole connecté arrive sur une page dédiée à ce seul stock, sans passer par l'application.
- **Déclarer ce qu'on prend et ce qu'on remet** — la page liste les articles avec leur quantité, et un « − » / « + » sur chacun. On enchaîne plusieurs articles : les mouvements s'accumulent dans une barre récapitulative en bas de l'écran, chaque ligne affiche son total en attente, et un bouton unique valide le tout. Tant qu'on n'a pas validé, rien n'est enregistré — la page le dit.
- **Ajouter en désignant le lot** — un « + » demande à quel lot les unités s'ajoutent, en listant les dates de péremption existantes, avec la possibilité de créer un nouveau lot daté. Un « − » retire automatiquement du lot qui périme le plus tôt : c'est le bon réflexe, on n'a pas à y penser.
- **Déclarer plus que ce que l'écran affiche** — si l'écran indique 2 compresses et que vous en avez pris 5, vous saisissez 5. Le stock tombe à 0 et l'historique conserve « −5 » : l'écart révèle un inventaire désynchronisé au lieu de le masquer.
- **Aucune création d'article depuis le QR** — on ne peut qu'ajuster des articles existants. Créer, renommer ou supprimer reste réservé à la page Inventaire.
- **Le QR fonctionne pour tout le monde** — aucun rôle particulier n'est exigé, et aucune restriction d'unité locale : un renfort venu d'une autre UL peut déclarer ses mouvements. Chaque mouvement est enregistré au nom de la personne connectée.

### 🔒 Accès et rôles — à lire par les administrateurs d'unité locale

- **Cocher INACTIF bloque désormais réellement — et décocher débloque.** Jusqu'ici, cocher INACTIF dans l'éditeur de rôles répondait « enregistré » sans rien bloquer pour un compte rattaché à une unité locale, et l'opération inverse ne débloquait pas davantage. **Les administrateurs qui ont cru bloquer quelqu'un ne l'ont pas fait** : c'est l'information la plus importante de cette version. Le blocage vaut quelle que soit l'unité locale sur laquelle la personne se connecte, et prend effet au rafraîchissement de sa session.
- **INACTIF l'emporte sur tous les autres rôles.** Un compte portant INACTIF **et** Chauffeur VL était traité comme un chauffeur actif. Il est désormais bloqué partout : statistiques, notes de frais, budgets, signalement de bug, menu, QR véhicule et QR stock. **Les rôles attribués ne sont pas effacés** — décocher INACTIF rend l'accès immédiatement, sans rien réattribuer.
- **INACTIF s'attribue sur l'unité locale de rattachement.** L'option n'est plus proposée sur une UL secondaire, et la modification y est refusée. Posé ailleurs, le rôle ne bloquait le compte que par intermittence, selon l'UL active au moment de la connexion. Les comptes portant déjà un INACTIF mal placé restent modifiables.
- **Un compte sans rôle attribué peut utiliser les QR codes** — véhicules comme stocks. Un bénévole fraîchement inscrit, pas encore qualifié, peut consulter un véhicule, l'emprunter et déclarer des mouvements de stock. La restitution d'un véhicule reste réservée au conducteur du trajet ou à un administrateur, comme avant.

## [5.6.0] — 10 septembre 2026

### ✨ Nouvelles fonctionnalités

- **Dupliquer un stock d'inventaire** — un bouton ⧉ apparaît sur chaque onglet de la page Inventaire, à côté du crayon. Il crée un nouveau stock de votre unité locale à partir de celui-ci, avec tous ses articles : nom, catégorie, seuil d'alerte et notes. Le nom est pré-rempli en « <stock> (copie) », modifiable avant validation. Pratique pour monter un stock véhicule à partir du stock principal sans ressaisir la centaine d'articles un par un.
- **Choisir de copier ou non le stock réel** — une case « Copier le stock actuel (quantités + dates de péremption) » décide de ce qui est repris. Décochée, vous obtenez la liste des articles avec des quantités à zéro : le squelette du stock, à remplir. Cochée, chaque lot est recopié à l'identique, avec sa quantité et sa date de péremption. Quantités et péremptions vont ensemble : une quantité est toujours portée par un lot, qui porte lui-même sa date.
- **Une ligne d'historique honnête** — l'historique des mouvements n'est jamais recopié : ces mouvements n'ont pas eu lieu dans le nouveau stock. À la place, chaque article repris avec du stock reçoit une seule ligne « Import initial — dupliqué depuis <stock source> », à votre nom et à la date du jour.
- **Réservé aux administrateurs** — comme la création, le renommage et la suppression d'un stock. Le bouton n'apparaît pas pour les autres rôles.
- **Le stock d'origine n'est jamais touché** — la duplication ne lit que la source. En cas d'erreur en cours de copie, rien n'est écrit du tout : pas de stock à moitié rempli à nettoyer à la main.

## [5.5.0] — 10 septembre 2026

### ✨ Nouvelles fonctionnalités

- **Connecter un véhicule à son compte constructeur, depuis sa fiche** — un bouton « Connecter le véhicule » apparaît en haut de la fiche d'un véhicule non connecté. Vous choisissez la marque, saisissez le numéro de châssis (VIN) et les identifiants du compte MyRenault de votre unité locale : le kilométrage, le carburant et l'autonomie remontent aussitôt, sans rechargement de la page. Jusqu'ici, connecter un véhicule supposait une intervention technique sur la configuration du serveur.
- **Le bouton est réservé aux administrateurs** — un chauffeur ne le voit pas. Un administrateur ne peut connecter que les véhicules de son unité locale ; seul un super-administrateur intervient sur les autres.
- **Un compte constructeur par unité locale** — les identifiants sont saisis une seule fois. Dès le deuxième véhicule de la même unité locale, le formulaire ne demande plus que le VIN : le compte déjà enregistré est réutilisé et rappelé à l'écran. Un lien « Utiliser un autre compte » permet de le remplacer si nécessaire.
- **Les identifiants et le VIN sont validés immédiatement** — la connexion n'est enregistrée que si le compte constructeur répond et reconnaît le véhicule. Un mot de passe erroné ou un VIN qui n'appartient pas au compte est refusé sur-le-champ, avec le motif affiché et rien d'écrit en base. Fini le véhicule « connecté » qui ne remonte jamais rien.
- **Un bandeau rouge quand la connexion se rompt** — si le compte constructeur cesse de répondre (mot de passe changé, compte verrouillé), la fiche affiche « Connexion au compte constructeur interrompue » avec le motif, et un bouton « Reconnecter ». Tous les véhicules rattachés au même compte affichent le bandeau ensemble : le problème vient du compte, pas d'un véhicule en particulier. La connexion est retentée automatiquement à chaque passage de la tâche quotidienne, et le bandeau disparaît de lui-même dès qu'elle repasse.
- **Déconnecter un véhicule** — un bouton « Déconnecter » retire la connexion sans supprimer le véhicule ni son historique. Les identifiants du compte ne sont effacés que lorsque le dernier véhicule qui les utilisait est déconnecté.

### 🔧 Changements

- **Le VIN ne se saisit plus depuis « Modifier le véhicule »** — le champ a disparu du formulaire d'édition, et de celui de création. Le numéro de châssis n'est plus qu'une conséquence de la connexion : il est posé, vérifié et retiré par elle seule. Un VIN saisi par erreur ne pouvait de toute façon rien connecter, mais il bloquait la saisie manuelle du kilométrage.
- **Le kilométrage redevient modifiable à la main sur un véhicule non connecté** — y compris s'il porte encore un VIN hérité de l'ancien système. Seule une connexion active réserve désormais le kilométrage à la télémétrie.

### 🔒 Sécurité

- **Les mots de passe constructeur sont protégés** — ils sont chiffrés et ne sont jamais réaffichés. L'ancien compte MyRenault unique, partagé par toute l'application, n'est plus utilisé.
- **Le QR code n'expose pas le motif d'erreur** — la page atteinte par QR code, accessible sans contrôle d'unité locale, affiche l'état de la connexion mais jamais le message du constructeur, qui contient l'identifiant du compte.

## [5.4.0] — 9 septembre 2026

### ✨ Nouvelles fonctionnalités

- **Une réservation sans chauffeur désigné ne bloque plus personne** — quand un responsable pose une réservation « Chauffeur non décidé », le véhicule reste empruntable par n'importe quel chauffeur ayant les droits dessus, sur toute la période réservée. Jusqu'ici seule la personne qui avait créé la réservation pouvait prendre le véhicule, ce qui n'était pas l'intention : une réservation sans chauffeur sert justement à bloquer le créneau sans décider qui conduira.
- **Le créneau se libère à la prise du véhicule** — le premier chauffeur qui emprunte consomme la réservation, exactement comme pour une réservation nominative. Le créneau ne reste donc pas ouvert à un second emprunt derrière lui.
- **Le bouton « Emprunter » et la fiche véhicule suivent la même règle** — un véhicule sous réservation sans chauffeur apparaît dans la liste des véhicules empruntables du tableau de bord, et son bouton « Prendre le véhicule » reste actif sur sa fiche.

### 🔧 Changements

- Les règles de rôle restent prioritaires : un chauffeur qui n'a pas le droit de conduire ce type de véhicule (VL / VPSP) reste refusé, réservation libre ou non.
- Une réservation sans chauffeur encore en attente de validation n'est pas consommée par un emprunt.
- Une réservation nominative concomitante continue de bloquer normalement, même si une réservation sans chauffeur couvre le même créneau.

## [5.3.0] — 4 septembre 2026

### ✨ Nouvelles fonctionnalités

- **Emprunter un véhicule en deux clics depuis le tableau de bord** — un bouton « Emprunter » prend la place des quatre cartes de statistiques, en haut de la page Véhicules. Il ouvre la liste des véhicules que vous pouvez prendre ; vous en choisissez un, le formulaire de prise en charge s'ouvre. Fini le défilement jusqu'aux cartes puis l'ouverture de la fiche du véhicule.
- **La liste ne propose que ce que vous pouvez réellement prendre** — un véhicule en mission, en maintenance, incompatible avec votre rôle ou réservé par quelqu'un d'autre à cet instant n'y apparaît pas. Plus de mauvaise surprise après avoir rempli le formulaire.
- **Quand rien n'est disponible, le bouton le dit** — il devient inactif, affiche la raison et renvoie vers le calendrier. Si vos papiers de conduite ne sont pas validés, il est grisé avec un lien pour les régulariser.
- **Rendre un véhicule en deux clics depuis le tableau de bord** — un bouton « Rendre » accompagne le bouton « Emprunter », et n'apparaît que si vous avez au moins un véhicule en cours. Avec un seul emprunt, le bouton le nomme et ouvre directement le formulaire de retour ; avec plusieurs, il propose la liste de vos véhicules, exactement comme pour l'emprunt. Plus besoin de retrouver la fiche du véhicule pour le rendre.
- **Le bouton « Rendre » ne montre que vos propres emprunts** — un véhicule pris par quelqu'un d'autre n'y figure jamais, y compris pour un administrateur : le raccourci du tableau de bord répond à « qu'ai-je emprunté ? ». Clore le trajet d'un tiers reste possible depuis la fiche du véhicule.
- **Les compteurs de flotte tiennent sur une ligne** — total, disponibles, en mission et maintenance passent sous le bouton. La page est plus courte, le calendrier remonte.

### 🐛 Corrections

- **Un véhicule réservé ne peut plus vous être pris** — jusqu'ici, une réservation validée n'empêchait personne de partir avec le véhicule : votre mission pouvait se retrouver sans voiture. La prise est désormais refusée à un autre utilisateur pendant votre créneau. Vous restez libre de prendre le véhicule que vous avez vous-même réservé ; une réservation encore en attente de validation ou un créneau à venir ne bloque rien. Les administrateurs peuvent passer outre.

- **Papiers de conduite non validés : la prise est désormais refusée** — le contrôle n'existait qu'à l'affichage, le bouton était grisé mais rien n'empêchait la prise en passant outre. Le serveur la refuse maintenant, une fois le délai de régularisation de 14 jours écoulé. Pendant ce délai, vous conduisez normalement ; les administrateurs ne sont pas concernés.

### 🔧 Changements

- **Chauffeurs VPSP : plus de bouton qui mène à une erreur** — un utilisateur porteur du seul rôle CHVPSP voyait, sur la fiche d'un véhicule léger, un bouton « Prendre le véhicule » actif qui échouait à la validation. Ce bouton est maintenant désactivé, en cohérence avec ce que le serveur autorise réellement. Un utilisateur cumulant CHVL et CHVPSP garde l'accès aux deux types de véhicules, et les administrateurs restent autorisés partout.

### 🔒 Sécurité

- **Authentification renforcée** — correction d'une faille permettant de contourner la restriction des connexions aux adresses @croix-rouge.fr, et renforcement de la connexion Google. Plusieurs failles de sécurité, dont deux critiques, ont été corrigées.

### 📌 À savoir

- Réserver un créneau à l'avance se fait toujours depuis la fiche du véhicule : le bouton du tableau de bord ne gère que la prise immédiate.

## [5.2.0] — 4 septembre 2026

### ✨ Nouvelles fonctionnalités

- **Boîte de vitesses du véhicule** — la fiche de création et d'édition d'un véhicule propose désormais un choix « Manuelle » ou « Automatique ». L'information sert aux conducteurs qui ne sont à l'aise qu'avec l'une des deux boîtes : elle se lit avant la réservation, sans ouvrir la fiche.
- **Tag boîte de vitesses** — un tag ⚙️ apparaît sur la carte du véhicule (tableau de bord) et sur sa page de détail, au même titre que le tag d'énergie. Violet pour une boîte manuelle, turquoise pour une automatique.

## [5.1.0] — 29 août 2026

### ✨ Nouvelles fonctionnalités

- **Budgets analytiques sur les notes de frais** — chaque ligne de dépense s'impute désormais à un budget choisi dans une liste propre à l'Unité Locale : Repas, Matériel, Entretien véhicule, Entretien local, Essence. Une même note peut ainsi répartir ses dépenses entre plusieurs budgets — un repas et un plein de carburant ne sont plus confondus. Le budget est une donnée de gestion : il n'apparaît pas sur le document officiel, dont le scellement cryptographique reste inchangé.
- **Liste de budgets gérée par l'Unité Locale** — les cadres, présidents, trésoriers et administrateurs ajoutent, renomment et archivent les budgets depuis une modale dédiée sur l'écran des notes de frais. Chaque UL dispose de sa propre liste, initialisée automatiquement à sa création. Renommer un budget met à jour l'historique : les statistiques passées affichent le nouveau nom.
- **Archiver plutôt que supprimer** — un budget retiré disparaît du menu de saisie mais conserve son nom dans les statistiques des années écoulées : un bilan clos ne change plus rétroactivement. Le dernier budget actif d'une UL ne peut pas être archivé, sans quoi plus aucune note ne pourrait y être saisie.
- **Statistiques par budget** — l'écran des statistiques, l'export CSV et l'export PDF présentent une répartition des dépenses par budget. Les lignes antérieures à cette version, qui n'en portent aucun, sont regroupées sous « N/A » — un libellé d'affichage, jamais un choix proposé à la saisie.

## [5.0.0] — 28 août 2026

### ✨ Nouvelles fonctionnalités

- **Notes de frais scellées à chaque étape du circuit** — soumission par le demandeur, validation par le responsable, paiement par le trésorier : chaque étape appose une signature numérique sur le PDF sans jamais réécrire les précédentes. Le contenu est verrouillé dès la soumission — seules les signatures suivantes peuvent encore s'y ajouter — et toute modification ultérieure du document est détectable. Les signatures manuscrites du demandeur et du responsable apparaissent sur la feuille ; celle du trésorier n'existe que cryptographiquement et figure au panneau Signatures des lecteurs PDF. Le PDF téléchargé depuis l'application est ce document scellé lui-même, jamais une reconstitution.

- **Le refus est signé, et définitif** — refuser une note exige la signature du responsable, au même titre que la validation. Une note refusée ne peut plus être ni validée ni payée : la correction passe par une nouvelle note.

- **Les justificatifs sont intégrés au PDF** — photos et reçus au format PDF ne sont plus déposés sur Google Drive : ils deviennent des pages du document scellé, qui contient donc la note entière, justificatifs compris, sans dépendance externe. Les photos sont compressées à l'envoi pour que le fichier reste léger.

- **Nouveau modèle de feuille de frais** — le PDF suit le formulaire officiel de septembre 2023.

### 🐛 Correctifs

- **Signature stylisée illisible en thème sombre** — dans la fenêtre de signature, l'aperçu du nom s'affichait en clair sur le fond clair de la zone. Il reprend désormais les couleurs de la signature réellement produite, lisibles dans les deux thèmes.

### 📌 À savoir

- **Une note tient 9 postes de dépense** — au-delà, elle occuperait deux pages, ce qui est incompatible avec le placement des signatures. La soumission est alors refusée, avec invitation à scinder la note.

- **Portée de la vérification** — le certificat de signature est auto-signé : Adobe Acrobat affiche « signature valide, identité inconnue » tant qu'il n'a pas été ajouté aux identités approuvées. Toute modification du document après émission reste détectée. La date de signature est celle déclarée par l'application, sans horodatage par un tiers.

- **Plus aucune mention d'un prestataire externe** — la fenêtre s'intitule « Signature électronique ». Le sceau apposé est celui de la Croix-Rouge française ; aucun service tiers n'intervient.

## [4.12.0] — 26 août 2026

### ✨ Nouvelles fonctionnalités

- **Retour de véhicule — contrôle de plausibilité du kilométrage** — le kilométrage saisi au retour est désormais vérifié avant enregistrement, sur les deux parcours (application et QR Code). Un kilométrage inférieur à celui du départ est refusé : le champ passe en rouge, le bouton de validation est désactivé et un message rappelle que le véhicule restera indisponible tant que le retour n'est pas enregistré, en indiquant qu'un responsable peut corriger le kilométrage de départ depuis la fiche du véhicule. Au-delà de 150 km par tranche de 24 h d'emprunt entamée, une double confirmation est demandée : une fenêtre affiche la distance parcourue, la durée de l'emprunt et le plafond attendu, avec le choix entre corriger la saisie ou confirmer malgré tout. Le contrôle ne porte que sur la saisie manuelle : les véhicules connectés, dont le kilométrage remonte automatiquement depuis Renault Connect, ne sont pas concernés.

## [4.11.0] — 23 août 2026

### ✨ Nouvelles fonctionnalités

- **Note de frais — nom et date de mission** — ajout de deux champs obligatoires "Nom de la mission" et "Date de la mission" lors de la création ou de la modification d'une note de frais. La date de mission est distincte de la date de soumission, la note pouvant être saisie plusieurs jours après la mission ; elle ne peut pas être postérieure à la date du jour. Ces informations alimentent la colonne "Date et objet de la mission" du PDF généré et sont affichées dans le détail de la note. Les notes de frais déjà générées ne sont pas impactées : leur PDF conserve son rendu d'origine.

## [4.10.2] — 21 août 2026

### 🐛 Corrections & Améliorations

- **Véhicule — champ VIN restreint à l'UL Paris 18** — le champ "Numéro de châssis / VIN" (création et édition de véhicule) n'est désormais visible que pour les véhicules de l'unité locale Paris 18, la seule à utiliser l'intégration Renault Connect.

## [4.10.1] — 18 août 2026

### 🐛 Corrections & Améliorations

- **Compte rendu de mission — présence UL dynamique** — le champ "Présence UL 18 ?" de l'étape Équipe affichait ce libellé pour tous les utilisateurs, quelle que soit leur unité locale réelle. Il affiche désormais le nom de l'UL d'appartenance du soumetteur (ex. "Présence UL Paris 18 ?"). La colonne UL du tableau des comptes rendus et la fiche détaillée d'un compte rendu affichent également le nom réel de l'UL concernée au lieu de « 18 » pour tout le monde.

## [4.10.0] — 18 août 2026

### ✨ Nouvelles fonctionnalités

- **Compte rendu de mission — étape Commentaire** — ajout d'une nouvelle étape "Commentaire" dans le formulaire de compte rendu de mission, juste avant l'étape Photos. Permet d'ajouter une observation libre sur la mission, quel que soit le type de mission. Le commentaire est visible dans une section dédiée sur la page de consultation du compte rendu.

## [4.9.3] — 13 août 2026

### 🐛 Corrections

- **Lisibilité en mode sombre** — plusieurs éléments d'interface (badges de statut, indicateurs, cartes de statistiques) utilisaient des couleurs fixes qui pouvaient devenir peu lisibles en mode sombre. Corrigé sur l'ensemble de l'application.

## [4.9.2] — 13 août 2026

### 🐛 Corrections

- **Export des statistiques (PDF/CSV)** — l'export échouait parfois de façon intermittente en production ("fichier non trouvé"). Corrigé, l'export est désormais fiable à chaque fois.

## [4.9.1] — 12 août 2026

### 🐛 Corrections

- **Modification des intervalles de révision d'un véhicule** — l'enregistrement échouait systématiquement ("Véhicule non trouvé"). Corrigé.
- **Page Inventaire** — changer rapidement de stock pouvait afficher les articles du stock précédemment sélectionné au lieu du bon. Corrigé.
- **Badge carburant Diesel illisible en mode sombre** — corrigé.
- **Notifications (toasts) qui se coupaient** — deux notifications rapprochées pouvaient se tronquer l'une l'autre. Corrigé.
- **Mode démo** — le bouton "Réinitialiser" ne restaurait pas toujours correctement les données d'origine. Corrigé.
- **Vérification quotidienne du kilométrage** — la tâche automatique échouait dès qu'un véhicule connecté était en maintenance, empêchant les alertes de fonctionner pour toute la flotte ce jour-là. Corrigé.

### ♿ Accessibilité

- **Fenêtres modales** (prise/retour de véhicule, désinfection, incidents, maintenance) — le contenu était partiellement inaccessible aux lecteurs d'écran. Corrigé sur l'ensemble de l'application.
- Les fenêtres modales peuvent désormais être fermées avec la touche **Échap**.

### 🛠️ Fiabilité

- **Écran de récupération en cas d'erreur inattendue** — un bouton "Réessayer" s'affiche désormais au lieu d'une page blanche.

## [4.9.0] — 11 août 2026

### 🔒 Sécurité

- **Isolation entre Unités Locales renforcée** — plusieurs écrans (calendrier des véhicules, fiche véhicule, désinfections, incidents, télémétrie Renault) pouvaient exposer ou permettre de modifier des données d'une autre Unité Locale. Corrigé.
- **Accès aux photos et justificatifs Google Drive restreint** — un utilisateur ne peut désormais accéder qu'aux photos/justificatifs de ses propres trajets, incidents ou notes de frais.
- **Comptes nouvellement créés sans rôle attribué** — pouvaient auparavant accéder à certaines fonctionnalités réservées. L'accès est désormais bloqué tant qu'aucun rôle n'est attribué.
- **Exports PDF de notes de frais et d'incidents** — sécurisés avec le même contrôle d'accès que leurs équivalents à l'écran.
- **Actions administratives destructrices** — un administrateur local ne peut plus modifier ou supprimer des véhicules, trajets ou maintenances d'une autre Unité Locale.

## [4.8.1] — 4 août 2026

### 🐛 Correctifs

- **Fin du chargement infini des notes de frais** — l'écran des notes de frais ne reste plus bloqué quand on coche « Afficher toutes les notes (y compris déjà traitées) ». La liste s'affiche désormais quasi instantanément, même avec de nombreuses notes signées, et même si l'auteur d'une note n'a plus de compte.
- **Remise en attente de validation lors de la modification de date de réservation** — lorsqu'une réservation déjà validée voit sa date ou son horaire modifié, elle repasse automatiquement en attente de validation.

### 📱 Améliorations & Responsivité

- **Notes de frais plus confortables sur mobile et tablette** :
  - Les lignes de dépenses s'empilent sur petit écran : la description sur une ligne, le montant et le bouton de suppression sur la suivante, sans défilement horizontal.
  - Le choix de l'imputation et les boutons « Annuler », « Brouillon » et « Signer et Soumettre » s'adaptent à la saisie tactile.
  - Le tableau, le panneau de détail et les fenêtres s'affichent sur une colonne, et la signature manuscrite suit correctement le doigt.

## [4.8.0] — 28 juillet 2026

### ✨ Nouvelles fonctionnalités

- **Bandeaux de communication administrables** — depuis le menu Administration, configurez des bandeaux d'information affichés en haut de l'application.
  - **Qui peut les créer** : super admins, administrateurs, présidents et cadres. Les super admins peuvent créer des bandeaux communs à toutes les ULs ; les autres sont limités à leur unité locale.
  - **Où les afficher** : partout, ou uniquement sur les pages Véhicules, Missions ou Inventaire.
  - **Plusieurs bandeaux à la fois** : une petite pagination (‹ 1/N ›) permet de passer de l'un à l'autre.

## [4.7.0] — 27 juillet 2026

### ✨ Nouvelles fonctionnalités

- **Notion de DT de rattachement pour les ULs** — Ajout d'une notion de Délégation Territoriale (DT) de rattachement pour les Unités Locales (ex: DT 75, DT 69).
  - Choix de la DT dans les formulaires d'administration des ULs (création et édition).
  - Badges visuels DT sur les cartes des ULs dans l'onglet Administration.
- **Vision DT de la Flotte de Véhicules & Calendrier** — Bascule d'affichage "Vue UL / Vue DT" sur le tableau de bord des véhicules pour les utilisateurs disposant du rôle DT :
  - Consultation globale de la flotte et du calendrier de toutes les ULs rattachées à la même DT.
  - Mode lecture seule complet appliqué à la vision DT (désactivation des emprunts, restitutions, incidents, maintenances et réservations cross-UL avec bannière d'information).
- **Réservations récurrentes** — Possibilité de créer une série de réservations récurrentes pour un véhicule depuis la fiche véhicule.
  - **Toggle de récurrence** dans la fenêtre « + Réserver » : activer le mode récurrence remplace le formulaire date/heure classique par un panneau dédié.
  - **Sélection des jours** : cases à cocher pour choisir un ou plusieurs jours de la semaine (Lundi, Mardi, … Dimanche).
  - **Plage horaire** : saisie des heures de début et de fin valable pour chaque occurrence.
  - **Période de récurrence** : date de premier et dernier passage, avec une limite maximale de **6 mois** à partir de la date du jour.
  - **Résumé humain** en temps réel : _"Tous les Lundi et Mercredi de 08:00 à 12:00 jusqu'au 31/01/2027 (12 occurrences)"_.
  - **Insertion partielle** : les créneaux en conflit avec une réservation existante sont automatiquement ignorés. Un bandeau d'alerte liste les dates ignorées.
  - **Badge 🔁 Récurrente** visible sur chaque occurrence dans la liste des réservations.
  - **Annulation groupée** : bouton « 🔁✕ Annuler tout » pour supprimer toutes les occurrences **futures** d'une même récurrence en une seule action.
  - Les occurrences individuelles restent modifiables et supprimables indépendamment.

### 🐛 Correctifs

- **Rafraîchissement automatique du calendrier lors du changement d'UL** — Le calendrier des véhicules se rafraîchit désormais automatiquement lors du changement d'Unité Locale via le sélecteur d'UL.

## [4.6.0] — 22 juillet 2026

### ✨ Nouvelles fonctionnalités

- **Déclaration d'incident via QR Code** — Possibilité pour tout utilisateur d'un QR Code de véhicule d'accéder au bouton "Déclarer un incident" et de remplir la modale de déclaration d'incident (avec génération PDF) directement sur la page QR Code.
- **Export des Statistiques de Frais (CSV & PDF)** — Export complet au format CSV et génération d'un rapport PDF officiel pour les statistiques de frais, avec filtres par période, isolation par UL et accès sécurisé réservé aux présidents, trésoriers et super admins.
- **Support des justificatifs PDF (Notes de frais)** — Prise en charge des fichiers PDF en tant que justificatifs de dépenses avec aperçu en icône et ouverture/téléchargement depuis la modale dédiée.
- **Onglets Statistiques (Véhicules & Frais)** — Organisation de la page des statistiques en onglets ("Véhicules" et "Frais"). Analyse complète des dépenses par mois, par bénévole et par imputation, réservée aux présidents, trésoriers et super admins, et limitée à leur UL.
- **Notifications cloche pour les notes de frais (Président & Trésorier)** — Notification automatique dans la cloche d'alerte en haut à droite de l'application :
  - **Pour le Président** : Lorsqu'une nouvelle note de frais est soumise pour validation.
  - **Pour le Trésorier** : Lorsqu'une note de frais avec demande de remboursement est validée et passe en attente de paiement.
- **Modale de mise en maintenance & Suivi des motifs** — Passage d'un véhicule en maintenance via modale avec date de début, date de fin optionnelle (ou "Date de fin inconnue") et motif explicatif.
  - Encadré d'information sur la fiche véhicule et affichage visuel différencié sur le calendrier (rouge plein / rouge pointillé).
  - Date de fin automatique lors de la remise en service du véhicule.
- **Imputation des dépenses (Notes de frais)** — Sélection de l'imputation de la dépense (DLUS, DLAS, UL, Autre) avec saisie libre en cas de choix "Autre".
- **Génération PDF Note de frais conforme (C2 INTERNE) & signature électronique** — Génération du PDF officiel de note de frais respectant le modèle C2 INTERNE avec signature électronique et manuscrite du demandeur et du responsable, et tampon officiel de l'UL.
- **Refus de la note de frais avec commentaire** — Possibilité pour les valideurs (président ou super admin) de refuser une note soumise en joignant obligatoirement un commentaire explicatif.
- **Rôle Trésorier & suivi des paiements** — le trésorier accède aux notes en attente de paiement et peut les marquer comme payées.
- **Pagination et tri interactif du tableau de notes de frais** — Tri ascendant/descendant interactif sur toutes les colonnes et barre de pagination configurable (5, 10, 25, 50 par page).

### 🐛 Corrections & Améliorations

- **Affichage de la cloche pour tous les utilisateurs actifs** — la cloche de notification s'affiche désormais à l'ensemble des rôles d'utilisateurs actifs (Présidents, Trésoriers, Cadres, Chauffeurs) et non plus uniquement aux administrateurs.
- **Notifications dans l'application toujours disponibles** — la cloche reçoit les notifications même lorsque les notifications push du téléphone ne sont pas activées.

## [4.3.0] — 19 juillet 2026

### ✨ Nouvelles fonctionnalités

- **Gestion des Notes de Frais (Frais)** — Ajout d'un module complet de gestion des notes de frais accessible via un nouvel onglet "Frais" dans la navbar.
  - Saisie dynamique des lignes de dépenses avec calcul en temps réel du total.
  - Option de remboursement commutable et téléversement de justificatifs photo dans un dossier parent dédié sur Google Drive.
  - Déclaration sur l'honneur obligatoire en l'absence de justificatif papier.
  - Possibilité de sauvegarder au format brouillon, de modifier les brouillons existants et de les soumettre.
  - Validation des notes de frais par le président ou un super admin.

## [4.2.0] — 19 juillet 2026

### ✨ Nouvelles fonctionnalités

- **QR Code véhicule — accès sans restriction d'UL** — chaque véhicule dispose d'un QR code permettant à tout utilisateur connecté d'effectuer un emprunt ou un retour, indépendamment de son Unité Locale ou de son rôle chauffeur. Interface épurée dédiée hors dashboard et possibilité de régénérer le QR code (réservé aux administrateurs).
- **Gestion multi-stocks par onglets** — Ajout d'onglets dans le module d'inventaire pour gérer séparément plusieurs stocks, avec prise en charge du mode sombre.
- **Édition des réservations & Chauffeur non décidé** — Possibilité d'éditer les réservations existantes et sélection du statut "CH (Chauffeur non décidé)" lors de leur création ou modification.
- **Modification des informations de prise d'emprunt** — Autorisation pour les administrateurs et super-administrateurs de modifier les détails de départ (compteur, carburant, remarques) d'un emprunt en cours de trajet.

### 🐛 Corrections & Améliorations

- **Défilement du calendrier sur mobile** — Ajout d'un défilement horizontal sur le calendrier mensuel des véhicules pour les écrans de petite taille.

## [4.1.0] — 19 juillet 2026

### ✨ Nouvelles fonctionnalités

- **Calendrier des véhicules sur le Tableau de bord** — Ajout d'un calendrier mensuel sur le tableau de bord affichant les réservations (en jaune), les emprunts effectués (en vert) et les emprunts en cours (en vert avec bordure en pointillés).
- **Emplacements de parking par Unité Locale** — Gestion et attribution des places de parking par défaut spécifiques à chaque Unité Locale.
- **Suivi de la désinfection des véhicules** — Extension du suivi de la désinfection aux véhicules non-VPSP et affichage du statut dans l'historique des sorties.
- **Refonte des rôles & permissions** — restructuration complète des niveaux d'accès (super admin, admin, responsable, chauffeurs VL et VPSP, inactif) avec mise à jour des droits.
- **Conformité RGPD & Mentions légales** — Implémentation des pages relatives à la gestion des données personnelles et aux mentions légales.
- **Isolation des notifications par UL** — Filtrage et ciblage des notifications de la flotte selon l'Unité Locale de l'utilisateur.
- **Gestion des numéros de téléphone des ULs & VCard** — Gestion dynamique des contacts de garde et export au format VCard.
- **Tutoriel interactif adaptatif** — Prise en charge des étapes adaptées selon le rôle de l'utilisateur dans la visite guidée.

### 🐛 Corrections & Améliorations

- **Plage visuelle des emprunts en cours** : Restriction de la plage visuelle d'un trajet en cours sur le calendrier pour qu'il s'arrête au jour courant et ne déborde plus sur les jours futurs du mois.
- **Rafraîchissement des rôles** : un changement de rôle s'applique désormais sans avoir à se reconnecter, sans perte des droits d'administration.
- **Validation à la création des véhicules** : Vérification de l'unicité du nom et de la plaque d'immatriculation et rattachement automatique à l'UL active.
- **Formulaire de restitution** : correction de valeurs initiales erronées lors du retour d'un véhicule.
- **Visite guidée** : elle ne reste plus bloquée sur certaines étapes.

## [4.0.0] — 08 juillet 2026

### ✨ Nouvelles fonctionnalités

- **Feature Inventaire** — Ajout de la fonctionnalité de gestion d'inventaire.
- **Déclaration d'incident/accident/radar** — Ajout de la fonctionnalité de déclaration d'incident, d'accident et de radar.

### 🐛 Corrections

- **Gestion des rôles** — Correction des problèmes liés aux rôles des utilisateurs.

## [3.2.0] — 04 juin 2026

### ✨ Nouvelles fonctionnalités

- **Historique des incidents** — Ajout de l'historique des incidents d'un véhicule pour les administrateurs avec téléchargement du rapport PDF.

## [3.0.0] — 16 mai 2026

### ✨ Nouvelles fonctionnalités

- **Refonte complète de l'inventaire** — Passage à un système de gestion de stock global simplifié. L'inventaire est désormais centralisé (plus de gestion par sac/véhicule) et permet un suivi précis des quantités disponibles.
- **Historique des mouvements de stock** — Chaque modification de quantité est désormais enregistrée avec le nom de l'auteur, la date et une note, permettant une traçabilité complète (audit trail).
- **Interface d'administration de l'inventaire** — Nouveau tableau paginé avec recherche instantanée et boutons d'ajustement rapide (+/-) pour les administrateurs.

### 🔧 Changements

- **Restriction d'accès à l'inventaire** — L'accès au module d'inventaire et sa gestion sont désormais strictement réservés aux administrateurs.
- **Suppression du rôle Secouriste** — Le rôle "Secouriste" a été retiré du système car il n'est plus nécessaire avec la nouvelle structure des permissions.
- **Simplification du modèle de données** — Suppression des concepts de "Sacs", "Lots", "Groupes" et "Modèles de sacs" au profit d'un catalogue d'articles unique et efficace.

## [2.5.0] — 13 mai 2026

### ✨ Nouvelles fonctionnalités

- **Véhicules extérieurs & formulaire adaptatif** — Ajout de la possibilité de sélectionner "VL extérieure" ou "VPSP extérieur" lors de la saisie d'un compte rendu de mission. Les étapes de saisie du matériel et de l'oxygène sont désormais automatiquement masquées lors de l'utilisation de ces véhicules.

### 🐛 Corrections

- **Validation des permis à la création** — Correction d'un bug où les nouveaux profils de chauffeurs (CHVL/CHVPSP) avaient leurs papiers automatiquement validés. Désormais, ils sont correctement marqués comme non validés à la création, nécessitant une vérification manuelle.

## [2.4.9] — 12 avril 2026

### 🐛 Corrections

- **Correction des listes en mode démo** — Les listes de missions, véhicules et utilisateurs s'affichent désormais correctement même avec des paramètres de filtrage ou de pagination.
- **Missions de test** — Ajout d'un jeu de données initial pour les missions en mode démo afin que la page ne soit pas vide à la première activation.

## [2.4.8] — 12 avril 2026

### 🐛 Corrections

- **Statistiques en mode démo** — Correction d'un crash sur la page statistiques dû à des données de démonstration incomplètes.

## [2.4.7] — 12 avril 2026

### 🐛 Corrections

- **Stabilité du Mode Démo** — correction de plantages de certains écrans en mode démo.
- **Réinitialisation des données** — Ajout d'un bouton "Réinitialiser" dans la bannière démo pour effacer le stockage local et repartir sur une base propre en cas de corruption de données.

## [2.4.6] — 12 avril 2026

### 🔧 Changements

- **Validation automatique des permis en démo** — En mode démo, le contrôle des permis de conduire renvoie désormais systématiquement un statut valide. Cela évite l'affichage de bannières d'alerte ou le blocage des fonctionnalités d'emprunt pour les utilisateurs dont les papiers réels seraient en attente de validation.

## [2.4.5] — 12 avril 2026

### 🐛 Corrections

- **Mode Démo Robuste** — Correction du crash lors de la consultation des détails d'un véhicule en mode démo (gestion correcte des identifiants par nom).
- **Parité Fonctionnelle** — Ajout de la gestion complète des missions, de l'historique de maintenance, des statistiques et de la télémétrie Renault simulée dans le mode démo.
- **Isolation Totale** — Simulation du contrôle des permis pour garantir une expérience fluide même pour les utilisateurs ayant des papiers à régulariser dans le monde réel.

## [2.4.4] — 12 avril 2026

### ✨ Nouvelles fonctionnalités

- **Mode Démo (Bac à sable)** — Ajout d'un mode démo accessible depuis la page Aide. Il permet de tester toutes les fonctionnalités (emprunt, rendu, missions) sans impacter la base de données réelle.
- **Isolation totale** — Les données du mode démo sont stockées uniquement dans le navigateur de l'utilisateur . Les modifications faites par un utilisateur ne sont pas visibles par les autres.
- **Indicateur visuel** — Une bannière orange persistante s'affiche en mode démo pour éviter toute confusion avec l'environnement réel.

## [2.4.3] — 12 avril 2026

### ✨ Nouvelles fonctionnalités

- **Nouveau sélecteur de photos unifié** — Introduction d'un composant dédié proposant deux boutons distincts : "Appareil photo" et "Galerie". Cette approche garantit que l'utilisateur a toujours le choix, quel que soit son appareil ou son navigateur.
- **Interface cohérente** — Déploiement du nouveau sélecteur sur tous les points d'entrée : prise de véhicule, retour de véhicule, photos de mission et rapport signé.

## [2.4.2] — 12 avril 2026

### 🔧 Changements

- **Sélecteur de photos flexible** — Suppression de la contrainte d'appareil photo forcé sur mobile. Les utilisateurs peuvent désormais choisir entre prendre une photo en direct ou sélectionner des images depuis leur galerie.

## [2.4.1] — 1 avril 2026

### ✨ Nouvelles fonctionnalités

- **Signature du rapport de mission** — Nouvelle étape obligatoire lors de la saisie d'un compte rendu : l'utilisateur doit désormais joindre une photo du rapport papier signé par l'organisateur.
- **Capture simplifiée** — Prise de photo directe (mode scanner) ou import d'un document existant depuis la galerie.
- **Sauvegarde sécurisée** — Archivage automatique des rapports signés dans un espace de stockage partagé sécurisé.
- **Consultation immédiate** — Le rapport signé est désormais visible directement sur la fiche détaillée du compte rendu de mission.

### 🔧 Changements

- **Parcours utilisateur fluidifié** — Réorganisation des étapes du formulaire de mission pour intégrer la signature du rapport de manière intuitive.

## [2.4.0] — 29 mars 2026

### 🔧 Changements

- Améliorations internes, sans changement visible pour les utilisateurs.

## [2.3.2] — 29 mars 2026

### 🐛 Corrections

- **Gestion des réservations** — Correction d'un problème permettant des conflits de réservation pour certains profils, y compris les administrateurs.

## [2.3.1] — 25 mars 2026

### ✨ Nouvelles fonctionnalités

- **Infos de désinfection persistantes** — Les informations de désinfection (responsable et numéro de lot) sont désormais sauvegardées et survivent au rechargement de la page pour pré-remplir le formulaire de retour.

### 🔧 Changements

- **Indicateur de saisie** — L'indicateur visuel des informations de désinfection reflète désormais l'état réel des données enregistrées en base.

### 🐛 Corrections

- _Aucune correction._

## [2.3.0] — 22 mars 2026

### ✨ Nouvelles fonctionnalités

- **Gestion des comptes inactifs** — Les utilisateurs dont le compte est désactivé sont désormais redirigés vers une page d'information dédiée.
- **Statistiques pour tous** — La section Statistiques & exports est désormais accessible à tous les membres actifs de l'organisation.

### 🔧 Changements

- **Clarification des rôles** — Le rôle "Invité" est renommé en "Inactif" pour plus de clarté.
- **Spécialisation des permis** — Les chauffeurs sont désormais restreints aux types de véhicules (VL ou VPSP) correspondant à leurs habilitations.
- **Légende des permissions** — Mise à jour des descriptions pour mieux refléter les accès réels aux statistiques et à l'inventaire.
- **Sécurité des réglages** — L'accès à la configuration avancée des menus est désormais réservé aux administrateurs.

### 🐛 Corrections

- _Aucune correction._

## [2.2.0] — 22 mars 2026

### ✨ Nouvelles fonctionnalités

- **Accès dédié aux missions** — Nouveau rôle permettant aux responsables de gérer les comptes rendus de mission de manière isolée.
- **Contrôle d'affichage des menus** — Les administrateurs peuvent désormais activer ou masquer chaque menu de la navigation pour les utilisateurs.
- **Page Administration unifiée** — Refonte de la page de gestion regroupant désormais les utilisateurs et le paramétrage des menus.

### 🔧 Changements

- **Attribution automatique du rôle Secouriste** — Simplification de la gestion des droits avec l'attribution automatique du rôle de base lors de la création d'un compte.
- **Accès Inventaire** — L'accès aux fiches d'inventaire nécessite désormais explicitement le rôle correspondant pour plus de sécurité.

### 🐛 Corrections

- _Aucune correction._

## [2.1.0] — 20 mars 2026

### ✨ Nouvelles fonctionnalités

- **Photos de communication** — Possibilité d'ajouter des photos du poste ou de l'équipe (jusqu'à 10) lors de la saisie d'un compte rendu de mission.
- **Galerie photos intégrée** — Visualisation directe des photos de communication sur la page de détail du compte rendu.

### 🔧 Changements

- **Formulaire de mission enrichi** — Ajout d'une étape optionnelle dédiée aux photos en fin de saisie.

### 🐛 Corrections

- _Aucune correction._

## [2.0.2] — 19 mars 2026

### ✨ Nouvelles fonctionnalités

- **Traçabilité des validations** — Affichage du nom du validateur lors de la vérification des papiers d'un chauffeur.

### 🔧 Changements

- _Aucun changement._

### 🐛 Corrections

- _Aucune correction._

## [2.0.1] — 19 mars 2026

### ✨ Nouvelles fonctionnalités

- **Nouveau rôle Secouriste** — Création d'un profil dédié pour les bénévoles effectuant des missions sans conduite de véhicule.

### 🔧 Changements

- **Légende visuelle** — Mise à jour des couleurs et descriptions dans la gestion des utilisateurs.

### 🐛 Corrections

- _Aucune correction._

## [2.0.0] — 19 mars 2026

### ✨ Nouvelles fonctionnalités

- **Module Comptes Rendus de Mission (CRM)** — Saisie directe des rapports de mission dans l'application via un formulaire guidé.
- **Formulaire complet en 6 étapes** — Saisie détaillée de l'équipage, du matériel consommé, de l'oxygène et des incidents.
- **Tableau de bord des missions** — Liste filtrable des rapports pour les chauffeurs et les responsables.
- **Gestion simplifiée** — Possibilité pour les administrateurs de supprimer ou modifier les rapports erronés.

### 🔧 Changements

- **Navigation enrichie** — Ajout d'un lien direct "Missions" dans la barre de navigation.

### 🐛 Corrections

- _Aucune correction._

## [1.21.1] — 19 mars 2026

### ✨ Nouvelles fonctionnalités

- **Flexibilité des révisions** — Possibilité de modifier les dates d'immatriculation et les intervalles de maintenance sans recréer le véhicule.

### 🔧 Changements

- _Aucun changement._

### 🐛 Corrections

- _Aucune correction._

## [1.21.0] — 19 mars 2026

### ✨ Nouvelles fonctionnalités

- **Validation annuelle des papiers** — Mise en place d'un contrôle obligatoire de la validité du permis de conduire.
- **Alertes visuelles** — Bannière d'information indiquant le délai restant avant le blocage pour non-validation.
- **Blocage de sécurité** — Désactivation automatique des réservations si les papiers ne sont pas validés à temps.
- **Gestion déléguée** — Les responsables peuvent désormais valider les papiers des chauffeurs directement.

### 🔧 Changements

- **Suivi administratif** — Ajout d'un statut clair sur la validité des documents dans la fiche utilisateur.

### 🐛 Corrections

- _Aucune correction._

## [1.20.0] — 19 mars 2026

### ✨ Nouvelles fonctionnalités

- **Suivi d'entretien visuel** — Indicateurs colorés pour le contrôle technique et les révisions à venir.
- **Historique de maintenance** — Journal complet des interventions effectuées sur chaque véhicule.
- **Configuration précise** — Paramétrage des intervalles de révision lors de l'ajout d'un véhicule.

### 🔧 Changements

- _Aucun changement notable._

### 🐛 Corrections

- _Aucune correction._

## [1.19.0] — 18 mars 2026

### ✨ Nouvelles fonctionnalités

- **Gestion de la désinfection** — Suivi automatique de la désinfection périodique obligatoire pour les véhicules sanitaires (VPSP).
- **Indicateur de validité** — Décompte visuel en jours jusqu'à la prochaine désinfection obligatoire.
- **Formulaire de retour renforcé** — Saisie obligatoire des informations de désinfection lors des missions sanitaires.

### 🔧 Changements

- _Aucun changement notable._

### 🐛 Corrections

- _Aucune correction._

## [1.18.0] — 14 mars 2026

### ✨ Nouvelles fonctionnalités

- **Réservation pour tiers** — Les administrateurs peuvent désormais réserver un véhicule au nom d'un autre chauffeur.

### 🔧 Changements

- _Aucun changement notable._

### 🐛 Corrections

- _Aucune correction._

## [1.17.1] — 13 mars 2026

### ✨ Nouvelles fonctionnalités

- **Aide à la gestion** — Ajout d'une légende détaillée des rôles et des niveaux d'accès.

### 🔧 Changements

- _Aucun changement notable._

### 🔒 Sécurité

- **Accès restreint** — Suppression de la création automatique de compte ; seuls les utilisateurs invités peuvent se connecter.

### 🐛 Corrections

- _Aucune correction._

## [1.17.0] — 13 mars 2026

### ✨ Nouvelles fonctionnalités

- **Suivi électrique** — Gestion de la capacité batterie et statistiques de consommation en kWh/100km pour les véhicules électriques.

### 🔧 Changements

- **Unités adaptatives** — Affichage dynamique des consommations en Litres ou en kWh selon le type de moteur.

### 🐛 Corrections

- _Aucune correction._

## [1.16.0] — 13 mars 2026

### ✨ Nouvelles fonctionnalités

- **Filtres de statistiques** — Nouveaux filtres par véhicule, chauffeur et type de mission.
- **Indicateurs de performance** — Taux d'utilisation, niveau moyen de carburant au retour et taux d'incidents précis.
- **Export PDF complet** — Rapport d'activité enrichi pour le partage des statistiques.

### 🔧 Changements

- **Tableaux enrichis** — Ajout de colonnes de performance dans le classement des chauffeurs.

### 🐛 Corrections

- _Aucune correction._

## [1.15.3] — 13 mars 2026

### ✨ Nouvelles fonctionnalités

- **Capacité de réservoir personnalisée** — Paramétrage précis pour chaque véhicule afin d'améliorer la fiabilité des calculs de consommation.

### 🔧 Changements

- _Aucun changement notable._

### 🐛 Corrections

- **Précision du carburant** — Correction du calcul du pourcentage restant basé sur la capacité réelle.

## [1.15.2] — 12 mars 2026

### ✨ Nouvelles fonctionnalités

- _Aucune nouvelle fonctionnalité._

### 🔧 Changements

- _Aucun changement notable._

### 🐛 Corrections

- **Calcul de consommation** — Les pleins de carburant et recharges ne faussent plus la moyenne de consommation.

## [1.15.1] — 12 mars 2026

### ✨ Nouvelles fonctionnalités

- _Aucune nouvelle fonctionnalité._

### 🔧 Changements

- **Messages personnalisés** — Diversification des messages humoristiques selon les habitudes des chauffeurs.

### 🐛 Corrections

- _Aucune correction._

## [1.15.0] — 12 mars 2026

### ✨ Nouvelles fonctionnalités

- _Aucune nouvelle fonctionnalité._

### 🔧 Changements

- **Amélioration de la stabilité** — application plus fluide.

### 🐛 Corrections

- _Aucune correction._

## [1.14.0] — 12 mars 2026

### ✨ Nouvelles fonctionnalités

- **Signalement de bug** — Bouton direct pour signaler un problème technique aux administrateurs.

### 🔧 Changements

- _Aucun changement notable._

### 🐛 Corrections

- _Aucune correction._

## [1.13.0] — 12 mars 2026

### ✨ Nouvelles fonctionnalités

- _Aucune nouvelle fonctionnalité._

### 🔧 Changements

- _Aucun changement notable._

### 🔒 Sécurité

- **Protection des profils** — Renforcement de l'identification des utilisateurs contre les changements d'adresse email.

### 🐛 Corrections

- _Aucune correction._

## [1.12.0] — 9 mars 2026

### ✨ Nouvelles fonctionnalités

- **Saisie prédictive** — Pré-remplissage automatique du nom de la mission basé sur la réservation en cours.
- **Rapports PDF officiels** — Intégration du logo et mise en page professionnelle pour les exports.

### 🔧 Changements

- _Aucun changement notable._

### 🐛 Corrections

- **Filtres de dates** — Correction de l'inclusion du dernier jour dans les statistiques.
- **Affichage des faits marquants** — Ajustement du seuil d'apparition des anecdotes sur les chauffeurs.

## [1.11.0] — 9 mars 2026

### ✨ Nouvelles fonctionnalités

- **Tableau de bord Statistiques** — Analyse visuelle de l'activité sur les 60 derniers jours (emprunts, kilomètres, incidents).
- **Anecdotes chauffeurs** — Section humoristique mettant en avant les habitudes marquantes des utilisateurs.

### 🔧 Changements

- _Aucun changement notable._

### 🐛 Corrections

- _Aucune correction._

## [1.10.0] — 9 mars 2026

### ✨ Nouvelles fonctionnalités

- **Véhicules connectés** — Récupération automatique et en temps réel du kilométrage et de l'énergie.
- **Badge de vérification** — Indicateur visuel lorsque les données sont en cours de mise à jour.

### 🔧 Changements

- _Aucun changement notable._

### 🐛 Corrections

- _Aucune correction._

## [1.9.2] — 8 mars 2026

### ✨ Nouvelles fonctionnalités

- **Contrôle de propreté** — Nouveau critère d'état du véhicule lors du départ et du retour.

### 🔧 Changements

- _Aucun changement notable._

### 🐛 Corrections

- _Aucune correction._

## [1.9.1] — 8 mars 2026

### ✨ Nouvelles fonctionnalités

- _Aucune nouvelle fonctionnalité._

### 🔧 Changements

- **Accessibilité améliorée** — Interface optimisée pour la navigation au clavier et les lecteurs d'écran.

### 🐛 Corrections

- _Aucune correction._

## [1.9.0] — 7 mars 2026

### ✨ Nouvelles fonctionnalités

- **Jauge d'énergie visuelle** — Indicateur graphique interactif avec code couleur pour le carburant et la batterie.

### 🔧 Changements

- _Aucun changement notable._

### 🐛 Corrections

- _Aucune correction._

## [1.8.0] — 6 mars 2026

### ✨ Nouvelles fonctionnalités

- **Gestion des notifications push** — Contrôle simplifié de l'activation des alertes en temps réel.

### 🔧 Changements

- **Sécurité des alertes** — Notifications push réservées aux administrateurs et responsables.

### 🐛 Corrections

- **Navigation de secours** — Correction des redirections et du fonctionnement du tour guidé.

## [1.7.0] — 6 mars 2026

### ✨ Nouvelles fonctionnalités

- **Correction de données** — Possibilité de signaler une erreur de kilométrage ou de carburant lors de la prise d'un véhicule.
- **Historique paginé** — Navigation fluide dans les sorties passées du véhicule.

### 🔧 Changements

- _Aucun changement notable._

### 🐛 Corrections

- **Fuseau horaire** — Toutes les heures sont désormais calées sur l'heure de Paris.

## [1.6.0] — 6 mars 2026

### ✨ Nouvelles fonctionnalités

- _Aucune nouvelle fonctionnalité._

### 🔧 Changements

- _Aucun changement notable._

### 🔒 Sécurité

- **Protection renforcée** — Mise en place de mesures anti-piratage et validation stricte des documents uploadés.

### 🐛 Corrections

- **Validation des formulaires** — Amélioration de la fiabilité des fenêtres de saisie.

## [1.5.0] — 6 mars 2026

### ✨ Nouvelles fonctionnalités

- **Validation des réservations** — Nouveau flux de demande d'emprunt avec approbation par les responsables.

### 🔧 Changements

- **Optimisation mobile** — Amélioration de l'affichage sur les petits écrans.

### 🐛 Corrections

- _Aucune correction._

## [1.4.0] — 5 mars 2026

### ✨ Nouvelles fonctionnalités

- **Checklists personnalisées** — Listes de contrôle sur-mesure obligatoires au départ et au retour de chaque véhicule.
- **Gestion simplifiée des comptes** — Création directe d'utilisateurs par les administrateurs.

### 🔧 Changements

- _Aucun changement notable._

### 🐛 Corrections

- **Installation mobile** — Correction de l'affichage du bouton d'installation sur smartphone.

## [1.3.0] — 5 mars 2026

### ✨ Nouvelles fonctionnalités

- **Système de réservation** — Calendrier complet pour planifier les utilisations futures.
- **Fluidité d'affichage** — Mise en place de structures animées pendant le chargement des pages.
- **Application mobile (PWA)** — Possibilité d'installer l'outil comme une application native sur Android et iPhone.

### 🔧 Changements

- _Aucun changement notable._

### 🐛 Corrections

- _Aucune correction._

## [1.2.3] — 5 mars 2026

### ✨ Nouvelles fonctionnalités

- **QR Codes véhicules** — Génération de codes à flasher pour accéder directement à la fiche d'un véhicule.

### 🔧 Changements

- _Aucun changement notable._

### 🐛 Corrections

- _Aucune correction._

## [1.2.2] — 4 mars 2026

### ✨ Nouvelles fonctionnalités

- **Easter egg Konami** — ↑ ↑ ↓ ↓ ← → ← → B A 🎮

### 🔧 Changements

- _Aucun changement notable._

### 🐛 Corrections

- **Reprise de navigation** — Redirection automatique vers la page demandée après la connexion.

## [1.2.1] — 4 mars 2026

### ✨ Nouvelles fonctionnalités

- _Aucune nouvelle fonctionnalité._

### 🔧 Changements

- **Recherche utilisateurs** — Ajout d'une barre de recherche et d'une pagination dans la gestion des comptes.

### 🐛 Corrections

- _Aucune correction._

## [1.2.0] — 4 mars 2026

### ✨ Nouvelles fonctionnalités

- **Guide de bienvenue** — Tutoriel interactif pour faciliter la première prise en main de l'application.

### 🔧 Changements

- _Aucun changement notable._

### 🐛 Corrections

- _Aucune correction._

## [1.1.0] — 2 mars 2026

### ✨ Nouvelles fonctionnalités

- **Détection de mouvements suspects** — Alertes automatiques en cas d'utilisation inhabituelle hors planning.

### 🔧 Changements

- **Notifications push** — Abandon des e-mails au profit des alertes directes sur smartphone.

### 🐛 Corrections

- _Aucune correction._

## [1.0.0] — 2 mars 2026

### 🚀 Lancement

- Connexion sécurisée avec les adresses Croix-Rouge française.
- Gestion complète du parc automobile et fiches d'état.
- Cycle d'emprunt et de retour guidé (photos, énergie, commentaires).
- Historique complet des sorties et gestion des conducteurs secondaires.
- Synchronisation automatique avec les données constructeur.
- Interface moderne avec mode sombre et design mobile.
