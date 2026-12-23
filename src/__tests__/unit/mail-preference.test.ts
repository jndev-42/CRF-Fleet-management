import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { createHmac } from 'crypto';
import { MAIL_CATEGORIES, mailCategoryLabel, visibleMailCategories } from '@/lib/mail/categories';
import { acceptsMail, parseMailPreference } from '@/lib/mail/preference';
import { signUnsubscribeToken, unsubscribeLink, verifyUnsubscribeToken } from '@/lib/mail/unsubscribe';
import { signMcpAssertion } from '@/lib/mcp/assertion';
import { MANAGEABLE_ROLES } from '@/lib/roles';

describe('catégories visibles', () => {
    /** Tableau « Catégories de mail » du catalogue, hors Réservations et Notes de frais (tous). */
    const EXTRA: Record<string, string[]> = {
        CHVL: ['papers'],
        CHVPSP: ['papers'],
        ADMIN: ['vehicles', 'missions', 'inventory'],
        SUPER_ADMIN: ['vehicles', 'missions', 'inventory'],
        PRESIDENT: ['vehicles'],
        RESP_VEHICULE: ['vehicles'],
        DT: ['vehicles'],
        RESP_MISSION: ['missions'],
        RESP_INVENTAIRE: ['inventory'],
    };

    it.each([...MANAGEABLE_ROLES])('%s', role => {
        expect(visibleMailCategories([role])).toEqual(['reservations', 'expenses', ...(EXTRA[role] ?? [])]);
    });

    it('sans rôle : les catégories ouvertes à tous ; rôles cumulés : l\'union, dans l\'ordre d\'affichage', () => {
        expect(visibleMailCategories([])).toEqual(['reservations', 'expenses']);
        expect(visibleMailCategories(['RESP_INVENTAIRE', 'RESP_MISSION', 'RESP_VEHICULE', 'CHVPSP'])).toEqual([...MAIL_CATEGORIES]);
    });

    it('chaque catégorie a un libellé', () => {
        expect(MAIL_CATEGORIES.map(mailCategoryLabel))
            .toEqual(['Réservations', 'Notes de frais', 'Papiers', 'Véhicules', 'Missions', 'Inventaire']);
    });
});

describe('réglage', () => {
    it.each([null, undefined, '', '{cassé', 'null', '[]', '"non"', 42])('%s : tout est activé', raw => {
        expect(Object.values(parseMailPreference(raw))).toEqual(Array(MAIL_CATEGORIES.length + 1).fill(true));
    });

    it('l\'interrupteur général l\'emporte sans effacer les choix', () => {
        const raw = '{"enabled":false,"expenses":false}';
        for (const category of MAIL_CATEGORIES) expect(acceptsMail(raw, category)).toBe(false);
        expect(parseMailPreference(raw)).toMatchObject({ enabled: false, expenses: false, reservations: true });
        expect(acceptsMail('{"enabled":true,"expenses":false}', 'expenses')).toBe(false);
        expect(acceptsMail('{"enabled":true,"expenses":false}', 'reservations')).toBe(true);
    });
});

describe('jeton de désinscription', () => {
    const claims = { userId: 'u-1', category: 'expenses' } as const;
    beforeEach(() => vi.stubEnv('AUTH_SECRET', 'secret-de-test'));
    afterEach(() => vi.unstubAllEnvs());

    it('aller-retour, et lien absolu vers la page', () => {
        const url = new URL(unsubscribeLink('https://flotte.example', claims));
        expect(url.origin + url.pathname).toBe('https://flotte.example/desinscription-mails');
        expect(verifyUnsubscribeToken(url.searchParams.get('token'))).toEqual(claims);
    });

    it('refuse toute altération, caractère par caractère', () => {
        const token = signUnsubscribeToken(claims);
        for (let i = 0; i < token.length; i++) {
            const altered = token.slice(0, i) + (token[i] === 'A' ? 'B' : 'A') + token.slice(i + 1);
            expect(verifyUnsubscribeToken(altered), `position ${i}`).toBeNull();
        }
    });

    it('refuse le contenu d\'un autre compte avec sa propre signature', () => {
        const [, signature] = signUnsubscribeToken(claims).split('.');
        const [other] = signUnsubscribeToken({ ...claims, userId: 'u-2' }).split('.');
        expect(verifyUnsubscribeToken(`${other}.${signature}`)).toBeNull();
    });

    it('refuse un jeton signé pour un autre usage, une autre clé ou une catégorie inconnue', () => {
        expect(verifyUnsubscribeToken(signMcpAssertion({ userId: 'u-1', tokenId: 't', scope: 'read' }, 'GET'))).toBeNull();

        const data = Buffer.from(JSON.stringify({ userId: 'u-1', category: 'enabled' })).toString('base64url');
        const signature = createHmac('sha256', 'secret-de-test').update(`crf-mail-unsubscribe:${data}`).digest('base64url');
        expect(verifyUnsubscribeToken(`${data}.${signature}`)).toBeNull();

        const token = signUnsubscribeToken(claims);
        vi.stubEnv('AUTH_SECRET', 'autre-secret');
        expect(verifyUnsubscribeToken(token)).toBeNull();
    });

    it.each([undefined, null, '', '.', 'a.b', 'a.b.c', ['a']])('valeur invalide %s : null, sans exception', value => {
        expect(verifyUnsubscribeToken(value)).toBeNull();
    });

    it('secret absent : signer lève, vérifier refuse', () => {
        const token = signUnsubscribeToken(claims);
        vi.stubEnv('AUTH_SECRET', '');
        vi.stubEnv('NEXTAUTH_SECRET', '');
        expect(() => signUnsubscribeToken(claims)).toThrow('AUTH_SECRET');
        expect(verifyUnsubscribeToken(token)).toBeNull();
    });
});
