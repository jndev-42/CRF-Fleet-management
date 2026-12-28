---
id: SPEC-vehicle-logbook
companions:
  - timeline-rules.md
  - entry-fields.md
  - ../../planning-artifacts/ux-designs/ux-Martine-2026-12-23/DESIGN.md
  - ../../planning-artifacts/ux-designs/ux-Martine-2026-12-23/EXPERIENCE.md
sources: []
---

> **Canonical contract.** This SPEC and the files in `companions:` are the complete, preservation-validated contract for what to build, test, and validate. Source documents listed in frontmatter are for traceability — consult them only if you need narrative rationale or prose color this contract intentionally omits.

# Carnet de bord d'un véhicule

## Why

**Douleur opérationnelle.** Un responsable véhicule ou une personne de la DT ne peut pas reconstituer ce qui est arrivé à un véhicule. La fiche ne montre que les 20 dernières sorties, trois par trois ; les checklists remplies au départ et au retour sont enregistrées mais affichées nulle part ; incidents, désinfections et entretiens sont dans des fenêtres séparées, sans rapport visible avec les sorties. Après un accident, une contravention ou un matériel manquant, il faut pouvoir répondre à « qui avait le véhicule, dans quel état, et que s'est-il passé autour ? » depuis un seul écran.

## Capabilities

- **CAP-1**
  - **intent:** Un responsable parcourt toutes les sorties d'un véhicule depuis son arrivée dans Martine, de la plus récente à la plus ancienne.
  - **success:** Pour un véhicule de 45 sorties, « Tout » les donne toutes les 45, chacune une seule fois sur l'ensemble des pages, y compris la sortie en cours et une sortie dont le conducteur n'a plus de compte.
- **CAP-2**
  - **intent:** Un responsable lit le détail complet d'une sortie : départ et retour, checklists, désinfection, commentaires, photos.
  - **success:** Pour une sortie dont un point n'a pas été coché au départ, le détail nomme ce point et montre chaque donnée d'`entry-fields.md` enregistrée ; une sortie sans checklist affiche « Pas de checklist enregistrée », jamais « 0 point coché ».
- **CAP-3**
  - **intent:** Un responsable voit avec chaque sortie les rapports d'incident qui lui sont liés et ouvre leur PDF.
  - **success:** Une sortie liée à deux rapports les montre tous les deux sous sa ligne et dans son détail ; le PDF de chaque rapport soumis s'ouvre depuis le détail.
- **CAP-4**
  - **intent:** Un responsable voit un incident sans sortie liée à côté de la sortie la plus proche dans le temps, sans pouvoir le confondre avec un incident lié.
  - **success:** Les exemples de `timeline-rules.md` donnent le placement attendu ; la ligne porte la mention « non lié » et l'écart avec la sortie voisine.
- **CAP-5**
  - **intent:** Un responsable voit à leur date, entre les sorties, les entretiens (contrôle technique, révision, pollution) et les périodes d'immobilisation.
  - **success:** Un contrôle technique du 30 novembre apparaît entre les sorties du 28 novembre et du 2 décembre ; une immobilisation sans date de fin apparaît « en cours ».
- **CAP-6**
  - **intent:** Un responsable limite le carnet à une plage de dates, par raccourci ou en saisissant un début et une fin.
  - **success:** Du 1er au 15 décembre, toute entrée qui touche cette plage est présente, bornes incluses en heure de Paris, et aucune autre, selon `timeline-rules.md`.
- **CAP-7**
  - **intent:** Un responsable n'affiche que les sorties avec incident, celles à vérifier, les désinfections ou l'entretien.
  - **success:** Chaque filtre donne exactement les entrées définies dans `timeline-rules.md` et se combine avec la plage de dates.
