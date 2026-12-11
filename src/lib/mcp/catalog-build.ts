/**
 * Construction du catalogue des routes API pour le serveur MCP, à partir de `src/app/api`.
 *
 * Utilisé par `scripts/generate-mcp-catalog.ts` (qui écrit `catalog.generated.ts`) et par
 * le test de synchronisation. Jamais importé à l'exécution : le système de fichiers n'est
 * pas lisible sur Vercel, d'où le catalogue généré.
 */
import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative, sep } from 'path';
import { HTTP_METHODS, isExcludedApiPath, type CatalogRoute, type HttpMethod } from './routes';
import { extractRouteSchemas, newSchemaCache } from './schema-extract';

export const CATALOG_FILE = join('src', 'lib', 'mcp', 'catalog.generated.ts');
export const SCHEMAS_FILE = join('src', 'lib', 'mcp', 'schemas.generated.ts');

function routeFiles(dir: string): string[] {
    return readdirSync(dir).flatMap(name => {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) return routeFiles(full);
        return name === 'route.ts' ? [full] : [];
    });
}

/** Méthodes HTTP exportées par le source d'un `route.ts`. */
export function exportedMethods(source: string): HttpMethod[] {
    return HTTP_METHODS.filter(method =>
        new RegExp(`export\\s+(async\\s+)?function\\s+${method}\\b`).test(source)
        || new RegExp(`export\\s+(const|let|var)\\s+${method}\\b`).test(source)
        || new RegExp(`export\\s*\\{[^}]*\\bas\\s+${method}\\b[^}]*\\}`).test(source)
        || new RegExp(`export\\s*\\{(?:[^}]*,)?\\s*${method}\\s*(?:,[^}]*)?\\}`).test(source),
    );
}

/** Chemin d'URL d'un fichier de route ; les groupes `(groupe)` ne comptent pas. */
function urlPath(apiDir: string, file: string): string {
    const segments = relative(apiDir, file).split(sep).slice(0, -1).filter(s => !/^\(.*\)$/.test(s));
    return ['/api', ...segments].join('/');
}

function catalogFiles(rootDir: string): { path: string; methods: HttpMethod[]; file: string }[] {
    const apiDir = join(rootDir, 'src', 'app', 'api');
    return routeFiles(apiDir)
        .map(file => ({ path: urlPath(apiDir, file), methods: exportedMethods(readFileSync(file, 'utf8')), file }))
        .filter(route => route.methods.length > 0 && !isExcludedApiPath(route.path))
        .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

export function buildCatalog(rootDir: string = process.cwd()): CatalogRoute[] {
    return catalogFiles(rootDir).map(({ path, methods }) => ({ path, methods }));
}

/** Source des schémas Zod de chaque route du catalogue (routes sans schéma absentes). */
export function buildSchemas(rootDir: string = process.cwd()): Record<string, string> {
    const cache = newSchemaCache();
    const schemas: Record<string, string> = {};
    for (const { path, file } of catalogFiles(rootDir)) {
        const source = extractRouteSchemas(file, rootDir, cache);
        if (source) schemas[path] = source;
    }
    return schemas;
}

export function renderSchemasSource(schemas: Record<string, string>): string {
    const entries = Object.entries(schemas).map(([path, source]) => `    ${JSON.stringify(path)}: ${JSON.stringify(source)},`);
    return `/**
 * FICHIER GÉNÉRÉ — ne pas modifier à la main : \`npm run mcp:catalog\`.
 *
 * Code source des schémas Zod (corps, paramètres de requête) qu'utilise chaque route du
 * catalogue, renvoyé par l'outil \`describe_api_route\` du serveur MCP. Un test vérifie
 * qu'il reste synchronisé avec le code des routes.
 */
export const MCP_ROUTE_SCHEMAS: Readonly<Record<string, string>> = {
${entries.join('\n')}
};
`;
}

export function renderCatalogSource(catalog: CatalogRoute[]): string {
    const lines = catalog.map(r => `    { path: ${JSON.stringify(r.path)}, methods: [${r.methods.map(m => `'${m}'`).join(', ')}] },`);
    return `/**
 * FICHIER GÉNÉRÉ — ne pas modifier à la main : \`npm run mcp:catalog\`.
 *
 * Routes de \`src/app/api\` et méthodes exportées, accessibles par l'outil \`api_request\`
 * du serveur MCP (exclusions de \`routes.ts\` appliquées). Un test vérifie qu'il reste
 * synchronisé avec le système de fichiers.
 */
import type { CatalogRoute } from './routes';

export const MCP_API_CATALOG: readonly CatalogRoute[] = [
${lines.join('\n')}
];
`;
}
