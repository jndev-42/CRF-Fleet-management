/**
 * Extraction des schémas Zod d'une route (`src/lib/mcp/schema-extract.ts`), sur un
 * petit projet temporaire : schémas locaux et importés, constantes, commentaires.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { extractRouteSchemas } from '@/lib/mcp/schema-extract';

let root: string;

function write(rel: string, content: string) {
    const file = join(root, rel);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
    return file;
}

beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'mcp-schemas-'));
    write('src/lib/things.ts', `/**
 * En-tête du module : ne doit pas apparaître.
 */
import { z } from 'zod';

export const KINDS = ['A', 'B'] as const;

export const MAX = 50;

/** Base partagée. */
const base = z.object({ name: z.string().max(MAX) });

/** Création d'une chose. */
export const createThingSchema = base.extend({ kind: z.enum(KINDS), note: z.string().optional() });

export const unusedSchema = z.object({ secret: z.string() });

export function helper() { return 1; }
`);
    write('src/lib/types.ts', `import { z } from 'zod';\nexport const typeOnlySchema = z.object({ t: z.string() });\n`);
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

describe('extractRouteSchemas', () => {
    it('schéma local utilisé, avec son commentaire ; schéma local inutilisé exclu', () => {
        const file = write('src/app/api/local/route.ts', `import { z } from 'zod';

// Commentaire éloigné.

/** Corps du POST. */
const bodySchema = z.object({ a: z.string(), b: z.number().optional() });

const orphanSchema = z.object({ zzz: z.string() });

export async function POST(req: Request) {
    const data = bodySchema.parse(await req.json());
    return Response.json(data);
}
`);
        const out = extractRouteSchemas(file, root);
        expect(out).toBe('/** Corps du POST. */\nconst bodySchema = z.object({ a: z.string(), b: z.number().optional() });');
    });

    it('schéma importé : précédé de son fichier, avec ses dépendances et constantes, sans en-tête de module', () => {
        const file = write('src/app/api/imported/route.ts', `import { createThingSchema, helper } from '@/lib/things';
import type { typeOnlySchema } from '../../../lib/types';

export async function POST(req: Request) {
    helper();
    return Response.json(createThingSchema.parse(await req.json()));
}
`);
        const out = extractRouteSchemas(file, root) ?? '';
        expect(out.startsWith('// src/lib/things.ts\n')).toBe(true);
        expect(out).toContain("export const KINDS = ['A', 'B'] as const;");
        expect(out).toContain('export const MAX = 50;');
        expect(out).toContain('/** Base partagée. */\nconst base = z.object');
        expect(out).toContain('/** Création d\'une chose. */\nexport const createThingSchema');
        // Dépendances avant leurs utilisateurs.
        expect(out.indexOf('const base')).toBeLessThan(out.indexOf('createThingSchema ='));
        expect(out).not.toContain('En-tête du module');
        expect(out).not.toContain('unusedSchema');
        expect(out).not.toContain('helper()');
        expect(out).not.toContain('typeOnlySchema');
    });

    it("route sans schéma : null", () => {
        const file = write('src/app/api/none/route.ts', `export async function GET() { return Response.json({ ok: true }); }\n`);
        expect(extractRouteSchemas(file, root)).toBeNull();
    });
});
