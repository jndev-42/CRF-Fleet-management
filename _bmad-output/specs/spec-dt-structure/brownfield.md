# Existant DT (brownfield)

Points du code actuel que le chantier remplace ou doit préserver.

| Élément | Où | État actuel |
|---|---|---|
| Code DT | `UniteLocale.dtCode` (texte libre, saisi dans `src/components/admin/ULsTab.tsx` avec datalist des codes existants) | Seule trace de la DT ; deux UL sont « dans la même DT » si leurs `dtCode` sont égaux et non vides. |
| Rôle DT | `src/lib/roles.ts` : `ROLES.DT`, `hasDTRole` (vrai aussi pour SUPER_ADMIN) | Donne accès à la Vue DT, aucun droit d'écriture. |
| UL de l'utilisateur | `src/lib/user-uls.ts` (`ULEntry.dtCode`), `src/lib/contexts/ULContext.tsx` (`activeUL.dtCode`) | Le sélecteur ne liste que des UL. |
| Vue DT | `src/app/vehicles/page.tsx` (`canAccessDtView = hasDTRole && activeUL.dtCode`), `DtVehicleResults.tsx`, `DtFilterPanel.tsx`, `dtFilters.ts`, `useDtFilters.ts` | Lecture seule par contrat : bandeau, badge UL, `?dtView=true` sur les liens, pas d'ajout. Devient la vue globale. |
| API Vue DT | `GET /api/vehicles?view=dt` (`src/app/api/vehicles/route.ts`), `GET /api/vehicles/calendar` | Filtre `v.ulId IN (SELECT id FROM UniteLocale WHERE dtCode = ?)` ; 400 si l'UL active n'a pas de `dtCode`. |
| Disponibilité DT | `src/lib/dtAvailability.ts` | Statuts AVAILABLE / POTENTIAL / RESERVED…, fenêtre max 31 jours. |
| Photo véhicule | `GET /api/vehicles/[id]/photo` | Lisible par DT pour une UL de même `dtCode` ; pas d'élargissement de `GET /api/vehicles/[id]`. |
| Stats | `/stats`, `GET /api/stats` (`fetchStatsData`) | Par UL ; plage max 62 jours ; liste blanche de rôles inline dans la page. |
| Propriété véhicule | `Vehicle.ulId` | Un véhicule appartient toujours à une UL ; R2 rangé sous `<slug UL>/<nom véhicule>/`. |
| Autres usages de `dtCode` | missions (`mission_reports.dt_code`, `Step0ULSelection`), `api/qr-ul/[token]/mission-report`, `api/trips`, éligibilités emprunt/réservation/retour | Hors périmètre fonctionnel mais à garder cohérents quand `dtCode` est remplacé. |