- **CAP-8**
  - **intent:** Le système conserve, avec chaque nouvelle sortie, le libellé des points de checklist tels qu'ils étaient au moment où ils ont été remplis.
  - **success:** Renommer puis supprimer un point après une sortie ne change rien à ce que le carnet affiche pour elle, que la prise et le retour aient été faits depuis la fiche ou par QR code.
- **CAP-9**
  - **intent:** Les responsables véhicule et les admins de l'UL, ainsi que la DT, ouvrent le carnet des véhicules qu'ils gèrent depuis la fiche véhicule.
  - **success:** Un RESP_VEHICULE de l'UL, un RESP_VEHICULE de l'UL attributaire et un porteur DT dont la DT active couvre l'UL y accèdent ; un CHVL reçoit 403, un responsable d'une autre UL 404, et ni l'un ni l'autre ne voit le bouton.

## Constraints

- Accès contrôlé côté serveur : `canManageVehicles` et `isOutsideVehicleAccess`, donc le périmètre de gestion, pas celui, plus large, de la vue globale en lecture. INACTIF est toujours refusé.
- Le nom d'un véhicule n'est unique que dans son UL : le carnet ne doit jamais mélanger ni ouvrir le véhicule homonyme d'une autre UL.
- Aucune écriture : le placement d'un incident non lié est calculé à l'affichage et ne remplit jamais `IncidentReport.tripId`.
- Les heures d'incident sont saisies en heure de Paris sans fuseau, celles des sorties enregistrées en UTC : elles sont ramenées au même repère, heure d'été comprise, avant toute comparaison.
- Un incident dont la sortie liée n'existe plus est traité comme non lié ; il ne disparaît jamais.
- Brouillons d'incident et identité du déclarant suivent les règles existantes d'`incidentAccess` ; PDF et photos passent par leurs routes actuelles.
- La liste reste légère quel que soit l'historique : elle est paginée côté serveur, et les photos, dont `parkingPhoto` stockée en base, ne sont chargées qu'avec le détail.
- Les libellés figés sont lus en base par le serveur au moment de l'enregistrement, jamais fournis par le navigateur. Les checklists déjà enregistrées restent lisibles sans être réécrites.
- Si un changement de schéma est retenu, il est livré par un script de migration prod idempotent (dry-run, `--apply`, `--env`) documenté dans `CLAUDE.md`, à exécuter avant le déploiement.
- Type de désinfection affiché par `displayDesinfType` : même résultat que la fiche et l'historique des désinfections.
- Interface en français, claire et sombre, utilisable sur téléphone selon `EXPERIENCE.md`.

## Non-goals

- Modifier, supprimer ou créer une sortie, un incident ou un entretien depuis le carnet : ces actions restent sur la fiche.
- Rattacher après coup un incident à une sortie.
- Rapports de mission, réservations, et dossiers ou tâches du suivi technique dans le carnet.
- Export, impression ou PDF du carnet.
- Carnet commun à plusieurs véhicules.
- Reconstituer les libellés d'origine des anciennes checklists.
- Ouvrir le carnet aux chauffeurs, cadres ou présidents.

## Success signal

- Une contravention arrive pour le 8 décembre à 11:05. Un responsable véhicule de Paris 18, puis une personne de la DT, ouvrent le carnet du véhicule, saisissent la plage du 1er au 15 décembre et trouvent sans autre écran le flash placé près de la sortie du 6, marqué non lié, puis le conducteur, la checklist et la désinfection de cette sortie.

## Assumptions

- Le carnet est une page propre au véhicule, ouverte depuis la fiche ; l'historique court de la fiche reste inchangé.
- « À vérifier » regroupe les sorties rendues avec un point non coché, un problème signalé ou une photo obligatoire non prise (`timeline-rules.md`).
- La période par défaut est de 3 mois.
- Un porteur du rôle DT active d'abord sa DT dans le sélecteur d'UL, comme pour gérer ces véhicules aujourd'hui.
- Les brouillons d'incident sont visibles et signalés « Brouillon », comme dans l'historique actuel des responsables.
