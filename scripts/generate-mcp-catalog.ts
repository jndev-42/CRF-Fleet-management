/**
 * Génère `src/lib/mcp/catalog.generated.ts` (les routes de `src/app/api` et leurs méthodes
 * exportées, que l'outil `api_request` du serveur MCP peut appeler) et
 * `src/lib/mcp/schemas.generated.ts` (le code des schémas Zod de chaque route, pour
 * l'outil `describe_api_route`).
 *
 * À relancer après l'ajout, le retrait ou le renommage d'une route API, ou la modification
 * d'un schéma de validation qu'elle utilise (le test
 * `mcp-catalog` échoue sinon). Idempotent, n'écrit que les deux fichiers générés.
 *
 * Usage :
 *   npm run mcp:catalog
 */
import { writeFileSync } from 'fs';
import { join } from 'path';
import { CATALOG_FILE, SCHEMAS_FILE, buildCatalog, buildSchemas, renderCatalogSource, renderSchemasSource } from '../src/lib/mcp/catalog-build';

const catalog = buildCatalog();
writeFileSync(join(process.cwd(), CATALOG_FILE), renderCatalogSource(catalog));
console.log(`✅ ${CATALOG_FILE} : ${catalog.length} routes`);

const schemas = buildSchemas();
writeFileSync(join(process.cwd(), SCHEMAS_FILE), renderSchemasSource(schemas));
console.log(`✅ ${SCHEMAS_FILE} : schémas de ${Object.keys(schemas).length} routes`);
