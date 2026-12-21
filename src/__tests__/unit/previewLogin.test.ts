import { describe, it, expect, vi } from 'vitest';
import type { Client } from '@libsql/client';
import {
    isProdDatabaseUrl,
    isPreviewLoginEnabled,
    searchPreviewAccounts,
    findPreviewAccount,
    PREVIEW_SEARCH_LIMIT,
} from '@/lib/previewLogin';

const PREVIEW_URL = 'libsql://crf-fleet-management-pr-217-jndev.aws-eu-west-1.turso.io';
const PROD_URL = 'libsql://cr-chauffeur-jndev.aws-eu-west-1.turso.io';

function fakeClient(rows: Record<string, unknown>[] = []) {
    const execute = vi.fn(async (_stmt: unknown) => { void _stmt; return { rows }; });
    return { client: { execute } as unknown as Client, execute };
}

describe('isProdDatabaseUrl', () => {
    it('reconnaît la base de prod', () => {
        expect(isProdDatabaseUrl(PROD_URL)).toBe(true);
        expect(isProdDatabaseUrl('libsql://cr-chauffeur.turso.io')).toBe(true);
    });

    it("accepte une base de preview", () => {
        expect(isProdDatabaseUrl(PREVIEW_URL)).toBe(false);
    });

    it('traite une URL absente ou illisible comme la prod', () => {
        expect(isProdDatabaseUrl(undefined)).toBe(true);
        expect(isProdDatabaseUrl('')).toBe(true);
        expect(isProdDatabaseUrl('pas une url')).toBe(true);
    });
});

describe('isPreviewLoginEnabled', () => {
    const ok = { NEXT_PUBLIC_APP_ENV: 'preview', VERCEL_ENV: 'preview', TURSO_DATABASE_URL: PREVIEW_URL };

    it('est ouvert avec les deux signaux preview et une base de preview', () => {
        expect(isPreviewLoginEnabled(ok)).toBe(true);
    });

    it('est fermé sans la variable de l’appli', () => {
        expect(isPreviewLoginEnabled({ ...ok, NEXT_PUBLIC_APP_ENV: undefined })).toBe(false);
    });

    it('est fermé hors déploiement preview Vercel (prod ou dev local)', () => {
        expect(isPreviewLoginEnabled({ ...ok, VERCEL_ENV: 'production' })).toBe(false);
        expect(isPreviewLoginEnabled({ ...ok, VERCEL_ENV: undefined })).toBe(false);
    });

    it('est fermé sur la base de prod, même en preview', () => {
        expect(isPreviewLoginEnabled({ ...ok, TURSO_DATABASE_URL: PROD_URL })).toBe(false);
    });

    it('est fermé avec un environnement vide', () => {
        expect(isPreviewLoginEnabled({})).toBe(false);
    });
});

describe('searchPreviewAccounts', () => {
    it('ne cherche pas sous 2 caractères', async () => {
        const { client, execute } = fakeClient();
        expect(await searchPreviewAccounts(client, ' a ')).toEqual([]);
        expect(execute).not.toHaveBeenCalled();
    });

    it('filtre sur le domaine, échappe les jokers et borne le nombre de résultats', async () => {
        const { client, execute } = fakeClient();
        await searchPreviewAccounts(client, 'Du%_pont');
        const stmt = execute.mock.calls[0][0] as { sql: string; args: unknown[] };
        expect(stmt.args).toEqual(['%@croix-rouge.fr', '%du\\%\\_pont%', '%du\\%\\_pont%', PREVIEW_SEARCH_LIMIT]);
        expect(stmt.sql).toContain('is_home = 1');
    });

    it('renvoie nom, email, UL et rôles', async () => {
        const { client } = fakeClient([
            { email: 'a.b@croix-rouge.fr', name: 'Alice B', ulName: 'Paris 18ème', roles: 'CHVL, PRESIDENT' },
            { email: 'c.d@croix-rouge.fr', name: null, ulName: null, roles: null },
        ]);
        expect(await searchPreviewAccounts(client, 'croix')).toEqual([
            { email: 'a.b@croix-rouge.fr', name: 'Alice B', ulName: 'Paris 18ème', roles: ['CHVL', 'PRESIDENT'] },
            { email: 'c.d@croix-rouge.fr', name: 'c.d@croix-rouge.fr', ulName: null, roles: [] },
        ]);
    });
});

describe('findPreviewAccount', () => {
    it('refuse un email hors @croix-rouge.fr sans lire la base', async () => {
        const { client, execute } = fakeClient([{ email: 'x@gmail.com', name: 'X' }]);
        expect(await findPreviewAccount(client, 'x@gmail.com')).toBeNull();
        expect(await findPreviewAccount(client, 'preview-admin@preview.local')).toBeNull();
        expect(execute).not.toHaveBeenCalled();
    });

    it('renvoie null pour un compte absent de la base', async () => {
        const { client } = fakeClient([]);
        expect(await findPreviewAccount(client, 'inconnu@croix-rouge.fr')).toBeNull();
    });

    it('renvoie le compte existant, email normalisé', async () => {
        const { client, execute } = fakeClient([{ email: 'jean.dupont@croix-rouge.fr', name: 'Jean Dupont' }]);
        expect(await findPreviewAccount(client, '  Jean.Dupont@Croix-Rouge.fr ')).toEqual({
            email: 'jean.dupont@croix-rouge.fr', name: 'Jean Dupont',
        });
        expect((execute.mock.calls[0][0] as { args: unknown[] }).args).toEqual(['jean.dupont@croix-rouge.fr']);
    });
});
