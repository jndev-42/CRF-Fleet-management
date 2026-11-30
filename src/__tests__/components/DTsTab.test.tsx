import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import DTsTab from '@/components/admin/DTsTab';

type Dt = { id: string; name: string; slug: string; ulCount: number };
let dts: Dt[];

function getUrl(input: string | URL | Request): string {
    return typeof input === 'string' ? input : String((input as Request).url ?? input);
}

function mockFetch(overrides: Record<string, () => Response> = {}) {
    const mock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
        const key = `${init?.method ?? 'GET'} ${getUrl(input)}`;
        if (overrides[key]) return overrides[key]();
        if (key === 'GET /api/dt') return new Response(JSON.stringify({ dts }), { status: 200 });
        return new Response(JSON.stringify({ success: true }), { status: 200 });
    });
    vi.spyOn(global, 'fetch').mockImplementation(mock as typeof fetch);
    return mock;
}

beforeEach(() => {
    dts = [
        { id: 'dt-dt-75', name: 'DT 75', slug: 'dt-75', ulCount: 3 },
        { id: 'dt-dt-92', name: 'DT 92', slug: 'dt-92', ulCount: 0 },
    ];
    vi.spyOn(window, 'confirm').mockReturnValue(true);
});
afterEach(() => vi.restoreAllMocks());

describe('DTsTab', () => {
    it('liste les DT avec leur nombre d\'UL', async () => {
        mockFetch();
        render(<DTsTab showToast={vi.fn()} />);
        expect(await screen.findByText('DT 75')).toBeTruthy();
        expect(screen.getByText('3 UL')).toBeTruthy();
    });

    it('crée une DT : POST avec le nom saisi, toast de succès', async () => {
        const fetchMock = mockFetch();
        const showToast = vi.fn();
        render(<DTsTab showToast={showToast} />);
        await screen.findByText('DT 75');

        fireEvent.change(screen.getByLabelText('Nom de la nouvelle DT'), { target: { value: ' DT 92 ' } });
        fireEvent.click(screen.getByRole('button', { name: 'Créer' }));

        await waitFor(() => {
            const call = fetchMock.mock.calls.find(c => (c[1] as RequestInit | undefined)?.method === 'POST');
            expect(call).toBeTruthy();
            expect(JSON.parse((call![1] as RequestInit).body as string)).toEqual({ name: 'DT 92' });
        });
        await waitFor(() => expect(showToast).toHaveBeenCalledWith('DT « DT 92 » créée'));
    });

    it('renomme une DT : PATCH sur son id', async () => {
        const fetchMock = mockFetch();
        render(<DTsTab showToast={vi.fn()} />);
        await screen.findByText('DT 75');

        fireEvent.click(screen.getByRole('button', { name: 'Renommer DT 75' }));
        fireEvent.change(screen.getByLabelText('Nouveau nom de DT 75'), { target: { value: 'DT Paris' } });
        fireEvent.click(screen.getByRole('button', { name: 'Valider le nom' }));

        await waitFor(() => {
            const call = fetchMock.mock.calls.find(c => (c[1] as RequestInit | undefined)?.method === 'PATCH');
            expect(getUrl(call![0])).toBe('/api/dt/dt-dt-75');
            expect(JSON.parse((call![1] as RequestInit).body as string)).toEqual({ name: 'DT Paris' });
        });
    });

    it('désactive la suppression d\'une DT qui a des UL, avec une explication', async () => {
        mockFetch();
        render(<DTsTab showToast={vi.fn()} />);
        await screen.findByText('DT 75');
        const button = screen.getByRole('button', { name: 'Supprimer DT 75' }) as HTMLButtonElement;
        expect(button.disabled).toBe(true);
        expect(button.title).toMatch(/Détachez/);
        expect((screen.getByRole('button', { name: 'Supprimer DT 92' }) as HTMLButtonElement).disabled).toBe(false);
    });

    it('supprime une DT vide après confirmation, et remonte un refus du serveur', async () => {
        const showToast = vi.fn();
        mockFetch({ 'DELETE /api/dt/dt-dt-92': () => new Response(JSON.stringify({ error: 'Cette DT a encore des UL rattachées' }), { status: 409 }) });
        render(<DTsTab showToast={showToast} />);
        await screen.findByText('DT 92');

        fireEvent.click(screen.getByRole('button', { name: 'Supprimer DT 92' }));
        await waitFor(() => expect(showToast).toHaveBeenCalledWith('Cette DT a encore des UL rattachées', 'error'));
        expect(screen.getByText('DT 92')).toBeTruthy();
    });

    it('n\'appelle pas l\'API si l\'on annule la confirmation', async () => {
        const fetchMock = mockFetch();
        vi.spyOn(window, 'confirm').mockReturnValue(false);
        render(<DTsTab showToast={vi.fn()} />);
        await screen.findByText('DT 92');
        fireEvent.click(screen.getByRole('button', { name: 'Supprimer DT 92' }));
        expect(fetchMock.mock.calls.some(c => (c[1] as RequestInit | undefined)?.method === 'DELETE')).toBe(false);
    });
});
