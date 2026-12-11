import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockPush = vi.fn();
vi.mock('next/navigation', () => ({
    useRouter: () => ({ push: mockPush }),
}));

vi.mock('next-auth/react', () => ({
    useSession: vi.fn(),
}));

import MissionPhotosPage from '@/app/missions/photos/page';
import { useSession } from 'next-auth/react';

const mockUseSession = vi.mocked(useSession);
const FOLDER = 'mission-com-photos/paris-18/marathon-20261012-080000-a1b2';

function mockSession(roles: string[]) {
    mockUseSession.mockReturnValue({
        status: 'authenticated',
        data: { user: { roles, ulId: 'ul-paris-18', availableULs: [{ id: 'ul-paris-18', name: 'Paris 18', isHome: true }] } },
    } as never);
}

const POST = {
    id: 'mr-1',
    mission_name: 'Marathon de Paris',
    mission_type: 'DPS',
    mission_date: '2026-10-12',
    start_time: '08:00',
    end_time: '14:30',
    folder_id: FOLDER,
    photo_count: 2,
};

let fetchSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
    vi.restoreAllMocks();
    mockPush.mockReset();
    fetchSpy = vi.spyOn(global, 'fetch').mockImplementation((input: string | URL | Request) => {
        const url = typeof input === 'string' ? input : String(input);
        if (url.startsWith('/api/missions/photos')) {
            return Promise.resolve(new Response(JSON.stringify({ posts: [POST], total: 1, page: 1, limit: 20 }), { status: 200 }));
        }
        if (url.startsWith('/api/media/photos')) {
            return Promise.resolve(new Response(JSON.stringify({ photos: [
                { id: `${FOLDER}/0a1b2c3d-photo-1.jpg`, name: 'photo-1.jpg', mimeType: 'image/jpeg' },
                { id: `${FOLDER}/1b2c3d4e-rapport.pdf`, name: 'rapport.pdf', mimeType: 'application/pdf' },
            ] }), { status: 200 }));
        }
        return Promise.resolve(new Response('{}', { status: 404 }));
    });
});

describe('Missions › Photos', () => {
    it('redirige un compte sans accès', async () => {
        mockSession(['CI/RPAPS']);
        render(<MissionPhotosPage />);
        await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/vehicles'));
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('liste les postes avec nom, date, horaires et nombre de photos', async () => {
        mockSession(['RESP_COMMUNICATION']);
        render(<MissionPhotosPage />);
        expect(await screen.findByText('Marathon de Paris')).toBeTruthy();
        expect(screen.getByText(/lundi 12 octobre 2026/)).toBeTruthy();
        expect(screen.getByText(/08:00 – 14:30/)).toBeTruthy();
        expect(screen.getByText('2 photos')).toBeTruthy();
    });

    it('transmet la période à l\'API et revient en page 1', async () => {
        mockSession(['RESP_COMMUNICATION']);
        render(<MissionPhotosPage />);
        await screen.findByText('Marathon de Paris');
        fireEvent.change(screen.getByLabelText('Du'), { target: { value: '2026-10-01' } });
        await waitFor(() => expect(fetchSpy).toHaveBeenCalledWith(
            expect.stringContaining('from=2026-10-01'), expect.anything(),
        ));
        expect(String(fetchSpy.mock.calls.at(-1)?.[0])).toContain('page=1');
    });

    it('ouvre la galerie : images seules, lien de téléchargement, archive', async () => {
        mockSession(['RESP_COMMUNICATION']);
        render(<MissionPhotosPage />);
        fireEvent.click(await screen.findByText('Marathon de Paris'));
        const download = await screen.findByLabelText('Télécharger photo-1.jpg');
        expect(download.getAttribute('download')).toBe('photo-1.jpg');
        expect(download.getAttribute('href')).toContain('/api/media/file?key=');
        expect(screen.queryByLabelText('Télécharger rapport.pdf')).toBeNull();
        expect(screen.getByRole('button', { name: /Tout télécharger \(1\)/ })).toBeTruthy();
    });
});
