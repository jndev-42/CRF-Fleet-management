# Rapport QA — Afficher et renseigner le champ facultatif « test » sur la fiche véhicule

- **Dépôt** : `jndev-42/CRF-Fleet-management`
- **Branche** : `feature/issue-209`
- **Story** : `_bmad-output/backlog/story-colonne-test-vehicule.md`
- **Commande de test** : `ob-verdict -- npm test`
- **Verdict** :
VERDICT: FAIL (exit 1)

## Couverture des critères de la story (tests existants ajoutés par Dev)

| Critère | Couverture constatée dans le code de test | Fichier(s) |
| --- | --- | --- |
| 1. Affichage d'une valeur renseignée sur la fiche véhicule | Lecture via API / fiche véhicule | `src/__tests__/integration/vehicles.test.ts` |
| 2. Affichage lorsque le champ « test » n'est pas renseigné | Valeur absente (`null`) | `src/__tests__/integration/vehicles.test.ts` |
| 3. Création d'un véhicule avec ou sans valeur pour « test » | Création avec trim / chaîne vide -> `null` | `src/__tests__/integration/vehicles.test.ts`, `src/__tests__/components/AddVehicleModal.test.tsx` |
| 4. Modification et effacement du champ « test » | Mise à jour et effacement via API et modales | `src/__tests__/integration/vehicles.test.ts`, `src/__tests__/components/EditIdentityModal.test.tsx`, `src/__tests__/components/EditVehicleModal.test.tsx` |
| 5. Refus d'une valeur dépassant la longueur maximale | Validation > 255 caractères | `src/__tests__/integration/vehicles.test.ts` |
| 6. Contrôle des droits d'écriture | Refus API pour utilisateur sans droit | `src/__tests__/integration/vehicles.test.ts` |
| 7. Migration additive et idempotente sur les bases existantes | Script de migration `scripts/add-vehicle-test.ts` et `scripts/ob-migrate.ts` | Non exécuté localement |

## Notes d'exécution

- `npm ci` (avec `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 CYPRESS_INSTALL_BINARY=0`) a réussi.
- `ob-verdict -- npm test` (`vitest run`) a exécuté 441 fichiers de test : 432 ont réussi (6321 tests), 9 ont échoué (162 tests) :
  - `src/__tests__/components/GuidedTour.test.tsx`
  - `src/__tests__/components/MissionWizard.test.tsx`
  - `src/__tests__/components/PdfReader.test.tsx`
  - `src/__tests__/components/PushProvider.test.tsx`
  - `src/__tests__/components/SeasonalThemeContext.test.tsx`
  - `src/__tests__/components/VehicleCalendar.test.tsx`
  - `src/__tests__/unit/DemoContext.test.tsx`
  - `src/__tests__/unit/fetchInterceptor.test.ts` (`TypeError: Cannot read properties of undefined (reading 'clear')` sur `localStorage.clear()`)
  - `src/__tests__/unit/missionDraft.test.ts` (`TypeError: Cannot read properties of undefined (reading 'clear')` sur `window.localStorage.clear()`)
- Les tests liés à la story (`vehicles.test.ts`, `AddVehicleModal.test.tsx`, `EditIdentityModal.test.tsx`, `EditVehicleModal.test.tsx`) ne figurent pas parmi les fichiers en échec.
- Aucun test E2E Playwright supplémentaire n'a été ajouté ni exécuté dans cet environnement.
