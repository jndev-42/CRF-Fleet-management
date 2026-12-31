# Revue de code : Ajouter une vérification mécanique mensuelle optionnelle par véhicule

- **Dépôt** : `jndev-42/CRF-Fleet-management`
- **Branche** : `feature/issue-237`
- **Story** : `_bmad-output/backlog/story-verification-mecanique-mensuelle-vehicule.md`
- **Commit relu** : `a6e1b97a242eadee34d89941c3ab35c573345d1e` (merge de `origin/main` sur la branche ; les correctifs de la revue précédente n'ont pas encore été appliqués)
- **Base comparée (`origin/main`)** : `a788e4e14496f8fee6cdef001598c714afd17ecd`
- **Mode de revue** : `bmad-code-review` (`quick`, `no-code`, non interactive)

## Synthèse

> **Code review complete.** 0 `decision-needed`, 4 `patch`, 0 `defer`, 0 rejected.

Trois constats bloquants subsistent après le merge de `origin/main` (une faille d'accès sur les comptes `INACTIF`, un blocage du retour sur les sorties nocturnes à cheval sur deux mois et un écart d'accès gestionnaire sur la page QR), ainsi qu'un point mineur CSS sur des variables inexistantes.

## Constats bloquants

1. **Absence de blocage des comptes `INACTIF` sur `GET` et `POST /api/vehicles/[id]/mechanical-checks`** — `src/app/api/vehicles/[id]/mechanical-checks/route.ts:31-66` et `src/app/api/vehicles/[id]/mechanical-checks/route.ts:68-130`
   - **Problème (sécurité + contrainte d'accès de la story)** : `src/proxy.ts` ne bloque pas les comptes `INACTIF` sur `/api/*`. Sur `GET`, la route vérifie uniquement `isOutsideUlForRead(...)`, qui renvoie `false` (autorisé) pour un compte `INACTIF` rattaché à l'UL du véhicule, exposant tout l'historique des vérifications (noms des vérificateurs, commentaires, motifs d'esquive). Sur `POST`, `isInactive(userRoles)` n'est pas vérifié non plus : un compte passé `INACTIF` mais toujours enregistré comme `driverId` ou `secondDriverId` de la sortie active passe `isTripDriver` et peut soumettre une vérification et déclencher les notifications (contrairement à `POST /api/qr/[token]/mechanical-checks` qui vérifie `isQrBlocked`).
   - **Correction attendue** : refuser immédiatement (`403`) tout compte `isInactive(userRoles)` (ou bloqué) sur `GET` et `POST /api/vehicles/[id]/mechanical-checks`, et ajouter un test d'intégration vérifiant ce refus.

2. **Blocage du retour lors d'une sortie à cheval sur un changement de mois** — `src/app/api/trips/[id]/checkin/route.ts:209-217`, `src/app/api/qr/[token]/checkin/route.ts:196-204`, `src/lib/mechanicalCheckServer.ts:212-221`
   - **Problème (écart exigence 3 + régression fonctionnelle)** : lorsqu'une sortie démarre le dernier jour d'un mois (heure de Paris) avec la vérification mécanique déjà complétée au départ ou pendant l'emprunt (`status = 'COMPLETED'`), puis est rendue après minuit le 1er du mois suivant, l'interface (`CheckInModal.tsx:167-168`, `CheckInForm.tsx:50-51`) considère la vérification comme déjà effectuée sur la sortie et n'envoie pas de payload `mechanicalCheck`. Côté serveur, `PATCH /api/trips/[id]/checkin` et `POST /api/qr/[token]/checkin` interrogent uniquement `isMechanicalCheckDue` sur le nouveau mois sans vérifier si le `tripId` possède déjà une vérification `COMPLETED`, et renvoient `400`. Même en soumettant un payload `COMPLETED`, `insertMechanicalCheck` rejette en `400` sur l'unicité par `tripId`. Le véhicule devient impossible à rendre depuis l'interface.
   - **Correction attendue** : si la sortie possède déjà une vérification `COMPLETED` (`tripId`), ne pas exiger de nouvelle vérification mécanique au retour (côté API fiche et QR), et couvrir le cas dans les tests d'intégration.

3. **Bouton « Vérification mécanique » masqué pour un gestionnaire sur la page QR** — `src/app/qr/[token]/page.tsx:78-81` et `src/app/qr/[token]/QRActions.tsx:49-56`
   - **Problème (écart exigence 3)** : l'exigence 3 prévoit que le conducteur principal, le second conducteur ou un gestionnaire peut réaliser la vérification pendant l'emprunt depuis la page QR du véhicule, et la route `POST /api/qr/[token]/mechanical-checks` autorise bien `canManageVehicles(userRoles)`. Or `src/app/qr/[token]/page.tsx` calcule `canCheckIn` uniquement sur `driverId` / `secondDriverId`, et `QRActions.tsx` conditionne le bouton « Vérification mécanique » à `canCheckIn`, ce qui masque ce bouton pour un gestionnaire qui scanne le QR d'une sortie effectuée par un autre chauffeur.
   - **Correction attendue** : permettre l'affichage du bouton « Vérification mécanique » dans `QRActions.tsx` lorsque l'utilisateur est conducteur, second conducteur ou gestionnaire (`canManageVehicles(session?.user?.roles || [])`), sans altérer la règle d'affichage du bouton « Rendre ce véhicule ».

## Critères de la story non couverts

- **Exigence 3** : partiellement non couverte dans deux cas :
  - retour d'une sortie commencée le mois précédent avec vérification déjà complétée (bloqué côté serveur en `400`) ;
  - accès au bouton de vérification mécanique pendant une sortie depuis la page QR pour un gestionnaire véhicule qui n'est pas le conducteur.
- **Contrainte d'accès `INACTIF`** : non couverte sur `GET` et `POST /api/vehicles/[id]/mechanical-checks`.

## Mineurs

- src/components/vehicle/MechanicalCheckForm.module.css:9,10,32,33,56 : remplacer la variable CSS inexistante `--bordure` par `--trait` (ou `--border-primary`), et `--fond-secondaire` / `--fond-carte` par `--fond-sourd` (ou `--fond`), afin que les bordures et surfaces s'affichent correctement en thèmes clair et sombre.
- src/components/vehicle/MechanicalCheckDetails.module.css:44,45 : remplacer la variable CSS inexistante `--bordure` par `--trait` (ou `--border-primary`) et `--fond-carte` par `--fond-sourd` (ou `--fond`).

## Tests unitaires (plan de Dev)

`VERDICT: PASS (exit 0)`

## Hypothèses de Dev

Aucune nouvelle hypothèse `ob-ci-init` introduite par cette PR (`.openbot/deploy.toml` préexistant et inchangé) :
- `[db] migrations = "scripts/add-*.ts"` couvre bien le nouveau script de migration `scripts/add-vehicle-mechanical-check.ts` (idempotent, uniquement additif : ajout de la colonne `Vehicle.mechanicalCheckEnabled` avec `DEFAULT 0` et création de la table `"VehicleMechanicalCheck"` + 2 index, sans casser le code de `origin/main`).
- `[db] env_url = "TURSO_DATABASE_URL"` et `[db] env_token = "TURSO_AUTH_TOKEN"` correspondent aux variables lues par l'application et le script de migration.

## Déploiement et CI

`ob-ci-check: PASS (gabarit, avec deploy.toml)`

## Questions

aucune

## Écarts de la CI

aucun

## Version

- Ancienne version (`origin/main`) : `5.85.0` → Nouvelle version : `5.86.0` (incrément mineur semver conforme, entrée `CHANGELOG.md` conforme après merge de `origin/main`).

## Conclusion

à corriger

Bloquant : oui
