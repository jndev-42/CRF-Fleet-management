---
title: 'Ajouter une vérification mécanique mensuelle optionnelle par véhicule'
type: feature
ticket: '4'
created: '2026-12-31'
status: built
baseline_revision: '2d4e5f4e234082b9e3abebbefb017d670d0e2721'
route: full
route_source: auto
risk: medium
review: none
review_source: pinned
lenses_ran: []
review_loop_iteration: 0
followup_review_recommended: false
context:
  - _bmad-output/backlog/story-verification-mecanique-mensuelle-vehicule.md
  - _bmad-output/backlog/story-verification-mecanique-mensuelle-vehicule-architecture.md
warnings: []
deferred: []
---

<intent-contract>

## Intent

**Problem:** Les gestionnaires ne peuvent pas activer de vérification mécanique mensuelle par véhicule ni suivre les contrôles effectués (ou esquivés) par les chauffeurs au fil des mois.

**Approach:** Ajouter une option `mechanicalCheckEnabled` sur `Vehicle` (désactivée par défaut) et une table `VehicleMechanicalCheck` (script de migration idempotent `scripts/add-vehicle-mechanical-check.ts`), exposer le statut du mois courant (Europe/Paris) et l'historique sur la fiche véhicule, les parcours d'emprunt/sortie/retour (fiche et QR) et le carnet de bord, et envoyer les notifications N43 (problèmes) / N44 (esquive) dans la catégorie « Véhicules ».

## Boundaries & Constraints

**Always:**
- Option `mechanicalCheckEnabled` désactivée par défaut (0) sur les véhicules existants et à la création ; modification réservée aux rôles de gestion (`canManageVehicles`), refus 403 sinon.
- Mois calendaire courant en heure de Paris (`YYYY-MM`, basé sur `parisDay`). Une esquive (`SKIPPED`) est enregistrée dans l'historique mais ne valide pas le mois : la vérification reste due au prochain emprunt du même mois.
- 11 points de contrôle fixes avec libellés figés côté serveur à l'enregistrement, 3 états exclusifs (`OK`, `FIXED`, `UNRESOLVED`), commentaire non vide obligatoire dès que l'état n'est pas `OK`.
- Au retour (fiche et QR), si due et non encore complétée, soumission refusée (400) tant que ni complétée ni esquivée avec motif non vide.
- Notifications N43 (`mechanical-check-issues`) et N44 (`mechanical-check-skipped`) : catégorie `vehicles`, audience `VEHICLES` (`RESP_VEHICULE` → `PRESIDENT` → `ADMIN`/`SUPER_ADMIN`, et `DT` pour un véhicule propre de DT, auteur exclu), mail neutre (`{ vehicle }` uniquement, sans nom de personne ni texte libre), aucun envoi si tout est `OK`, envoi non bloquant après commit.
- Interface en français, sans emoji (`no-emoji.test.ts`), thèmes clair/sombre (jetons CSS existants, `lucide-react`), parité fiche véhicule et parcours QR (sans cloisonnement UL sur QR).
- Suppression de véhicule : supprime les `VehicleMechanicalCheck` associées ; suppression de trajet : passe `tripId = NULL` pour préserver l'historique du véhicule.

