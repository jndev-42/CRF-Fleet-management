import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import TripItem from '@/components/vehicle/TripItem';
import type { Trip, Vehicle } from '@/app/vehicles/[id]/types';

const vehicle = { id: 'VL001', name: 'VL186', type: 'VL' } as unknown as Vehicle;

function trip(driveFolderId: string | null): Trip {
    return {
        id: 'trip-1', driverId: 'u1', secondDriverId: null, driverName: 'Alice', driverEmail: null,
        secondDriverName: null, secondDriverEmail: null, missionType: 'Logistique', missionName: null,
        checkOutAt: '2026-11-08T10:00:00Z', checkInAt: '2026-11-08T12:00:00Z', mileageOut: 1000, mileageIn: 1010,
        fuelOut: 50, fuelIn: 45, parkingOut: null, parkingIn: null, conditionOut: 'BON', conditionIn: 'BON',
        cleanlinessOut: null, cleanlinessIn: null, dsaChecked: false, commentsOut: null, commentsIn: null,
        incident: null, parkingPhoto: null, driveFolderId,
    } as unknown as Trip;
}

function renderItem(driveFolderId: string | null) {
    const onViewPhotos = vi.fn();
    render(<TripItem trip={trip(driveFolderId)} vehicle={vehicle} userRoles={['CHVL']} onDelete={vi.fn()} onViewPhotos={onViewPhotos} />);
    return onViewPhotos;
}

describe('TripItem — bouton « Voir les photos »', () => {
    it('préfixe R2 : bouton affiché, onViewPhotos reçoit le préfixe', () => {
        const ref = 'trip-photos/paris-18/vl186-20261108-100000-a1b2';
        const onViewPhotos = renderItem(ref);
        fireEvent.click(screen.getByRole('button', { name: /Voir les photos/ }));
        expect(onViewPhotos).toHaveBeenCalledWith(ref);
    });

    it.each([['1AbCdrive'], [null]])('référence %j : aucun bouton', (ref) => {
        renderItem(ref);
        expect(screen.queryByRole('button', { name: /Voir les photos/ })).toBeNull();
    });
});

describe('TripItem — responsable de la mission', () => {
    function renderLead(missionLeadName: string | null) {
        render(<TripItem trip={{ ...trip(null), missionLeadName }} vehicle={vehicle} userRoles={['CHVL']} onDelete={vi.fn()} onViewPhotos={vi.fn()} />);
    }

    it('affiche le responsable quand il est renseigné', () => {
        renderLead('Paul D.');
        expect(screen.getByText('Responsable : Paul D.')).toBeTruthy();
    });

    it('n\'affiche rien sinon', () => {
        renderLead(null);
        expect(screen.queryByText(/Responsable :/)).toBeNull();
    });
});

describe('TripItem — sortie sans photo', () => {
    it('affiche « Départ sans photo » pour une dérogation, sans mention d\'urgence', () => {
        const { container } = render(<TripItem trip={{ ...trip(null), photosSkipped: true }} vehicle={vehicle} userRoles={['CHVL']} onDelete={vi.fn()} onViewPhotos={vi.fn()} />);
        expect(screen.getByText(/Départ sans photo/)).toBeTruthy();
        expect(screen.queryByText(/Retour sans photo/)).toBeNull();
        expect(container.textContent?.toLowerCase()).not.toContain('urgence');
    });

    it('affiche « Retour sans photo » pour une dérogation au retour', () => {
        render(<TripItem trip={{ ...trip(null), photosSkippedIn: true }} vehicle={vehicle} userRoles={['CHVL']} onDelete={vi.fn()} onViewPhotos={vi.fn()} />);
        expect(screen.getByText(/Retour sans photo/)).toBeTruthy();
        expect(screen.queryByText(/Départ sans photo/)).toBeNull();
    });

    it('affiche les deux pastilles quand départ et retour sont sans photo', () => {
        render(<TripItem trip={{ ...trip(null), photosSkipped: true, photosSkippedIn: true }} vehicle={vehicle} userRoles={['CHVL']} onDelete={vi.fn()} onViewPhotos={vi.fn()} />);
        expect(screen.getByText(/Départ sans photo/)).toBeTruthy();
        expect(screen.getByText(/Retour sans photo/)).toBeTruthy();
    });

    it('rien sans dérogation', () => {
        render(<TripItem trip={trip(null)} vehicle={vehicle} userRoles={['CHVL']} onDelete={vi.fn()} onViewPhotos={vi.fn()} />);
        expect(screen.queryByText(/sans photo/)).toBeNull();
    });
});

describe('TripItem — désinfection', () => {
    function renderDesinf(missionType: string, desinfType: string | null, desinfLotNumber: string | null = null) {
        render(<TripItem trip={{ ...trip(null), missionType, desinfType, desinfLotNumber }} vehicle={vehicle} userRoles={['CHVL']} onDelete={vi.fn()} onViewPhotos={vi.fn()} />);
    }

    it('« aucune » : badge et détail « Pas de désinf », sans lot', () => {
        renderDesinf('DPS', 'aucune');
        expect(screen.getAllByText('🚫 Pas de désinf')).toHaveLength(2);
        expect(screen.queryByText(/Lot/)).toBeNull();
    });

    it('mission Désinfection : affichée « trimestrielle »', () => {
        renderDesinf('Désinfection', null, 'LOT-P');
        expect(screen.getByText('Désinf. : 📅 Trimestrielle')).toBeTruthy();
        expect(screen.getByText('📅 Trimestrielle')).toBeTruthy();
    });

    it('mission Désinfection en cours (pas encore rendue) : aucun badge', () => {
        render(<TripItem trip={{ ...trip(null), missionType: 'Désinfection', desinfType: null, checkInAt: null }} vehicle={vehicle} userRoles={['CHVL']} onDelete={vi.fn()} onViewPhotos={vi.fn()} />);
        expect(screen.queryByText(/Désinf\. :/)).toBeNull();
        expect(screen.queryByText('📅 Trimestrielle')).toBeNull();
    });

    it('retour : niveau saisi, sous le même libellé que l\'historique', () => {
        renderDesinf('DPS', 'simple', 'LOT-R');
        expect(screen.getByText('Désinf. : 🧼 Simple')).toBeTruthy();
        cleanup();
        renderDesinf('Maraude', 'complète', 'LOT-R');
        expect(screen.getByText('Désinf. : ✨ Complète (quotidienne)')).toBeTruthy();
    });

    it('rien sans désinfection', () => {
        renderDesinf('DPS', null);
        expect(screen.queryByText(/Désinf/)).toBeNull();
    });
});
