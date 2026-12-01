# Avancement — chantier DT (structure à part entière)

Fichier de reprise : mis à jour à chaque étape. La ligne `heartbeat` dit quand une session a travaillé pour la dernière fois.

heartbeat: 2026-12-01T07:31:00Z

Consigne de JN : travailler en boucle jusqu'à l'implémentation complète des 5 livrables, sans s'arrêter aux points de validation (approbation implicite), en tranchant soi-même les choix mineurs et en les consignant dans le spec du livrable.

Spec source : `_bmad-output/specs/spec-dt-structure/SPEC.md` (+ `brownfield.md`).
Workflow : skill `bmad-build`, un spec d'implémentation par livrable dans `_bmad-output/implementation-artifacts/`.

| # | Livrable | CAP | Spec d'implémentation | État |
|---|----------|-----|-----------------------|------|
| 1 | Socle DT : entité DT, migration des dtCode, gestion SUPER_ADMIN, DT dans le sélecteur, règle d'attribution du rôle DT | 1, 2 | `_bmad-output/implementation-artifacts/spec-dt-socle.md` | fait |
| 2 | Tableau de bord DT : véhicules propres, gestion complète des véhicules des UL, suivi technique | 3, 4, 5 | `_bmad-output/implementation-artifacts/spec-dt-tableau-de-bord.md` | fait |
| 3 | Vue globale ouverte aux chauffeurs + bascule | 6 | `_bmad-output/implementation-artifacts/spec-dt-vue-globale.md` | fait |
| 4 | Stats véhicules DT, filtre et ventilation par UL | 7 | `_bmad-output/implementation-artifacts/spec-dt-stats.md` | fait |
| 5 | Réservation/emprunt des véhicules DT validée par la DT + notifications DT | 8, 9 | `_bmad-output/implementation-artifacts/spec-dt-reservations-notifications.md` | fait |

## Journal

- 2026-11-30 : spec DT finalisée, découpage en 5 livrables validé par JN, livrables 2–5 notés dans deferred-work.md.
- 2026-11-30 : spec du socle DT rédigé (ready-for-dev, approbation implicite selon consigne JN).
- 2026-11-30 : livrable 1 (socle DT, v5.61.0) implémenté, revu, vérifié et commité localement. Migration prod à lancer avant déploiement : npx tsx scripts/add-dt-structure.ts --apply.
- 2026-12-01 : reprise après limite d'usage (03h), sous-agent du livrable 2 relancé.
- 2026-12-01 : livrable 2 (tableau de bord DT, v5.62.0) implémenté, revu, vérifié et commité. Migration prod supplémentaire avant déploiement : npx tsx scripts/add-dt-backing-ul.ts --apply (après add-dt-structure.ts).
- 2026-12-01 : livrable 3 (vue globale chauffeurs, v5.63.0) implémenté, revu, vérifié et commité.
- 2026-12-01 : reprise après limite d'usage (08h), correctifs de revue du livrable 4 relancés.
- 2026-12-01 : livrable 4 (stats DT, v5.64.0) implémenté, revu, vérifié et commité.
- 2026-12-01 : livrable 5 (réservation/emprunt et notifications DT, v5.65.0) implémenté, revu, vérifié et commité. CHANTIER TERMINÉ : les 5 livrables sont faits. Rien n'est poussé. Avant déploiement : npx tsx scripts/add-dt-structure.ts --apply puis npx tsx scripts/add-dt-backing-ul.ts --apply.