**Never:**
- Modifier les parcours d'emprunt/retour lorsque `mechanicalCheckEnabled` est désactivé ou lorsqu'une vérification est déjà complétée ce mois-ci.
- Altérer les checklists existantes, les déclarations d'incident, la carte/historique d'entretien ou le suivi de désinfection.
- Personnaliser la liste des points par véhicule/UL, créer automatiquement un dossier de suivi technique ou un rapport d'incident, ou ajouter un cron de rappel.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Validation checklist complète OK | 11 points à `OK`, sans commentaire | Accepté, `comment: null`, `hasIssues: false`, `hasUnresolvedIssues: false`, aucune notification | Aucune erreur |
| Validation point manquant ou commentaire vide sur `FIXED`/`UNRESOLVED` | < 11 points ou `status !== 'OK'` avec `comment: "   "` | Refusé par Zod | 400 Données invalides |
| Bascule de mois Europe/Paris | `2026-03-31T22:30:00Z` | `parisMonth` retourne `'2026-04'` | Aucune erreur |
| Activation par `CHVL` | `PATCH /api/vehicles/[id]` `{ mechanicalCheckEnabled: true }` | Refusé | 403 Forbidden |
| Emprunt puis vérification au départ (`CHECKOUT`) | Véhicule activé, aucune vérif ce mois + `mechanicalCheck` dans checkout | `VehicleMechanicalCheck` créé (`COMPLETED`, `CHECKOUT`), `due` passe à `false` pour le mois | 400 si payload invalide |
| Vérification pendant la sortie (`DURING_TRIP`) | `POST /api/vehicles/[id]/mechanical-checks` ou `/api/qr/[token]/mechanical-checks` par conducteur / 2nd conducteur / admin | `201 { check }`, `due` passe à `false` au retour et pour le mois | 400 si déjà complétée, 403 si tiers, 404 si pas de sortie active |
| Retour sans vérification alors que due | `PATCH /api/trips/[id]/checkin` ou `POST /api/qr/[token]/checkin` sans `mechanicalCheck` | Refusé | 400 Vérification mécanique requise |
| Esquive au retour avec motif | `mechanicalCheck: { mode: 'SKIPPED', reason: 'Urgence' }` | Retour enregistré, entrée `SKIPPED` créée, notification N44 envoyée, `due` reste `true` au prochain emprunt du mois | 400 si motif vide |
| Carnet de bord filtre « À vérifier » | Sorties avec vérif `OK`, `FIXED` seul, `UNRESOLVED`, `SKIPPED` | `toCheck = true` pour `UNRESOLVED` et `SKIPPED` ; `false` pour `OK` et `FIXED` seul | Aucune erreur |
| Notifications N43 / N44 | Problème (`FIXED` ou `UNRESOLVED`) / Esquive (`SKIPPED`) / Tout `OK` | N43 / N44 envoyées (mail neutre `{ vehicle }`) ; aucun envoi si `OK` ; erreur push/mail avalée | Non bloquant |

</intent-contract>

## Code Map

- `scripts/add-vehicle-mechanical-check.ts` (nouveau) -- Migration idempotente prod (dry-run / `--apply` / `--env`).
- `scripts/setup-dev.ts` & `src/__tests__/integration/setup.ts` -- Colonne `Vehicle.mechanicalCheckEnabled` et table `VehicleMechanicalCheck`.
- `src/lib/mechanicalCheck.ts` (nouveau) -- 11 points figés, types, schémas Zod, `parisMonth`, `freezeMechanicalCheckItems`, `parseMechanicalCheckItems`.
- `src/lib/mechanicalCheckServer.ts` (nouveau) -- Requêtes SQL, `insertMechanicalCheck` (transactionnel + anti-doublon), `sendMechanicalCheckNotification` (N43/N44).
- `src/lib/mail/notices.ts` & `src/lib/mail/audience.ts` & `_bmad-output/specs/spec-email-notifications/notification-catalog.md` -- N43 (`mechanical-check-issues`) et N44 (`mechanical-check-skipped`).
- `src/app/api/vehicles/route.ts`, `src/app/api/vehicles/[id]/route.ts`, `src/app/api/vehicles/[id]/mechanical-checks/route.ts` (nouveau) -- Option véhicule, exposition statut/historique/trajets, endpoint `DURING_TRIP`, nettoyage à la suppression.
- `src/app/api/trips/schema.ts`, `src/app/api/trips/route.ts`, `src/app/api/trips/[id]/checkin/schema.ts`, `src/app/api/trips/[id]/checkin/route.ts`, `src/app/api/trips/[id]/route.ts` -- Parcours fiche véhicule (départ, retour, suppression trajet).
- `src/app/api/qr/[token]/vehicle/route.ts`, `src/app/api/qr/[token]/checkout/route.ts`, `src/app/api/qr/[token]/checkin/route.ts`, `src/app/api/qr/[token]/mechanical-checks/route.ts` (nouveau) -- Parcours QR code (sans cloisonnement UL).
- `src/lib/logbook/types.ts`, `src/lib/logbook/server.ts`, `src/app/vehicles/[id]/carnet/LogbookRegister.tsx`, `src/app/vehicles/[id]/carnet/TripDetail.tsx` -- Carnet de bord + filtre « À vérifier ».
- `src/components/vehicle/MechanicalCheckForm.tsx` (+ CSS), `MechanicalCheckDetails.tsx` (+ CSS), `MechanicalCheckCard.tsx`, `modals/MechanicalCheckModal.tsx`, `modals/MechanicalCheckHistoryModal.tsx` (nouveaux) -- Composants UI.
- `src/app/vehicles/[id]/types.ts`, `page.tsx`, `VehicleDetailGrid.tsx`, `VehicleDetailBanners.tsx`, `ActiveTripBanner.tsx`, `src/components/vehicle/TripItem.tsx`, `AddVehicleModal.tsx`, `EditVehicleModal.tsx`, `CheckOutModal.tsx`, `CheckInModal.tsx` -- Intégration fiche véhicule.
- `src/app/qr/[token]/types.ts`, `page.tsx`, `QRActions.tsx`, `CheckOutForm.tsx`, `CheckInForm.tsx` -- Intégration QR.

