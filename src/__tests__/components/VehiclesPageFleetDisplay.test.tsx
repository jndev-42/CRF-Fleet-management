/**
 * Tests RTL — `/vehicles` : bascule « Cartes / Tableau ».
 *  - visible pour les gestionnaires véhicules et la DT, absente pour un chauffeur ;
 *  - la préférence « Tableau » affiche le tableau, en Vue UL comme en Vue DT ;
 *  - sur téléphone : bascule masquée, cartes affichées, préférence non modifiée.
 */
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const state = vi.hoisted(() => ({
    roles: ['RESP_VEHICULE'] as string[],
    dtView: false,
    phone: false,
    mode: 'cards' as 'cards' | 'table',
    setMode: vi.fn(),
    setColumns: vi.fn(),
    prefEnabled: [] as boolean[],
}));

vi.mock('next/navigation', () => ({
    useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
    usePathname: () => '/vehicles',
    useSearchParams: () => new URLSearchParams(state.dtView ? 'vue=dt' : ''),
}));
vi.mock('next-auth/react', () => ({
    useSession: () => ({ data: { user: { email: 'u@test.com', roles: state.roles, ulId: 'ul-paris-18' } }, status: 'authenticated' }),
}));
vi.mock('@/lib/contexts/ULContext', () => ({
    useUL: () => ({ activeUL: { id: 'ul-paris-18', name: 'Paris 18', dtId: 'dt-dt-75', dtCode: 'DT 75' }, activeDT: null }),
}));
vi.mock('@/app/vehicles/useFleetVehicles', () => ({
    useFleetVehicles: () => ({
        vehicles: [{
            id: 'v1', name: 'VL 18', type: 'VL', plate: 'AA-018-AA', status: 'AVAILABLE', hasActiveMaintenance: false,
            parkingSpot: null, fuelLevel: 80, mileage: 1000, hasDSA: false, notes: null, vin: null, connection: null,
            fuelType: null, transmission: null, photoUpdatedAt: null, trips: [], ulName: 'Paris 18',
            availability: { status: 'AVAILABLE' },
        }],
        loading: false, error: null, renaultData: {}, hasDtData: true, refetch: vi.fn(),
    }),
}));
vi.mock('@/app/vehicles/useFleetTrackingView', () => ({
    useFleetTrackingView: () => ({ isTracking: false, setTracking: vi.fn() }),
}));
vi.mock('@/app/vehicles/useIsPhone', () => ({ useIsPhone: () => state.phone }));
vi.mock('@/app/vehicles/useFleetViewPreference', () => ({
    useFleetViewPreference: (enabled: boolean) => {
        state.prefEnabled.push(enabled);
        return {
            preference: { mode: enabled ? state.mode : 'cards', columns: ['ul', 'name', 'plate'] },
            loaded: true,
            setMode: state.setMode,
            setColumns: state.setColumns,
        };
    },
}));
vi.mock('@/components/vehicle/VehicleCalendar', () => ({ default: () => null }));
vi.mock('@/components/vehicle/modals/AddVehicleModal', () => ({ default: () => null }));
vi.mock('@/components/fleetTracking/FleetTrackingPanel', () => ({ default: () => null }));
vi.mock('@/app/vehicles/QuickBorrowSection', () => ({ default: () => null }));
vi.mock('@/app/vehicles/QuickReturnSection', () => ({ default: () => null }));
vi.mock('@/app/vehicles/QuickReservationSection', () => ({ default: () => null }));
vi.mock('@/app/vehicles/FleetViewToggle', () => ({ default: () => null }));
vi.mock('@/app/vehicles/VehicleCard', () => ({ default: ({ vehicle }: { vehicle: { name: string } }) => <div data-testid="card">{vehicle.name}</div> }));

import VehiclesPage from '@/app/vehicles/page';

const toggle = () => screen.queryByRole('group', { name: 'Affichage des véhicules' });

describe('/vehicles — bascule Cartes / Tableau', () => {
    beforeEach(() => {
        state.roles = ['RESP_VEHICULE'];
        state.dtView = false;
        state.phone = false;
        state.mode = 'cards';
        state.setMode.mockReset();
        state.setColumns.mockReset();
        state.prefEnabled = [];
    });

    it.each([['RESP_VEHICULE'], ['ADMIN'], ['SUPER_ADMIN'], ['DT']])('visible pour %s', role => {
        state.roles = [role];
        render(<VehiclesPage />);
        expect(toggle()).toBeTruthy();
    });

    it.each([['CHVL'], ['CHVPSP'], ['CADRE']])('absente pour %s, préférence non chargée, cartes', role => {
        state.roles = [role];
        state.mode = 'table';
        render(<VehiclesPage />);
        expect(toggle()).toBeNull();
        expect(state.prefEnabled.every(e => e === false)).toBe(true);
        expect(screen.getByTestId('card')).toBeTruthy();
        expect(screen.queryByRole('table')).toBeNull();
    });

    it('préférence Cartes : cartes ; clic sur Tableau : enregistre le mode', () => {
        render(<VehiclesPage />);
        expect(screen.getByTestId('card')).toBeTruthy();
        expect(screen.getByRole('button', { name: /Cartes/ }).getAttribute('aria-pressed')).toBe('true');
        fireEvent.click(screen.getByRole('button', { name: /Tableau/ }));
        expect(state.setMode).toHaveBeenCalledWith('table');
    });

    it('préférence Tableau en Vue UL : tableau, sans colonne UL', () => {
        state.mode = 'table';
        render(<VehiclesPage />);
        expect(screen.getByRole('table')).toBeTruthy();
        expect(screen.queryByTestId('card')).toBeNull();
        expect(screen.queryByRole('columnheader', { name: /^UL/ })).toBeNull();
        expect(screen.getByRole('button', { name: /Tableau/ }).getAttribute('aria-pressed')).toBe('true');
    });

    it('préférence Tableau en Vue DT (porteur DT) : tableau avec colonne UL', () => {
        state.roles = ['DT'];
        state.mode = 'table';
        state.dtView = true;
        render(<VehiclesPage />);
        expect(screen.getByRole('table')).toBeTruthy();
        expect(screen.getByRole('columnheader', { name: /^UL/ })).toBeTruthy();
    });

    it('choix des colonnes : seulement en mode Tableau, et le masquage retire la colonne', () => {
        const { unmount } = render(<VehiclesPage />);
        expect(screen.queryByRole('button', { name: /Colonnes/ })).toBeNull();
        unmount();
        state.mode = 'table';
        render(<VehiclesPage />);
        fireEvent.click(screen.getByRole('button', { name: /Colonnes/ }));
        fireEvent.click(screen.getByLabelText('Immat'));
        expect(state.setColumns).toHaveBeenCalledWith(['ul', 'name']);
    });

    it('téléphone : bascule masquée et cartes, même avec la préférence Tableau, sans l\'écraser', () => {
        state.mode = 'table';
        state.phone = true;
        render(<VehiclesPage />);
        expect(toggle()).toBeNull();
        expect(screen.getByTestId('card')).toBeTruthy();
        expect(screen.queryByRole('table')).toBeNull();
        expect(state.setMode).not.toHaveBeenCalled();
    });
});
