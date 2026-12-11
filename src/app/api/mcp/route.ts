/**
 * /api/mcp — serveur MCP (Streamable HTTP, sans état) pour les assistants IA.
 *
 * Authentifié par un jeton personnel `Authorization: Bearer crf_mcp_…`, généré dans
 * Administration → « Accès IA (MCP) ». Seuls les clients qui acceptent un en-tête
 * Authorization personnalisé (Claude Code, Cursor, agents comme OpenClaw…) s'y connectent ;
 * les connecteurs web qui exigent OAuth (claude.ai, ChatGPT) ne sont pas pris en charge.
 * Outils : `whoami`, `list_api_routes`, `describe_api_route` (schémas Zod d'une route, générés
 * dans `schemas.generated.ts`), `api_request`.
 * Compatible avec les clients génériques : en-tête `Accept` incomplet toléré, réponse JSON
 * simple à qui ne lit pas le flux SSE (`compat.ts`), schémas d'outils JSON Schema portables.
 * L'IA agit en tant que le propriétaire du jeton, sur son UL d'attache :
 * l'outil `api_request` rappelle l'API REST avec une assertion interne signée, et chaque
 * route y applique ses contrôles habituels. Seule route qui accepte le jeton brut.
 *
 * Exemptée de `withAudit` : ce n'est qu'un transport ; les écritures qu'elle relaie sont
 * tracées par les routes appelées, au nom du propriétaire et marquées « MCP ».
 */
import { createMcpHandler, withMcpAuth } from 'mcp-handler';
import { fromJsonSchema, type AuthInfo, type JsonSchemaType } from '@modelcontextprotocol/server';
import { version } from '../../../../package.json';
import { verifyMcpToken, type McpPrincipal } from '@/lib/mcp/tokens';
import { normalizeMcpRequest, sseToJsonResponse } from '@/lib/mcp/compat';
import {
    API_REQUEST_JSON_SCHEMA, DESCRIBE_API_ROUTE_JSON_SCHEMA, LIST_API_ROUTES_JSON_SCHEMA, WHOAMI_JSON_SCHEMA,
    apiRequest, apiRequestInput, describeApiRoute, describeApiRouteInput, internalOrigin, listApiRoutes, listApiRoutesInput, whoami,
    type ToolResult,
} from '@/lib/mcp/tools';

interface McpAuthExtra {
    principal: McpPrincipal;
    origin: string;
}

function authExtra(authInfo: AuthInfo | undefined): McpAuthExtra | null {
    const extra = authInfo?.extra as Partial<McpAuthExtra> | undefined;
    return extra?.principal && extra.origin ? extra as McpAuthExtra : null;
}

const unauthenticated: ToolResult = { content: [{ type: 'text', text: 'Non authentifié' }], isError: true };

/** Schéma publié au client (JSON Schema portable) ; les arguments sont ensuite revalidés par Zod. */
function portable(schema: object) {
    return fromJsonSchema<Record<string, unknown>>(schema as JsonSchemaType);
}

function invalidArguments(error: { issues: { path: PropertyKey[]; message: string }[] }): ToolResult {
    const details = error.issues.map(i => `${i.path.map(String).join('.') || 'arguments'} : ${i.message}`).join(' ; ');
    return { content: [{ type: 'text', text: `Arguments invalides — ${details}` }], isError: true };
}

