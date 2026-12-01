/**
 * Tests RTL — `/vehicles` : la bascule « Vue globale » est visible pour les chauffeurs
 * (CHVL / CHVPSP) d'une UL rattachée à une DT, sans action de gestion ; absente pour un
 * ADMIN sans rôle chauffeur ni DT et pour une UL sans DT.
 */
import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const state = vi.hoisted(() => ({
    roles: ['CHVL'] as string[],
    activeUL: { id: 'ul-paris-18', name: 'Paris 18', dtId: 'dt-dt-75', dtCode: 'DT 75' } as Record<string, unknown> | null,
    dtView: false,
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
    useUL: () => ({ activeUL: state.activeUL, activeDT: null }),
}));
vi.mock('@/app/vehicles/useFleetVehicles', () => ({
    useFleetVehicles: () => ({
        vehicles: [], loading: false, error: null, renaultData: {}, hasDtData: true, refetch: vi.fn(),
    }),
}));
vi.mock('@/app/vehicles/useFleetTrackingView', () => ({
    useFleetTrackingView: () => ({ isTracking: false, setTracking: vi.fn() }),
}));
vi.mock('@/components/vehicle/VehicleCalendar', () => ({ default: () => null }));
vi.mock('@/components/vehicle/modals/AddVehicleModal', () => ({ default: () => null }));
vi.mock('@/components/fleetTracking/FleetTrackingPanel', () => ({ default: () => null }));
vi.mock('@/app/vehicles/QuickBorrowSection', () => ({
    default: ({ userRoles }: { userRoles: string[] }) => <div data-testid="quick-borrow" data-roles={userRoles.join(',')} />,
}));
vi.mock('@/app/vehicles/QuickReturnSection', () => ({ default: () => null }));
vi.mock('@/app/vehicles/QuickReservationSection', () => ({
    default: ({ userRoles }: { userRoles: string[] }) => <div data-testid="quick-reservation" data-roles={userRoles.join(',')} />,
}));
vi.mock('@/app/vehicles/FleetViewToggle', () => ({ default: () => <div>Bascule suivi</div> }));

import VehiclesPage from '@/app/vehicles/page';

describe('/vehicles — Vue globale', () => {
    beforeEach(() => {
        state.roles = ['CHVL'];
        state.dtView = false;
        state.activeUL = { id: 'ul-paris-18', name: 'Paris 18', dtId: 'dt-dt-75', dtCode: 'DT 75' };
    });

    it.each([['CHVL'], ['CHVPSP']])('bascule visible pour un %s, sans bouton de gestion', (role) => {
        state.roles = [role];
        render(<VehiclesPage />);
        expect(screen.getByRole('button', { name: /Vue globale/ })).toBeTruthy();
        expect(screen.queryByRole('button', { name: /Ajouter un nouveau véhicule/ })).toBeNull();
        expect(screen.queryByText(/Vue DT|Vision DT/)).toBeNull();
    });

    it('vue globale ouverte : bandeau en lecture seule', () => {
        state.dtView = true;
        render(<VehiclesPage />);
        expect(screen.getByText(/Vue globale — DT 75 \(Lecture seule\)/)).toBeTruthy();
    });

    it('bascule absente pour un ADMIN sans rôle chauffeur ni DT', () => {
        state.roles = ['ADMIN'];
        render(<VehiclesPage />);
        expect(screen.queryByRole('button', { name: /Vue globale/ })).toBeNull();
    });

    it('bascule absente si l\'UL n\'a pas de DT', () => {
        state.activeUL = { id: 'ul-x', name: 'X', dtId: null, dtCode: null };
        render(<VehiclesPage />);
        expect(screen.queryByRole('button', { name: /Vue globale/ })).toBeNull();
    });

    describe('rôles transmis aux sections d\'emprunt et de réservation', () => {
        const roles = (id: string) => screen.getByTestId(id).getAttribute('data-roles');

        it('ADMIN + CHVL en vue globale : rôles de chauffeur seulement', () => {
            state.roles = ['ADMIN', 'RESP_VEHICULE', 'CHVL'];
            state.dtView = true;
            render(<VehiclesPage />);
            expect(roles('quick-borrow')).toBe('CHVL');
            expect(roles('quick-reservation')).toBe('CHVL');
        });

        it('hors vue globale : rôles complets', () => {
            state.roles = ['ADMIN', 'CHVL'];
            render(<VehiclesPage />);
            expect(roles('quick-borrow')).toBe('ADMIN,CHVL');
        });

        it('SUPER_ADMIN en vue globale : rôles complets conservés', () => {
            state.roles = ['SUPER_ADMIN', 'CHVL'];
            state.dtView = true;
            render(<VehiclesPage />);
            expect(roles('quick-borrow')).toBe('SUPER_ADMIN,CHVL');
        });
    });
});
