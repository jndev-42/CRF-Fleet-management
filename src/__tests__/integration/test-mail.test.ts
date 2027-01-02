/** Tests d'intégration — POST /api/audit-logs/test-mail : accès, destinataire, réponse de Gmail, compteur. */
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';

vi.mock('@/lib/db', async () => {
    const { db } = await import('./setup');
    return { db };
});
vi.mock('@/auth', () => ({ auth: vi.fn() }));
const { sendMail, close, createTransport } = vi.hoisted(() => {
    const sendMail = vi.fn();
    const close = vi.fn();
    return { sendMail, close, createTransport: vi.fn(() => ({ sendMail, close })) };
});
vi.mock('nodemailer', () => ({ createTransport }));

import { auth } from '@/auth';
import { POST } from '@/app/api/audit-logs/test-mail/route';
import { db } from './setup';

const mockedAuth = vi.mocked(auth as unknown as () => Promise<unknown>);
const as = (...roles: string[]) => mockedAuth.mockResolvedValue({ user: { id: 'x', email: 'moi@croix-rouge.fr', roles } });
const counts = async () => (await db.execute(`SELECT sent, refused FROM "MailDailyCount"`)).rows.map(r => [r.sent, r.refused]);
let errorSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
    sendMail.mockReset().mockResolvedValue({});
    close.mockReset();
    createTransport.mockClear();
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('VERCEL_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_APP_ENV', '');
    vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', 'flotte.example');
    vi.stubEnv('GMAIL_USER', 'expediteur@example.test');
    vi.stubEnv('GMAIL_APP_PASSWORD', 'mot-de-passe-factice');
});
afterEach(() => {
    vi.unstubAllEnvs();
    errorSpy.mockRestore();
});

describe('POST /api/audit-logs/test-mail', () => {
    it('401 sans session', async () => {
        mockedAuth.mockResolvedValue(null);
        expect((await POST()).status).toBe(401);
        expect(createTransport).not.toHaveBeenCalled();
    });

    it.each([[['ADMIN']], [['PRESIDENT']], [['SUPER_ADMIN', 'INACTIF']]])('403 pour %j', async roles => {
        as(...roles);
        expect((await POST()).status).toBe(403);
        expect(createTransport).not.toHaveBeenCalled();
    });

    it('production : part à l\'adresse de la session, sans lien de désinscription, et compte pour un envoi', async () => {
        as('SUPER_ADMIN');
        const res = await POST();
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ success: true, address: 'moi@croix-rouge.fr' });
        expect(sendMail).toHaveBeenCalledTimes(1);
        const [mail] = sendMail.mock.calls[0];
        expect(mail.to.address).toBe('moi@croix-rouge.fr');
        expect(mail.subject).toBe("Mail de test de l'appli");
        expect(mail.text).toContain('https://flotte.example/users?onglet=audit');
        expect(mail.text + mail.html).not.toMatch(/Ne plus recevoir|null/);
        expect(close).toHaveBeenCalledTimes(1);
        expect(await counts()).toEqual([[1, 0]]);
    });

    it('preview : part à l\'adresse de test, jamais à celle de la session', async () => {
        vi.stubEnv('VERCEL_ENV', 'preview');
        as('SUPER_ADMIN');
        expect((await (await POST()).json()).address).toBe('jeannoel.durand@croix-rouge.fr');
        expect(sendMail.mock.calls[0][0].to.address).toBe('jeannoel.durand@croix-rouge.fr');
        expect(sendMail.mock.calls[0][0].subject).toMatch(/^\[TEST\] /);
    });

    it.each([
        ['authentification refusée (EAUTH 535 5.7.8)', { code: 'EAUTH', responseCode: 535, response: '535-5.7.8 not accepted' }],
        ['quota atteint (EENVELOPE 550 5.4.5)', { code: 'EENVELOPE', responseCode: 550, response: '550-5.4.5 Daily limit' }],
        ['Gmail injoignable (ETIMEDOUT)', { code: 'ETIMEDOUT' }],
        ['mail refusé (EENVELOPE 550 5.1.1)', { code: 'EENVELOPE', responseCode: 550, response: '550-5.1.1 moi@croix-rouge.fr unknown' }],
    ])('502 : %s, sans adresse dans la réponse ni les logs', async (cause, error) => {
        as('SUPER_ADMIN');
        sendMail.mockRejectedValue(Object.assign(new Error('moi@croix-rouge.fr'), error));
        const res = await POST();
        expect(res.status).toBe(502);
        const body = await res.json();
        expect(body.error).toContain(cause);
        expect(JSON.stringify([body, errorSpy.mock.calls])).not.toContain('@');
        expect(close).toHaveBeenCalledTimes(1);
        expect(await counts()).toEqual([[0, 1]]);
    });

    it('503 si une variable Gmail manque', async () => {
        vi.stubEnv('GMAIL_APP_PASSWORD', '');
        as('SUPER_ADMIN');
        expect((await POST()).status).toBe(503);
        expect(createTransport).not.toHaveBeenCalled();
    });
});
