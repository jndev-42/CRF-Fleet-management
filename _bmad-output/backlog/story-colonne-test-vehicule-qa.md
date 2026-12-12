# Rapport QA — Afficher et renseigner le champ facultatif « test » sur la fiche véhicule

- **Dépôt** : `jndev-42/CRF-Fleet-management`
- **Branche** : `feature/issue-209`
- **Story** : `_bmad-output/backlog/story-colonne-test-vehicule.md`
- **Commande de test** : `ob-verdict -- npm test`
- **Verdict** :
VERDICT: ERROR (exit 127 : commande introuvable ou non exécutable, pas un échec de test)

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

- `npm` / `node` / `npx` sont absents de l'environnement d'exécution local (`exit 127`), empêchant l'exécution de `npm test` et `npm run test:e2e`.
- Aucun test E2E Playwright supplémentaire n'a été ajouté ni exécuté dans cet environnement.
