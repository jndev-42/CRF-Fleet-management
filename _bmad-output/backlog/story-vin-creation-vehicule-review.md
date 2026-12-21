# Rapport de revue — Renseigner le VIN facultatif à la création d'un véhicule (Issue #210)

- **Dépôt** : `jndev-42/CRF-Fleet-management`
- **Branche** : `feature/issue-210`
- **Story** : `_bmad-output/backlog/story-vin-creation-vehicule.md`
- **Plan** : `_bmad-output/backlog/story-vin-creation-vehicule-plan.md`
- **Commit relu** : `b80da13e86490c0090106ddc3250b0ea5cf59fed`
- **Base comparée (`origin/main`)** : `4c19f0aa1629a53c06a318387d0404dabe20ed32`
- **Mode de revue** : `bmad-code-review` (`quick`, `no-code`, non interactif ; inspection statique seule sur les 18 fichiers applicatifs, de tests, de documentation et de CI/CD, hors mise à jour automatisée BMAD `b2e5b77`)

## Constats bloquants

Aucun constat bloquant.

## Critères de la story non couverts

Aucun. Tous les critères (1 à 6), contraintes et limites de `story-vin-creation-vehicule.md` sont respectés après la fusion d'`origin/main` (`b80da13`) et la régénération des schémas MCP :

