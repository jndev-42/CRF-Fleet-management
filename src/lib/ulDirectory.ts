/**
 * Rattachement automatique d'un compte sans UL à partir de l'annuaire Apps Script.
 *
 * L'annuaire (`<UL_DIRECTORY_URL>?email=<email>`) renvoie `{ "email": "…", "buildingId": "906" }`.
 * Le `buildingId` est traduit par `BUILDING_ID_TO_UL_KEY` en clé numérique d'UL de la DT de
 * Paris (« 15 », « 1-2 »…), comparée au nom ou au slug des UL réelles de cette DT. UL absente :
 * elle est créée avec les mêmes règles de nommage que les UL existantes (`ul-paris-<n>`,
 * `Paris <n>`, `paris-<n>`). Jamais de devinette : correspondance absente ou ambiguë = échec.
 *
 * Identité écrite sur `prodDb`, comme `src/auth.ts`.
 */
import type { Transaction } from '@libsql/client';
import { prodDb } from '@/lib/db';
import { seedDefaultBudgets } from '@/lib/expenses/budgets';
import { findDt75, resolveUlCode, type DtRow, type UlRow } from '@/lib/fleetSync/dt75';
import { getErrorMessage } from '@/lib/utils/error';

/** URL de l'annuaire (Apps Script croix-rouge.fr) ; `UL_DIRECTORY_URL` la remplace si définie. */
export const DEFAULT_UL_DIRECTORY_URL =
    'https://script.google.com/a/macros/croix-rouge.fr/s/AKfycbyI8lMOJ7tCnBVaHaxPnhJRIITMr9CL5U52tjhoLFJJ0ynKkaRYmeM01y4EZIt_IYXb/exec';

/** Délai maximal de l'appel à l'annuaire. */
export const DIRECTORY_TIMEOUT_MS = 8000;

/**
 * `buildingId` de l'annuaire → clé numérique de l'UL de Paris.
 * Table Pegass fournie : 890 et 891 n'y figurent pas (pas d'UL Paris 3 distincte) et échouent, journalisés.
 */
export const BUILDING_ID_TO_UL_KEY: Readonly<Record<string, string>> = {
    '889': '1-2',
    '892': '4',
    '893': '5',
    '894': '6',
    '895': '7',
    '896': '8',
    '897': '9',
    '898': '10',
    '899': '11',
    '900': '12',
    '901': '13',
    '902': '14',
    '903': '15',
    '904': '16',
    '905': '17',
    '906': '18',
    '907': '19',
    '908': '20',
};

/** Échec de l'appel à l'annuaire (réseau, délai, HTTP, format). */
export class DirectoryError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'DirectoryError';
    }
}

/**
 * Extrait le `buildingId` d'une réponse : objet JSON `{ buildingId }` (chaîne ou nombre).
 * `null` pour tout autre format (page HTML de connexion Google, JSON sans `buildingId`, texte).
 */
export function parseBuildingId(body: string): string | null {
    let parsed: unknown;
    try {
        parsed = JSON.parse(body);
    } catch {
        return null;
    }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null;
    const value = (parsed as Record<string, unknown>).buildingId;
    if (typeof value === 'number' && Number.isInteger(value) && value >= 0) return String(value);
    if (typeof value === 'string' && /^\s*\d+\s*$/.test(value)) return String(Number(value.trim()));
    return null;
}

export interface FetchBuildingIdOptions {
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
    url?: string;
}

/**
 * Interroge l'annuaire. Lève `DirectoryError` si l'URL n'est pas configurée, en cas de délai,
 * de réponse HTTP hors 2xx ou de réponse sans `buildingId` exploitable.
 */
