'use client';

import { useSyncExternalStore } from 'react';
import { TriangleAlert } from 'lucide-react';
import styles from './McpTokensTab.module.css';

const noop = () => () => {};

/**
 * URL du serveur MCP et exemples de configuration des clients IA. Le jeton passe par une
 * variable d'environnement : jamais en clair dans l'historique du shell ni dans un fichier
 * de configuration susceptible d'être versionné.
 */
export default function McpClientConfig() {
    // Origine connue côté navigateur seulement ; vide au rendu serveur.
    const origin = useSyncExternalStore(noop, () => window.location.origin, () => '');
    const url = `${origin}/api/mcp`;

    const json = JSON.stringify({
        mcpServers: {
            'crf-fleet': { type: 'http', url, headers: { Authorization: 'Bearer ${CRF_MCP_TOKEN}' } },
        },
    }, null, 2);

    // Claude Desktop n'accepte que des serveurs locaux (command/args) : le pont `mcp-remote`
    // relaie vers l'URL. Pas d'espace dans `args` (mal géré par Desktop) : l'en-tête passe par `env`.
    const desktopJson = JSON.stringify({
        mcpServers: {
            'crf-fleet': {
                command: 'npx',
                args: ['-y', 'mcp-remote', url, '--header', 'Authorization:${CRF_AUTH_HEADER}'],
                env: { CRF_AUTH_HEADER: 'Bearer crf_mcp_…' },
            },
        },
    }, null, 2);

    // Agents généralistes (OpenClaw…) : bloc `mcp.servers`. Le transport doit être indiqué :
    // sans lui, OpenClaw tente l'ancien transport SSE, que ce serveur sans état ne propose pas.
    const agentJson = JSON.stringify({
        mcp: {
            servers: {
                'crf-fleet': { url, transport: 'streamable-http', headers: { Authorization: 'Bearer ${CRF_MCP_TOKEN}' } },
            },
        },
    }, null, 2);

    return (
        <div className={styles.card}>
            <h3 className={styles.cardTitle}>Connecter une IA</h3>
            <p className={styles.meta}>
                URL du serveur : <code className={styles.prefix}>{url}</code> — transport « Streamable HTTP »,
                jeton dans l&apos;en-tête <code className={styles.prefix}>Authorization: Bearer …</code>. Fonctionne avec les
                clients qui acceptent cet en-tête (Claude Code, Claude Desktop, Cursor, agents comme OpenClaw…) ; les connecteurs web qui exigent
                OAuth (claude.ai, ChatGPT) ne sont pas pris en charge.
            </p>
            <p className={styles.meta}>1. Placez le jeton dans une variable d&apos;environnement :</p>
            <pre className={styles.code}>export CRF_MCP_TOKEN=crf_mcp_…</pre>
            <p className={styles.meta}>2. Claude Code :</p>
            <pre className={styles.code}>{`claude mcp add --transport http crf-fleet ${url} --header "Authorization: Bearer $CRF_MCP_TOKEN"`}</pre>
            <p className={styles.meta}>Ou client configuré par fichier JSON (.mcp.json de Claude Code, Cursor…) :</p>
            <pre className={styles.code}>{json}</pre>
            <p className={styles.meta}>
                3. Claude Desktop (Node.js requis) — dans <code className={styles.prefix}>claude_desktop_config.json</code>, remplacez{' '}
                <code className={styles.prefix}>crf_mcp_…</code> par le jeton, puis quittez et relancez Claude Desktop :
            </p>
            <pre className={styles.code}>{desktopJson}</pre>
            <p className={styles.meta}>
                4. Agent généraliste (OpenClaw et autres) — déclarez un serveur MCP distant avec cette URL, le transport{' '}
                <code className={styles.prefix}>streamable-http</code> (pas « sse ») et l&apos;en-tête Authorization. Exemple OpenClaw :
            </p>
            <pre className={styles.code}>{agentJson}</pre>
            <p className={styles.meta}>
                Si l&apos;agent ne remplace pas <code className={styles.prefix}>{'${CRF_MCP_TOKEN}'}</code> par la variable d&apos;environnement
                (réponse 401), collez le jeton à la place, dans un fichier de configuration local jamais versionné.
            </p>
            <p className={styles.meta}>
                Les clients qui n&apos;envoient pas d&apos;en-tête Accept, ou qui ne lisent pas le flux SSE, reçoivent une réponse JSON simple.
            </p>
            <div className="alerte attention">
                <TriangleAlert size={18} aria-hidden="true" />
                <span>Ne versionnez jamais le jeton : gardez-le hors de tout fichier commité.</span>
            </div>
        </div>
    );
}
