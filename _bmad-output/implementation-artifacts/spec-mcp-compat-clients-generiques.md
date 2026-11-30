---
title: 'Serveur MCP compatible avec les agents génériques (OpenClaw / « openbot » et autres)'
type: 'feature'
created: '2026-11-30'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Le serveur MCP `/api/mcp` ne marche bien qu'avec les clients qui suivent le transport « Streamable HTTP » à la lettre (Claude Code, Cursor). Un agent généraliste comme OpenClaw (« openbot ») ou un pont HTTP maison échoue : 406 dès qu'il n'envoie pas `Accept: application/json, text/event-stream`, et les schémas d'outils publiés (`$schema` 2020-12, `propertyNames`, types en tableau, `body` sans type) sont refusés par certains fournisseurs de modèles (Gemini, mode strict OpenAI) que ces agents utilisent. La demande est aussi de vérifier que le MCP est à jour par rapport à l'API.

**Approach:** Rendre `/api/mcp` tolérant côté transport (en-tête `Accept` absent ou partiel accepté, réponse JSON simple quand le client ne lit pas le flux SSE) et publier des schémas d'outils JSON Schema portables, tout en gardant la validation Zod côté serveur. Vérifier le catalogue des routes, actualiser les instructions du serveur (domaines fonctionnels actuels) et documenter la configuration OpenClaw dans l'onglet « Accès IA (MCP) ».

</frozen-after-approval>

## Implementation Notes

- Constat initial (sonde sur le vrai handler) : 406 sans `Accept` complet ; `tools/list` publiait `$schema` 2020-12, `propertyNames`, `anyOf`, types en tableau et un `body` sans type ; GET → 405 (ancien transport SSE indisponible, serveur sans état). Catalogue des routes déjà synchronisé (144 routes) : rien à régénérer.
- `src/lib/mcp/compat.ts` : complète `Accept` sur les POST ; si le client ne nomme pas `text/event-stream`, la réponse SSE est convertie en JSON (lot JSON-RPC → tableau).
- `src/lib/mcp/tools.ts` : schémas publiés `*_JSON_SCHEMA` (via `fromJsonSchema`), arguments revalidés par Zod dans `route.ts` (erreur « Arguments invalides — … ») ; `list_api_routes` ne montre que les routes GET à un jeton `read`, et dit quand une route existe mais exige l'écriture.
- Instructions du serveur actualisées (tous les domaines de l'API). Exemple OpenClaw (`mcp.servers`, `transport: "streamable-http"`) dans `McpClientConfig.tsx`.
- « openbot » interprété comme les agents généralistes de type OpenClaw : la solution vise tout client MCP générique, pas un produit précis.
- Tests : `unit/mcp-compat.test.ts` (nouveau), `unit/mcp-tools.test.ts`, `integration/mcp-server.test.ts`, `components/McpTokensTab.test.tsx`. Version 5.61.0, CHANGELOG, CLAUDE.md.

## Review Triage Log

| # | Constat | Verdict | Suite |
|---|---------|---------|-------|
| 1 | Lot JSON-RPC : seule la dernière réponse rendue en mode JSON | medium | Patch : tableau de toutes les réponses + test. |
| 2 | `additionalProperties: true` et prétention « mode strict OpenAI » | medium | Patch : mot-clé retiré, prétention retirée (commentaire, CLAUDE.md), test de portabilité étendu. |
| 3 | `body` restreint à un objet alors que Zod accepte tout | false | Aucune route de l'API ne prend un tableau ni un scalaire en corps (recherche dans `src/app/api`). |
| 4 | Schémas JSON et Zod non synchronisés (`maxLength`, `minLength`) | medium | Patch : contraintes ajoutées + test de synchronisation dérivé de `z.toJSONSchema`. |
| 5 | Erreurs rejetées par l'AJV du SDK n'ont pas le libellé « Arguments invalides » | low | Rejeté : le message du SDK (« data must have required property 'path' ») est déjà explicite. |
| 6 | `list_api_routes` dit « aucune route » quand seul le droit d'écriture manque | medium | Patch : message dédié + test. |
| 7 | Valeurs `q=0` de `Accept` ignorées | low | Rejeté : aucun client MCP n'envoie `q=0` ; analyse complète disproportionnée. |
| 8 | GET 405 et client SSE seul non testés | low | Patch : deux tests d'intégration. |
| 9 | Paragraphe CLAUDE.md : phrases soudées | low | Patch : paragraphe scindé. |
| 10 | Exemple OpenClaw : interpolation `${CRF_MCP_TOKEN}` non garantie | low | Patch : note « collez le jeton si 401 ». |

