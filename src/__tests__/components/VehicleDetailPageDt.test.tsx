/**
 * Tests RTL — page `/vehicles/[id]` avec une DT active : mode lecture seule (`isDtManager`)
 * et section « suivi technique » masquée pour le véhicule d'une UL (le suivi d'une DT ne
 * porte que ses véhicules propres).
 */
import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const state = vi.hoisted(() => ({
    vehicle: null as Record<string, unknown> | null,
    roles: ['DT'] as string[],
    search: '' as string,
    session: null as Record<string, unknown> | null,
}));

vi.mock('next/navigation', () => ({
    useParams: () => ({ id: 'VL-P18' }),
    useRouter: () => ({ push: vi.fn() }),
    useSearchParams: () => new URLSearchParams(state.search),
}));
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: state.session, status: 'authenticated' }) }));
vi.mock('@/app/vehicles/[id]/useVehicleDetail', () => ({
    useVehicleDetail: () => ({
        vehicle: state.vehicle,
        setVehicle: vi.fn(),
        renaultData: null,
        setRenaultData: vi.fn(),
        loading: false,
        loadingRenault: false,
        userRoles: state.roles,
        currentUserEmail: 'dt@test.com',
        currentUserUlId: (state.session?.user as { ulId?: string } | undefined)?.ulId,
        licenseBlocked: false,
        users: [],
        maintenanceRecords: [],
        fetchVehicle: vi.fn(),
        bumpMaintenanceRefresh: vi.fn(),
    }),
}));
vi.mock('@/app/vehicles/[id]/VehicleDetailHeader', () => ({
    default: ({ isDtView, userRoles }: { isDtView: boolean; userRoles: string[] }) => (
        <div data-testid="header" data-dtview={String(isDtView)} data-roles={userRoles.join(',')} />
    ),
}));
vi.mock('@/components/vehicle/VehicleFleetHistory', () => ({ default: () => <div>Suivi technique du véhicule</div> }));
vi.mock('@/app/vehicles/[id]/VehicleDetailBanners', () => ({ default: () => null }));
vi.mock('@/app/vehicles/[id]/VehicleDetailGrid', () => ({ default: () => null }));
vi.mock('@/app/vehicles/[id]/TripHistoryList', () => ({ default: () => null }));
vi.mock('@/components/vehicle/ReservationBlock', () => ({ default: () => null }));
vi.mock('@/components/vehicle/VehicleConnectionBlock', () => ({ default: () => null }));
vi.mock('@/components/vehicle/VehicleNotes', () => ({ default: () => null }));
vi.mock('@/components/ui/PdfReader', () => ({ default: () => null }));

import VehicleDetailPage from '@/app/vehicles/[id]/page';

const vehicle = (ulId: string) => ({
    id: 'veh-1', name: 'VL-P18', type: 'VL', plate: 'AB-123-CD', status: 'AVAILABLE', ulId, hasDSA: false, trips: [],
});
const dtSession = (extra: Record<string, unknown> = {}) => ({
    user: { ulId: 'ul-dt-dt-75', dtId: 'dt-dt-75', dtUlIds: ['ul-dt-dt-75', 'ul-paris-18'], roles: ['DT'], ...extra },
});
const isDtViewProp = () => screen.getByTestId('header').getAttribute('data-dtview');

beforeEach(() => {
    state.roles = ['DT'];
    state.search = '';
    state.session = dtSession();
    state.vehicle = vehicle('ul-paris-18');
});

