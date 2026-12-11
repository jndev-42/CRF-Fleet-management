import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import EditIdentityModal from '@/components/vehicle/modals/EditIdentityModal';
import VehicleIdentityCard from '@/components/vehicle/VehicleIdentityCard';
import type { Vehicle } from '@/app/vehicles/[id]/types';

const vpsp = {
    id: 'v-1', name: 'VPSP 753', type: 'VPSP', plate: 'FV-107-FA', status: 'AVAILABLE',
    parkingSpot: null, fuelLevel: 80, mileage: 1000, hasDSA: false, desinfTracking: true, desinfIntervalMonths: 3,
    notes: '', vin: 'VF3YCCNFB12N79181', connection: null, fuelType: 'Diesel', transmission: null, maxFuelCapacity: null,
    maxBatteryCapacityKwh: null, lastDesinfDate: null, nextDesinfMaxDate: null, firstRegistrationDate: '2020-11-19',
    revisionKmInterval: null, revisionYearInterval: null, trips: [],
    brand: 'PEUGEOT', model: 'Boxer', seats: 5, insurance: 'Tous risques', bausSerialNumber: 'P03124-13',
} as unknown as Vehicle;

beforeEach(() => {
    vi.restoreAllMocks();
});

describe('VehicleIdentityCard', () => {
    it('affiche le VIN', () => {
        render(<VehicleIdentityCard vehicle={vpsp} />);
        expect(screen.getByText('VIN')).toBeTruthy();
        expect(screen.getByText('VF3YCCNFB12N79181')).toBeTruthy();
    });

    it('affiche le crayon seulement quand onEdit est fourni', () => {
        const { rerender, container } = render(<VehicleIdentityCard vehicle={vpsp} />);
        const before = container.querySelectorAll('button').length;
        const onEdit = vi.fn();
        rerender(<VehicleIdentityCard vehicle={vpsp} onEdit={onEdit} />);
        const buttons = container.querySelectorAll('button');
        expect(buttons.length).toBe(before + 1);
        fireEvent.click(buttons[buttons.length - 1]);
        expect(onEdit).toHaveBeenCalled();
    });
});

describe('EditIdentityModal', () => {
    it('pré-remplit les champs, dont la date de MEC et le VIN', () => {
        render(<EditIdentityModal vehicle={vpsp} onClose={vi.fn()} onSuccess={vi.fn()} />);
        expect((screen.getByLabelText('Marque') as HTMLInputElement).value).toBe('PEUGEOT');
        expect((screen.getByLabelText('Date de MEC (1ère immatriculation)') as HTMLInputElement).value).toBe('2020-11-19');
        expect((screen.getByLabelText('VIN') as HTMLInputElement).value).toBe('VF3YCCNFB12N79181');
    });

    it('envoie les métadonnées et le VIN puis appelle onSuccess', async () => {
        const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true }), { status: 200 }));
        vi.spyOn(global, 'fetch').mockImplementation(fetchMock as typeof fetch);
        const onSuccess = vi.fn();
        render(<EditIdentityModal vehicle={vpsp} onClose={vi.fn()} onSuccess={onSuccess} />);
        fireEvent.change(screen.getByLabelText('Modèle'), { target: { value: 'Jumper' } });
        fireEvent.change(screen.getByLabelText('VIN'), { target: { value: 'vf3nouveau' } });
        fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));

        await waitFor(() => expect(onSuccess).toHaveBeenCalled());
        const [url, init] = fetchMock.mock.calls[0];
        expect(url).toBe('/api/vehicles/VPSP%20753');
        expect(JSON.parse(init.body)).toMatchObject({
            brand: 'PEUGEOT', model: 'Jumper', seats: 5, insurance: 'Tous risques',
            bausSerialNumber: 'P03124-13', firstRegistrationDate: '2020-11-19', vin: 'VF3NOUVEAU',
        });
    });

    it('verrouille le VIN et ne l\'envoie pas pour un véhicule connecté', async () => {
        const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true }), { status: 200 }));
        vi.spyOn(global, 'fetch').mockImplementation(fetchMock as typeof fetch);
        const connected = { ...vpsp, connection: { brand: 'RENAULT', status: 'CONNECTED', lastError: null, connectedAt: '2026-01-01' } } as Vehicle;
        render(<EditIdentityModal vehicle={connected} onClose={vi.fn()} onSuccess={vi.fn()} />);
        expect((screen.getByLabelText('VIN') as HTMLInputElement).disabled).toBe(true);
        expect(screen.getByText('Géré par la connexion constructeur')).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
        await waitFor(() => expect(fetchMock).toHaveBeenCalled());
        expect(JSON.parse(fetchMock.mock.calls[0][1].body)).not.toHaveProperty('vin');
    });

    it('affiche l\'erreur de l\'API sans fermer', async () => {
        vi.spyOn(global, 'fetch').mockResolvedValue(new Response(JSON.stringify({ error: 'Données invalides' }), { status: 400 }));
        const onSuccess = vi.fn();
        render(<EditIdentityModal vehicle={vpsp} onClose={vi.fn()} onSuccess={onSuccess} />);
        fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
        expect(await screen.findByRole('alert')).toBeTruthy();
        expect(screen.getByText('Données invalides')).toBeTruthy();
        expect(onSuccess).not.toHaveBeenCalled();
    });
});
