import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import MailCounts from '@/components/admin/MailCounts';

const DAYS = Array.from({ length: 30 }, (_, i) => ({
    day: new Date(Date.UTC(2026, 11, 23 - i)).toISOString().slice(0, 10), sent: 0, refused: 0,
}));

function mockCounts(...first: { sent: number; refused: number }[]) {
    const days = DAYS.map((d, i) => ({ ...d, ...first[i] }));
    vi.spyOn(global, 'fetch').mockImplementation(async () => new Response(JSON.stringify({ limit: 500, days })));
}

afterEach(() => { vi.restoreAllMocks(); });

describe('MailCounts', () => {
    it('affiche 3 envoyés et 1 refusé aujourd’hui, à côté de la limite de 500', async () => {
        mockCounts({ sent: 3, refused: 1 });
        const { container } = render(<MailCounts refreshKey={0} />);
        expect(await screen.findByText('3 envoyés')).toBeTruthy();
        expect(screen.getByText('1 refusé')).toBeTruthy();
        expect(container.textContent).toContain('limite d’environ 500 mails par jour');
    });

    it('affiche les 30 jours, le plus récent en haut, et 0 pour un jour sans mail', async () => {
        mockCounts({ sent: 3, refused: 1 }, {} as never, { sent: 41, refused: 0 });
        render(<MailCounts refreshKey={0} />);
        const region = await screen.findByRole('region', { name: 'Mails des 30 derniers jours' });
        const rows = within(region).getAllByRole('row').slice(1).map(row => row.textContent);
        expect(rows).toHaveLength(30);
        expect(rows[0]).toMatch(/23\/12.*3 \/ 5001$/);
        expect(rows[1]).toMatch(/22\/12.*0 \/ 5000$/);
        expect(rows[2]).toMatch(/21\/12.*41 \/ 5000$/);
        expect(rows[29]).toMatch(/24\/11/);
    });

    it('dit que les mails abandonnés ne sont pas comptés', async () => {
        mockCounts();
        render(<MailCounts refreshKey={0} />);
        expect(await screen.findByText(/abandonnés et ne sont pas comptés/)).toBeTruthy();
        expect(screen.getByText('0 envoyé')).toBeTruthy();
    });

    describe('mail de test', () => {
        function mockTest(response: () => Response | Promise<Response>) {
            return vi.spyOn(global, 'fetch').mockImplementation(async input => String(input).endsWith('/test-mail')
                ? response()
                : new Response(JSON.stringify({ limit: 500, days: DAYS })));
        }
        const click = async () => {
            render(<MailCounts refreshKey={0} />);
            await screen.findByRole('table');
            fireEvent.click(screen.getByRole('button', { name: 'M’envoyer un mail de test' }));
        };

        it('accepté : adresse affichée, compteur relu, bouton bloqué pendant l’envoi', async () => {
            let answer: (r: Response) => void = () => {};
            const fetchSpy = mockTest(() => new Promise(resolve => { answer = resolve; }));
            await click();
            expect((screen.getByRole('button', { name: 'Envoi en cours…' }) as HTMLButtonElement).disabled).toBe(true);
            answer(new Response(JSON.stringify({ success: true, address: 'moi@croix-rouge.fr' })));
            expect(await screen.findByText(/Gmail a accepté le mail pour moi@croix-rouge\.fr/)).toBeTruthy();
            expect(fetchSpy).toHaveBeenCalledWith('/api/audit-logs/test-mail', { method: 'POST' });
            expect(fetchSpy.mock.calls.filter(([url]) => url === '/api/audit-logs/mail-counts')).toHaveLength(2);
        });

        it('refusé : la cause renvoyée par le serveur', async () => {
            mockTest(() => new Response(JSON.stringify({ error: 'authentification refusée (EAUTH 535)' }), { status: 502 }));
            await click();
            expect((await screen.findByRole('alert')).textContent).toContain('EAUTH 535');
        });

        it('réponse illisible ou réseau coupé : un message d’erreur', async () => {
            mockTest(() => { throw new Error('réseau'); });
            await click();
            expect((await screen.findByRole('alert')).textContent).toContain('Pas de réponse du serveur');
        });

        it('mode démo : n’annonce pas d’envoi', async () => {
            mockTest(() => new Response(JSON.stringify({ success: true, simulated: true })));
            await click();
            expect(await screen.findByText(/aucun mail n’a été envoyé/)).toBeTruthy();
        });
    });

    it('erreur de chargement : un message, sans tableau', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        vi.spyOn(global, 'fetch').mockResolvedValue(new Response('{}', { status: 500 }));
        render(<MailCounts refreshKey={0} />);
        expect(await screen.findByText(/n’a pas pu être chargé/)).toBeTruthy();
        expect(screen.queryByRole('table')).toBeNull();
    });
});
