# Revue de code : Ajouter une vérification mécanique mensuelle optionnelle par véhicule

- **Dépôt** : `jndev-42/CRF-Fleet-management`
- **Branche** : `feature/issue-237`
- **Story** : `_bmad-output/backlog/story-verification-mecanique-mensuelle-vehicule.md`
- **Commit relu** : `ee846e6b5bdaa0072ec6105fc74174123f4c7c99`
- **Base comparée (`origin/main`)** : `a788e4e14496f8fee6cdef001598c714afd17ecd`
- **Mode de revue** : `bmad-code-review` (`quick`, `no-code`, non interactive)

## Synthèse

✅ Clean review — all lenses passed.

> **Code review complete.** 0 `decision-needed`, 0 `patch`, 0 `defer`, 0 rejected.

Les 3 constats bloquants et les 2 points mineurs de la revue précédente ont été corrigés proprement dans le commit `ee846e6b` :
- Blocage `403` des comptes `INACTIF` (`isInactive`) ajouté sur `GET` et `POST /api/vehicles/[id]/mechanical-checks` (avec tests d'intégration dédiés).
- Prise en compte d'une vérification `COMPLETED` déjà enregistrée sur la sortie (`hasCompletedMechanicalCheckForTrip`) sur `PATCH /api/trips/[id]/checkin` et `POST /api/qr/[token]/checkin`, évitant tout blocage au retour lors d'une sortie à cheval sur un changement de mois (avec tests d'intégration dédiés).
- Affichage du bouton « Vérification mécanique » sur `/qr/[token]` pour les gestionnaires véhicule (`canPerformMechanicalCheck`) sans ouvrir le retour du véhicule (avec tests composants dédiés).
- Remplacement des variables CSS inexistantes (`--bordure`, `--fond-secondaire`, `--fond-carte`) par `--trait` et `--fond-sourd` dans `MechanicalCheckForm.module.css` et `MechanicalCheckDetails.module.css`.

## Constats bloquants

Aucun constat bloquant.

## Critères de la story non couverts

Aucun. Les 10 exigences, les contraintes (migration idempotente, libellés figés, périmètres UL/DT et blocage `INACTIF`, confidentialité et non-blocage des notifications N43/N44, thèmes clair/sombre et mobile) et les limites de la story sont couverts.

## Tests unitaires (plan de Dev)

`VERDICT: PASS (exit 0)`

## Hypothèses de Dev

Aucune nouvelle hypothèse `ob-ci-init` introduite par cette PR (`.openbot/deploy.toml` préexistant et inchangé) :
- `[db] migrations = "scripts/add-*.ts"` couvre bien le script de migration `scripts/add-vehicle-mechanical-check.ts` (idempotent, uniquement additif : ajout de la colonne `Vehicle.mechanicalCheckEnabled` avec `DEFAULT 0` et création de la table `"VehicleMechanicalCheck"` + 2 index, sans casser le code de `origin/main`).
- `[db] env_url = "TURSO_DATABASE_URL"` et `[db] env_token = "TURSO_AUTH_TOKEN"` correspondent aux variables lues par l'application et le script de migration.

## Déploiement et CI

`ob-ci-check: PASS (gabarit, avec deploy.toml)`

## Questions

aucune

## Écarts de la CI

aucun

## Version

- Ancienne version (`origin/main`) : `5.85.0` → Nouvelle version : `5.86.0` (incrément mineur semver conforme, entrée `CHANGELOG.md` claire, orientée utilisateur et sans jargon technique).

## Conclusion

rien de bloquant

Bloquant : non
