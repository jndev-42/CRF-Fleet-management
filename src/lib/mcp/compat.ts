/**
 * Tolérance du transport MCP pour les clients génériques (agents comme OpenClaw, ponts
 * HTTP maison, scripts) qui ne suivent pas « Streamable HTTP » à la lettre.
 *
 * La spécification impose au client d'envoyer `Accept: application/json, text/event-stream` ;
 * le SDK répond 406 sinon. Le serveur étant sans état (une requête, une réponse), on peut
 * compléter l'en-tête sans risque, puis rendre au client qui ne lit pas le flux SSE la
 * réponse JSON-RPC en JSON simple.
 */

const FULL_ACCEPT = 'application/json, text/event-stream';

function accepts(accept: string, type: string): boolean {
    const [major] = type.split('/');
    return accept.split(',').some(part => {
        const media = part.split(';')[0].trim().toLowerCase();
        return media === type || media === `${major}/*` || media === '*/*';
    });
}

export interface NormalizedMcpRequest {
    request: Request;
    /** Le client ne lit pas `text/event-stream` : lui répondre en JSON simple. */
    wantsJson: boolean;
}

/**
 * Complète l'en-tête `Accept` d'un POST MCP pour qu'il satisfasse le transport.
 *
 * La requête est reconstruite à partir de ses éléments (URL, méthode, en-têtes, corps lu) :
 * `new Request(req, init)` échoue sur le `NextRequest` de Next.js en production
 * (« Cannot read private member #state »).
 */
export async function normalizeMcpRequest(req: Request): Promise<NormalizedMcpRequest> {
    if (req.method !== 'POST') return { request: req, wantsJson: false };
    const accept = req.headers.get('accept') ?? '';
    // Seul un client qui nomme `text/event-stream` sait lire un flux SSE ; `*/*` ou un
    // en-tête absent ne le garantit pas : il recevra du JSON simple.
    const explicitSse = accept.toLowerCase().includes('text/event-stream');
    if (explicitSse && accepts(accept, 'application/json')) return { request: req, wantsJson: false };
    const headers = new Headers(req.headers);
    headers.set('accept', FULL_ACCEPT);
    const body = await req.arrayBuffer();
    return { request: new Request(req.url, { method: req.method, headers, body }), wantsJson: !explicitSse };
}

/** Messages JSON-RPC portés par un flux SSE (champs `data:` de chaque évènement). */
function sseMessages(text: string): unknown[] {
    const messages: unknown[] = [];
    for (const event of text.split(/\r?\n\r?\n/)) {
        const data = event.split(/\r?\n/).filter(l => l.startsWith('data:')).map(l => l.slice(5).replace(/^ /, '')).join('\n');
        if (!data) continue;
        try {
            messages.push(JSON.parse(data));
        } catch {
            // Évènement non JSON (commentaire, keep-alive) : ignoré.
        }
    }
    return messages;
}

function isFinalMessage(message: unknown): boolean {
    return !!message && typeof message === 'object' && 'id' in message && ('result' in message || 'error' in message);
}

/**
 * Convertit une réponse SSE en JSON simple : la réponse finale JSON-RPC (résultat ou
 * erreur). Les autres réponses (JSON, 202 sans corps, erreurs HTTP) passent inchangées.
 */
export async function sseToJsonResponse(res: Response): Promise<Response> {
    if (!(res.headers.get('content-type') ?? '').toLowerCase().includes('text/event-stream')) return res;
    const messages = sseMessages(await res.text());
    // Lot JSON-RPC (tableau de requêtes) : une réponse par requête, rendues en tableau.
    const finals = messages.filter(isFinalMessage);
    const final = finals.length > 1 ? finals : finals[0] ?? messages.at(-1);
    const headers = new Headers(res.headers);
    headers.set('content-type', 'application/json');
    headers.delete('content-length');
    headers.delete('cache-control');
    if (final === undefined) {
        return new Response(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32603, message: 'Réponse vide du serveur MCP' } }), { status: 500, headers });
    }
    return new Response(JSON.stringify(final), { status: res.status, headers });
}
