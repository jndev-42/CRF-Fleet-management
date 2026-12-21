import { describe, it, expect, beforeEach } from 'vitest';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import { db, seedRoles, seedUniteLocale, seedUser, seedUserUL } from './setup';
import { seedPreviewUsers, resolveParis18UlId, PREVIEW_SEED_USERS, PARIS_18_UL_ID } from '@/lib/previewSeed';
import { PREVIEW_ACCOUNTS } from '@/lib/preview-accounts';
import { resolveSessionRoles } from '@/lib/session-roles';

const run = promisify(execFile);
const SCRIPT = path.resolve(__dirname, '../../../scripts/seed-preview-users.ts');

async function homeUlOf(userId: string) {
    const r = await db.execute({ sql: `SELECT ulId, roles FROM "UserUL" WHERE userId = ? AND is_home = 1`, args: [userId] });
    return r.rows.map(x => ({ ulId: x.ulId, roles: x.roles }));
}

describe('previewSeed — base réelle', () => {
    beforeEach(async () => {
        await seedRoles();
    });

    it('rattache les comptes à la vraie UL Paris 18 de la copie (autre id), sans en créer', async () => {
        await seedUniteLocale({ id: 'ul-prod-p18', name: 'Paris 18ème', slug: 'paris-18' });
        const res = await seedPreviewUsers(db, '2026-12-21');
        expect(res).toEqual({ ulId: 'ul-prod-p18', ulCreated: false, users: PREVIEW_SEED_USERS.length });
        expect(await homeUlOf('preview-user-president')).toEqual([{ ulId: 'ul-prod-p18', roles: 'PRESIDENT,CHVL' }]);
        const uls = await db.execute(`SELECT id FROM "UniteLocale"`);
        expect(uls.rows.map(r => r.id)).toEqual(['ul-prod-p18']);
    });

    it('retrouve Paris 18 par son nom quand le slug diffère, jamais une UL d’appui de DT', async () => {
        await db.execute(`INSERT INTO "UniteLocale" (id, name, slug, isDtStructure) VALUES ('ul-dt-x', 'Paris 18', 'dt-paris-18', 1)`);
        await seedUniteLocale({ id: 'ul-xyz', name: 'Paris 18e', slug: 'p18' });
        expect(await resolveParis18UlId(db)).toEqual({ id: 'ul-xyz', created: false });
    });

    it('crée Paris 18 si elle n’existe pas', async () => {
        await seedUniteLocale({ id: 'ul-paris-7', name: 'Paris 7', slug: 'paris-7' });
        expect((await seedPreviewUsers(db)).ulId).toBe(PARIS_18_UL_ID);
        expect(await homeUlOf('preview-user-chvl')).toEqual([{ ulId: PARIS_18_UL_ID, roles: 'CHVL' }]);
    });

    it('est rejouable et remet les comptes dans l’état attendu', async () => {
        await seedUniteLocale();
        await seedUniteLocale({ id: 'ul-paris-7', name: 'Paris 7', slug: 'paris-7' });
        await seedPreviewUsers(db, '2026-01-01');
        // Dérive : rôles modifiés, rattachement ailleurs, papiers invalidés.
        await seedUserUL({ userId: 'preview-user-chvl', ulId: 'ul-paris-7', isHome: false, roles: ['ADMIN'] });
        await db.execute(`UPDATE "User" SET papiers_valides = 0 WHERE id = 'preview-user-chvl'`);
        await seedPreviewUsers(db, '2026-12-21');
        await seedPreviewUsers(db, '2026-12-21');

        const users = await db.execute(`SELECT COUNT(*) AS n FROM "User" WHERE email LIKE '%@preview.local'`);
        expect(Number(users.rows[0].n)).toBe(PREVIEW_SEED_USERS.length);
        const chvl = await db.execute(`SELECT papiers_valides, last_validation FROM "User" WHERE id = 'preview-user-chvl'`);
        expect(chvl.rows[0]).toMatchObject({ papiers_valides: 1, last_validation: '2026-12-21' });
        const uls = await db.execute(`SELECT ulId FROM "UserUL" WHERE userId = 'preview-user-chvl'`);
        expect(uls.rows.map(r => r.ulId)).toEqual(['ul-paris-18']);
    });

    it('donne à chaque compte les rôles de session attendus (UserUL et UserRole)', async () => {
        await seedUniteLocale();
        await seedPreviewUsers(db);
        for (const u of PREVIEW_SEED_USERS) {
            const roles = await resolveSessionRoles(db, u.id, 'ul-paris-18');
            expect(roles).toEqual(u.roles);
            const global = await resolveSessionRoles(db, u.id, null);
            expect(global.sort()).toEqual([...u.roles].sort());
        }
    });

    it('ne touche pas aux comptes réels', async () => {
        await seedUniteLocale();
        await seedUser({ id: 'u-real', email: 'real@croix-rouge.fr', name: 'Réel' });
        await seedUserUL({ userId: 'u-real', ulId: 'ul-paris-18', isHome: true, roles: ['PRESIDENT'] });
        await seedPreviewUsers(db);
        expect(await homeUlOf('u-real')).toEqual([{ ulId: 'ul-paris-18', roles: 'PRESIDENT' }]);
    });

    it('couvre chaque bouton de connexion preview', () => {
        const seeded = new Set(PREVIEW_SEED_USERS.map(u => u.email));
        for (const a of PREVIEW_ACCOUNTS) expect(seeded.has(a.email)).toBe(true);
    });
});

describe('scripts/seed-preview-users.ts — garde', () => {
    async function exitCode(url: string): Promise<number> {
        try {
            await run('npx', ['tsx', SCRIPT], { env: { ...process.env, TURSO_DATABASE_URL: url, TURSO_AUTH_TOKEN: '' } });
            return 0;
        } catch (e) {
            return (e as { code?: number }).code ?? -1;
        }
    }

    it('refuse la base de prod et une URL absente (code 2), sans écrire', async () => {
        expect(await exitCode('libsql://cr-chauffeur-jndev.turso.io')).toBe(2);
        expect(await exitCode('')).toBe(2);
    }, 60_000);
});
