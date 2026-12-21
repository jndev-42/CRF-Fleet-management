import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import EditVehicleModal from '@/components/vehicle/modals/EditVehicleModal';
import type { Vehicle } from '@/app/vehicles/[id]/types';

const mockVehicle: Vehicle = {
    id: 'veh-1',
    name: 'VL186',
    type: 'VL',
    plate: 'HJ-269-FE',
    status: 'AVAILABLE',
    parkingSpot: 'Place A-1',
    fuelLevel: 80,
    mileage: 12000,
    hasDSA: true,
    desinfTracking: true,
    desinfIntervalMonths: 3,
    notes: 'Note initiale',
    vin: 'VF11234567890',
    connection: null,
    ulId: 'ul-paris-18',
    fuelType: 'Essence',
    transmission: 'Manuelle',
    maxFuelCapacity: 50,
    maxBatteryCapacityKwh: null,
    lastDesinfDate: null,
    nextDesinfMaxDate: null,
    firstRegistrationDate: '2022-01-15',
    revisionKmInterval: 15000,
    revisionYearInterval: 1,
    trips: [],
};

function getUrl(input: string | URL | Request): string {
    if (typeof input === 'string') return input;
    if ('url' in input && typeof input.url === 'string') return input.url;
    if ('href' in input && typeof input.href === 'string') return input.href;
    return String(input);
}

function mockFetch(handler: (input: string | URL | Request, init?: RequestInit) => Promise<Response>) {
    const mock = vi.fn().mockImplementation(handler);
    vi.spyOn(global, 'fetch').mockImplementation(mock);
    if (typeof window !== 'undefined') {
        vi.spyOn(window, 'fetch').mockImplementation(mock);
    }
    return mock;
}

beforeEach(() => {
    vi.restoreAllMocks();
});