const mcpHandler = createMcpHandler(server => {
    server.registerTool('whoami', {
        title: 'Qui suis-je',
        description: "Compte au nom duquel l'IA agit : e-mail, rôles, unité locale d'attache du propriétaire (la seule sur laquelle l'IA agit), nom et portée du jeton.",
        inputSchema: portable(WHOAMI_JSON_SCHEMA),
        annotations: { readOnlyHint: true },
    }, async (_args, ctx) => {
        const auth = authExtra(ctx.http?.authInfo);
        return auth ? whoami(auth.principal) : unauthenticated;
    });

    server.registerTool('list_api_routes', {
        title: "Routes de l'API",
        description: "Liste les routes REST de l'application (chemin et méthodes) appelables avec api_request. Filtre texte facultatif.",
        inputSchema: portable(LIST_API_ROUTES_JSON_SCHEMA),
        annotations: { readOnlyHint: true },
    }, async (args, ctx) => {
        const auth = authExtra(ctx.http?.authInfo);
        if (!auth) return unauthenticated;
        const parsed = listApiRoutesInput.safeParse(args ?? {});
        return parsed.success ? listApiRoutes(auth.principal, parsed.data.filter) : invalidArguments(parsed.error);
    });

    server.registerTool('describe_api_route', {
        title: "Champs d'une route",
        description: "Décrit une route de l'API : méthodes et code source des schémas Zod de validation (corps JSON et paramètres de requête, "
            + 'champs obligatoires et options facultatives). À appeler avant un POST, PUT ou PATCH pour connaître les champs acceptés.',
        inputSchema: portable(DESCRIBE_API_ROUTE_JSON_SCHEMA),
        annotations: { readOnlyHint: true },
    }, async (args, ctx) => {
        const auth = authExtra(ctx.http?.authInfo);
        if (!auth) return unauthenticated;
        const parsed = describeApiRouteInput.safeParse(args ?? {});
        return parsed.success ? describeApiRoute(auth.principal, parsed.data.path) : invalidArguments(parsed.error);
    });

    server.registerTool('api_request', {
        title: "Appel de l'API",
        description: "Appelle une route REST de l'application avec les droits du propriétaire du jeton (mêmes rôles), toujours sur son unité locale d'attache. "
            + 'Corps JSON uniquement (champs donnés par describe_api_route) ; les réponses binaires sont résumées. Un jeton en lecture seule ne permet que GET.',
        inputSchema: portable(API_REQUEST_JSON_SCHEMA),
    }, async (args, ctx) => {
        const auth = authExtra(ctx.http?.authInfo);
        if (!auth) return unauthenticated;
        const parsed = apiRequestInput.safeParse(args ?? {});
        return parsed.success ? apiRequest(auth.principal, parsed.data, auth.origin) : invalidArguments(parsed.error);
    });
}, {
    serverInfo: { name: 'crf-fleet', version },
    instructions: "Application de gestion de flotte de la Croix-Rouge : véhicules (fiche, photos, documents, connexion constructeur), "
        + "suivi technique (tâches, dossiers, contrôles, contacts), trajets et réservations, déclarations d'incident, inventaire et stocks, "
        + "comptes rendus de mission et photos des postes, notes de frais et budgets, uniformes, référentiel secourisme, notifications, "
        + "unités locales, utilisateurs, statistiques et journal d'audit. "
        + "Commencer par whoami, puis list_api_routes (filtre texte, ex. « fleet-tracking ») pour trouver la route, "
        + "describe_api_route pour connaître ses champs (les options facultatives y figurent), puis api_request avec le chemin concret. "
        + "Les droits sont ceux du propriétaire du jeton, sur son unité locale d'attache. "
        + "Repère : réserver un véhicule = POST /api/vehicles/[id]/reservations ; un gestionnaire peut réserver pour un autre chauffeur "
        + "(onBehalfOfUserId, identifiant tiré de GET /api/users?vehicleType=VL ou VPSP) ou pour un « chauffeur non décidé » (isUnassignedDriver: true).",
});

async function verifyToken(req: Request, bearerToken?: string): Promise<AuthInfo | undefined> {
    const principal = await verifyMcpToken(bearerToken);
    if (!principal) return undefined;
    const extra: McpAuthExtra = { principal, origin: internalOrigin(req) };
    return {
        token: principal.tokenId,
        clientId: principal.tokenId,
        scopes: [principal.scope],
        expiresAt: Math.floor(new Date(principal.expiresAt).getTime() / 1000),
        extra: extra as unknown as Record<string, unknown>,
    };
}

const authenticatedHandler = withMcpAuth(mcpHandler, verifyToken, { required: true });

async function handler(req: Request): Promise<Response> {
    const { request, wantsJson } = await normalizeMcpRequest(req);
    const res = await authenticatedHandler(request);
    return wantsJson ? sseToJsonResponse(res) : res;
}

export { handler as GET, handler as POST };
