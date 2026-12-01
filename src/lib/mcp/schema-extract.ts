/**
 * Extraction, à la génération du catalogue MCP, des schémas Zod qu'une route utilise
 * (corps, paramètres de requête), sous forme de code source : l'IA lit le Zod directement
 * et y découvre les champs facultatifs qui ouvrent des options (ex. `onBehalfOfUserId`).
 *
 * Jamais importé à l'exécution (TypeScript et le système de fichiers n'y sont pas) : seuls
 * `scripts/generate-mcp-catalog.ts` et le test de synchronisation s'en servent.
 *
 * Est un schéma toute constante de premier niveau dont l'initialiseur part de `z.…` ou
 * d'un autre schéma (`base.extend(…)`). Pour une route : les schémas du fichier qu'elle
 * référence, ceux qu'elle importe d'un module de `src/`, et leurs dépendances, à trois
 * niveaux d'import au plus.
 */
import { existsSync, readFileSync } from 'fs';
import { dirname, join, relative, resolve, sep } from 'path';
import ts from 'typescript';

interface FileSchemas {
    /** Nom → texte source de la déclaration (commentaires de tête compris). */
    schemas: Map<string, string>;
    /** Constantes littérales (tableaux, objets, textes, nombres) : valeurs d'un `z.enum(…)`, bornes… */
    constants: Map<string, string>;
    /** Nom importé → fichier source résolu (modules de `src/` seulement). */
    imports: Map<string, { file: string; name: string }>;
    /** Identifiants utilisés hors des déclarations de schémas (code de la route). */
    usedOutside: Set<string>;
}

const MAX_IMPORT_DEPTH = 3;

function rootIdentifier(expr: ts.Expression): string | null {
    let e: ts.Expression = expr;
    for (;;) {
        if (ts.isCallExpression(e)) e = e.expression;
        else if (ts.isPropertyAccessExpression(e)) e = e.expression;
        else if (ts.isParenthesizedExpression(e) || ts.isAsExpression(e) || ts.isSatisfiesExpression(e)) e = e.expression;
        else break;
    }
    return ts.isIdentifier(e) ? e.text : null;
}

function identifiersIn(node: ts.Node, into: Set<string>): Set<string> {
    const visit = (n: ts.Node) => {
        if (ts.isIdentifier(n)) into.add(n.text);
        n.forEachChild(visit);
    };
    visit(node);
    return into;
}

/**
 * Texte d'une déclaration avec, au plus, le commentaire qui la précède immédiatement
 * (pas l'en-tête du fichier ni un commentaire séparé par une ligne vide).
 */
function statementText(statement: ts.Statement, sf: ts.SourceFile): string {
    const full = sf.getFullText();
    const own = statement.getText(sf);
    const comments = ts.getLeadingCommentRanges(full, statement.getFullStart()) ?? [];
    const last = comments.at(-1);
    if (!last) return own;
    const gap = full.slice(last.end, statement.getStart(sf));
    return /\n\s*\n/.test(gap) ? own : `${full.slice(last.pos, last.end)}\n${own}`;
}

function isLiteral(expr: ts.Expression): boolean {
    let e = expr;
    while (ts.isAsExpression(e) || ts.isSatisfiesExpression(e) || ts.isParenthesizedExpression(e)) e = e.expression;
    return ts.isArrayLiteralExpression(e) || ts.isObjectLiteralExpression(e) || ts.isStringLiteral(e)
        || ts.isNoSubstitutionTemplateLiteral(e) || ts.isNumericLiteral(e);
}

function resolveModule(fromFile: string, specifier: string, srcDir: string): string | null {
    let base: string;
    if (specifier.startsWith('@/')) base = join(srcDir, specifier.slice(2));
    else if (specifier.startsWith('.')) base = resolve(dirname(fromFile), specifier);
    else return null;
    for (const candidate of [`${base}.ts`, `${base}.tsx`, join(base, 'index.ts')]) {
        if (existsSync(candidate)) return candidate;
    }
    return null;
}

