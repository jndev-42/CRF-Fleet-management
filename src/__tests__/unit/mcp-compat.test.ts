/**
 * Tolérance du transport MCP pour les clients génériques (`src/lib/mcp/compat.ts`) et
 * portabilité des schémas d'outils publiés (`src/lib/mcp/tools.ts`).
 */
import { describe, it, expect } from 'vitest';
import { NextRequest } from 'next/server';
import { normalizeMcpRequest, sseToJsonResponse } from '@/lib/mcp/compat';
import { z } from 'zod';
import {
    API_REQUEST_JSON_SCHEMA, DESCRIBE_API_ROUTE_JSON_SCHEMA, LIST_API_ROUTES_JSON_SCHEMA, WHOAMI_JSON_SCHEMA,
    apiRequestInput, describeApiRouteInput, listApiRoutesInput,
} from '@/lib/mcp/tools';

function post(accept?: string): Request {
    const headers: Record<string, string> = { 'content-type': 'application/json', authorization: 'Bearer x' };
    if (accept !== undefined) headers.accept = accept;
    return new Request('http://localhost/api/mcp', { method: 'POST', headers, body: '{}' });
}

describe('normalizeMcpRequest', () => {
    it('laisse passer un client conforme (JSON et SSE déclarés)', async () => {
        const req = post('application/json, text/event-stream');
        const { request, wantsJson } = await normalizeMcpRequest(req);
        expect(request).toBe(req);
        expect(wantsJson).toBe(false);
    });

    it.each([
        ['absent', undefined],
        ['JSON seul', 'application/json'],
        ['joker', '*/*'],
    ])("en-tête Accept %s : complété, réponse en JSON simple", async (_label, accept) => {
        const { request, wantsJson } = await normalizeMcpRequest(post(accept));
        expect(request.headers.get('accept')).toBe('application/json, text/event-stream');
        expect(request.headers.get('authorization')).toBe('Bearer x');
        expect(wantsJson).toBe(true);
    });

    it('client SSE seul : en-tête complété, réponse SSE conservée', async () => {
        const { request, wantsJson } = await normalizeMcpRequest(post('text/event-stream'));
        expect(request.headers.get('accept')).toBe('application/json, text/event-stream');
        expect(wantsJson).toBe(false);
    });

    it('ne touche pas aux autres méthodes', async () => {
        const req = new Request('http://localhost/api/mcp', { method: 'GET' });
        expect(await normalizeMcpRequest(req)).toEqual({ request: req, wantsJson: false });
    });

    it('NextRequest (production) : requête reconstruite, corps et en-têtes conservés', async () => {
        const req = new NextRequest('http://localhost/api/mcp', {
            method: 'POST',
            headers: { 'content-type': 'application/json', accept: 'application/json', authorization: 'Bearer x' },
            body: '{"jsonrpc":"2.0","id":1,"method":"tools/list"}',
        });
        const { request, wantsJson } = await normalizeMcpRequest(req);
        expect(wantsJson).toBe(true);
        expect(request.method).toBe('POST');
        expect(request.url).toBe('http://localhost/api/mcp');
        expect(request.headers.get('authorization')).toBe('Bearer x');
        expect(request.headers.get('accept')).toBe('application/json, text/event-stream');
        expect(await request.json()).toEqual({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
    });
});

describe('sseToJsonResponse', () => {
    it('extrait la réponse JSON-RPC finale du flux', async () => {
        const sse = 'event: message\ndata: {"jsonrpc":"2.0","method":"notifications/progress","params":{}}\n\n'
            + ': keep-alive\n\n'
            + 'event: message\ndata: {"jsonrpc":"2.0","id":3,"result":{"ok":true}}\n\n';
        const res = await sseToJsonResponse(new Response(sse, { status: 200, headers: { 'content-type': 'text/event-stream', 'x-autre': '1' } }));
        expect(res.status).toBe(200);
        expect(res.headers.get('content-type')).toBe('application/json');
        expect(res.headers.get('x-autre')).toBe('1');
        expect(await res.json()).toEqual({ jsonrpc: '2.0', id: 3, result: { ok: true } });
    });

    it('lot JSON-RPC : toutes les réponses, en tableau', async () => {
        const sse = 'data: {"jsonrpc":"2.0","id":1,"result":{}}\n\ndata: {"jsonrpc":"2.0","id":2,"error":{"code":-32601,"message":"x"}}\n\n';
        const res = await sseToJsonResponse(new Response(sse, { headers: { 'content-type': 'text/event-stream' } }));
        expect((await res.json() as { id: number }[]).map(m => m.id)).toEqual([1, 2]);
    });

    it('laisse passer une réponse qui n’est pas un flux', async () => {
        const json = new Response('{"a":1}', { status: 401, headers: { 'content-type': 'application/json' } });
        expect(await sseToJsonResponse(json)).toBe(json);
        const accepted = new Response(null, { status: 202 });
        expect(await sseToJsonResponse(accepted)).toBe(accepted);
    });

    it('flux vide : erreur JSON-RPC 500', async () => {
        const res = await sseToJsonResponse(new Response(': ping\n\n', { headers: { 'content-type': 'text/event-stream' } }));
        expect(res.status).toBe(500);
        expect(await res.json()).toMatchObject({ jsonrpc: '2.0', id: null, error: { code: -32603 } });
    });
});

describe("schémas d'outils publiés", () => {
    /** Mots-clés refusés par certains fournisseurs de modèles (Gemini, mode strict OpenAI…). */
    function nonPortable(schema: unknown, path = '$'): string[] {
        if (!schema || typeof schema !== 'object') return [];
        const node = schema as Record<string, unknown>;
        const issues: string[] = [];
        for (const key of ['$schema', 'propertyNames', 'additionalProperties', 'anyOf', 'oneOf', 'allOf', '$ref']) {
            if (key in node) issues.push(`${path}.${key}`);
        }
        if (Array.isArray(node.type)) issues.push(`${path}.type[]`);
        for (const [name, prop] of Object.entries((node.properties ?? {}) as Record<string, unknown>)) {
            if (!prop || typeof prop !== 'object' || !('type' in prop)) issues.push(`${path}.${name} sans type`);
            issues.push(...nonPortable(prop, `${path}.${name}`));
        }
        return issues;
    }

    it.each([
        ['whoami', WHOAMI_JSON_SCHEMA],
        ['list_api_routes', LIST_API_ROUTES_JSON_SCHEMA],
        ['describe_api_route', DESCRIBE_API_ROUTE_JSON_SCHEMA],
        ['api_request', API_REQUEST_JSON_SCHEMA],
    ])('%s : objet, propriétés toutes typées, sans mot-clé non portable', (_name, schema) => {
        expect(schema.type).toBe('object');
        expect(nonPortable(schema)).toEqual([]);
    });
});

describe('schémas publiés synchronisés avec Zod', () => {
    it.each([
        ['list_api_routes', LIST_API_ROUTES_JSON_SCHEMA, listApiRoutesInput],
        ['describe_api_route', DESCRIBE_API_ROUTE_JSON_SCHEMA, describeApiRouteInput],
        ['api_request', API_REQUEST_JSON_SCHEMA, apiRequestInput],
    ] as const)('%s : mêmes propriétés, obligations, énumérations et longueurs', (_name, published, zod) => {
        const derived = z.toJSONSchema(zod, { io: 'input' }) as { properties: Record<string, Record<string, unknown>>; required?: string[] };
        const props = published.properties as Record<string, Record<string, unknown>>;
        expect(Object.keys(props).sort()).toEqual(Object.keys(derived.properties).sort());
        expect([...(('required' in published ? published.required : []) as readonly string[])].sort()).toEqual([...(derived.required ?? [])].sort());
        for (const [key, prop] of Object.entries(derived.properties)) {
            for (const constraint of ['enum', 'minLength', 'maxLength'] as const) {
                expect(props[key][constraint], `${key}.${constraint}`).toEqual(prop[constraint]);
            }
        }
    });
});
