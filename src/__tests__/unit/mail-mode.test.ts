import { describe, it, expect } from 'vitest';
import { mailMode, mailOrigin, staysInApp } from '@/lib/mail/mode';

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

describe('staysInApp', () => {
    it('une tâche planifiée ne sort de l\'appli qu\'en production ; une action, partout', () => {
        expect(staysInApp('scheduled', PREVIEW)).toBe(true);
        expect(staysInApp('scheduled', {})).toBe(true);
        expect(staysInApp('scheduled', PRODUCTION)).toBe(false);
        expect(staysInApp('action', PREVIEW)).toBe(false);
    });
});

describe('mailOrigin', () => {
    it('domaine de production, adresse du déploiement ou serveur local', () => {
        expect(mailOrigin(PRODUCTION)).toBe('https://flotte.example');
        expect(mailOrigin(PREVIEW)).toBe('https://flotte-abc.vercel.app');
        expect(mailOrigin({ NODE_ENV: 'development' })).toBe('http://localhost:3000');
    });
});
