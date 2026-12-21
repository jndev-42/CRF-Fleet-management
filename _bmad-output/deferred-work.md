- source_plan: `_bmad-output/plan-3-revision-ct-trip.md`
  summary: Mettre à jour `src/app/api/trips/[id]/checkin/AGENTS.md` et `src/app/api/qr/[token]/checkin/AGENTS.md` (champ `completedMaintenance`, passages d'entretien écrits dans la transaction, numérotation des règles).
  evidence: Revue rapide de la story 3 — les deux fichiers ne décrivent pas le nouveau champ ; la liste du fichier QR lit 1, 2, 3, 4, 6, 5.
- source_plan: `_bmad-output/plan-4-dt-ul-assignment.md`
  summary: Corriger `src/app/api/vehicles/AGENTS.md:38` (portée `isOutsideUl` devenue `isOutsideVehicleAccess`) et `src/app/api/fleet-tracking/AGENTS.md:30` (`link-targets` via `ulId OR assignedUlId`).
  evidence: Revue rapide de la story 4 — les deux fichiers décrivent encore l'ancienne portée.
- source_plan: `_bmad-output/plan-vpsp-desinf-on-return.md`
  summary: Mettre à jour `src/app/api/vehicles/[id]/desinfections/AGENTS.md` — pour un VPSP avec `desinfOnReturn`, l'historique inclut aussi les retours portant un n° de lot.
  evidence: AGENTS.md l.7 et l.18 décrivent encore « missions Désinfection seules » pour les VPSP ; la route renvoie désormais aussi les retours avec lot quand l'option est active.
- source_plan: `_bmad-output/plan-auto-ul-assignment-from-directory.md`
  summary: Vérifier que l'annuaire Apps Script répond en JSON à un appel serveur anonyme depuis Vercel (et pas par la page de connexion Google).
  evidence: URL de forme `/a/macros/croix-rouge.fr/` (restreinte au domaine) ; non testée en réel. Se règle par un appel depuis la preview, ou en publiant le script en accès « Tout le monde ». Unverified — medium.
