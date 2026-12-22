import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import CheckInModal from '@/components/vehicle/modals/CheckInModal';
import { uploadMediaSafely } from '@/lib/imageCompression';
import type { Vehicle, Trip } from '@/app/vehicles/[id]/types';

vi.mock('@/lib/imageCompression', () => ({
    compressImage: vi.fn((f: File) => Promise.resolve(f)),
    compressImages: vi.fn((files: File[]) => Promise.resolve(files)),
    uploadMediaSafely: vi.fn().mockResolvedValue({ success: true, folderId: 'folder-1' }),
}));

const mockVehicle: Vehicle = {
    id: 'VL001',
    name: 'VL186',
    type: 'VL',
    plate: 'HJ-269-FE',
    status: 'IN_USE',
    parkingSpot: 'Place A-1',
    fuelLevel: 80,
    mileage: 12000,
    hasDSA: false,
    desinfTracking: false,
    desinfIntervalMonths: 3,
    notes: '',
    vin: null,
    connection: null,
    fuelType: 'Essence',
    transmission: null,
    maxFuelCapacity: 50,
    maxBatteryCapacityKwh: null,
    lastDesinfDate: null,
    nextDesinfMaxDate: null,
    firstRegistrationDate: '2022-01-15',
    revisionKmInterval: 15000,
    revisionYearInterval: 1,
    trips: [],
};

const mockTrip: Trip = {
    id: 'trip-1',
    driverId: 'user-1',
    secondDriverId: null,
    driverName: 'Jean Dupont',
    driverEmail: 'jean@test.com',
    secondDriverName: null,
    secondDriverEmail: null,
    missionType: 'DPS',
    missionName: null,
    checkOutAt: new Date().toISOString(),
    checkInAt: null,
    mileageOut: 12000,
    mileageIn: null,
    fuelOut: 80,
    fuelIn: null,
    parkingOut: 'Place A-1',
    parkingIn: null,
    conditionOut: 'Bon état',
    conditionIn: null,
    cleanlinessOut: 'Propre',
    cleanlinessIn: null,
    dsaChecked: false,
    commentsOut: null,
    commentsIn: null,
    incident: null,
    parkingPhoto: null,
    driveFolderId: null,
    renaultDataValidated: null,
    renaultLastCheckedAt: null,
    desinfResponsable: null,
    desinfLotNumber: null,
    desinfType: null,
    desinfResponsableId: null,
};

function getUrl(input: string | URL | Request): string {
    if (typeof input === 'string') return input;
    if ('url' in input && typeof input.url === 'string') return input.url;
    return String(input);
}

async function defaultFetchHandler(input: string | URL | Request, init?: RequestInit): Promise<Response> {
    const url = getUrl(input);
    if (url.includes('/api/ul')) {
        return new Response(JSON.stringify({ uls: [] }), { status: 200 });
    }
    if (url.includes('/checklist')) {
        return new Response(JSON.stringify([]), { status: 200 });
    }
    if (url.includes('/desinf-responsables')) {
        return new Response(JSON.stringify({ users: [{ id: 'usr-2', name: 'Marie Martin', email: 'marie@croix-rouge.fr' }] }), { status: 200 });
    }
    if (url.includes('/checkin') && init?.method === 'PATCH') {
        return new Response(JSON.stringify({ success: true }), { status: 200 });
    }
    return new Response(JSON.stringify({}), { status: 200 });
}

function mockFetch(handler = defaultFetchHandler) {
    const mock = vi.fn().mockImplementation(handler);
    vi.spyOn(global, 'fetch').mockImplementation(mock as typeof fetch);
    return mock;
}

beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(window, 'alert').mockImplementation(() => undefined);
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe('CheckInModal', () => {
    it('affiche les informations du trajet en cours', async () => {
        mockFetch();
        render(<CheckInModal vehicle={mockVehicle} trip={mockTrip} onClose={vi.fn()} onSuccess={vi.fn()} />);

        expect(await screen.findByText('Jean Dupont', { exact: false })).toBeTruthy();
        expect(screen.getByText('DPS', { exact: false })).toBeTruthy();
    });

    it('pré-remplit le kilométrage et le carburant avec les valeurs actuelles du véhicule', async () => {
        mockFetch();
        render(<CheckInModal vehicle={mockVehicle} trip={mockTrip} onClose={vi.fn()} onSuccess={vi.fn()} />);

        expect(await screen.findByDisplayValue('12000')).toBeTruthy();
    });

    it('affiche le pourcentage de batterie choisi au curseur pour un véhicule électrique', async () => {
        mockFetch();
        render(<CheckInModal vehicle={{ ...mockVehicle, fuelType: 'Électrique' }} trip={mockTrip} onClose={vi.fn()} onSuccess={vi.fn()} />);

        expect(await screen.findByText('Niveau de batterie * : 80%')).toBeTruthy();
        fireEvent.change(screen.getByLabelText('Niveau de batterie'), { target: { value: '35' } });
        expect(screen.getByText('Niveau de batterie * : 35%')).toBeTruthy();
    });

    it('masque le champ kilométrage manuel pour un véhicule connecté (données Renault en autopilote)', async () => {
        mockFetch(async (input) => {
            const url = getUrl(input);
            if (url.includes('/api/renault/')) {
                return new Response(JSON.stringify({ totalMileage: 12500, fuelQuantity: 20 }), { status: 200 });
            }
            return defaultFetchHandler(input);
        });

        const connectedVehicle = { ...mockVehicle, vin: 'VF1AB123456789012', connection: { status: 'CONNECTED' } };
        render(<CheckInModal vehicle={connectedVehicle} trip={mockTrip} onClose={vi.fn()} onSuccess={vi.fn()} />);

        await waitFor(() => expect(screen.queryByText(/Chargement.../)).toBeNull());
        expect(screen.queryByLabelText(/Kilométrage actuel/)).toBeNull();
        expect(screen.getByText('Saisir manuellement le kilométrage/carburant')).toBeTruthy();
    });

    it('soumet le retour du véhicule et appelle onSuccess (happy path)', async () => {
        const fetchMock = mockFetch();
        const onSuccess = vi.fn();
        const onRefetch = vi.fn();

        render(<CheckInModal vehicle={mockVehicle} trip={mockTrip} onClose={vi.fn()} onSuccess={onSuccess} onRefetch={onRefetch} />);

        await screen.findByDisplayValue('12000');
        fireEvent.click(screen.getByRole('button', { name: /Rendre le véhicule/ }));

        await waitFor(() => {
            expect(onSuccess).toHaveBeenCalled();
            expect(onRefetch).toHaveBeenCalled();
        });

        const patchCall = fetchMock.mock.calls.find(c => getUrl(c[0]).includes('/checkin') && (c[1] as RequestInit)?.method === 'PATCH');
        expect(patchCall).toBeTruthy();
        const body = JSON.parse((patchCall![1] as RequestInit).body as string);
        expect(body.conditionIn).toBe('Bon état');
    });

    it('affiche l\'animation de succès au lieu de fermer directement pour l\'UL Paris 18', async () => {
        mockFetch();
        const onSuccess = vi.fn();

        render(
            <CheckInModal
                vehicle={mockVehicle}
                trip={mockTrip}
                onClose={vi.fn()}
                onSuccess={onSuccess}
                currentUserUlId="ul-paris-18"
            />
        );

        await screen.findByDisplayValue('12000');
        fireEvent.click(screen.getByRole('button', { name: /Rendre le véhicule/ }));

        await waitFor(() => expect(screen.getByAltText(/./)).toBeTruthy());
        expect(onSuccess).not.toHaveBeenCalled();
    });

    it('VPSP avec desinfOnReturn : affiche lot + type et bloque la validation sans lot', async () => {
        const fetchMock = mockFetch();
        render(<CheckInModal vehicle={{ ...mockVehicle, type: 'VPSP', desinfOnReturn: true }} trip={mockTrip} onClose={vi.fn()} onSuccess={vi.fn()} />);

        await screen.findByDisplayValue('12000');
        expect(screen.getByLabelText('Type de désinfection *')).toBeTruthy();
        // Lot blanc : passe le `required` natif, refusé par la validation JS.
        fireEvent.change(screen.getByLabelText('Numéro de lot utilisé *'), { target: { value: '   ' } });
        fireEvent.click(screen.getByRole('button', { name: /Rendre le véhicule/ }));

        await waitFor(() => {
            expect(window.alert).toHaveBeenCalledWith('Le numéro de lot et le type de désinfection sont obligatoires.');
        });
        expect(fetchMock.mock.calls.some(([input, init]) => getUrl(input as string).includes('/checkin') && (init as RequestInit)?.method === 'PATCH')).toBe(false);
    });

    it('VPSP avec desinfOnReturn : propose Simple et Pas de désinf (pas Complète) avec une aide', async () => {
        mockFetch();
        render(<CheckInModal vehicle={{ ...mockVehicle, type: 'VPSP', desinfOnReturn: true }} trip={mockTrip} onClose={vi.fn()} onSuccess={vi.fn()} />);

        await screen.findByDisplayValue('12000');
        const select = screen.getByLabelText('Type de désinfection *') as HTMLSelectElement;
        expect(Array.from(select.options).map(o => o.value)).toEqual(['simple', 'aucune']);
        expect(screen.getByText('La désinfection complète se fait par la mission 🧴 Désinfection.')).toBeTruthy();
    });

    it('non-VPSP avec desinfTracking : propose Simple, Complète et Pas de désinf', async () => {
        mockFetch();
        render(<CheckInModal vehicle={{ ...mockVehicle, type: 'VL', desinfTracking: true }} trip={mockTrip} onClose={vi.fn()} onSuccess={vi.fn()} />);

        await screen.findByDisplayValue('12000');
        const select = screen.getByLabelText('Type de désinfection *') as HTMLSelectElement;
        expect(Array.from(select.options).map(o => o.value)).toEqual(['simple', 'complète', 'aucune']);
        expect(screen.queryByText('La désinfection complète se fait par la mission 🧴 Désinfection.')).toBeNull();
    });

    it('« Pas de désinf » masque le lot et envoie le retour sans lot', async () => {
        const fetchMock = mockFetch();
        const onSuccess = vi.fn();
        render(<CheckInModal vehicle={{ ...mockVehicle, type: 'VPSP', desinfOnReturn: true }} trip={mockTrip} onClose={vi.fn()} onSuccess={onSuccess} />);

        await screen.findByDisplayValue('12000');
        fireEvent.change(screen.getByLabelText('Type de désinfection *'), { target: { value: 'aucune' } });
        expect(screen.queryByLabelText('Numéro de lot utilisé *')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: /Rendre le véhicule/ }));

        await waitFor(() => expect(onSuccess).toHaveBeenCalled());
        const patchCall = fetchMock.mock.calls.find(c => getUrl(c[0]).includes('/checkin') && (c[1] as RequestInit)?.method === 'PATCH');
        const body = JSON.parse((patchCall![1] as RequestInit).body as string);
        expect(body.desinfType).toBe('aucune');
        expect(body.desinfLotNumber).toBeUndefined();
    });

    it('VPSP avec desinfOnReturn : pas de champs « à chaque retour » sur une mission Désinfection', async () => {
        mockFetch();
        render(<CheckInModal vehicle={{ ...mockVehicle, type: 'VPSP', desinfOnReturn: true }} trip={{ ...mockTrip, missionType: 'Désinfection' }} onClose={vi.fn()} onSuccess={vi.fn()} />);

        await screen.findByDisplayValue('12000');
        expect(screen.queryByLabelText('Type de désinfection *')).toBeNull();
        expect(screen.queryByLabelText('Numéro de lot utilisé *')).toBeNull();
    });

    it('VPSP sans desinfOnReturn : pas de champs « à chaque retour »', async () => {
        mockFetch();
        render(<CheckInModal vehicle={{ ...mockVehicle, type: 'VPSP', desinfTracking: true, desinfOnReturn: false }} trip={mockTrip} onClose={vi.fn()} onSuccess={vi.fn()} />);

        await screen.findByDisplayValue('12000');
        expect(screen.queryByLabelText('Type de désinfection *')).toBeNull();
    });

    it('exige un responsable désigné pour une mission de désinfection', async () => {
        mockFetch();
        const desinfTrip = { ...mockTrip, missionType: 'Désinfection' };

        render(<CheckInModal vehicle={{ ...mockVehicle, type: 'VPSP' }} trip={desinfTrip} onClose={vi.fn()} onSuccess={vi.fn()} />);

        await screen.findByDisplayValue('12000');
        // Remplit le numéro de lot (champ natif requis) pour laisser la validation JS du responsable s'exécuter.
        fireEvent.change(screen.getByLabelText('Numéro de lot de désinf. *'), { target: { value: 'LOT-2026-001' } });
        fireEvent.click(screen.getByRole('button', { name: /Rendre le véhicule/ }));

        await waitFor(() => {
            expect(window.alert).toHaveBeenCalledWith('Le responsable de la désinfection et le numéro de lot sont obligatoires.');
        });
    });

    it('propose les responsables de désinfection via la route dédiée (et non GET /api/users, réservé aux gestionnaires)', async () => {
        const fetchMock = mockFetch();
        const desinfTrip = { ...mockTrip, missionType: 'Désinfection' };
        render(<CheckInModal vehicle={{ ...mockVehicle, type: 'VPSP' }} trip={desinfTrip} onClose={vi.fn()} onSuccess={vi.fn()} />);

        await screen.findByDisplayValue('12000');
        await waitFor(() => {
            const urls = fetchMock.mock.calls.map(([input]) => getUrl(input as string));
            expect(urls).toContain(`/api/vehicles/${mockVehicle.id}/desinf-responsables`);
            expect(urls.some(u => u.startsWith('/api/users'))).toBe(false);
        });
        fireEvent.click(screen.getByRole('button', { name: /Sélectionner|Rechercher|Aucun|—/ }));
        expect(await screen.findByRole('option', { name: /Marie Martin/ })).toBeTruthy();
    });

    it('affiche une alerte si l\'API échoue', async () => {
        mockFetch(async (input, init) => {
            const url = getUrl(input);
            if (url.includes('/checkin') && init?.method === 'PATCH') {
                return new Response(JSON.stringify({ error: 'Kilométrage invalide' }), { status: 400 });
            }
            return defaultFetchHandler(input, init);
        });

        render(<CheckInModal vehicle={mockVehicle} trip={mockTrip} onClose={vi.fn()} onSuccess={vi.fn()} />);

        await screen.findByDisplayValue('12000');
        fireEvent.click(screen.getByRole('button', { name: /Rendre le véhicule/ }));

        await waitFor(() => expect(window.alert).toHaveBeenCalledWith('Kilométrage invalide'));
    });

    describe('contrôle de plausibilité du kilométrage', () => {
        /** Injecte une photo dans le PhotoPicker (compressImages est mocké en identité). */
        function pickPhoto(container: HTMLElement) {
            const fileInput = container.querySelector('input[type="file"][multiple]') as HTMLInputElement;
            fireEvent.change(fileInput, {
                target: { files: [new File(['x'], 'p.jpg', { type: 'image/jpeg' })] },
            });
        }

        it('bloque la soumission et affiche le message quand le km est inférieur au départ', async () => {
            const fetchMock = mockFetch();
            render(<CheckInModal vehicle={mockVehicle} trip={mockTrip} onClose={vi.fn()} onSuccess={vi.fn()} />);

            await screen.findByDisplayValue('12000');
            fireEvent.change(screen.getByLabelText(/Kilométrage actuel/), { target: { value: '11000' } });

            expect(screen.getByText(/inférieur au kilométrage de départ/)).toBeTruthy();
            const submit = screen.getByRole('button', { name: /Rendre le véhicule/ }) as HTMLButtonElement;
            expect(submit.disabled).toBe(true);

            fireEvent.click(submit);
            await waitFor(() => {
                expect(fetchMock.mock.calls.some(c => (c[1] as RequestInit)?.method === 'PATCH')).toBe(false);
            });
        });

        it('ouvre la modale de confirmation sans envoyer de requête quand le delta est excessif', async () => {
            const fetchMock = mockFetch();
            render(<CheckInModal vehicle={mockVehicle} trip={mockTrip} onClose={vi.fn()} onSuccess={vi.fn()} />);

            await screen.findByDisplayValue('12000');
            fireEvent.change(screen.getByLabelText(/Kilométrage actuel/), { target: { value: '12400' } });
            fireEvent.click(screen.getByRole('button', { name: /Rendre le véhicule/ }));

            expect(await screen.findByText('⚠️ Kilométrage inhabituel')).toBeTruthy();
            expect(fetchMock.mock.calls.some(c => (c[1] as RequestInit)?.method === 'PATCH')).toBe(false);

            fireEvent.click(screen.getByRole('button', { name: 'Confirmer quand même' }));

            await waitFor(() => {
                const patchCall = fetchMock.mock.calls.find(c => (c[1] as RequestInit)?.method === 'PATCH');
                expect(patchCall).toBeTruthy();
                const body = JSON.parse((patchCall![1] as RequestInit).body as string);
                expect(body.confirmMileageAnomaly).toBe(true);
                expect(body.mileageIn).toBe(12400);
            });
        });

        it('« Corriger » ferme la modale sans envoyer de requête', async () => {
            const fetchMock = mockFetch();
            render(<CheckInModal vehicle={mockVehicle} trip={mockTrip} onClose={vi.fn()} onSuccess={vi.fn()} />);

            await screen.findByDisplayValue('12000');
            fireEvent.change(screen.getByLabelText(/Kilométrage actuel/), { target: { value: '12400' } });
            fireEvent.click(screen.getByRole('button', { name: /Rendre le véhicule/ }));

            await screen.findByText('⚠️ Kilométrage inhabituel');
            fireEvent.click(screen.getByRole('button', { name: 'Corriger' }));

            await waitFor(() => expect(screen.queryByText('⚠️ Kilométrage inhabituel')).toBeNull());
            expect(fetchMock.mock.calls.some(c => (c[1] as RequestInit)?.method === 'PATCH')).toBe(false);
        });

        it("n'envoie aucune photo sur Drive avant la confirmation", async () => {
            mockFetch();
            const { container } = render(
                <CheckInModal vehicle={mockVehicle} trip={mockTrip} onClose={vi.fn()} onSuccess={vi.fn()} />
            );

            await screen.findByDisplayValue('12000');
            pickPhoto(container);
            fireEvent.change(screen.getByLabelText(/Kilométrage actuel/), { target: { value: '12400' } });
            fireEvent.click(screen.getByRole('button', { name: /Rendre le véhicule/ }));

            await screen.findByText('⚠️ Kilométrage inhabituel');
            expect(uploadMediaSafely).not.toHaveBeenCalled();
        });

        it('ne ré-uploade pas les photos lors du rejeu après un 400 serveur', async () => {
            let patchCount = 0;
            const fetchMock = mockFetch(async (input, init) => {
                const url = getUrl(input);
                if (url.includes('/checkin') && init?.method === 'PATCH') {
                    patchCount += 1;
                    if (patchCount === 1) {
                        return new Response(
                            JSON.stringify({
                                error: 'Kilométrage inhabituel, confirmation requise.',
                                code: 'MILEAGE_CONFIRM_REQUIRED',
                                delta: 480,
                                maxKm: 300,
                                durationLabel: '2 jours',
                            }),
                            { status: 400 }
                        );
                    }
                    return new Response(JSON.stringify({ success: true }), { status: 200 });
                }
                return defaultFetchHandler(input, init);
            });

            const { container } = render(
                <CheckInModal vehicle={mockVehicle} trip={mockTrip} onClose={vi.fn()} onSuccess={vi.fn()} />
            );

            await screen.findByDisplayValue('12000');
            pickPhoto(container);
            // Delta 100 : sous le seuil local, donc le 400 vient bien du serveur (dérive d'horloge simulée).
            fireEvent.change(screen.getByLabelText(/Kilométrage actuel/), { target: { value: '12100' } });
            fireEvent.click(screen.getByRole('button', { name: /Rendre le véhicule/ }));

            // La modale est peuplée depuis le corps 400, jamais par recalcul local.
            expect(await screen.findByText('⚠️ Kilométrage inhabituel')).toBeTruthy();
            expect(screen.getByText(/480 km parcourus en 2 jours/)).toBeTruthy();
            expect(screen.getByText(/Plafond attendu : 300 km/)).toBeTruthy();

            fireEvent.click(screen.getByRole('button', { name: 'Confirmer quand même' }));

            await waitFor(() => expect(patchCount).toBe(2));
            expect(uploadMediaSafely).toHaveBeenCalledTimes(1);
            // Rangement R2 : photos de rendu du trajet, véhicule résolu côté serveur.
            expect(vi.mocked(uploadMediaSafely).mock.calls[0][0]).toMatchObject({ type: 'trip-photos', stage: 'rendu' });

            const patchCalls = fetchMock.mock.calls.filter(c => (c[1] as RequestInit)?.method === 'PATCH');
            const secondBody = JSON.parse((patchCalls[1][1] as RequestInit).body as string);
            expect(secondBody.confirmMileageAnomaly).toBe(true);
        });

        it('rendu d\'un trajet encore sur Drive : envoi avec tripId et le dossier du trajet, préfixe R2 renvoyé au check-in', async () => {
            const ref = 'trip-photos/paris-18/vl186-20261108-143000-a1b2';
            vi.mocked(uploadMediaSafely).mockClear();
            vi.mocked(uploadMediaSafely).mockResolvedValueOnce({ success: true, folderId: ref, fileIds: [] });
            const fetchMock = mockFetch(async (input, init) => {
                if (getUrl(input).includes('/checkin') && init?.method === 'PATCH') {
                    return new Response(JSON.stringify({ success: true }), { status: 200 });
                }
                return defaultFetchHandler(input, init);
            });
            const onSuccess = vi.fn();
            const { container } = render(
                <CheckInModal vehicle={mockVehicle} trip={{ ...mockTrip, driveFolderId: 'drive-x' }} onClose={vi.fn()} onSuccess={onSuccess} />
            );

            await screen.findByDisplayValue('12000');
            pickPhoto(container);
            await waitFor(() => expect(container.querySelectorAll('img').length).toBeGreaterThan(0));
            fireEvent.change(screen.getByLabelText(/Kilométrage actuel/), { target: { value: '12100' } });
            fireEvent.click(screen.getByRole('button', { name: /Rendre le véhicule/ }));

            await waitFor(() => expect(onSuccess).toHaveBeenCalled());
            expect(vi.mocked(uploadMediaSafely).mock.calls[0][0]).toMatchObject({
                type: 'trip-photos', stage: 'rendu', tripId: 'trip-1', existingFolderId: 'drive-x', vehicleId: mockVehicle.id,
            });
            const patch = fetchMock.mock.calls.find(c => (c[1] as RequestInit)?.method === 'PATCH');
            expect(JSON.parse((patch![1] as RequestInit).body as string).driveFolderId).toBe(ref);
        });

        it('réarme la confirmation après correction du kilométrage (garde anti-boucle non collant)', async () => {
            const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});
            // Le serveur refuse systématiquement : simule une divergence structurelle front/serveur.
            const fetchMock = mockFetch(async (input, init) => {
                const url = getUrl(input);
                if (url.includes('/checkin') && init?.method === 'PATCH') {
                    return new Response(
                        JSON.stringify({
                            error: 'Kilométrage inhabituel, confirmation requise.',
                            code: 'MILEAGE_CONFIRM_REQUIRED',
                            delta: 480,
                            maxKm: 300,
                            durationLabel: '2 jours',
                        }),
                        { status: 400 }
                    );
                }
                return defaultFetchHandler(input, init);
            });

            render(<CheckInModal vehicle={mockVehicle} trip={mockTrip} onClose={vi.fn()} onSuccess={vi.fn()} />);
            await screen.findByDisplayValue('12000');

            // Delta 100 : sous le seuil local, le 400 vient donc du serveur.
            fireEvent.change(screen.getByLabelText(/Kilométrage actuel/), { target: { value: '12100' } });
            fireEvent.click(screen.getByRole('button', { name: /Rendre le véhicule/ }));
            await screen.findByText('⚠️ Kilométrage inhabituel');

            // Confirmation : le second 400 doit tomber dans le garde anti-boucle (alerte brute).
            fireEvent.click(screen.getByRole('button', { name: 'Confirmer quand même' }));
            await waitFor(() => expect(alertSpy).toHaveBeenCalled());
            expect(screen.queryByText('⚠️ Kilométrage inhabituel')).toBeNull();

            // L'utilisateur corrige : le garde doit être réarmé, sinon plus aucune
            // anomalie ultérieure ne serait confirmable et le véhicule resterait IN_USE.
            fireEvent.change(screen.getByLabelText(/Kilométrage actuel/), { target: { value: '12050' } });
            fireEvent.click(screen.getByRole('button', { name: /Rendre le véhicule/ }));

            expect(await screen.findByText('⚠️ Kilométrage inhabituel')).toBeTruthy();
            expect(fetchMock.mock.calls.filter(c => (c[1] as RequestInit)?.method === 'PATCH').length).toBe(3);
            alertSpy.mockRestore();
        });

        it('ré-uploade les photos si le jeu de photos change après un 400', async () => {
            // Le compteur du module mocké n'est pas remis à zéro par restoreAllMocks :
            // sans ce clear, l'assertion s'appuierait sur les appels des tests précédents.
            vi.mocked(uploadMediaSafely).mockClear();
            let patchCount = 0;
            mockFetch(async (input, init) => {
                const url = getUrl(input);
                if (url.includes('/checkin') && init?.method === 'PATCH') {
                    patchCount += 1;
                    if (patchCount === 1) {
                        return new Response(
                            JSON.stringify({
                                error: 'Kilométrage inhabituel, confirmation requise.',
                                code: 'MILEAGE_CONFIRM_REQUIRED',
                                delta: 480,
                                maxKm: 300,
                                durationLabel: '2 jours',
                            }),
                            { status: 400 }
                        );
                    }
                    return new Response(JSON.stringify({ success: true }), { status: 200 });
                }
                return defaultFetchHandler(input, init);
            });

            const { container } = render(
                <CheckInModal vehicle={mockVehicle} trip={mockTrip} onClose={vi.fn()} onSuccess={vi.fn()} />
            );
            await screen.findByDisplayValue('12000');

            // PhotoPicker met son état à jour de façon asynchrone (compressImages) :
            // attendre l'aperçu, sinon la soumission part avec photos = [] et n'uploade rien.
            pickPhoto(container);
            await waitFor(() => expect(screen.getAllByAltText('Aperçu').length).toBe(1));

            // Delta 100 : sous le seuil local, le 400 vient donc du serveur.
            fireEvent.change(screen.getByLabelText(/Kilométrage actuel/), { target: { value: '12100' } });
            fireEvent.click(screen.getByRole('button', { name: /Rendre le véhicule/ }));

            await screen.findByText('⚠️ Kilométrage inhabituel');
            expect(uploadMediaSafely).toHaveBeenCalledTimes(1);

            fireEvent.click(screen.getByRole('button', { name: 'Corriger' }));
            await waitFor(() => expect(screen.queryByText('⚠️ Kilométrage inhabituel')).toBeNull());

            // Nouveau jeu de photos : le dossier Drive déjà créé ne correspond plus.
            // Sans invalidation du ref, cette photo ne partirait jamais, sans erreur.
            pickPhoto(container);
            await waitFor(() => expect(screen.getAllByAltText('Aperçu').length).toBe(2));

            fireEvent.click(screen.getByRole('button', { name: /Rendre le véhicule/ }));

            await waitFor(() => expect(patchCount).toBe(2));
            expect(uploadMediaSafely).toHaveBeenCalledTimes(2);
        });
    });

    it('ouvre la modale de signalement d\'incident', async () => {
        mockFetch();
        render(<CheckInModal vehicle={mockVehicle} trip={mockTrip} onClose={vi.fn()} onSuccess={vi.fn()} />);

        await screen.findByDisplayValue('12000');
        fireEvent.click(screen.getByRole('button', { name: '🚨 Signaler incident' }));

        expect(await screen.findByText('🚨 Déclarer un incident')).toBeTruthy();
    });
});