export async function fetchBuildingId(email: string, options: FetchBuildingIdOptions = {}): Promise<string> {
    // `||` : une variable définie mais vide retombe sur l'URL par défaut.
    const base = options.url ?? (process.env.UL_DIRECTORY_URL || DEFAULT_UL_DIRECTORY_URL);
    if (!base) throw new DirectoryError('Annuaire non configuré (UL_DIRECTORY_URL)');
    const fetchImpl = options.fetchImpl ?? fetch;
    let target: URL;
    try {
        target = new URL(base);
    } catch {
        throw new DirectoryError('URL de l\'annuaire invalide');
    }
    target.searchParams.set('email', email);

    let text: string;
    try {
        const res = await fetchImpl(target.toString(), {
            redirect: 'follow',
            cache: 'no-store',
            signal: AbortSignal.timeout(options.timeoutMs ?? DIRECTORY_TIMEOUT_MS),
        });
        if (!res.ok) throw new DirectoryError(`Annuaire : HTTP ${res.status}`);
        text = await res.text();
    } catch (e: unknown) {
        if (e instanceof DirectoryError) throw e;
        const timedOut = e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError');
        // Le message d'origine peut contenir l'URL (donc l'email) : console seulement, jamais au journal.
        if (!timedOut) console.error('[ulDirectory] annuaire injoignable :', getErrorMessage(e));
        throw new DirectoryError(timedOut ? 'Annuaire : délai dépassé' : 'Annuaire injoignable');
    }

    const buildingId = parseBuildingId(text);
    if (!buildingId) throw new DirectoryError('Annuaire : réponse sans buildingId');
    return buildingId;
}

export type UlResolution =
    | { kind: 'existing'; ul: UlRow }
    | { kind: 'create'; id: string; name: string; slug: string; dtId: string }
    | { kind: 'error'; reason: 'unknown-building' | 'ambiguous' | 'conflict' };

/**
 * UL de Paris correspondant à un `buildingId` : existante, à créer (nommage `ul-paris-<n>` /
 * `Paris <n>` / `paris-<n>`) ou erreur. Une création est refusée dès qu'un id, un nom ou un
 * slug est déjà pris (par une UL d'une autre DT, une UL d'appui…), ou si la DT de Paris est
 * introuvable ou ambiguë.
 */
export function resolveUlForBuilding(buildingId: string, uls: UlRow[], dts: DtRow[]): UlResolution {
    const key = BUILDING_ID_TO_UL_KEY[buildingId];
    if (!key) return { kind: 'error', reason: 'unknown-building' };
    const dt = findDt75(dts);
    if (!dt) return { kind: 'error', reason: 'conflict' };

    const { ul, ambiguous } = resolveUlCode(key, uls, dt.id);
    if (ul) return { kind: 'existing', ul };
    if (ambiguous) return { kind: 'error', reason: 'ambiguous' };

    const id = `ul-paris-${key}`;
    const name = `Paris ${key}`;
    const slug = `paris-${key}`;
    const taken = uls.some(u => u.id === id || u.slug === slug || u.name.toLowerCase() === name.toLowerCase());
    if (taken) return { kind: 'error', reason: 'conflict' };
    return { kind: 'create', id, name, slug, dtId: dt.id };
}

export type AutoAssignResult =
    | { assigned: true; ulId: string; ulName: string; created: boolean; buildingId: string }
    | {
        assigned: false;
        reason: 'already-assigned' | 'directory-error' | 'unknown-building' | 'ambiguous' | 'conflict' | 'database-error';
        /** Statut à journaliser pour un échec (422 résolution, 502 annuaire, 500 base) ; absent si rien à journaliser. */
        status?: 422 | 500 | 502;
        buildingId?: string | null;
        detail?: string;
    };

async function countUserULs(userId: string): Promise<number> {
    const res = await prodDb.execute({ sql: `SELECT COUNT(*) AS n FROM "UserUL" WHERE userId = ?`, args: [userId] });
    return Number(res.rows[0]?.n ?? 0);
}

async function loadState(): Promise<{ uls: UlRow[]; dts: DtRow[] }> {
    const [ulRes, dtRes] = await Promise.all([
        prodDb.execute(`SELECT id, name, slug, dtId, isDtStructure FROM "UniteLocale"`),
        prodDb.execute(`SELECT id, name, slug FROM "DirectionTerritoriale"`),
    ]);
    return {
        uls: ulRes.rows.map(r => ({
            id: r.id as string,
            name: r.name as string,
            slug: r.slug as string,
            dtId: (r.dtId as string | null) ?? null,
            isDtStructure: Number(r.isDtStructure ?? 0) === 1,
        })),
        dts: dtRes.rows.map(r => ({ id: r.id as string, name: r.name as string, slug: r.slug as string })),
    };
}

