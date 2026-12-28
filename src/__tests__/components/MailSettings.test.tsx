import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';

vi.mock('next/navigation', () => ({
    useRouter: () => ({ push: vi.fn() }),
    useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/lib/contexts/ULContext', () => ({
    useUL: () => ({ activeUL: { id: 'ul-paris-18', name: 'Paris 18' } }),
}));
const push = vi.hoisted(() => ({ status: 'enabled', subscribe: vi.fn(), unsubscribe: vi.fn(), detachDevice: vi.fn() }));
vi.mock('@/components/PushProvider', () => ({ usePush: () => push }));

import UnsubscribeForm from '@/app/desinscription-mails/UnsubscribeForm';
import MailSettings from '@/components/MailSettings';
import { NotificationBell } from '@/components/NotificationBell';

const SETTINGS = {
    enabled: true,
    categories: [
        { id: 'reservations', label: 'Réservations', enabled: true },
        { id: 'expenses', label: 'Notes de frais', enabled: false },
    ],
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

/** Réponse de chaque PATCH, choisie par le test ; les GET rendent les réglages ou aucune notification. */
let onPatch: (body: unknown) => Promise<Response>;
let settingsStatus: number;
const patches: unknown[] = [];

function toggle(name: string): HTMLInputElement {
    return screen.getByRole('switch', { name }) as HTMLInputElement;
}

beforeEach(() => {
    patches.length = 0;
    settingsStatus = 200;
    onPatch = async () => json(SETTINGS);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(global, 'fetch').mockImplementation(async (input, init) => {
        if (init?.method === 'PATCH') {
            const body: unknown = JSON.parse(String(init.body));
            patches.push(body);
            return onPatch(body);
        }
        return String(input).includes('/api/me/mail-preferences') ? json(SETTINGS, settingsStatus) : json({ notifications: [] });
    });
});
afterEach(() => vi.restoreAllMocks());

describe('MailSettings', () => {
    it('affiche l\'interrupteur général et les seules catégories reçues', async () => {
        render(<MailSettings />);
        await screen.findByText('Recevoir les mails');
        expect(screen.getAllByRole('switch')).toHaveLength(3);
        expect(toggle('Recevoir les mails').checked).toBe(true);
        expect(toggle('Réservations').checked).toBe(true);
        expect(toggle('Notes de frais').checked).toBe(false);
        expect(screen.queryByText('Inventaire')).toBeNull();
    });

    it('n\'envoie que le réglage changé', async () => {
        render(<MailSettings />);
        await screen.findByText('Réservations');
        fireEvent.click(toggle('Réservations'));
        fireEvent.click(toggle('Notes de frais'));
        expect(toggle('Réservations').checked).toBe(false);
        expect(toggle('Notes de frais').checked).toBe(true);
        await waitFor(() => expect(patches).toEqual([{ categories: { reservations: false } }, { categories: { expenses: true } }]));
    });

    it('tout couper grise les catégories et garde leurs choix', async () => {
        render(<MailSettings />);
        await screen.findByText('Réservations');
        fireEvent.click(toggle('Recevoir les mails'));
        expect(patches).toEqual([{ enabled: false }]);
        expect(toggle('Réservations')).toMatchObject({ checked: true, disabled: true });
        expect(toggle('Notes de frais')).toMatchObject({ checked: false, disabled: true });
        expect(screen.getByText(/Vous ne recevez aucun mail/)).toBeTruthy();
    });

    it('échec : seul le réglage refusé revient en arrière, avec un message', async () => {
        onPatch = async body => JSON.stringify(body).includes('expenses') ? json({}, 500) : json(SETTINGS);
        render(<MailSettings />);
        await screen.findByText('Réservations');
        fireEvent.click(toggle('Réservations'));
        fireEvent.click(toggle('Notes de frais'));
        expect((await screen.findByRole('alert')).textContent).toContain('pas été enregistré');
        expect(toggle('Notes de frais').checked).toBe(false);
        expect(toggle('Réservations').checked).toBe(false);
    });

    it('ignore un second appui pendant l\'enregistrement', async () => {
        onPatch = () => new Promise(() => {});
        render(<MailSettings />);
        await screen.findByText('Réservations');
        fireEvent.click(toggle('Réservations'));
        fireEvent.click(toggle('Réservations'));
        expect(patches).toHaveLength(1);
        expect(toggle('Réservations').checked).toBe(false);
    });

    it('lecture impossible : un message, aucun interrupteur', async () => {
        settingsStatus = 500;
        render(<MailSettings />);
        expect((await screen.findByRole('alert')).textContent).toContain('pas pu être chargés');
        expect(screen.queryByRole('switch')).toBeNull();
    });
});

describe('accès depuis la cloche', () => {
    const originalMatchMedia = window.matchMedia;
    afterEach(() => {
        Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: originalMatchMedia });
        push.status = 'enabled';
        document.body.style.overflow = '';
    });
    const setMobile = (mobile: boolean) => Object.defineProperty(window, 'matchMedia', {
        configurable: true, writable: true,
        value: (media: string) => ({ matches: mobile, media, addEventListener: () => {}, removeEventListener: () => {} }),
    });

    it.each([['ordinateur', false], ['téléphone', true]])('%s : ouvre les réglages, revient à la liste, garde la bascule push', async (_label, mobile) => {
        setMobile(mobile);
        render(<NotificationBell />);
        fireEvent.click(screen.getByRole('button', { name: 'Notifications' }));
        expect(screen.getByText('Notifications push')).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: 'Réglages des mails' }));
        expect(await screen.findByRole('switch', { name: 'Recevoir les mails' })).toBeTruthy();
        expect(screen.getByRole('heading', { name: 'Réglages des mails' })).toBeTruthy();
        expect(screen.queryByText('Notifications push')).toBeNull();
        if (mobile) expect(screen.getByRole('dialog', { name: 'Réglages des mails' })).toBeTruthy();
        const back = screen.getByRole('button', { name: 'Retour aux notifications' });
        expect(document.activeElement).toBe(back);

        fireEvent.click(back);
        expect(screen.getByText('Notifications push')).toBeTruthy();
        expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Réglages des mails' }));
    });

    it('reste accessible sans push, et la cloche rouvre sur la liste', async () => {
        push.status = 'unsupported';
        render(<NotificationBell />);
        const bell = screen.getByRole('button', { name: 'Notifications' });
        fireEvent.click(bell);
        fireEvent.click(screen.getByRole('button', { name: 'Réglages des mails' }));
        await screen.findByText('Recevoir les mails');
        fireEvent.click(bell);
        fireEvent.click(bell);
        expect(screen.getByRole('heading', { name: 'Notifications' })).toBeTruthy();
        expect(screen.queryByText('Recevoir les mails')).toBeNull();
    });
});