describe('CheckInModal — seuil carburant au retour', () => {
    it("affiche 25 % (1/4) par défaut et le seuil de l'UL sinon", async () => {
        mockFetch();
        const { unmount } = render(<CheckInModal vehicle={mockVehicle} trip={mockTrip} onClose={vi.fn()} onSuccess={vi.fn()} />);
        expect(await screen.findByText(/En dessous de 25 % \(1\/4\), le plein doit être fait avant le retour/)).toBeTruthy();
        unmount();
        render(<CheckInModal vehicle={{ ...mockVehicle, minFuelReturnPercent: 50 }} trip={mockTrip} onClose={vi.fn()} onSuccess={vi.fn()} />);
        expect(await screen.findByText(/En dessous de 50 % \(1\/2\)/)).toBeTruthy();
    });
});

describe('CheckInModal — photos obligatoires au retour', () => {
    const requiredVehicle: Vehicle = { ...mockVehicle, checkoutPhotosRequired: true };

    function pickPhoto(container: HTMLElement) {
        const fileInput = container.querySelector('input[type="file"][multiple]') as HTMLInputElement;
        fireEvent.change(fileInput, {
            target: { files: [new File(['x'], 'p.jpg', { type: 'image/jpeg' })] },
        });
    }

    function patchCalls(fetchMock: ReturnType<typeof mockFetch>) {
        return fetchMock.mock.calls.filter(c => (c[1] as RequestInit)?.method === 'PATCH');
    }

    function patchBody(fetchMock: ReturnType<typeof mockFetch>) {
        return JSON.parse((patchCalls(fetchMock)[0][1] as RequestInit).body as string);
    }

    async function submit() {
        await screen.findByDisplayValue('12000');
        fireEvent.click(screen.getByRole('button', { name: /Rendre le véhicule/ }));
    }

    it('UL optionnelle : « (Optionnel) », aucune fenêtre, rien envoyé', async () => {
        const fetchMock = mockFetch();
        render(<CheckInModal vehicle={mockVehicle} trip={mockTrip} onClose={vi.fn()} onSuccess={vi.fn()} />);
        expect(screen.getByText(/Photos après le retour \(Optionnel\)/)).toBeTruthy();

        await submit();
        await waitFor(() => expect(patchCalls(fetchMock)).toHaveLength(1));
        expect(screen.queryByText('📸 Photos obligatoires')).toBeNull();
        expect(patchBody(fetchMock).photosSkipped).toBeUndefined();
    });

    it('UL obligatoire : pas de « (Optionnel) », consigne des 4 photos', () => {
        mockFetch();
        render(<CheckInModal vehicle={requiredVehicle} trip={mockTrip} onClose={vi.fn()} onSuccess={vi.fn()} />);
        expect(screen.queryByText(/\(Optionnel\)/)).toBeNull();
        expect(screen.getByText(/Au minimum 4 photos : avant, arrière, côté gauche et côté droit\./)).toBeTruthy();
    });

    it('sans photo : la fenêtre s\'ouvre et rien n\'est envoyé ; « Prendre des photos » ne soumet rien', async () => {
        const fetchMock = mockFetch();
        render(<CheckInModal vehicle={requiredVehicle} trip={mockTrip} onClose={vi.fn()} onSuccess={vi.fn()} />);
        await submit();

        expect(await screen.findByText('📸 Photos obligatoires')).toBeTruthy();
        expect(patchCalls(fetchMock)).toHaveLength(0);

        fireEvent.click(screen.getByRole('button', { name: /Prendre des photos/ }));
        await waitFor(() => expect(screen.queryByText('📸 Photos obligatoires')).toBeNull());
        expect(patchCalls(fetchMock)).toHaveLength(0);
    });

    it('la fenêtre parle du retour, pas du départ', async () => {
        mockFetch();
        render(<CheckInModal vehicle={requiredVehicle} trip={mockTrip} onClose={vi.fn()} onSuccess={vi.fn()} />);
        await submit();
        const dialog = (await screen.findByText('📸 Photos obligatoires')).closest('[role="dialog"]') as HTMLElement;
        expect(dialog.textContent).toContain('au retour');
        expect(dialog.textContent).not.toContain('départ');
    });

    it('« Continuer sans photo » envoie le retour avec photosSkipped', async () => {
        const fetchMock = mockFetch();
        render(<CheckInModal vehicle={requiredVehicle} trip={mockTrip} onClose={vi.fn()} onSuccess={vi.fn()} />);
        await submit();

        fireEvent.click(await screen.findByRole('button', { name: /Continuer sans photo/ }));
        await waitFor(() => expect(patchCalls(fetchMock)).toHaveLength(1));
        expect(patchBody(fetchMock).photosSkipped).toBe(true);
    });

    it('avec une photo : aucune fenêtre, pas de photosSkipped', async () => {
        const fetchMock = mockFetch();
        const { container } = render(<CheckInModal vehicle={requiredVehicle} trip={mockTrip} onClose={vi.fn()} onSuccess={vi.fn()} />);
        await screen.findByDisplayValue('12000');
        pickPhoto(container);
        await screen.findAllByAltText('Aperçu');
        fireEvent.click(screen.getByRole('button', { name: /Rendre le véhicule/ }));

        await waitFor(() => expect(patchCalls(fetchMock)).toHaveLength(1));
        expect(screen.queryByText('📸 Photos obligatoires')).toBeNull();
        expect(patchBody(fetchMock).photosSkipped).toBeUndefined();
    });

    it('photo choisie mais envoi sans dossier obtenu : photosSkipped', async () => {
        vi.mocked(uploadMediaSafely).mockResolvedValueOnce({ success: true, folderId: undefined, fileIds: [] } as never);
        const fetchMock = mockFetch();
        const { container } = render(<CheckInModal vehicle={requiredVehicle} trip={mockTrip} onClose={vi.fn()} onSuccess={vi.fn()} />);
        await screen.findByDisplayValue('12000');
        pickPhoto(container);
        await screen.findAllByAltText('Aperçu');
        fireEvent.click(screen.getByRole('button', { name: /Rendre le véhicule/ }));

        await waitFor(() => expect(patchCalls(fetchMock)).toHaveLength(1));
        expect(patchBody(fetchMock).photosSkipped).toBe(true);
    });

    it('Échap dans la fenêtre photos ne ferme pas la modale de retour', async () => {
        mockFetch();
        const onClose = vi.fn();
        render(<CheckInModal vehicle={requiredVehicle} trip={mockTrip} onClose={onClose} onSuccess={vi.fn()} />);
        await submit();
        await screen.findByText('📸 Photos obligatoires');

        fireEvent.keyDown(window, { key: 'Escape' });
        await waitFor(() => expect(screen.queryByText('📸 Photos obligatoires')).toBeNull());
        expect(onClose).not.toHaveBeenCalled();
    });

    it('anomalie km + sans photo : les deux fenêtres l\'une après l\'autre, puis un seul envoi', async () => {
        const fetchMock = mockFetch();
        render(<CheckInModal vehicle={requiredVehicle} trip={mockTrip} onClose={vi.fn()} onSuccess={vi.fn()} />);
        await screen.findByDisplayValue('12000');
        fireEvent.change(screen.getByLabelText(/Kilométrage actuel/), { target: { value: '12400' } });
        fireEvent.click(screen.getByRole('button', { name: /Rendre le véhicule/ }));

        // 1re fenêtre : photos ; la fenêtre d'anomalie n'est pas encore là.
        await screen.findByText('📸 Photos obligatoires');
        expect(screen.queryByText('⚠️ Kilométrage inhabituel')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: /Continuer sans photo/ }));

        // 2e fenêtre : anomalie, toujours aucune requête.
        await screen.findByText('⚠️ Kilométrage inhabituel');
        expect(screen.queryByText('📸 Photos obligatoires')).toBeNull();
        expect(patchCalls(fetchMock)).toHaveLength(0);
        fireEvent.click(screen.getByRole('button', { name: 'Confirmer quand même' }));

        await waitFor(() => expect(patchCalls(fetchMock)).toHaveLength(1));
        const body = patchBody(fetchMock);
        expect(body.confirmMileageAnomaly).toBe(true);
        expect(body.photosSkipped).toBe(true);
    });

    it('confirmation km côté serveur après « Continuer sans photo » : le second envoi porte les deux indicateurs', async () => {
        let patchCount = 0;
        const fetchMock = mockFetch(async (input, init) => {
            if (getUrl(input).includes('/checkin') && init?.method === 'PATCH') {
                patchCount += 1;
                if (patchCount === 1) {
                    return new Response(
                        JSON.stringify({
                            error: 'Kilométrage inhabituel, confirmation requise.',
                            code: 'MILEAGE_CONFIRM_REQUIRED',
                            delta: 480,
                            maxKm: 300,
                            durationLabel: '2 jours',
                        }),
                        { status: 400 }
                    );
                }
                return new Response(JSON.stringify({ success: true }), { status: 200 });
            }
            return defaultFetchHandler(input, init);
        });
        render(<CheckInModal vehicle={requiredVehicle} trip={mockTrip} onClose={vi.fn()} onSuccess={vi.fn()} />);
        await submit();

        fireEvent.click(await screen.findByRole('button', { name: /Continuer sans photo/ }));
        await screen.findByText('⚠️ Kilométrage inhabituel');
        fireEvent.click(screen.getByRole('button', { name: 'Confirmer quand même' }));

        await waitFor(() => expect(patchCalls(fetchMock)).toHaveLength(2));
        const second = JSON.parse((patchCalls(fetchMock)[1][1] as RequestInit).body as string);
        expect(second.confirmMileageAnomaly).toBe(true);
        expect(second.photosSkipped).toBe(true);
    });
});

