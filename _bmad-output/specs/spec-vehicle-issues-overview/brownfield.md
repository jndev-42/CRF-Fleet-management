# Existant à réutiliser

| Besoin | Où | À savoir |
|---|---|---|
| Vues de `/vehicles` | `src/app/vehicles/page.tsx`, `FleetViewToggle.tsx`, `useFleetTrackingView.ts`, `useDtFilters.ts` | Vue portée par `?vue=` (`dt`, `suivi`). La bascule UL / globale n'est rendue que si `canAccessDtView` ; la bascule du suivi technique disparaît en vue globale. |
| Droit d'accès | `requireFleetManager` (`src/lib/fleetTracking/access.ts`) | 401, 403, 400 sans UL active. |
| Périmètre UL | `vehicleUlScope` (`src/lib/apiAuth.ts`) | Véhicules de l'UL et véhicules attribués. |
| Périmètre DT | `session.user.dtId`, `session.user.dtUlIds` | UL de la DT et UL d'appui. Filtrer sur `Vehicle.ulId` seul, sinon doublons. En DT active, `session.user.ulId` est l'UL d'appui : s'en servir seul ne montrerait que les véhicules propres. |
| Contrôles | `computeControls`, champ `soon`, `dueLabel` (`src/lib/fleetTracking/controls.ts`) | Pur, multi-véhicules. Son chargement, `loadUlControls` (`controlsStore.ts`), ne prend qu'une UL ; `soon` couvre déjà dépassé, 30 jours et kilométrage. |
| Dossier d'un incident | `FleetDossier.sourceType = 'INCIDENT_REPORT'`, `sourceId` = id de la déclaration (`incidentDossiers.ts`) | Un seul par déclaration. Rattaché à l'UL attributaire si le véhicule est attribué : joindre par la source, pas par l'UL. `isDossierActive` dit s'il est ouvert. |
| Lecture d'incident | `src/lib/incidentAccess.ts`, `GET /api/incidents/[id]/pdf` | Prend déjà en compte `dtUlIds` et l'attribution. |
| Date d'incident | `parseParisLocal`, `parseUtc` (`src/lib/logbook/time.ts`) | `occurredAt` est en heure de Paris sans fuseau, `createdAt` en UTC. |
| Garde DT | `src/lib/dt/guard.ts` | `/api/vehicles`, `/api/fleet-tracking` et `/api/incidents` sont ouverts à une DT active ; un autre préfixe serait refusé. |

- Unicité du nom : `POST /api/vehicles` et `PATCH /api/vehicles/[id]` refusent déjà un doublon, toutes UL confondues et sans tenir compte de la casse (tests dans `src/__tests__/integration/vehicles.test.ts`). Reste à fermer : le nom est comparé sans ses espaces mais enregistré avec, donc « 75-188 » passe à côté d'un « 75-188 » suivi d'une espace. La base n'a pas d'index unique ; `scripts/sync-vehicle-fleet-metadata.ts` gère ses propres collisions.
- La fiche et `GET /api/vehicles/[id]` cherchent par `name` : c'est pourquoi CAP-9 compte.
- Dates inconnues : `computeControls` omet une échéance incalculable sans le dire. Étendre le module `controls.ts` plutôt que dupliquer ses règles, sans changer l'onglet Contrôles ni ses compteurs.
- En DT active, le lien de la fiche s'écrit sans `?dtView=true` (`manageable` dans `VehicleCard.tsx`).
- Livraison : tests d'intégration 401, 403, 400, cas nominal, refus inter-UL et inter-DT ; tests unitaires de l'ordre ; test de composant de la vue. `npm run mcp:catalog` après ajout de route. `npm run lint` sans erreur ni avertissement. Une entrée de `CHANGELOG.md` en français, côté utilisateur, et version de `package.json` et `package-lock.json`.