describe('EditVehicleModal Component', () => {
    it('does not render when isOpen is false', () => {
        const { container } = render(
            <EditVehicleModal
                isOpen={false}
                onClose={vi.fn()}
                onSuccess={vi.fn()}
                vehicle={mockVehicle}
            />
        );
        expect(container.firstChild).toBeNull();
    });

    it('renders form pre-populated with vehicle values when open', async () => {
        mockFetch(async (input: string | URL | Request) => {
            const urlStr = getUrl(input);
            if (urlStr.includes('/api/ul')) {
                return {
                    ok: true,
                    json: async () => ({ uls: [{ id: 'ul-paris-18', defaultParkingSpots: ['Place A-1'] }] }),
                } as Response;
            }
            return { ok: true, json: async () => ({}) } as Response;
        });

        render(
            <EditVehicleModal
                isOpen={true}
                onClose={vi.fn()}
                onSuccess={vi.fn()}
                vehicle={mockVehicle}
            />
        );

        expect(await screen.findByText('✏️ Éditer le véhicule')).toBeTruthy();

        expect(screen.getByDisplayValue('VL186')).toBeTruthy();
        expect(screen.getByDisplayValue('HJ-269-FE')).toBeTruthy();
        // Le VIN n'est plus éditable ici : il est propriété exclusive du flux de connexion du véhicule.
        expect(screen.queryByDisplayValue('VF11234567890')).toBeNull();
    });

    it('submits updated values and calls onSuccess', async () => {
        const handleSuccess = vi.fn();
        const handleClose = vi.fn();

        mockFetch(async (input: string | URL | Request, init?: RequestInit) => {
            const urlStr = getUrl(input);
            const method = init?.method || (typeof input === 'object' && 'method' in input ? (input as Request).method : 'GET');
            if (urlStr.includes('/api/ul')) {
                return {
                    ok: true,
                    json: async () => ({ uls: [{ id: 'ul-paris-18', defaultParkingSpots: ['Place A-1'] }] }),
                } as Response;
            }
            if (urlStr.includes('/api/vehicles/') && String(method).toUpperCase() === 'PATCH') {
                return {
                    ok: true,
                    json: async () => ({ name: 'VL186-MOD', plate: 'AB-999-CD' }),
                } as Response;
            }
            return { ok: true, json: async () => ({}) } as Response;
        });

        render(
            <EditVehicleModal
                isOpen={true}
                onClose={handleClose}
                onSuccess={handleSuccess}
                vehicle={mockVehicle}
            />
        );

        const nameInput = await screen.findByDisplayValue('VL186');
        fireEvent.change(nameInput, { target: { value: 'VL186-MOD' } });
        expect(await screen.findByDisplayValue('VL186-MOD')).toBeTruthy();

        const submitBtn = screen.getByRole('button', { name: 'Enregistrer les modifications' });
        fireEvent.click(submitBtn);

        await waitFor(() => {
            expect(handleSuccess).toHaveBeenCalledWith(expect.objectContaining({
                name: 'VL186-MOD',
            }));
            expect(handleClose).toHaveBeenCalled();
        });
    });

    it('envoie la boîte de vitesses sélectionnée dans le payload PATCH', async () => {
        let patchBody: Record<string, unknown> = {};

        mockFetch(async (input: string | URL | Request, init?: RequestInit) => {
            const urlStr = getUrl(input);
            const method = init?.method || (typeof input === 'object' && 'method' in input ? (input as Request).method : 'GET');
            if (urlStr.includes('/api/ul')) {
                return {
                    ok: true,
                    json: async () => ({ uls: [{ id: 'ul-paris-18', defaultParkingSpots: ['Place A-1'] }] }),
                } as Response;
            }
            if (urlStr.includes('/api/vehicles/') && String(method).toUpperCase() === 'PATCH') {
                patchBody = JSON.parse(String(init?.body ?? '{}'));
                return { ok: true, json: async () => ({ name: 'VL186' }) } as Response;
            }
            return { ok: true, json: async () => ({}) } as Response;
        });

        render(
            <EditVehicleModal
                isOpen={true}
                onClose={vi.fn()}
                onSuccess={vi.fn()}
                vehicle={mockVehicle}
            />
        );

        const select = await screen.findByDisplayValue('Manuelle');
        fireEvent.change(select, { target: { value: 'Automatique' } });
        expect(await screen.findByDisplayValue('Automatique')).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: 'Enregistrer les modifications' }));

        await waitFor(() => {
            expect(patchBody.transmission).toBe('Automatique');
        });
    });

    it('affiche le sélecteur de périodicité de désinfection pour un VPSP uniquement et envoie la valeur', async () => {
        let patchBody: Record<string, unknown> = {};
        mockFetch(async (input: string | URL | Request, init?: RequestInit) => {
            const urlStr = getUrl(input);
            const method = String(init?.method || 'GET').toUpperCase();
            if (urlStr.includes('/api/ul')) {
                return { ok: true, json: async () => ({ uls: [] }) } as Response;
            }
            if (urlStr.includes('/api/vehicles/') && method === 'PATCH') {
                patchBody = JSON.parse(String(init?.body ?? '{}'));
                return { ok: true, json: async () => ({ name: 'VPSP01' }) } as Response;
            }
            return { ok: true, json: async () => ({}) } as Response;
        });

        // VL : pas de sélecteur
        const { unmount } = render(
            <EditVehicleModal isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} vehicle={mockVehicle} />
        );
        await screen.findByText('✏️ Éditer le véhicule');
        expect(screen.queryByLabelText('Désinfection tous les…')).toBeNull();
        unmount();

        // VPSP : sélecteur présélectionné sur la valeur enregistrée
        render(
            <EditVehicleModal
                isOpen={true}
                onClose={vi.fn()}
                onSuccess={vi.fn()}
                vehicle={{ ...mockVehicle, type: 'VPSP', desinfIntervalMonths: 2 }}
            />
        );
        const select = await screen.findByLabelText('Désinfection tous les…') as HTMLSelectElement;
        expect(select.value).toBe('2');
        fireEvent.change(select, { target: { value: '1' } });

        fireEvent.click(screen.getByRole('button', { name: 'Enregistrer les modifications' }));
        await waitFor(() => {
            expect(patchBody.desinfIntervalMonths).toBe(1);
        });
    });

    it('VPSP : affiche la périodicité ET la case de désinfection à chaque retour, cochée → desinfOnReturn: true', async () => {
        let patchBody: Record<string, unknown> = {};
        mockFetch(async (input: string | URL | Request, init?: RequestInit) => {
            const urlStr = getUrl(input);
            const method = String(init?.method || 'GET').toUpperCase();
            if (urlStr.includes('/api/ul')) return { ok: true, json: async () => ({ uls: [] }) } as Response;
            if (urlStr.includes('/api/vehicles/') && method === 'PATCH') {
                patchBody = JSON.parse(String(init?.body ?? '{}'));
                return { ok: true, json: async () => ({ name: 'VPSP01' }) } as Response;
            }
            return { ok: true, json: async () => ({}) } as Response;
        });

        render(
            <EditVehicleModal
                isOpen={true}
                onClose={vi.fn()}
                onSuccess={vi.fn()}
                vehicle={{ ...mockVehicle, type: 'VPSP', desinfTracking: true, desinfOnReturn: false }}
            />
        );
        await screen.findByLabelText('Désinfection tous les…');
        const checkbox = screen.getByLabelText(/Activer le suivi de la désinfection/) as HTMLInputElement;
        expect(checkbox.checked).toBe(false);
        expect(screen.getByText(/en plus de la désinfection périodique/)).toBeTruthy();
        fireEvent.click(checkbox);

        fireEvent.click(screen.getByRole('button', { name: 'Enregistrer les modifications' }));
        await waitFor(() => {
            expect(patchBody.desinfOnReturn).toBe(true);
        });
        // desinfTracking d'un VPSP (lu par les alertes périodiques) n'est pas touché.
        expect(patchBody.desinfTracking).toBe(true);
    });

    it('non-VPSP : la case pilote toujours desinfTracking', async () => {
        let patchBody: Record<string, unknown> = {};
        mockFetch(async (input: string | URL | Request, init?: RequestInit) => {
            const urlStr = getUrl(input);
            const method = String(init?.method || 'GET').toUpperCase();
            if (urlStr.includes('/api/ul')) return { ok: true, json: async () => ({ uls: [] }) } as Response;
            if (urlStr.includes('/api/vehicles/') && method === 'PATCH') {
                patchBody = JSON.parse(String(init?.body ?? '{}'));
                return { ok: true, json: async () => ({ name: 'VL186' }) } as Response;
            }
            return { ok: true, json: async () => ({}) } as Response;
        });

        render(<EditVehicleModal isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} vehicle={mockVehicle} />);
        await screen.findByText('✏️ Éditer le véhicule');
        const checkbox = screen.getByLabelText(/Activer le suivi de la désinfection/) as HTMLInputElement;
        expect(checkbox.checked).toBe(true);
        fireEvent.click(checkbox);

        fireEvent.click(screen.getByRole('button', { name: 'Enregistrer les modifications' }));
        await waitFor(() => {
            expect(patchBody.desinfTracking).toBe(false);
        });
        expect(patchBody.desinfOnReturn).toBe(false);
    });

    it('retire un document après la modification, sous le nouveau nom du véhicule', async () => {
        const calls: Array<{ url: string; method: string }> = [];
        mockFetch(async (input: string | URL | Request, init?: RequestInit) => {
            const urlStr = getUrl(input);
            const method = String(init?.method || 'GET').toUpperCase();
            calls.push({ url: urlStr, method });
            if (urlStr.includes('/api/ul')) {
                return new Response(JSON.stringify({ uls: [] }), { status: 200 });
            }
            return new Response(JSON.stringify({}), { status: 200 });
        });
        const handleSuccess = vi.fn();

        render(
            <EditVehicleModal
                isOpen={true}
                onClose={vi.fn()}
                onSuccess={handleSuccess}
                vehicle={{ ...mockVehicle, documents: [{ id: 'doc-1', fileName: 'VPSP 182.pdf', size: 1024, createdAt: '2026-10-01T10:00:00.000Z' }] }}
            />
        );

        const nameInput = await screen.findByDisplayValue('VL186');
        fireEvent.change(nameInput, { target: { value: 'VL186-MOD' } });
        expect(screen.getByTestId('documents-status').textContent).toContain('VPSP 182.pdf');
        fireEvent.click(screen.getByRole('button', { name: 'Retirer VPSP 182.pdf' }));
        fireEvent.click(screen.getByRole('button', { name: 'Enregistrer les modifications' }));

        await waitFor(() => expect(handleSuccess).toHaveBeenCalled());
        const writes = calls.filter(c => c.method !== 'GET');
        expect(writes).toEqual([
            { url: '/api/vehicles/VL186', method: 'PATCH' },
            { url: '/api/vehicles/VL186-MOD/documents/doc-1', method: 'DELETE' },
        ]);
    });

    it("signale l'échec d'un document sans annuler la modification", async () => {
        const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => undefined);
        mockFetch(async (input: string | URL | Request) => {
            const urlStr = getUrl(input);
            if (urlStr.endsWith('/documents')) {
                return new Response(JSON.stringify({ error: 'Le fichier est trop volumineux (4 Mo maximum).' }), { status: 413 });
            }
            if (urlStr.includes('/api/ul')) {
                return new Response(JSON.stringify({ uls: [] }), { status: 200 });
            }
            return new Response(JSON.stringify({}), { status: 200 });
        });
        const handleSuccess = vi.fn();

        render(<EditVehicleModal isOpen={true} onClose={vi.fn()} onSuccess={handleSuccess} vehicle={mockVehicle} />);

        await screen.findByDisplayValue('VL186');
        fireEvent.change(screen.getByLabelText('Documents liés au véhicule (PDF, 4 Mo max chacun) — Optionnel'), {
            target: { files: [new File(['%PDF-1.7'], 'guide.pdf', { type: 'application/pdf' })] },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Enregistrer les modifications' }));

        await waitFor(() => expect(handleSuccess).toHaveBeenCalled());
        expect(alertSpy).toHaveBeenCalledWith('Véhicule modifié, problème sur les documents :\nguide.pdf : Le fichier est trop volumineux (4 Mo maximum).');
    });

    it('retire la photo après la modification, sous le nouveau nom du véhicule', async () => {
        const calls: Array<{ url: string; method: string }> = [];
        mockFetch(async (input: string | URL | Request, init?: RequestInit) => {
            const urlStr = getUrl(input);
            if (urlStr.includes('/api/ul')) {
                return new Response(JSON.stringify({ uls: [] }), { status: 200 });
            }
            calls.push({ url: urlStr, method: init?.method || 'GET' });
            return new Response(JSON.stringify({}), { status: 200 });
        });
        const handleSuccess = vi.fn();

        render(<EditVehicleModal isOpen={true} onClose={vi.fn()} onSuccess={handleSuccess} vehicle={{ ...mockVehicle, photoUpdatedAt: '2026-11-06T10:00:00.000Z' }} />);

        const name = await screen.findByDisplayValue('VL186');
        expect(screen.getByAltText('Photo actuelle du véhicule').getAttribute('src')).toBe('/api/vehicles/VL186/photo?v=2026-11-06T10%3A00%3A00.000Z');
        fireEvent.change(name, { target: { value: 'VL186-MOD' } });
        fireEvent.click(screen.getByRole('button', { name: /Retirer/ }));
        fireEvent.click(screen.getByRole('button', { name: 'Enregistrer les modifications' }));

        await waitFor(() => expect(handleSuccess).toHaveBeenCalled());
        expect(calls).toEqual([
            { url: '/api/vehicles/VL186', method: 'PATCH' },
            { url: '/api/vehicles/VL186-MOD/photo', method: 'DELETE' },
        ]);
    });

    it('attend la fin de la requête photo avant onSuccess, qui recharge le véhicule', async () => {
        let resolvePhoto: (response: Response) => void = () => undefined;
        const photoResponse = new Promise<Response>(resolve => { resolvePhoto = resolve; });
        const fetchMock = mockFetch(async (input: string | URL | Request) => {
            const urlStr = getUrl(input);
            if (urlStr.endsWith('/photo')) return photoResponse;
            if (urlStr.includes('/api/ul')) {
                return new Response(JSON.stringify({ uls: [] }), { status: 200 });
            }
            return new Response(JSON.stringify({}), { status: 200 });
        });
        const handleSuccess = vi.fn();

        render(<EditVehicleModal isOpen={true} onClose={vi.fn()} onSuccess={handleSuccess} vehicle={{ ...mockVehicle, photoUpdatedAt: '2026-11-06T10:00:00.000Z' }} />);

        await screen.findByDisplayValue('VL186');
        fireEvent.click(screen.getByRole('button', { name: /Retirer/ }));
        fireEvent.click(screen.getByRole('button', { name: 'Enregistrer les modifications' }));

        await waitFor(() => expect(fetchMock.mock.calls.some(c => getUrl(c[0]).endsWith('/photo'))).toBe(true));
        expect(handleSuccess).not.toHaveBeenCalled();

        resolvePhoto(new Response(JSON.stringify({ success: true }), { status: 200 }));
        await waitFor(() => expect(handleSuccess).toHaveBeenCalled());
    });

    it("signale l'échec de la photo sans annuler la modification", async () => {
        const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => undefined);
        mockFetch(async (input: string | URL | Request) => {
            const urlStr = getUrl(input);
            if (urlStr.endsWith('/photo')) {
                return new Response(JSON.stringify({ error: 'La photo est trop volumineuse (4 Mo maximum).' }), { status: 413 });
            }
            if (urlStr.includes('/api/ul')) {
                return new Response(JSON.stringify({ uls: [] }), { status: 200 });
            }
            return new Response(JSON.stringify({}), { status: 200 });
        });
        const handleSuccess = vi.fn();
        // jsdom n'implémente pas createObjectURL, utilisé par l'aperçu de PhotoPicker.
        URL.createObjectURL = vi.fn(() => 'blob:apercu');

        render(<EditVehicleModal isOpen={true} onClose={vi.fn()} onSuccess={handleSuccess} vehicle={mockVehicle} />);

        await screen.findByDisplayValue('VL186');
        const input = document.querySelector('input[accept="image/jpeg,image/png,image/webp"]') as HTMLInputElement;
        fireEvent.change(input, { target: { files: [new File(['x'], 'photo.jpg', { type: 'image/jpeg' })] } });
        await screen.findByAltText('Aperçu');
        fireEvent.click(screen.getByRole('button', { name: 'Enregistrer les modifications' }));

        await waitFor(() => expect(handleSuccess).toHaveBeenCalled());
        expect(alertSpy).toHaveBeenCalledWith('Véhicule modifié, photo non enregistrée : La photo est trop volumineuse (4 Mo maximum).');
    });

    it('displays error message when API returns error', async () => {
        mockFetch(async (input: string | URL | Request, init?: RequestInit) => {
            const urlStr = getUrl(input);
            const method = init?.method || (typeof input === 'object' && 'method' in input ? (input as Request).method : 'GET');
            if (urlStr.includes('/api/ul')) {
                return {
                    ok: true,
                    json: async () => ({ uls: [{ id: 'ul-paris-18', defaultParkingSpots: ['Place A-1'] }] }),
                } as Response;
            }
            if (urlStr.includes('/api/vehicles/') && String(method).toUpperCase() === 'PATCH') {
                return {
                    ok: false,
                    status: 400,
                    json: async () => ({ error: 'Un véhicule avec ce nom existe déjà.' }),
                } as Response;
            }
            return { ok: true, json: async () => ({}) } as Response;
        });

        render(
            <EditVehicleModal
                isOpen={true}
                onClose={vi.fn()}
                onSuccess={vi.fn()}
                vehicle={mockVehicle}
            />
        );

        const nameInput = await screen.findByDisplayValue('VL186');
        fireEvent.change(nameInput, { target: { value: 'VL186-MOD' } });
        expect(await screen.findByDisplayValue('VL186-MOD')).toBeTruthy();

        const submitBtn = screen.getByRole('button', { name: 'Enregistrer les modifications' });
        fireEvent.click(submitBtn);

        await waitFor(() => {
            expect(screen.getByText('Un véhicule avec ce nom existe déjà.')).toBeTruthy();
        });
    });

    describe('métadonnées enrichies', () => {
        function mockUlAndPatch() {
            return mockFetch(async (input: string | URL | Request) => {
                if (getUrl(input).includes('/api/ul')) {
                    return { ok: true, json: async () => ({ uls: [] }) } as Response;
                }
                return { ok: true, json: async () => ({}) } as Response;
            });
        }

        it('libelle le nom « Indicatif » et la date « Date de MEC (1ère immatriculation) »', async () => {
            mockUlAndPatch();
            render(<EditVehicleModal isOpen onClose={vi.fn()} onSuccess={vi.fn()} vehicle={mockVehicle} />);
            expect(await screen.findByText('Indicatif * (ex: VPSP 753)')).toBeTruthy();
            expect(screen.getByText('Date de MEC (1ère immatriculation)')).toBeTruthy();
            expect(screen.queryByText(/Nom du véhicule/)).toBeNull();
        });

        it('ramène une date de MEC horodatée à AAAA-MM-JJ dans le formulaire et le PATCH', async () => {
            const fetchMock = mockUlAndPatch();
            render(<EditVehicleModal isOpen onClose={vi.fn()} onSuccess={vi.fn()} vehicle={{ ...mockVehicle, firstRegistrationDate: '2022-01-15T00:00:00.000Z' }} />);
            await screen.findByDisplayValue('VL186');
            expect(screen.getByDisplayValue('2022-01-15')).toBeTruthy();
            fireEvent.click(screen.getByRole('button', { name: 'Enregistrer les modifications' }));
            await waitFor(() => {
                const patch = fetchMock.mock.calls.find(c => (c[1] as RequestInit)?.method === 'PATCH');
                expect(JSON.parse((patch![1] as RequestInit).body as string).firstRegistrationDate).toBe('2022-01-15');
            });
        });

        it("n'affiche jamais le N° Série BAUS pour un VL", async () => {
            mockUlAndPatch();
            render(<EditVehicleModal isOpen onClose={vi.fn()} onSuccess={vi.fn()} vehicle={{ ...mockVehicle, bausSerialNumber: 'X' }} />);
            await screen.findByDisplayValue('VL186');
            expect(screen.queryByLabelText('N° Série BAUS')).toBeNull();
        });

        it('pré-remplit et envoie les métadonnées d\'un VPSP, BAUS compris', async () => {
            const fetchMock = mockUlAndPatch();
            const vpsp: Vehicle = {
                ...mockVehicle, name: 'VPSP 753', type: 'VPSP',
                brand: 'Renault', model: 'Master', seats: 9, insurance: 'Tiers', bausSerialNumber: 'P04371-06',
            };
            render(<EditVehicleModal isOpen onClose={vi.fn()} onSuccess={vi.fn()} vehicle={vpsp} />);
            await screen.findByDisplayValue('VPSP 753');
            expect((screen.getByLabelText('N° Série BAUS') as HTMLInputElement).value).toBe('P04371-06');
            fireEvent.change(screen.getByLabelText('Assurance'), { target: { value: 'Tous risques' } });
            fireEvent.click(screen.getByRole('button', { name: 'Enregistrer les modifications' }));

            await waitFor(() => {
                const patch = fetchMock.mock.calls.find(c => (c[1] as RequestInit)?.method === 'PATCH');
                expect(patch).toBeTruthy();
                const body = JSON.parse((patch![1] as RequestInit).body as string);
                expect(body).toMatchObject({
                    type: 'VPSP', brand: 'Renault', model: 'Master', seats: 9,
                    insurance: 'Tous risques', bausSerialNumber: 'P04371-06',
                });
            });
        });

        it('envoie un BAUS nul quand le type passe de VPSP à VL', async () => {
            const fetchMock = mockUlAndPatch();
            const vpsp: Vehicle = { ...mockVehicle, name: 'VPSP 753', type: 'VPSP', bausSerialNumber: 'P04371-06' };
            render(<EditVehicleModal isOpen onClose={vi.fn()} onSuccess={vi.fn()} vehicle={vpsp} />);
            await screen.findByDisplayValue('VPSP 753');
            const typeSelect = screen.getByText('Type *').parentElement!.querySelector('select') as HTMLSelectElement;
            fireEvent.change(typeSelect, { target: { value: 'VL' } });
            expect(screen.queryByLabelText('N° Série BAUS')).toBeNull();
            fireEvent.click(screen.getByRole('button', { name: 'Enregistrer les modifications' }));

            await waitFor(() => {
                const patch = fetchMock.mock.calls.find(c => (c[1] as RequestInit)?.method === 'PATCH');
                const body = JSON.parse((patch![1] as RequestInit).body as string);
                expect(body.type).toBe('VL');
                expect(body.bausSerialNumber).toBeNull();
            });
        });
    });
});