## Tasks & Acceptance

**Execution:**
- [x] `scripts/add-vehicle-mechanical-check.ts`, `scripts/setup-dev.ts`, `src/__tests__/integration/setup.ts`, `CLAUDE.md` -- Créer la migration idempotente et mettre à jour les schémas dev/test -- Base de données prête sans casser l'existant.
- [x] `src/lib/mechanicalCheck.ts`, `src/lib/mechanicalCheckServer.ts`, `src/lib/mail/notices.ts`, `src/lib/mail/audience.ts`, `_bmad-output/specs/spec-email-notifications/notification-catalog.md` -- Implémenter le domaine pur, les requêtes serveur et les notifications N43/N44 -- Contrat métier partagé et confidentialité mail garantie par les types.
- [x] Routes API véhicules, trajets, QR et carnet de bord (`src/app/api/...`, `src/lib/logbook/...`) + `npm run mcp:catalog` -- Exposer l'option, les statuts, l'historique, la saisie aux 3 étapes et le filtre carnet -- Parité complète fiche / QR et sécurité UL/rôles.
- [x] Composants UI (`MechanicalCheckForm`, `MechanicalCheckDetails`, `MechanicalCheckCard`, `MechanicalCheckModal`, `MechanicalCheckHistoryModal`) et intégration fiche véhicule, QR et carnet de bord -- Couvrir tous les parcours utilisateur en clair/sombre et mobile.
- [x] Tests unitaires (`mechanicalCheck.test.ts`, `mail-notices.test.ts`), intégration (`mechanical-check.test.ts`) et composants (`MechanicalCheckForm.test.tsx`, `MechanicalCheckCard.test.tsx`) + vérifications `tsc`, `eslint`, `ob-verdict`, `ob-ci-init`, `ob-ci-check`, version et changelog.

**Acceptance Criteria:**
- Given un gestionnaire véhicule, when il active/désactive « Vérification mécanique mensuelle » à la création ou l'édition d'un véhicule, then l'option est persistée et un `CHVL` reçoit 403.
- Given un véhicule activé sans vérification `COMPLETED` ce mois (Paris), when un chauffeur emprunte (fiche ou QR), then un message l'informe et il peut la faire au départ, pendant la sortie ou au retour ; une fois faite, les emprunts suivants du même mois ne la redemandent plus.
- Given une sortie où la vérification est due et non faite, when le chauffeur ouvre le retour, then il doit la compléter (11 points, 3 états, commentaire obligatoire si problème) ou l'esquiver avec un motif non vide (la vérification restant due pour le mois).
- Given des vérifications enregistrées, when on consulte la fiche véhicule (carte + historique), le trajet ou le carnet de bord (ligne, détail, filtre « À vérifier »), then le statut et les détails figés s'affichent correctement.
- Given une vérification avec problème(s) ou esquivée, when elle est enregistrée, then N43 ou N44 part (appli, push, mail neutre catégorie Véhicules) ; si tout est `OK`, rien ne part.