/** Insertion gardée : aucune 2ᵉ UL, aucun écrasement d'un rattachement fait entre-temps. */
async function insertHomeUl(tx: Transaction, userId: string, ulId: string): Promise<boolean> {
    const res = await tx.execute({
        sql: `INSERT INTO "UserUL" (userId, ulId, is_home, roles)
              SELECT ?, ?, 1, NULL
              WHERE NOT EXISTS (SELECT 1 FROM "UserUL" WHERE userId = ?)`,
        args: [userId, ulId, userId],
    });
    return res.rowsAffected > 0;
}

/**
 * Orchestration : compte sans UL → annuaire → UL (créée au besoin) → rattachement UL principale,
 * sans rôle. Ne lève jamais pour un échec métier ; renvoie un résultat typé.
 */
export async function autoAssignUl(
    userId: string,
    email: string,
    options: FetchBuildingIdOptions = {},
): Promise<AutoAssignResult> {
    if ((await countUserULs(userId)) > 0) return { assigned: false, reason: 'already-assigned' };

    let buildingId: string;
    try {
        buildingId = await fetchBuildingId(email, options);
    } catch (e: unknown) {
        // Messages de `DirectoryError` maîtrisés (sans URL ni email) : journalisables tels quels.
        return { assigned: false, reason: 'directory-error', status: 502, buildingId: null, detail: e instanceof DirectoryError ? e.message : 'Annuaire injoignable' };
    }

    // Deux tentatives : une création concurrente de la même UL (deux nouveaux comptes du même
    // arrondissement) fait échouer la 1ʳᵉ insertion ; la 2ᵉ retrouve l'UL créée entre-temps.
    for (let attempt = 0; attempt < 2; attempt++) {
        const { uls, dts } = await loadState();
        const resolution = resolveUlForBuilding(buildingId, uls, dts);
        if (resolution.kind === 'error') {
            return { assigned: false, reason: resolution.reason, status: 422, buildingId };
        }

        const tx = await prodDb.transaction('write');
        try {
            let ulId: string;
            let ulName: string;
            let created = false;
            if (resolution.kind === 'existing') {
                ulId = resolution.ul.id;
                ulName = resolution.ul.name;
            } else {
                await tx.execute({
                    sql: `INSERT INTO "UniteLocale" (id, name, slug, phoneNumbers, defaultParkingSpots, dtId, isDtStructure)
                          VALUES (?, ?, ?, ?, ?, ?, 0)`,
                    args: [resolution.id, resolution.name, resolution.slug, '[]', '[]', resolution.dtId],
                });
                await seedDefaultBudgets(tx, resolution.id, new Date().toISOString());
                ulId = resolution.id;
                ulName = resolution.name;
                created = true;
            }
            if (!(await insertHomeUl(tx, userId, ulId))) {
                await tx.rollback();
                return { assigned: false, reason: 'already-assigned' };
            }
            await tx.commit();
            return { assigned: true, ulId, ulName, created, buildingId };
        } catch (e: unknown) {
            try { await tx.rollback(); } catch { /* transaction déjà fermée */ }
            console.error('[ulDirectory] rattachement impossible :', getErrorMessage(e));
            // Seule une création peut entrer en conflit (UL créée entre-temps) : on retente une fois.
            // Une erreur sur le rattachement à une UL existante est une panne, pas un conflit.
            if (resolution.kind === 'existing') {
                return { assigned: false, reason: 'database-error', status: 500, buildingId };
            }
            if (attempt === 1) {
                return { assigned: false, reason: 'conflict', status: 422, buildingId };
            }
        } finally {
            tx.close();
        }
    }
    return { assigned: false, reason: 'conflict', status: 422, buildingId };
}