describe('VehicleDetailPage — DT active, gestion (isDtManager)', () => {
    it('véhicule d\'une UL de la DT : pas de lecture seule, même avec ?dtView=true', () => {
        state.search = 'dtView=true';
        render(<VehicleDetailPage />);
        expect(isDtViewProp()).toBe('false');
        expect(screen.queryByText('Mode Vue globale (Lecture seule)')).toBeNull();
    });

    it('véhicule propre de la DT (UL d\'appui) : pas de lecture seule', () => {
        state.vehicle = vehicle('ul-dt-dt-75');
        render(<VehicleDetailPage />);
        expect(isDtViewProp()).toBe('false');
    });

    it('véhicule d\'une autre DT : lecture seule', () => {
        state.vehicle = vehicle('ul-lyon');
        render(<VehicleDetailPage />);
        expect(isDtViewProp()).toBe('true');
        expect(screen.getByText('Mode Vue globale (Lecture seule)')).toBeTruthy();
    });

    it('SUPER_ADMIN avec une DT active : géré comme un porteur DT', () => {
        state.roles = ['SUPER_ADMIN'];
        state.session = dtSession({ roles: ['SUPER_ADMIN'] });
        state.search = 'dtView=true';
        render(<VehicleDetailPage />);
        expect(isDtViewProp()).toBe('false');
    });

    it('DT non active : une UL de la DT reste en lecture seule (?dtView=true)', () => {
        state.session = dtSession({ ulId: 'ul-lyon', dtId: null, dtUlIds: [] });
        state.search = 'dtView=true';
        render(<VehicleDetailPage />);
        expect(isDtViewProp()).toBe('true');
    });
});

describe('VehicleDetailPage — suivi technique avec une DT active', () => {
    it('masqué pour le véhicule d\'une UL, affiché pour un véhicule propre de la DT', () => {
        const { unmount } = render(<VehicleDetailPage />);
        expect(screen.queryByText('Suivi technique du véhicule')).toBeNull();
        unmount();

        state.vehicle = vehicle('ul-dt-dt-75');
        render(<VehicleDetailPage />);
        expect(screen.getByText('Suivi technique du véhicule')).toBeTruthy();
    });

    it('toujours affiché sans DT active', () => {
        state.session = dtSession({ ulId: 'ul-paris-18', dtId: null, dtUlIds: [] });
        render(<VehicleDetailPage />);
        expect(screen.getByText('Suivi technique du véhicule')).toBeTruthy();
    });
});

describe('VehicleDetailPage — véhicule propre d\'une DT ouvert par un chauffeur sans DT active', () => {
    const own = () => ({ ...vehicle('ul-dt-dt-75'), isDtOwned: true });
    const ulSession = (extra: Record<string, unknown> = {}) => ({ user: { ulId: 'ul-paris-18', roles: ['CHVL'], ...extra } });
    const rolesProp = () => screen.getByTestId('header').getAttribute('data-roles');

    it('chauffeur : pas de lecture seule (même avec ?dtView=true) et suivi technique masqué', () => {
        state.roles = ['CHVL'];
        state.session = ulSession();
        state.vehicle = own();
        state.search = 'dtView=true';
        render(<VehicleDetailPage />);
        expect(isDtViewProp()).toBe('false');
        expect(screen.queryByText('Mode Vue globale (Lecture seule)')).toBeNull();
        expect(screen.queryByText('Suivi technique du véhicule')).toBeNull();
    });

    it('ADMIN + CHVL : seuls les rôles de chauffeur sont transmis à la fiche', () => {
        state.roles = ['ADMIN', 'RESP_VEHICULE', 'CHVL'];
        state.session = ulSession({ roles: state.roles });
        state.vehicle = own();
        render(<VehicleDetailPage />);
        expect(rolesProp()).toBe('CHVL');
    });

    it('SUPER_ADMIN : rôles complets conservés', () => {
        state.roles = ['SUPER_ADMIN', 'CHVL'];
        state.session = ulSession({ roles: state.roles });
        state.vehicle = own();
        render(<VehicleDetailPage />);
        expect(rolesProp()).toBe('SUPER_ADMIN,CHVL');
    });

    it('porteur DT avec la DT active : rôles complets conservés', () => {
        state.roles = ['DT', 'CHVL'];
        state.session = dtSession({ roles: state.roles });
        state.vehicle = own();
        render(<VehicleDetailPage />);
        expect(rolesProp()).toBe('DT,CHVL');
    });
});
