/**
 * Tests RTL — page `/vehicles/[id]` : après un retour réussi, l'historique d'entretien
 * est relu (un retour « Révision / Contrôle technique » peut créer des passages).
 */
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('next/navigation', () => ({
    useParams: () => ({ id: 'VL 1' }),
    useRouter: () => ({ push: vi.fn() }),
    useSearchParams: () => new URLSearchParams(),
}));

const hookState = vi.hoisted(() => ({
    bumpMaintenanceRefresh: vi.fn(),
    fetchVehicle: vi.fn(),
}));
vi.mock('@/app/vehicles/[id]/useVehicleDetail', () => ({
    useVehicleDetail: () => ({
        vehicle: {
            id: 'veh-1', name: 'VL 1', type: 'VL', plate: 'AB-123-CD', status: 'IN_USE', ulId: 'ul-paris-18', hasDSA: false,
            trips: [{ id: 'trip-1', checkInAt: null, missionType: 'Révision / Contrôle technique', driverId: 'u1' }],
        },
        setVehicle: vi.fn(),
        renaultData: null,
        setRenaultData: vi.fn(),
        loading: false,
        loadingRenault: false,
        userRoles: ['ADMIN'],
        currentUserEmail: 'admin@test.com',
        currentUserUlId: 'ul-paris-17',
        licenseBlocked: false,
        users: [],
        maintenanceRecords: [],
        fetchVehicle: hookState.fetchVehicle,
        bumpMaintenanceRefresh: hookState.bumpMaintenanceRefresh,
    }),
}));

// L'en-tête ouvre la modale de retour ; la modale réussit aussitôt.
vi.mock('@/app/vehicles/[id]/VehicleDetailHeader', () => ({
    default: ({ onCheckIn }: { onCheckIn: () => void }) => <button onClick={onCheckIn}>Rendre</button>,
}));
vi.mock('@/components/vehicle/modals/CheckInModal', () => ({
    default: ({ onSuccess, onRefetch }: { onSuccess: () => void; onRefetch?: () => void }) => (
        <button onClick={() => { onSuccess(); onRefetch?.(); }}>Valider le retour</button>
    ),
}));
vi.mock('@/app/vehicles/[id]/VehicleDetailBanners', () => ({ default: () => null }));
vi.mock('@/app/vehicles/[id]/VehicleDetailGrid', () => ({ default: () => null }));
vi.mock('@/app/vehicles/[id]/TripHistoryList', () => ({ default: () => null }));
vi.mock('@/components/vehicle/ReservationBlock', () => ({ default: () => null }));
vi.mock('@/components/vehicle/VehicleConnectionBlock', () => ({ default: () => null }));
vi.mock('@/components/vehicle/VehicleNotes', () => ({ default: () => null }));
vi.mock('@/components/vehicle/VehicleFleetHistory', () => ({ default: () => null }));
vi.mock('@/components/ui/PdfReader', () => ({ default: () => null }));

import VehicleDetailPage from '@/app/vehicles/[id]/page';

beforeEach(() => {
    hookState.bumpMaintenanceRefresh.mockClear();
    hookState.fetchVehicle.mockClear();
});

describe('VehicleDetailPage — retour du véhicule', () => {
    it("relit l'historique d'entretien après un retour réussi", () => {
        render(<VehicleDetailPage />);
        fireEvent.click(screen.getByRole('button', { name: 'Rendre' }));
        expect(hookState.bumpMaintenanceRefresh).not.toHaveBeenCalled();

        fireEvent.click(screen.getByRole('button', { name: 'Valider le retour' }));
        expect(hookState.bumpMaintenanceRefresh).toHaveBeenCalledTimes(1);
        expect(hookState.fetchVehicle).toHaveBeenCalled();
    });
});