function analyseFile(file: string, srcDir: string, cache: Map<string, FileSchemas>): FileSchemas {
    const cached = cache.get(file);
    if (cached) return cached;
    const source = readFileSync(file, 'utf8');
    const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);

    const imports = new Map<string, { file: string; name: string }>();
    const candidates: { name: string; root: string | null; statement: ts.VariableStatement }[] = [];
    const constants = new Map<string, string>();
    const others: ts.Node[] = [];
    for (const statement of sf.statements) {
        if (ts.isImportDeclaration(statement) && ts.isStringLiteral(statement.moduleSpecifier) && !ts.isTypeOnlyImportDeclaration(statement)) {
            const target = resolveModule(file, statement.moduleSpecifier.text, srcDir);
            const named = statement.importClause?.namedBindings;
            if (target && named && ts.isNamedImports(named)) {
                for (const el of named.elements) {
                    if (!el.isTypeOnly) imports.set(el.name.text, { file: target, name: (el.propertyName ?? el.name).text });
                }
            }
            continue;
        }
        if (ts.isVariableStatement(statement)) {
            const decls = statement.declarationList.declarations;
            const decl = decls.length === 1 ? decls[0] : null;
            if (decl && ts.isIdentifier(decl.name) && decl.initializer) {
                candidates.push({ name: decl.name.text, root: rootIdentifier(decl.initializer), statement });
                if (isLiteral(decl.initializer)) constants.set(decl.name.text, statementText(statement, sf));
                continue;
            }
        }
        others.push(statement);
    }

    // Point fixe : `z.…`, puis tout ce qui part d'un schéma déjà reconnu (local ou importé).
    const schemas = new Map<string, string>();
    const isSchemaRoot = (root: string | null): boolean => {
        if (!root) return false;
        if (root === 'z' || schemas.has(root)) return true;
        const imported = imports.get(root);
        return !!imported && analyseFile(imported.file, srcDir, cache).schemas.has(imported.name);
    };
    let changed = true;
    while (changed) {
        changed = false;
        for (const c of candidates) {
            if (!schemas.has(c.name) && isSchemaRoot(c.root)) {
                schemas.set(c.name, statementText(c.statement, sf));
                changed = true;
            }
        }
    }

    const usedOutside = new Set<string>();
    for (const node of others) identifiersIn(node, usedOutside);
    for (const c of candidates) if (!schemas.has(c.name)) identifiersIn(c.statement, usedOutside);

    const result: FileSchemas = { schemas, constants, imports, usedOutside };
    cache.set(file, result);
    return result;
}

function collect(
    file: string, names: Iterable<string>, srcDir: string, cache: Map<string, FileSchemas>,
    out: Map<string, string[]>, seen: Set<string>, depth: number,
    /** Appelé depuis un schéma : ses constantes littérales comptent aussi. */
    fromSchema = false,
): void {
    const info = analyseFile(file, srcDir, cache);
    for (const name of names) {
        const key = `${file}#${name}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const text = info.schemas.get(name) ?? (fromSchema ? info.constants.get(name) : undefined);
        if (text !== undefined) {
            const deps = [...identifiersIn(ts.createSourceFile('x.ts', text, ts.ScriptTarget.Latest, true), new Set())].filter(id => id !== name);
            collect(file, deps, srcDir, cache, out, seen, depth, true);
            const list = out.get(file) ?? [];
            list.push(text);
            out.set(file, list);
            continue;
        }
        const imported = info.imports.get(name);
        if (imported && depth < MAX_IMPORT_DEPTH) {
            collect(imported.file, [imported.name], srcDir, cache, out, seen, depth + 1, fromSchema);
        }
    }
}

/**
 * Source des schémas Zod utilisés par un fichier de route, regroupés par fichier d'origine
 * (dépendances avant leurs utilisateurs). `null` si la route n'en utilise aucun.
 */
export function extractRouteSchemas(routeFile: string, rootDir: string, cache = new Map<string, FileSchemas>()): string | null {
    const srcDir = join(rootDir, 'src');
    const info = analyseFile(routeFile, srcDir, cache);
    const out = new Map<string, string[]>();
    collect(routeFile, info.usedOutside, srcDir, cache, out, new Set(), 0);
    if (out.size === 0) return null;
    const sections = [...out.entries()].map(([file, texts]) => {
        const header = file === routeFile ? '' : `// ${relative(rootDir, file).split(sep).join('/')}\n`;
        return header + texts.join('\n\n');
    });
    return sections.join('\n\n');
}

export function newSchemaCache(): Map<string, FileSchemas> {
    return new Map();
}