1. **Champ VIN facultatif dans « Ajouter un véhicule »** : présent dans `src/components/vehicle/modals/AddVehicleModal.tsx:189-200` (`htmlFor="add-vehicle-vin"`, libellé `VIN`, `maxLength={32}`, vide par défaut, normalisé en majuscules via `.toUpperCase()`, dans la zone d'identification juste après `<VehicleMetadataFields />`).
2. **Création avec VIN renseigné** : `createVehicleSchema` réutilise `vinSchema` (`optionalText(32, 'VIN')`), `postHandler` persiste `data.vin ?? null` et renvoie `vin` en `201` (`src/app/api/vehicles/route.ts:38,462,497`). `src/lib/mcp/schemas.generated.ts` reflète `vin: vinSchema` sur `/api/vehicles` ainsi que les ajouts d'`origin/main` (`desinfOnReturn`).
3. **Création sans VIN ou espaces uniquement** : `AddVehicleModal.tsx:122` envoie `vin: vin.trim() || null`, `vinSchema` convertit la chaîne vide en `null`, et `VehicleIdentityCard` affiche `—` quand `vehicle.vin` est absent.
4. **Validation du VIN à la création** : `vinSchema` applique `.trim()` et `.max(32, 'VIN : 32 caractères maximum')` sans checksum strict ni contrainte d'unicité ; un dépassement retourne HTTP 400.
5. **Réinitialisation entre deux créations** : `setVin('')` est exécuté dans le `useEffect` à chaque ouverture (`AddVehicleModal.tsx:63`).
6. **Éditabilité ultérieure et absence de connexion constructeur** : `EditIdentityModal`, `PATCH /api/vehicles/[id]` et les gardes de télémétrie constructeur (`connection`) sont inchangés ; `VehicleMetadataFields` et `EditVehicleModal` ne sont pas modifiés par la branche.

## Tests unitaires (plan de Dev)

`VERDICT: PASS (exit 0)`

(Non ré-exécutés dans cette revue `no-code`.)

## Réponses aux questions utilisateur (`ob-guard ask`)

- **Q1 (étape Dev)** — Nom de la base de production Turso pour `ob-ci-init --prod` : `jndev-42` a répondu `Q1 : A — cr-chauffeur`. Vérifié dans `.openbot/deploy.toml` (`prod = "cr-chauffeur"`).

## Corrections demandées

Aucune revue « Request changes » ni motif enregistré (`ob-guard reason` : `aucun motif enregistré`).

## Hypothèses de Dev

Toutes les hypothèses `ob-ci-init` recopiées dans le plan ont été vérifiées contre le code et sont exactes :

- `hypothèse : env_url = "TURSO_DATABASE_URL" : choisi parmi TURSO_DATABASE_URL, TURSO_DEMO_DATABASE_URL (les autres sont des noms de démo ou de test : DEMO, TEST, LOCAL, E2E, EXAMPLE), à relire dans la PR` — conforme à `src/lib/db.ts:6` (base de prod, distincte de `TURSO_DEMO_DATABASE_URL`).
- `hypothèse : env_migrate_url = "TURSO_DATABASE_URL" (env_url) : aucun nom lu dans le code, à relire dans la PR` — conforme aux scripts `scripts/add-*.ts` et à `scripts/ob-migrate.ts`.
- `hypothèse : env_token = "TURSO_AUTH_TOKEN" : choisi parmi TURSO_AUTH_TOKEN, TURSO_DEMO_AUTH_TOKEN (les autres sont des noms de démo ou de test : DEMO, TEST, LOCAL, E2E, EXAMPLE), à relire dans la PR` — conforme à `src/lib/db.ts:7`.
- `hypothèse : env_url = "TURSO_DATABASE_URL" : nom lu dans le code, la CI y pose la base (mêmes valeurs que DATABASE_URL)` — exact.
- `hypothèse : env_token = "TURSO_AUTH_TOKEN" : nom lu dans le code, la CI y pose la base (mêmes valeurs que DATABASE_URL, DATABASE_AUTH_TOKEN)` — exact.
- `hypothèse : node = "22" : aucune version dans engines.node ni .nvmrc` — exact.
- `hypothèse : migrations = "scripts/add-*.ts", tool = "files" : la CI n'applique que les fichiers de ce glob ajoutés ou modifiés par le changement, à relire dans la PR` — conforme aux migrations existantes du dépôt (`scripts/add-*.ts`) ; aucune migration n'est ajoutée dans cette PR et `scripts/ob-migrate.ts` n'applique que les fichiers passés en argument, ne fait rien sur liste vide et échoue sans rien appliquer en cas de dérive sha256 dans `_ob_migrations`.
- `hypothèse : prod = "cr-chauffeur" : donné par --prod` — conforme à la réponse utilisateur sur l'issue #210.

## Déploiement et CI

`ob-ci-check: PASS (gabarit, avec deploy.toml)`

- `ob-ci-init --dry-run` : `ob-ci-init: deploy.toml présent, gardé ; CI conforme, gardée : rien à écrire`.
- `vercel.json` désactive les déploiements Git automatiques (`"git": { "deploymentEnabled": false }`).
- `prod.yml` et `.openbot/migrate.sh` sont conformes au gabarit ; `.github/CODEOWNERS` et `graphify-out/` ne sont pas modifiés ; aucun secret détecté dans le diff.
- Le job `test` d'`origin/main` est remplacé par le job `ci` (documenté dans les écarts ci-dessous) ; `lint` et `build` sont conservés.

## Questions

aucune

## Écarts de la CI

- `écart : ci.yml : déclencheur pull_request différent du gabarit : remis du gabarit`
- `écart : ci.yml : déclencheur schedule absent : remis du gabarit`
- `écart : ci.yml : déclencheur workflow_dispatch absent : remis du gabarit`
- `écart : ci.yml : concurrency différent du gabarit : remis du gabarit`
- `écart : ci.yml : job ci absent : ajouté du gabarit`
- `écart : ci.yml : job preview-db absent : ajouté du gabarit`
- `écart : ci.yml : job preview absent : ajouté du gabarit`
- `écart : ci.yml : job preview-cleanup absent : ajouté du gabarit`
- `écart : ci.yml : job test remplacé par ci (même commande npm run test, dans deploy.toml) : les tests ne tournent qu'une fois`
- `écart : ci.yml : name différent du gabarit : perdu à la réécriture`
- `écart : ci.yml : lint, build gardé(s) tel(s) quel(s), à la fin de jobs:`
- `écart : prod.yml absent : copié du gabarit`
- `écart : .openbot/migrate.sh absent : copié du gabarit (la CI n'applique que les migrations du changement)`
- `écart : vercel.json : git.deploymentEnabled = false (déploiement de Vercel à chaque push coupé, les autres clés gardées) : seule la CI déploie`

## Conclusion

rien de bloquant

Bloquant : non