describe('CheckInModal — opérations effectuées (Révision / Contrôle technique)', () => {
    const maintenanceTrip: Trip = { ...mockTrip, missionType: 'Révision / Contrôle technique' };

    it("n'affiche pas la section pour un autre motif et n'envoie pas le champ", async () => {
        const fetchMock = mockFetch();
        const onSuccess = vi.fn();
        render(<CheckInModal vehicle={{ ...mockVehicle, pollutionTracking: true }} trip={mockTrip} onClose={vi.fn()} onSuccess={onSuccess} />);
        await screen.findByDisplayValue('12000');
        expect(screen.queryByText('Opérations effectuées')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: /Rendre le véhicule/ }));
        await waitFor(() => expect(onSuccess).toHaveBeenCalled());
        const patchCall = fetchMock.mock.calls.find(c => getUrl(c[0]).includes('/checkin') && (c[1] as RequestInit)?.method === 'PATCH');
        expect(JSON.parse((patchCall![1] as RequestInit).body as string).completedMaintenance).toBeUndefined();
    });

    it('sans suivi pollution : CT et Révision seulement', async () => {
        mockFetch();
        render(<CheckInModal vehicle={{ ...mockVehicle, pollutionTracking: false }} trip={maintenanceTrip} onClose={vi.fn()} onSuccess={vi.fn()} />);
        expect(await screen.findByText('Opérations effectuées')).toBeTruthy();
        expect(screen.getByLabelText('Contrôle technique')).toBeTruthy();
        expect(screen.getByLabelText('Révision')).toBeTruthy();
        expect(screen.queryByLabelText('Contrôle pollution')).toBeNull();
    });

    it('avec suivi pollution : envoie les cases cochées', async () => {
        const fetchMock = mockFetch();
        const onSuccess = vi.fn();
        render(<CheckInModal vehicle={{ ...mockVehicle, pollutionTracking: true }} trip={maintenanceTrip} onClose={vi.fn()} onSuccess={onSuccess} />);
        await screen.findByDisplayValue('12000');
        fireEvent.click(screen.getByLabelText('Contrôle technique'));
        fireEvent.click(screen.getByLabelText('Contrôle pollution'));
        fireEvent.click(screen.getByRole('button', { name: /Rendre le véhicule/ }));
        await waitFor(() => expect(onSuccess).toHaveBeenCalled());
        const patchCall = fetchMock.mock.calls.find(c => getUrl(c[0]).includes('/checkin') && (c[1] as RequestInit)?.method === 'PATCH');
        expect(JSON.parse((patchCall![1] as RequestInit).body as string).completedMaintenance).toEqual({ ct: true, pollution: true });
    });
});
