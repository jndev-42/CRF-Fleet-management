- source_plan: `_bmad-output/plan-3-revision-ct-trip.md`
  summary: Mettre à jour `src/app/api/trips/[id]/checkin/AGENTS.md` et `src/app/api/qr/[token]/checkin/AGENTS.md` (champ `completedMaintenance`, passages d'entretien écrits dans la transaction, numérotation des règles).
  evidence: Revue rapide de la story 3 — les deux fichiers ne décrivent pas le nouveau champ ; la liste du fichier QR lit 1, 2, 3, 4, 6, 5.
- source_plan: `_bmad-output/plan-4-dt-ul-assignment.md`
  summary: Corriger `src/app/api/vehicles/AGENTS.md:38` (portée `isOutsideUl` devenue `isOutsideVehicleAccess`) et `src/app/api/fleet-tracking/AGENTS.md:30` (`link-targets` via `ulId OR assignedUlId`).
  evidence: Revue rapide de la story 4 — les deux fichiers décrivent encore l'ancienne portée.