describe('UnsubscribeForm', () => {
    const posted = () => vi.mocked(global.fetch).mock.calls.map(([url, init]) => [url, JSON.parse(String(init?.body))]);

    it('n\'envoie rien avant la confirmation, puis coupe la catégorie du mail', async () => {
        render(<UnsubscribeForm token="jeton" categoryLabel="Notes de frais" />);
        expect(global.fetch).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }));
        expect((await screen.findByRole('status')).textContent).toContain('plus les mails « Notes de frais »');
        expect(posted()).toEqual([['/api/mail-unsubscribe', { token: 'jeton', scope: 'category' }]]);
    });

    it('coupe tous les mails au choix', async () => {
        render(<UnsubscribeForm token="jeton" categoryLabel="Notes de frais" />);
        fireEvent.click(screen.getByLabelText('Tous les mails de Martine'));
        fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }));
        expect((await screen.findByRole('status')).textContent).toContain('plus aucun mail');
        expect(posted()).toEqual([['/api/mail-unsubscribe', { token: 'jeton', scope: 'all' }]]);
    });

    it.each([[400, 'pas valable'], [500, 'pas été enregistrée']])('réponse %s : un message, sans annoncer de réussite', async (status, text) => {
        vi.mocked(global.fetch).mockResolvedValue(json({}, status));
        render(<UnsubscribeForm token="jeton" categoryLabel="Notes de frais" />);
        fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }));
        expect((await screen.findByRole('alert')).textContent).toContain(text);
        expect(screen.queryByRole('status')).toBeNull();
        expect(screen.getByRole('button', { name: 'Confirmer' })).toBeTruthy();
    });
});
