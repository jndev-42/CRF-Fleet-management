import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import CheckInForm from '@/app/qr/[token]/CheckInForm';
import type { ActiveTrip, QRVehicle } from '@/app/qr/[token]/types';

vi.mock('@/components/vehicle/ChecklistItems', () => ({
    default: () => null,
}));

const trip: ActiveTrip = {
    id: 't1',
    vehicleId: 'VPSP01',
    driverId: 'usr-1',
    secondDriverId: null,
    driverName: 'Jean Dupont',
    driverEmail: 'jean@croix-rouge.fr',
    secondDriverName: null,
    secondDriverEmail: null,
    missionType: 'Désinfection',
    missionName: null,
    checkOutAt: new Date().toISOString(),
    mileageOut: 12000,
    fuelOut: 40,
    conditionOut: 'Bon état',
};

const vehicle: QRVehicle = {
    id: 'VPSP01',
    name: 'VPSP 01',
    plate: 'AB-123-CD',
    type: 'VPSP',
    status: 'IN_USE',
    fuelLevel: 40,
    mileage: 12000,
    fuelType: 'Diesel',
    hasDSA: true,
    desinfTracking: false,
    parkingSpot: null,
    connection: null,
    maxFuelCapacity: 50,
    activeTrip: trip,
};

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
    fetchMock = vi.fn((url: string) => {
        if (String(url).includes('/desinf-responsables')) {
            return Promise.resolve(new Response(JSON.stringify({
                users: [{ id: 'usr-2', name: 'Marie Martin', email: 'marie@croix-rouge.fr' }],
            }), { status: 200 }));
        }
        return Promise.resolve(new Response(JSON.stringify({}), { status: 200 }));
    });
    vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('CheckInForm (QR) — responsable de la désinfection', () => {
    it("charge les responsables via la route QR dédiée (et non GET /api/users, réservé aux gestionnaires)", async () => {
        render(<CheckInForm vehicle={vehicle} token="tok-1" onSuccess={vi.fn()} />);

        await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/qr/tok-1/desinf-responsables'));
        expect(fetchMock.mock.calls.some(([u]) => String(u).startsWith('/api/users'))).toBe(false);

        fireEvent.click(screen.getByRole('button', { name: /Sélectionner un responsable/ }));
        expect(await screen.findByRole('option', { name: /Marie Martin/ })).toBeTruthy();
    });

    it('ne charge rien pour une mission sans désinfection', async () => {
        render(<CheckInForm vehicle={{ ...vehicle, activeTrip: { ...trip, missionType: 'DPS' } }} token="tok-1" onSuccess={vi.fn()} />);
        await new Promise(r => setTimeout(r, 0));
        expect(fetchMock.mock.calls.some(([u]) => String(u).includes('/desinf-responsables'))).toBe(false);
    });
});

describe('CheckInForm (QR) — seuil carburant au retour', () => {
    it("reprend le seuil de l'UL dans l'aide (thermique)", async () => {
        render(<CheckInForm vehicle={{ ...vehicle, minFuelReturnPercent: 50, activeTrip: { ...trip, missionType: 'DPS' } }} token="tok-1" onSuccess={vi.fn()} />);
        expect(await screen.findByText(/En dessous de 50 % \(1\/2\), le plein doit être fait avant le retour/)).toBeTruthy();
    });

    it('aucune aide de seuil pour un véhicule électrique', async () => {
        render(<CheckInForm vehicle={{ ...vehicle, fuelType: 'Électrique', minFuelReturnPercent: 50, activeTrip: { ...trip, missionType: 'DPS' } }} token="tok-1" onSuccess={vi.fn()} />);
        await new Promise(r => setTimeout(r, 0));
        expect(screen.queryByText(/le plein doit être fait avant le retour/)).toBeNull();
    });
});

describe('CheckInForm (QR) — opérations effectuées (Révision / Contrôle technique)', () => {
    const vlVehicle: QRVehicle = { ...vehicle, id: 'VL01', type: 'VL', activeTrip: { ...trip, missionType: 'Révision / Contrôle technique' } };

    function checkinBody() {
        const call = fetchMock.mock.calls.find(([u]) => String(u).endsWith('/checkin'));
        return JSON.parse((call![1] as RequestInit).body as string);
    }

    it("n'affiche pas la section pour un autre motif", async () => {
        render(<CheckInForm vehicle={{ ...vlVehicle, pollutionTracking: true, activeTrip: { ...trip, missionType: 'DPS' } }} token="tok-1" onSuccess={vi.fn()} />);
        await new Promise(r => setTimeout(r, 0));
        expect(screen.queryByText('Opérations effectuées')).toBeNull();
    });

    it('sans suivi pollution : pas de case pollution ; rien coché → aucun passage déclaré', async () => {
        const onSuccess = vi.fn();
        render(<CheckInForm vehicle={{ ...vlVehicle, pollutionTracking: false }} token="tok-1" onSuccess={onSuccess} />);
        expect(await screen.findByText('Opérations effectuées')).toBeTruthy();
        expect(screen.queryByLabelText('Contrôle pollution')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: /Confirmer le retour/ }));
        await waitFor(() => expect(onSuccess).toHaveBeenCalled());
        expect(checkinBody().completedMaintenance).toEqual({});
    });

    it('avec suivi pollution : envoie CT + révision + pollution', async () => {
        const onSuccess = vi.fn();
        render(<CheckInForm vehicle={{ ...vlVehicle, pollutionTracking: true }} token="tok-1" onSuccess={onSuccess} />);
        fireEvent.click(await screen.findByLabelText('Contrôle technique'));
        fireEvent.click(screen.getByLabelText('Révision'));
        fireEvent.click(screen.getByLabelText('Contrôle pollution'));
        fireEvent.click(screen.getByRole('button', { name: /Confirmer le retour/ }));
        await waitFor(() => expect(onSuccess).toHaveBeenCalled());
        expect(checkinBody().completedMaintenance).toEqual({ ct: true, revision: true, pollution: true });
    });
});

