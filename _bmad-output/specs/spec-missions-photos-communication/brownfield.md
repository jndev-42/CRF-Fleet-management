# Existant à réutiliser

| Élément | Où | Rôle pour cette spec |
|---|---|---|
| Lien Missions | `src/components/Navbar.tsx` (~l.140) | Lien unique `/missions`, gardé par rôles + `canSeeMissionsMenu` ; devient le sous-menu Rapports / Photos. |
| Visibilité de menu | `src/lib/menuVisibility.ts` (`canSeeMissionsMenu`, clé `missions`) | `admin_only` → `canManageMissionReports`. |
| Rôles | `src/lib/roles.ts` | `isReadOnlyManager` = PRESIDENT/CADRE ; `canManageMissionReports` = ADMIN+ ou RESP_MISSION ; `denyWhenInactive` pour le blocage INACTIF. Modèle à suivre pour `RESP_COMMUNICATION`. |
| Photos de com | `mission_reports.drive_folder_id` | Préfixe R2 `mission-com-photos/<slug UL>/<mission>-<horodatage>-<xxxx>/` ; valeur sans `/` = id Drive résiduel, aucune photo. |
| Rapport signé | `mission_reports.signed_report_drive_id` (`mission-report-photo/…`) | À exclure de Photos. |
| Horaires | `mission_reports.start_time`, `end_time` | Exigés pour DPS/PAPS ; `mission_type ∈ RESEAU\|DPS\|PAPS`. |
| Lecture photos | `GET /api/media/photos?folderId=…&flat=true`, `GET /api/media/file?key=…` | Autorisés par `canAccessFolder` / `canAccessMediaKey` (`src/lib/media/access.ts`). |
| Affichage | `src/components/missions/MissionPhotosModal.tsx` | Galerie existante, réutilisable pour CAP-3. |
| Lecture d'un rapport | `src/lib/missions/access.ts` (`canReadMissionReport`) | Ne doit PAS être élargi à RESP_COMMUNICATION. |
| Migrations de rôle | `scripts/add-resp-inventaire-role.ts`, `scripts/add-mission-report-edits.ts` | Modèles du script `role-resp_communication`. |