## Implementation Notes

- Exécution directe dans la session principale (le subagent asynchrone est proscrit par le workflow unattended `bmad-build-auto`).
- Version `origin/main` constatée à `5.85.0` (branche partie de `5.84.0`) : incrément mineur à `5.86.0` prévu avant commit.

## Plan Change Log

## Review Triage Log

## Verification

**Commands:**
- `ob-verdict -- npx vitest run src/__tests__/unit/mechanicalCheck.test.ts src/__tests__/unit/mail-notices.test.ts src/__tests__/integration/mechanical-check.test.ts src/__tests__/components/MechanicalCheckForm.test.tsx src/__tests__/components/MechanicalCheckCard.test.tsx src/__tests__/unit/no-emoji.test.ts src/__tests__/unit/mcp-catalog.test.ts` -- expected: `VERDICT: PASS (exit 0)`
- `npx tsc --noEmit` -- expected: exit 0
- `npx eslint --max-warnings=0 <fichiers modifiés/créés>` -- expected: exit 0
- `ob-ci-init <worktree> && ob-ci-check <worktree>` -- expected: `ob-ci-check: PASS`

## Tests

- Commande lancée : `ob-verdict -- npx vitest run src/__tests__/unit/fleet-view-preference.test.ts src/__tests__/unit/fleet-table-columns.test.ts src/__tests__/unit/fleet-table-csv.test.ts src/__tests__/components/FleetTable.test.tsx src/__tests__/components/FleetColumnPicker.test.tsx src/__tests__/integration/vehicles-fleet-table.test.ts src/__tests__/integration/fleet-view-preference.test.ts src/__tests__/unit/mcp-schema-extract.test.ts src/__tests__/unit/mcp-tools.test.ts`
- `VERDICT: PASS (exit 0)`
- Tests ajoutés / mis à jour :
  - `src/__tests__/integration/vehicles-fleet-table.test.ts` : ajout du test `lastMechanicalCheckDate` vérifiant le retour de la dernière vérification `COMPLETED` (jour Europe/Paris), l'ignorance des vérifications `SKIPPED`, et `null` en l'absence de vérification effectuée.
  - `src/__tests__/unit/fleet-table-columns.test.ts` : ajout du test de définition et tri de la colonne `lastMechanicalCheckDate` (vides en fin de liste, pas d'alerte d'échéance).
  - `src/__tests__/components/FleetTable.test.tsx` : ajout du test d'affichage (`jj/mm/aaaa` sans alerte d'échéance) et de tri de la colonne « Dernière vérif. méca. ».
  - `src/__tests__/unit/fleet-table-csv.test.ts` : mise à jour du helper `vehicle()` avec `lastMechanicalCheckDate: null`.
  - `src/__tests__/components/ItemBatchesModal.test.tsx` : calcul dynamique de la date future du lot `batch-future` (`new Date().getFullYear() + 1` au lieu de `'2027-01-01'` en dur, devenu périmé au 2 janvier 2027) pour corriger l'échec du job `ci` (`supprime un lot périmé après confirmation (admin)`).
  - `src/__tests__/integration/mail-audience.test.ts` : ajout de `mechanical-check-issues` et `mechanical-check-skipped` dans `EXPECTED` (`VEHICLES`) pour corriger l'échec du job `ci` (`rangs > chaque notification adressée à des rôles a les siens, les autres aucun`).
  - `src/__tests__/unit/mechanicalCheck.test.ts` : validation Zod (11 points requis, 3 états, commentaire obligatoire si `FIXED`/`UNRESOLVED`, esquive avec motif), figement des libellés serveur et calcul `hasIssues`/`hasUnresolvedIssues`, bascule de mois `parisMonth` en heure de Paris, notices mail N43/N44 et audience `VEHICLES`.
  - `src/__tests__/unit/mail-notices.test.ts` : ajout des textes attendus N43 (`mechanical-check-issues`) et N44 (`mechanical-check-skipped`) au catalogue vérifié (44 notifications, 46 textes).
  - `src/__tests__/integration/mechanical-check.test.ts` : activation/désactivation `mechanicalCheckEnabled` + refus 403 `CHVL`, enregistrement au départ (`CHECKOUT`), pendant la sortie (`DURING_TRIP`) et au retour (`CHECKIN`), blocage retour 400 si due et absente, esquive avec motif (`SKIPPED` + N44 + `due` reste vrai), parcours QR sans cloisonnement UL, historique et cloisonnement UL 404, refus 403 des comptes `INACTIF` sur `GET` et `POST /api/vehicles/[id]/mechanical-checks` (même dans l'UL et conducteur actif), retour fiche et QR accepté sans nouvelle vérification pour une sortie à cheval sur un changement de mois déjà vérifiée, carnet de bord + filtre « À vérifier », notifications N43/N44 non bloquantes et silence si tout `OK`, préservation à la suppression de trajet et nettoyage à la suppression de véhicule, idempotence de `scripts/add-vehicle-mechanical-check.ts`.
  - `src/__tests__/components/MechanicalCheckForm.test.tsx` : 11 points, 3 choix exclusifs, commentaire conditionnel obligatoire, esquive + motif obligatoire.
  - `src/__tests__/components/MechanicalCheckCard.test.tsx` : état à effectuer / effectuée avec problème et date, clic vers l'historique.
  - `src/__tests__/components/QRVehiclePage.test.tsx` : affichage du bouton « Vérification mécanique » pour un gestionnaire (`RESP_VEHICULE`) non conducteur sans afficher « Rendre ce véhicule », et masquage pour un tiers non gestionnaire.
- Contrôles complémentaires : `npx tsc --noEmit` (exit 0), `npx eslint --max-warnings=0` sur tous les fichiers modifiés/créés (exit 0), `ob-ci-init` (`deploy.toml présent, gardé ; CI conforme, gardée : rien à écrire`), `ob-ci-check: PASS (gabarit, avec deploy.toml)`.

## Version

- Ancienne version (`origin/main`) : `5.86.0` → Nouvelle version : `5.87.0`
- Entrée `CHANGELOG.md` :
  - `## [5.87.0] — 2 janvier 2027` (avec note de mise à jour de base de données) : activation de la vérification mécanique mensuelle par véhicule, signalement au 1er emprunt du mois (fiche et QR), checklist 3 états avec précision obligatoire en cas de problème, esquive au retour avec motif obligatoire, carte et historique sur la fiche véhicule + trajet + carnet de bord (filtre « À vérifier »), notifications responsables véhicule en cas de problème ou d'esquive.

## Auto Run Result

Status: built

- **Summary:** Implémentation complète de la vérification mécanique mensuelle optionnelle par véhicule (migration idempotente, domaine métier, API fiche/QR/carnet de bord, notifications N43/N44, composants UI et tests).
- **Review:** none, no lenses launched
- **Verification:** `ob-verdict` PASS (7 fichiers de tests dont `mail-notices`, `no-emoji` et `mcp-catalog`), `npx tsc --noEmit` exit 0, `npx eslint --max-warnings=0` exit 0, `ob-ci-check: PASS (gabarit, avec deploy.toml)`.
- **Residual risks:** Suite complète `npm test` déléguée à la CI ; migration `scripts/add-vehicle-mechanical-check.ts` appliquée par la CI avant déploiement.
