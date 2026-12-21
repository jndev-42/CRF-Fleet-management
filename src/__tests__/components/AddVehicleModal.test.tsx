import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('@/lib/contexts/ULContext', () => ({
    useUL: () => ({ activeUL: { id: 'ul-paris-18', name: 'Paris 18' } }),
}));

import AddVehicleModal from '@/components/vehicle/modals/AddVehicleModal';

function getUrl(input: string | URL | Request): string {
    if (typeof input === 'string') return input;
    if ('url' in input && typeof input.url === 'string') return input.url;
    return String(input);
}

async function defaultFetchHandler(input: string | URL | Request, init?: RequestInit): Promise<Response> {
    const url = getUrl(input);
    if (url.includes('/api/ul')) {
        return new Response(JSON.stringify({ uls: [{ id: 'ul-paris-18', defaultParkingSpots: ['Place A-1', 'Place A-2'] }] }), { status: 200 });
    }
    if (url.includes('/api/vehicles') && init?.method === 'POST') {
        return new Response(JSON.stringify({ id: 'VL999' }), { status: 200 });
    }
    return new Response(JSON.stringify({}), { status: 200 });
}

function mockFetch(handler = defaultFetchHandler) {
    const mock = vi.fn().mockImplementation(handler);
    vi.spyOn(global, 'fetch').mockImplementation(mock as typeof fetch);
    return mock;
}

function fieldInput(labelText: string): HTMLInputElement {
    return screen.getByText(labelText).parentElement!.querySelector('input') as HTMLInputElement;
}

function fieldSelect(labelText: string): HTMLSelectElement {
    return screen.getByText(labelText).parentElement!.querySelector('select') as HTMLSelectElement;
}

function fillRequiredFields() {
    fireEvent.change(fieldInput('Indicatif * (ex: VPSP 753)'), { target: { value: 'VL999' } });
    fireEvent.change(fieldInput('Immatriculation *'), { target: { value: 'AB-123-CD' } });
    fireEvent.change(fieldInput('Date de MEC (1ère immatriculation) *'), { target: { value: '2022-01-15' } });
    fireEvent.change(fieldInput('Intervalle révision (km) *'), { target: { value: '15000' } });
    fireEvent.change(fieldInput('Intervalle révision (années) *'), { target: { value: '1' } });
}

beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(window, 'alert').mockImplementation(() => undefined);
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe('AddVehicleModal', () => {
    it('ne rend rien si isOpen est false', () => {
        const { container } = render(<AddVehicleModal isOpen={false} onClose={vi.fn()} onSuccess={vi.fn()} />);
        expect(container.firstChild).toBeNull();
    });

    it('pré-remplit l\'emplacement de stationnement avec le premier emplacement par défaut de l\'UL', async () => {
        mockFetch();
        render(<AddVehicleModal isOpen onClose={vi.fn()} onSuccess={vi.fn()} />);

        await waitFor(() => expect(fieldSelect('Lieu de stationnement habituel *').value).toBe('Place A-1'));
    });

    it('crée un véhicule (happy path)', async () => {
        const fetchMock = mockFetch();
        const onSuccess = vi.fn();
        render(<AddVehicleModal isOpen onClose={vi.fn()} onSuccess={onSuccess} />);

        await waitFor(() => expect(fieldSelect('Lieu de stationnement habituel *').value).toBe('Place A-1'));
        fillRequiredFields();
        fireEvent.click(screen.getByRole('button', { name: 'Créer le véhicule' }));

        await waitFor(() => expect(onSuccess).toHaveBeenCalled());
        const postCall = fetchMock.mock.calls.find(c => getUrl(c[0]) === '/api/vehicles' && (c[1] as RequestInit)?.method === 'POST');
        expect(postCall).toBeTruthy();
        const body = JSON.parse((postCall![1] as RequestInit).body as string);
        expect(body.name).toBe('VL999');
        expect(body.plate).toBe('AB-123-CD');
        expect(body.parkingSpot).toBe('Place A-1');
    });

    it('propose la périodicité de désinfection uniquement pour un VPSP et l\'envoie à la création', async () => {
        const fetchMock = mockFetch();
        render(<AddVehicleModal isOpen onClose={vi.fn()} onSuccess={vi.fn()} />);

        await waitFor(() => expect(fieldSelect('Lieu de stationnement habituel *').value).toBe('Place A-1'));
        expect(screen.queryByText('Désinfection tous les…')).toBeNull();

        fireEvent.change(fieldSelect('Type *'), { target: { value: 'VPSP' } });
        fireEvent.change(fieldSelect('Désinfection tous les…'), { target: { value: '1' } });
        fillRequiredFields();
        fireEvent.click(screen.getByRole('button', { name: 'Créer le véhicule' }));

        await waitFor(() => {
            const postCall = fetchMock.mock.calls.find(c => (c[1] as RequestInit)?.method === 'POST');
            expect(postCall).toBeTruthy();
            const body = JSON.parse((postCall![1] as RequestInit).body as string);
            expect(body.desinfIntervalMonths).toBe(1);
        });
    });

    it('VPSP : affiche la périodicité et la case de désinfection à chaque retour, cochée → desinfOnReturn: true', async () => {
        const fetchMock = mockFetch();
        render(<AddVehicleModal isOpen onClose={vi.fn()} onSuccess={vi.fn()} />);
        await waitFor(() => expect(fieldSelect('Lieu de stationnement habituel *').value).toBe('Place A-1'));

        fireEvent.change(fieldSelect('Type *'), { target: { value: 'VPSP' } });
        expect(screen.getByText('Désinfection tous les…')).toBeTruthy();
        expect(screen.getByText(/en plus de la désinfection périodique/)).toBeTruthy();
        fireEvent.click(screen.getByLabelText(/Activer le suivi de la désinfection/));
        fillRequiredFields();
        fireEvent.click(screen.getByRole('button', { name: 'Créer le véhicule' }));

        await waitFor(() => {
            const postCall = fetchMock.mock.calls.find(c => (c[1] as RequestInit)?.method === 'POST');
            expect(postCall).toBeTruthy();
            const body = JSON.parse((postCall![1] as RequestInit).body as string);
            expect(body.desinfOnReturn).toBe(true);
            expect(body.desinfTracking).toBe(false);
        });
    });

    it('non-VPSP : la case pilote desinfTracking, desinfOnReturn reste false', async () => {
        const fetchMock = mockFetch();
        render(<AddVehicleModal isOpen onClose={vi.fn()} onSuccess={vi.fn()} />);
        await waitFor(() => expect(fieldSelect('Lieu de stationnement habituel *').value).toBe('Place A-1'));

        expect(screen.queryByText(/en plus de la désinfection périodique/)).toBeNull();
        fireEvent.click(screen.getByLabelText(/Activer le suivi de la désinfection/));
        fillRequiredFields();
        fireEvent.click(screen.getByRole('button', { name: 'Créer le véhicule' }));

        await waitFor(() => {
            const postCall = fetchMock.mock.calls.find(c => (c[1] as RequestInit)?.method === 'POST');
            expect(postCall).toBeTruthy();
            const body = JSON.parse((postCall![1] as RequestInit).body as string);
            expect(body.desinfTracking).toBe(true);
            expect(body.desinfOnReturn).toBe(false);
        });
    });

    it('utilise l\'emplacement personnalisé quand "Autre" est sélectionné', async () => {
        const fetchMock = mockFetch();
        render(<AddVehicleModal isOpen onClose={vi.fn()} onSuccess={vi.fn()} />);

        await waitFor(() => expect(fieldSelect('Lieu de stationnement habituel *').value).toBe('Place A-1'));
        fillRequiredFields();
        fireEvent.change(fieldSelect('Lieu de stationnement habituel *'), { target: { value: 'Autre' } });
        fireEvent.change(screen.getByPlaceholderText('Précisez la place...'), { target: { value: 'Garage souterrain' } });
        fireEvent.click(screen.getByRole('button', { name: 'Créer le véhicule' }));

        await waitFor(() => {
            const postCall = fetchMock.mock.calls.find(c => (c[1] as RequestInit)?.method === 'POST');
            const body = JSON.parse((postCall![1] as RequestInit).body as string);
            expect(body.parkingSpot).toBe('Garage souterrain');
        });
    });

    it('affiche une erreur si l\'API échoue', async () => {
        mockFetch(async (input, init) => {
            const url = getUrl(input);
            if (url.includes('/api/vehicles') && init?.method === 'POST') {
                return new Response(JSON.stringify({ error: 'Immatriculation déjà utilisée' }), { status: 400 });
            }
            return defaultFetchHandler(input, init);
        });
        render(<AddVehicleModal isOpen onClose={vi.fn()} onSuccess={vi.fn()} />);

        await waitFor(() => expect(fieldSelect('Lieu de stationnement habituel *').value).toBe('Place A-1'));
        fillRequiredFields();
        fireEvent.click(screen.getByRole('button', { name: 'Créer le véhicule' }));

        await waitFor(() => expect(window.alert).toHaveBeenCalledWith('Immatriculation déjà utilisée'));
    });

    it('envoie les documents PDF après la création, sous le nom du véhicule créé', async () => {
        const fetchMock = mockFetch(async (input, init) => {
            const url = getUrl(input);
            if (url === '/api/vehicles' && init?.method === 'POST') {
                return new Response(JSON.stringify({ id: 'uuid', name: 'VL999' }), { status: 201 });
            }
            return defaultFetchHandler(input, init);
        });
        const onSuccess = vi.fn();
        render(<AddVehicleModal isOpen onClose={vi.fn()} onSuccess={onSuccess} />);
        await waitFor(() => expect(fieldSelect('Lieu de stationnement habituel *').value).toBe('Place A-1'));
        fillRequiredFields();
        fireEvent.change(screen.getByLabelText('Documents liés au véhicule (PDF, 4 Mo max chacun) — Optionnel'), {
            target: { files: [new File(['%PDF-1.7'], 'VPSP 182.pdf', { type: 'application/pdf' })] },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Créer le véhicule' }));

        await waitFor(() => expect(onSuccess).toHaveBeenCalled());
        const urls = fetchMock.mock.calls.filter(c => (c[1] as RequestInit)?.method === 'POST').map(c => getUrl(c[0]));
        expect(urls).toEqual(['/api/vehicles', '/api/vehicles/VL999/documents']);
        expect(window.alert).not.toHaveBeenCalled();
    });

    it('conserve le véhicule créé si un document est refusé, et le signale', async () => {
        mockFetch(async (input, init) => {
            const url = getUrl(input);
            if (url.endsWith('/documents')) {
                return new Response(JSON.stringify({ error: 'Le fichier doit être un PDF.' }), { status: 400 });
            }
            return defaultFetchHandler(input, init);
        });
        const onSuccess = vi.fn();
        render(<AddVehicleModal isOpen onClose={vi.fn()} onSuccess={onSuccess} />);
        await waitFor(() => expect(fieldSelect('Lieu de stationnement habituel *').value).toBe('Place A-1'));
        fillRequiredFields();
        fireEvent.change(screen.getByLabelText('Documents liés au véhicule (PDF, 4 Mo max chacun) — Optionnel'), {
            target: { files: [new File(['x'], 'faux.pdf', { type: 'application/pdf' })] },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Créer le véhicule' }));

        await waitFor(() => expect(onSuccess).toHaveBeenCalled());
        expect(window.alert).toHaveBeenCalledWith(expect.stringContaining('Véhicule créé, document(s) non enregistré(s) :\nfaux.pdf : Le fichier doit être un PDF.'));
    });

    it("n'envoie pas les documents d'une création précédente après fermeture puis réouverture", async () => {
        const fetchMock = mockFetch();
        const onSuccess = vi.fn();
        const { rerender } = render(<AddVehicleModal isOpen onClose={vi.fn()} onSuccess={onSuccess} />);
        await waitFor(() => expect(fieldSelect('Lieu de stationnement habituel *').value).toBe('Place A-1'));
        fireEvent.change(screen.getByLabelText('Documents liés au véhicule (PDF, 4 Mo max chacun) — Optionnel'), {
            target: { files: [new File(['%PDF-1.7'], 'VPSP 182.pdf', { type: 'application/pdf' })] },
        });

        rerender(<AddVehicleModal isOpen={false} onClose={vi.fn()} onSuccess={onSuccess} />);
        rerender(<AddVehicleModal isOpen onClose={vi.fn()} onSuccess={onSuccess} />);
        await waitFor(() => expect(screen.getByTestId('documents-status').textContent).toContain('Aucun document joint'));

        fillRequiredFields();
        fireEvent.click(screen.getByRole('button', { name: 'Créer le véhicule' }));
        await waitFor(() => expect(onSuccess).toHaveBeenCalled());
        expect(fetchMock.mock.calls.some(c => getUrl(c[0]).endsWith('/documents'))).toBe(false);
    });

    describe('photo', () => {
        async function choosePhoto() {
            // jsdom n'implémente pas createObjectURL, utilisé par l'aperçu de PhotoPicker.
            URL.createObjectURL = vi.fn(() => 'blob:apercu');
            await waitFor(() => expect(fieldSelect('Lieu de stationnement habituel *').value).toBe('Place A-1'));
            const input = document.querySelector('input[accept="image/jpeg,image/png,image/webp"]') as HTMLInputElement;
            fireEvent.change(input, { target: { files: [new File(['x'], 'photo.jpg', { type: 'image/jpeg' })] } });
            await screen.findByAltText('Aperçu');
        }

        it('part après la création, sous le nom du véhicule créé, jamais dans le JSON', async () => {
            const fetchMock = mockFetch(async (input, init) => {
                if (getUrl(input) === '/api/vehicles' && init?.method === 'POST') {
                    return new Response(JSON.stringify({ id: 'uuid', name: 'VL999' }), { status: 201 });
                }
                return defaultFetchHandler(input, init);
            });
            const onSuccess = vi.fn();
            render(<AddVehicleModal isOpen onClose={vi.fn()} onSuccess={onSuccess} />);
            await choosePhoto();
            fillRequiredFields();
            fireEvent.click(screen.getByRole('button', { name: 'Créer le véhicule' }));

            await waitFor(() => expect(onSuccess).toHaveBeenCalled());
            const posts = fetchMock.mock.calls.filter(c => (c[1] as RequestInit)?.method === 'POST');
            expect(posts.map(c => getUrl(c[0]))).toEqual(['/api/vehicles', '/api/vehicles/VL999/photo']);
            expect(String((posts[0][1] as RequestInit).body)).not.toContain('photo');
            expect((posts[1][1] as RequestInit).body).toBeInstanceOf(FormData);
            expect(window.alert).not.toHaveBeenCalled();
        });

        it('conserve le véhicule créé si la photo est refusée, et le signale', async () => {
            mockFetch(async (input, init) => {
                if (getUrl(input).endsWith('/photo')) {
                    return new Response(JSON.stringify({ error: 'La photo doit être au format JPEG, PNG ou WebP.' }), { status: 400 });
                }
                return defaultFetchHandler(input, init);
            });
            const onSuccess = vi.fn();
            render(<AddVehicleModal isOpen onClose={vi.fn()} onSuccess={onSuccess} />);
            await choosePhoto();
            fillRequiredFields();
            fireEvent.click(screen.getByRole('button', { name: 'Créer le véhicule' }));

            await waitFor(() => expect(onSuccess).toHaveBeenCalled());
            expect(window.alert).toHaveBeenCalledWith(expect.stringContaining('Véhicule créé, photo non enregistrée : La photo doit être au format JPEG, PNG ou WebP.'));
        });

        it("n'envoie pas la photo d'une création précédente après fermeture puis réouverture", async () => {
            const fetchMock = mockFetch();
            const onSuccess = vi.fn();
            const { rerender } = render(<AddVehicleModal isOpen onClose={vi.fn()} onSuccess={onSuccess} />);
            await choosePhoto();

            rerender(<AddVehicleModal isOpen={false} onClose={vi.fn()} onSuccess={onSuccess} />);
            rerender(<AddVehicleModal isOpen onClose={vi.fn()} onSuccess={onSuccess} />);
            await waitFor(() => expect(screen.getByTestId('photo-status').textContent).toContain('Aucune photo'));

            fillRequiredFields();
            fireEvent.click(screen.getByRole('button', { name: 'Créer le véhicule' }));
            await waitFor(() => expect(onSuccess).toHaveBeenCalled());
            expect(fetchMock.mock.calls.some(c => getUrl(c[0]).endsWith('/photo'))).toBe(false);
        });
    });

    it('propose les 8 types de véhicules', async () => {
        mockFetch();
        render(<AddVehicleModal isOpen onClose={vi.fn()} onSuccess={vi.fn()} />);
        await waitFor(() => expect(fieldSelect('Lieu de stationnement habituel *').value).toBe('Place A-1'));
        const values = Array.from(fieldSelect('Type *').options).map(o => o.value);
        expect(values).toEqual(['VPSP', 'VL', 'Utilitaire', 'Moto', 'Minibus', 'Remorque', 'PCM', 'Quad']);
    });

    it('affiche le N° Série BAUS uniquement pour un VPSP', async () => {
        mockFetch();
        render(<AddVehicleModal isOpen onClose={vi.fn()} onSuccess={vi.fn()} />);
        await waitFor(() => expect(fieldSelect('Lieu de stationnement habituel *').value).toBe('Place A-1'));
        expect(screen.queryByLabelText('N° Série BAUS')).toBeNull();
        fireEvent.change(fieldSelect('Type *'), { target: { value: 'VPSP' } });
        expect(screen.getByLabelText('N° Série BAUS')).toBeTruthy();
        fireEvent.change(fieldSelect('Type *'), { target: { value: 'Minibus' } });
        expect(screen.queryByLabelText('N° Série BAUS')).toBeNull();
    });

    it('envoie les métadonnées (marque, modèle, places, assurance, BAUS) à la création d\'un VPSP', async () => {
        const fetchMock = mockFetch();
        const onSuccess = vi.fn();
        render(<AddVehicleModal isOpen onClose={vi.fn()} onSuccess={onSuccess} />);
        await waitFor(() => expect(fieldSelect('Lieu de stationnement habituel *').value).toBe('Place A-1'));
        fireEvent.change(fieldSelect('Type *'), { target: { value: 'VPSP' } });
        fillRequiredFields();
        fireEvent.change(screen.getByLabelText('Marque'), { target: { value: 'Renault' } });
        fireEvent.change(screen.getByLabelText('Modèle'), { target: { value: 'Master' } });
        fireEvent.change(screen.getByLabelText('Nombre de places'), { target: { value: '9' } });
        fireEvent.change(screen.getByLabelText('Assurance'), { target: { value: 'Tous risques' } });
        fireEvent.change(screen.getByLabelText('N° Série BAUS'), { target: { value: 'P04371-06' } });
        fireEvent.click(screen.getByRole('button', { name: 'Créer le véhicule' }));

        await waitFor(() => expect(onSuccess).toHaveBeenCalled());
        const postCall = fetchMock.mock.calls.find(c => (c[1] as RequestInit)?.method === 'POST');
        const body = JSON.parse((postCall![1] as RequestInit).body as string);
        expect(body).toMatchObject({
            type: 'VPSP', brand: 'Renault', model: 'Master', seats: 9,
            insurance: 'Tous risques', bausSerialNumber: 'P04371-06', firstRegistrationDate: '2022-01-15',
        });
    });

    it('appelle onClose au clic sur Annuler', async () => {
        mockFetch();
        const onClose = vi.fn();
        render(<AddVehicleModal isOpen onClose={onClose} onSuccess={vi.fn()} />);
        await waitFor(() => expect(fieldSelect('Lieu de stationnement habituel *').value).toBe('Place A-1'));

        fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
        expect(onClose).toHaveBeenCalled();
    });

    describe('champ VIN facultatif', () => {
        it('affiche un champ VIN facultatif, vide par défaut et limité à 32 caractères', async () => {
            mockFetch();
            render(<AddVehicleModal isOpen onClose={vi.fn()} onSuccess={vi.fn()} />);
            await waitFor(() => expect(fieldSelect('Lieu de stationnement habituel *').value).toBe('Place A-1'));

            const vinInput = screen.getByLabelText('VIN') as HTMLInputElement;
            expect(vinInput.value).toBe('');
            expect(vinInput.maxLength).toBe(32);
            expect(vinInput.required).toBe(false);
        });

        it('normalise le VIN en majuscules et l\'envoie nettoyé des espaces', async () => {
            const fetchMock = mockFetch();
            const onSuccess = vi.fn();
            render(<AddVehicleModal isOpen onClose={vi.fn()} onSuccess={onSuccess} />);
            await waitFor(() => expect(fieldSelect('Lieu de stationnement habituel *').value).toBe('Place A-1'));

            fillRequiredFields();
            const vinInput = screen.getByLabelText('VIN') as HTMLInputElement;
            fireEvent.change(vinInput, { target: { value: '  vf1ab123456789012  ' } });
            expect(vinInput.value).toBe('  VF1AB123456789012  ');

            fireEvent.click(screen.getByRole('button', { name: 'Créer le véhicule' }));
            await waitFor(() => expect(onSuccess).toHaveBeenCalled());
            const postCall = fetchMock.mock.calls.find(c => getUrl(c[0]) === '/api/vehicles' && (c[1] as RequestInit)?.method === 'POST');
            const body = JSON.parse((postCall![1] as RequestInit).body as string);
            expect(body.vin).toBe('VF1AB123456789012');
        });

        it('envoie vin: null quand le champ VIN est vide ou composé uniquement d\'espaces', async () => {
            const fetchMock = mockFetch();
            const onSuccess = vi.fn();
            render(<AddVehicleModal isOpen onClose={vi.fn()} onSuccess={onSuccess} />);
            await waitFor(() => expect(fieldSelect('Lieu de stationnement habituel *').value).toBe('Place A-1'));

            fillRequiredFields();
            fireEvent.change(screen.getByLabelText('VIN'), { target: { value: '   ' } });
            fireEvent.click(screen.getByRole('button', { name: 'Créer le véhicule' }));

            await waitFor(() => expect(onSuccess).toHaveBeenCalled());
            const postCall = fetchMock.mock.calls.find(c => getUrl(c[0]) === '/api/vehicles' && (c[1] as RequestInit)?.method === 'POST');
            const body = JSON.parse((postCall![1] as RequestInit).body as string);
            expect(body.vin).toBeNull();
        });

        it('réinitialise le champ VIN à la réouverture de la modale', async () => {
            mockFetch();
            const { rerender } = render(<AddVehicleModal isOpen onClose={vi.fn()} onSuccess={vi.fn()} />);
            await waitFor(() => expect(fieldSelect('Lieu de stationnement habituel *').value).toBe('Place A-1'));

            const vinInput = screen.getByLabelText('VIN') as HTMLInputElement;
            fireEvent.change(vinInput, { target: { value: 'VF1PREVIOUS000001' } });
            expect(vinInput.value).toBe('VF1PREVIOUS000001');

            rerender(<AddVehicleModal isOpen={false} onClose={vi.fn()} onSuccess={vi.fn()} />);
            rerender(<AddVehicleModal isOpen onClose={vi.fn()} onSuccess={vi.fn()} />);
            await waitFor(() => expect((screen.getByLabelText('VIN') as HTMLInputElement).value).toBe(''));
        });
    });
});

describe('AddVehicleModal — suivi du contrôle pollution', () => {
    const pollutionBox = () => screen.getByText('Suivi du contrôle pollution').closest('label')!.querySelector('input') as HTMLInputElement;

    it('se pré-coche selon le type et le carburant tant que l\'utilisateur n\'y a pas touché', async () => {
        const fetchMock = mockFetch();
        render(<AddVehicleModal isOpen onClose={vi.fn()} onSuccess={vi.fn()} />);
        await waitFor(() => expect(fieldSelect('Lieu de stationnement habituel *').value).toBe('Place A-1'));

        expect(pollutionBox().checked).toBe(false); // VL essence
        fireEvent.change(fieldSelect('Type *'), { target: { value: 'Utilitaire' } });
        expect(pollutionBox().checked).toBe(true);
        fireEvent.change(fieldSelect('Énergie *'), { target: { value: 'Électrique' } });
        expect(pollutionBox().checked).toBe(false);

        // Choix manuel : il ne suit plus le type ni le carburant.
        fireEvent.click(pollutionBox());
        fireEvent.change(fieldSelect('Type *'), { target: { value: 'VL' } });
        expect(pollutionBox().checked).toBe(true);

        fillRequiredFields();
        fireEvent.click(screen.getByRole('button', { name: 'Créer le véhicule' }));
        await waitFor(() => {
            const postCall = fetchMock.mock.calls.find(c => (c[1] as RequestInit)?.method === 'POST');
            expect(postCall).toBeTruthy();
            expect(JSON.parse((postCall![1] as RequestInit).body as string).pollutionTracking).toBe(true);
        });
    });
});

describe('AddVehicleModal — suivi pollution : remorque et réouverture', () => {
    const pollutionLabel = () => screen.queryByText('Suivi du contrôle pollution');
    const pollutionBox = () => pollutionLabel()!.closest('label')!.querySelector('input') as HTMLInputElement;

    it('case masquée pour une remorque, suivi envoyé à false', async () => {
        const fetchMock = mockFetch();
        render(<AddVehicleModal isOpen onClose={vi.fn()} onSuccess={vi.fn()} />);
        await waitFor(() => expect(fieldSelect('Lieu de stationnement habituel *').value).toBe('Place A-1'));
        fireEvent.click(pollutionBox()); // choix manuel coché
        fireEvent.change(fieldSelect('Type *'), { target: { value: 'Remorque' } });
        expect(pollutionLabel()).toBeNull();

        fillRequiredFields();
        fireEvent.click(screen.getByRole('button', { name: 'Créer le véhicule' }));
        await waitFor(() => {
            const postCall = fetchMock.mock.calls.find(c => (c[1] as RequestInit)?.method === 'POST');
            expect(postCall).toBeTruthy();
            expect(JSON.parse((postCall![1] as RequestInit).body as string).pollutionTracking).toBe(false);
        });
    });

    it('le choix manuel est oublié à la réouverture', async () => {
        mockFetch();
        const { rerender } = render(<AddVehicleModal isOpen onClose={vi.fn()} onSuccess={vi.fn()} />);
        await waitFor(() => expect(fieldSelect('Lieu de stationnement habituel *').value).toBe('Place A-1'));
        fireEvent.click(pollutionBox()); // VL : coché à la main
        expect(pollutionBox().checked).toBe(true);

        rerender(<AddVehicleModal isOpen={false} onClose={vi.fn()} onSuccess={vi.fn()} />);
        rerender(<AddVehicleModal isOpen onClose={vi.fn()} onSuccess={vi.fn()} />);
        await waitFor(() => expect(pollutionBox().checked).toBe(false));
    });
});
