import { describe, it, expect } from 'vitest';
import { mailMode, mailOrigin } from '@/lib/mail/mode';

const PRODUCTION = {
    NODE_ENV: 'production', VERCEL_ENV: 'production',
    VERCEL_PROJECT_PRODUCTION_URL: 'flotte.example', VERCEL_URL: 'flotte-abc.vercel.app',
};
const PREVIEW = { ...PRODUCTION, VERCEL_ENV: 'preview', NEXT_PUBLIC_APP_ENV: 'preview' };

describe('mailMode', () => {
    it('production reconnue : vrais destinataires', () => {
        expect(mailMode(PRODUCTION)).toBe('real');
        expect(mailMode({ ...PRODUCTION, NEXT_PUBLIC_APP_ENV: 'production' })).toBe('real');
    });

    it.each([
        ['preview', PREVIEW],
        ['preview sans NEXT_PUBLIC_APP_ENV', { ...PREVIEW, NEXT_PUBLIC_APP_ENV: undefined }],
        ['preview annoncée sur un déploiement de production', { ...PRODUCTION, NEXT_PUBLIC_APP_ENV: 'preview' }],
        ['dev local', { NODE_ENV: 'development' }],
        ['dev avec les variables Vercel de production', { ...PRODUCTION, NODE_ENV: 'development' }],
        ['build de production hors Vercel', { NODE_ENV: 'production' }],
        ['VERCEL_ENV inconnu', { ...PRODUCTION, VERCEL_ENV: 'Production ' }],
        ['environnement vide', {}],
    ])('%s : adresse de test seulement', (_label, env) => {
        expect(mailMode(env)).toBe('test');
    });

    it('tests automatiques : rien ne part, même avec les variables de production', () => {
        expect(mailMode({ ...PRODUCTION, NODE_ENV: 'test' })).toBe('off');
    });
});

describe('mailOrigin', () => {
    it('domaine de production, adresse du déploiement ou serveur local', () => {
        expect(mailOrigin(PRODUCTION)).toBe('https://flotte.example');
        expect(mailOrigin(PREVIEW)).toBe('https://flotte-abc.vercel.app');
        expect(mailOrigin({ NODE_ENV: 'development' })).toBe('http://localhost:3000');
    });
});
