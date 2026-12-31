---
id: SPEC-desinfection-levels
companions:
  - desinfection-levels.md
sources: []
---

> **Canonical contract.** This SPEC and the files in `companions:` are the complete, preservation-validated contract for what to build, test, and validate. Source documents listed in frontmatter are for traceability — consult them only if you need narrative rationale or prose color this contract intentionally omits.

# Niveaux de désinfection des véhicules

## Why

**Douleur opérationnelle.** Un responsable véhicule doit savoir, après un poste, si le véhicule a reçu un nettoyage léger ou lourd. Sur un VL, une désinfection simple est attendue après chaque usage, et une quotidienne après un poste de secours ou une maraude : l'action, l'effort et le matériel ne sont pas les mêmes. Martine propose « Simple » et « Complète » sans dire ce que ces mots recouvrent, présélectionne « Simple » et refuse « Complète » au retour d'un VPSP. Si l'outil ne porte pas clairement la différence, les chauffeurs risquent d'en perdre l'habitude.

## Capabilities

- **CAP-1**
  - **intent:** La personne qui rend un véhicule suivi indique si elle a fait une désinfection simple ou complète (quotidienne), avec son numéro de lot, ou déclare ne pas en avoir fait.
  - **success:** Depuis la fiche et par QR code, un VL comme un VPSP propose « Simple », « Complète (quotidienne) » et « Pas de désinf » au retour de toute mission autre que « Désinfection » ; les deux niveaux sont refusés sans lot, « Pas de désinf » est accepté sans lot.
- **CAP-3**
  - **intent:** La désinfection trimestrielle d'un VPSP s'enregistre par la mission « Désinfection », et seulement par elle.
  - **success:** Aucun retour d'une autre mission ne propose ni n'accepte « Trimestrielle », même par appel direct à l'API ; une mission « Désinfection » rendue s'affiche « Trimestrielle », même si le VPSP est réglé sur 1 ou 2 mois.
- **CAP-4**
  - **intent:** La personne qui choisit un niveau peut lire, au même endroit, ce que chaque niveau recouvre et quand il est attendu.
  - **success:** Une infobulle à côté du choix, dans la fiche et par QR code, donne les textes de `desinfection-levels.md` propres au VPSP ou au VL ; elle s'ouvre au toucher, au clavier et à la souris.
- **CAP-5**
  - **intent:** Un responsable distingue les niveaux partout où une désinfection est affichée.
  - **success:** Une même sortie porte le même niveau, sous le même libellé, dans la fiche véhicule, l'historique des désinfections et le carnet de bord.
- **CAP-6**
  - **intent:** Les désinfections déjà enregistrées gardent leur sens avec les nouveaux niveaux.
  - **success:** Chaque cas de la table de reprise de `desinfection-levels.md` donne l'affichage attendu, et aucune désinfection de l'historique actuel ne disparaît.

## Constraints

- Trois niveaux, pas un de plus : « Simple », « Complète (quotidienne) », « Trimestrielle ». « Pas de désinf » n'est pas un niveau.
- Les choix proposés ne dépendent ni de la mission (hors « Désinfection »), ni du type de véhicule, ni de l'UL.
- Même règle pour la fiche et le QR code, contrôlée par le serveur et pas seulement par les formulaires ; elle reste dans `src/lib/desinfOnReturn.ts`.
- Seule la mission « Désinfection » repousse `nextDesinfMaxDate`. Une désinfection complète au retour d'un VPSP n'avance pas l'échéance.
- Les valeurs `simple`, `complète` et `aucune` déjà en base ne sont ni renommées ni réécrites : « Complète (quotidienne) » est le libellé de `complète`.
- La mission « Désinfection » enregistre un lot et un responsable, mais aucun `desinfType` : « Trimestrielle » se déduit du type de mission, y compris pour l'historique. Aucune migration de base.
- Le responsable d'une désinfection faite au retour reste la personne connectée, jamais une valeur envoyée par le navigateur.
- L'infobulle ne peut pas reposer sur le seul survol : les retours se font surtout sur téléphone.
- Un schéma Zod de route modifié impose `npm run mcp:catalog`.

## Non-goals

- Imposer, présélectionner ou recommander un niveau selon la mission ; l'infobulle seule dit quand chacun est attendu.
- Bloquer le retour d'un véhicule sans désinfection.
- Alerter quand le niveau déclaré paraît insuffisant.
- Demander la désinfection au retour d'un véhicule dont le suivi n'est pas activé, ou changer la façon de l'activer.
- Créer une échéance périodique de désinfection pour les VL.
- Changer la périodicité des VPSP ou leurs alertes d'échéance.

## Success signal

- Au retour d'une maraude en VL, un chauffeur lit dans l'infobulle que la complète (quotidienne) est attendue, la choisit et saisit son lot ; le responsable voit ensuite dans l'historique « Complète (quotidienne) », et non « Simple ».

## Assumptions

- Aucun niveau n'est présélectionné au retour : la personne choisit. Un « Simple » par défaut serait validé sans y penser et fausserait le suivi.