describe('CheckInForm (QR) — désinfection à chaque retour d\'un VPSP (desinfOnReturn)', () => {
    const lotInput = () => screen.getByText('Numéro de lot du produit *').parentElement!.querySelector('input') as HTMLInputElement;

    it('VPSP avec desinfOnReturn : affiche lot + type et bloque la validation sans lot', async () => {
        render(<CheckInForm vehicle={{ ...vehicle, desinfOnReturn: true, activeTrip: { ...trip, missionType: 'DPS' } }} token="tok-1" onSuccess={vi.fn()} />);
        expect(await screen.findByText('Type de désinfection *')).toBeTruthy();
        // Lot blanc : passe le `required` natif, refusé par la validation du formulaire.
        fireEvent.change(lotInput(), { target: { value: '   ' } });
        fireEvent.click(screen.getByRole('button', { name: /Confirmer le retour/ }));
        expect(await screen.findByText('Le numéro de lot et le type de désinfection sont obligatoires.')).toBeTruthy();
        expect(fetchMock.mock.calls.some(([u]) => String(u).includes('/checkin'))).toBe(false);
    });

    const typeSelect = () => screen.getByText('Type de désinfection *').parentElement!.querySelector('select') as HTMLSelectElement;
    const helpText = 'La désinfection complète se fait par la mission 🧴 Désinfection.';

    it('VPSP avec desinfOnReturn : propose Simple et Pas de désinf (pas Complète) avec une aide', async () => {
        render(<CheckInForm vehicle={{ ...vehicle, desinfOnReturn: true, activeTrip: { ...trip, missionType: 'DPS' } }} token="tok-1" onSuccess={vi.fn()} />);
        await screen.findByText('Type de désinfection *');
        expect(Array.from(typeSelect().options).map(o => o.value)).toEqual(['simple', 'aucune']);
        expect(screen.getByText(helpText)).toBeTruthy();
    });

    it('non-VPSP avec desinfTracking : propose Simple, Complète et Pas de désinf', async () => {
        render(<CheckInForm vehicle={{ ...vehicle, type: 'VL', desinfTracking: true, activeTrip: { ...trip, missionType: 'DPS' } }} token="tok-1" onSuccess={vi.fn()} />);
        await screen.findByText('Type de désinfection *');
        expect(Array.from(typeSelect().options).map(o => o.value)).toEqual(['simple', 'complète', 'aucune']);
        expect(screen.queryByText(helpText)).toBeNull();
    });

    it('« Pas de désinf » masque le lot et envoie le retour sans lot', async () => {
        const onSuccess = vi.fn();
        render(<CheckInForm vehicle={{ ...vehicle, desinfOnReturn: true, activeTrip: { ...trip, missionType: 'DPS' } }} token="tok-1" onSuccess={onSuccess} />);
        await screen.findByText('Type de désinfection *');
        fireEvent.change(typeSelect(), { target: { value: 'aucune' } });
        expect(screen.queryByText('Numéro de lot du produit *')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: /Confirmer le retour/ }));
        await waitFor(() => expect(onSuccess).toHaveBeenCalled());
        const call = fetchMock.mock.calls.find(([u]) => String(u).endsWith('/checkin'));
        const body = JSON.parse((call![1] as RequestInit).body as string);
        expect(body.desinfType).toBe('aucune');
        expect(body.desinfLotNumber).toBeUndefined();
    });

    it('VPSP sans l\'option : champs absents', async () => {
        render(<CheckInForm vehicle={{ ...vehicle, desinfOnReturn: false, activeTrip: { ...trip, missionType: 'DPS' } }} token="tok-1" onSuccess={vi.fn()} />);
        await screen.findByRole('button', { name: /Confirmer le retour/ });
        expect(screen.queryByText('Numéro de lot du produit *')).toBeNull();
    });

    it('mission Désinfection : pas de champs « à chaque retour »', async () => {
        render(<CheckInForm vehicle={{ ...vehicle, desinfOnReturn: true }} token="tok-1" onSuccess={vi.fn()} />);
        await screen.findByRole('button', { name: /Confirmer le retour/ });
        expect(screen.queryByText('Type de désinfection *')).toBeNull();
    });
});
