import { describe, it, expect, beforeEach } from 'vitest';
import { db, seedUser, seedUserUL, seedUniteLocale } from './setup';
import { searchPreviewAccounts, findPreviewAccount } from '@/lib/previewLogin';

// Requêtes du sélecteur de compte preview, sur une vraie base SQLite (LIKE … ESCAPE, jointures).
describe('previewLogin — base réelle', () => {
    beforeEach(async () => {
        await seedUniteLocale();
        await seedUniteLocale({ id: 'ul-paris-7', name: 'Paris 7', slug: 'paris-7' });
        await seedUser({ id: 'u-alice', email: 'alice.martin@croix-rouge.fr', name: 'Alice Martin' });
        await seedUser({ id: 'u-bob', email: 'bob_dupont@croix-rouge.fr', name: 'Bob Dupont' });
        await seedUser({ id: 'u-ext', email: 'martin.externe@gmail.com', name: 'Martin Externe' });
        await seedUser({ id: 'u-preview', email: 'preview-admin@preview.local', name: 'Admin Preview' });
        await seedUserUL({ userId: 'u-alice', ulId: 'ul-paris-18', isHome: true, roles: ['PRESIDENT', 'CHVL'] });
        await seedUserUL({ userId: 'u-alice', ulId: 'ul-paris-7', isHome: false, roles: ['CHVL'] });
    });

    it('trouve par nom ou email, hors domaine exclu, une ligne par compte', async () => {
        const res = await searchPreviewAccounts(db, 'MARTIN');
        expect(res).toEqual([
            { email: 'alice.martin@croix-rouge.fr', name: 'Alice Martin', ulName: 'Paris 18', roles: ['PRESIDENT', 'CHVL'] },
        ]);
    });

    it('traite « _ » comme un caractère, pas comme un joker', async () => {
        expect((await searchPreviewAccounts(db, 'b_d')).map(a => a.email)).toEqual(['bob_dupont@croix-rouge.fr']);
        expect(await searchPreviewAccounts(db, 'e_m')).toEqual([]);
    });

    it('liste un compte sans UL', async () => {
        expect(await searchPreviewAccounts(db, 'bob')).toEqual([
            { email: 'bob_dupont@croix-rouge.fr', name: 'Bob Dupont', ulName: null, roles: [] },
        ]);
    });

    it('ne retrouve que des comptes @croix-rouge.fr existants', async () => {
        expect(await findPreviewAccount(db, 'ALICE.martin@croix-rouge.fr')).toEqual({ email: 'alice.martin@croix-rouge.fr', name: 'Alice Martin' });
        expect(await findPreviewAccount(db, 'personne@croix-rouge.fr')).toBeNull();
        expect(await findPreviewAccount(db, 'martin.externe@gmail.com')).toBeNull();
        expect(await findPreviewAccount(db, 'preview-admin@preview.local')).toBeNull();
    });
});
