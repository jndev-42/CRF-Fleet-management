/**
 * Tests du contrôle « Attribution à une UL » et de sa carte sur la fiche véhicule.
 *
 * Fichiers testés : src/components/vehicle/VehicleAssignmentControl.tsx,
 * src/app/vehicles/[id]/VehicleAssignmentCard.tsx
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import VehicleAssignmentControl from '@/components/vehicle/VehicleAssignmentControl';
import VehicleAssignmentCard from '@/app/vehicles/[id]/VehicleAssignmentCard';
import type { Vehicle } from '@/app/vehicles/[id]/types';

const ULS = [{ id: 'ul-paris-15', name: 'Paris 15' }, { id: 'ul-paris-7', name: 'Paris 7' }];

const okJson = (data: unknown) => ({ ok: true, status: 200, json: async () => data }) as Response;
const errJson = (status: number, data: unknown) => ({ ok: false, status, json: async () => data }) as Response;

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

const select = () => screen.getByLabelText('Attribution à une UL') as HTMLSelectElement;
const optionLabels = () => Array.from(select().options).map(o => o.textContent);

describe('VehicleAssignmentControl', () => {
    it('ne charge les UL éligibles qu\'à la première interaction', async () => {
        fetchMock.mockResolvedValueOnce(okJson({ assignedUlId: null, uls: ULS }));
        render(<VehicleAssignmentControl vehicleKey="VPSP 753" assignedUlId={null} />);
        expect(fetchMock).not.toHaveBeenCalled();
        expect(optionLabels()).toEqual(['Aucune (géré par la DT)']);

        fireEvent.focus(select());
        await waitFor(() => expect(optionLabels()).toEqual(['Aucune (géré par la DT)', 'Paris 15', 'Paris 7']));
        expect(fetchMock).toHaveBeenCalledWith('/api/vehicles/VPSP%20753/assignment');

        fireEvent.focus(select());
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('avant chargement, affiche l\'attribution actuelle', () => {
        render(<VehicleAssignmentControl vehicleKey="VPSP 753" assignedUlId="ul-paris-15" assignedUlName="Paris 15" />);
        expect(select().value).toBe('ul-paris-15');
        expect(optionLabels()).toContain('Paris 15');
    });

    it('enregistre dès le choix (PATCH) et prévient l\'appelant', async () => {
        const onAssigned = vi.fn();
        fetchMock
            .mockResolvedValueOnce(okJson({ assignedUlId: null, uls: ULS }))
            .mockResolvedValueOnce(okJson({ success: true, assignedUlId: 'ul-paris-7', assignedUlName: 'Paris 7' }));
        render(<VehicleAssignmentControl vehicleKey="VPSP 753" assignedUlId={null} onAssigned={onAssigned} />);
        fireEvent.focus(select());
        await waitFor(() => expect(optionLabels()).toContain('Paris 7'));

        fireEvent.change(select(), { target: { value: 'ul-paris-7' } });
        await waitFor(() => expect(onAssigned).toHaveBeenCalledWith('ul-paris-7', 'Paris 7'));
        const [url, init] = fetchMock.mock.calls[1];
        expect(url).toBe('/api/vehicles/VPSP%20753/assignment');
        expect(init).toMatchObject({ method: 'PATCH', body: JSON.stringify({ assignedUlId: 'ul-paris-7' }) });
        expect(select().value).toBe('ul-paris-7');
        expect(screen.getByRole('status').textContent).toBe('Attribution enregistrée');
    });

    it('« Aucune » envoie assignedUlId: null', async () => {
        fetchMock.mockResolvedValueOnce(okJson({ success: true, assignedUlId: null, assignedUlName: null }));
        render(<VehicleAssignmentControl vehicleKey="VPSP 753" assignedUlId="ul-paris-15" assignedUlName="Paris 15" />);
        fireEvent.change(select(), { target: { value: '' } });
        await waitFor(() => expect(fetchMock).toHaveBeenCalled());
        expect(fetchMock.mock.calls[0][1]).toMatchObject({ body: JSON.stringify({ assignedUlId: null }) });
    });

    it('revient au choix précédent et affiche l\'erreur si l\'enregistrement échoue', async () => {
        const onAssigned = vi.fn();
        fetchMock.mockResolvedValueOnce(errJson(403, { error: 'Interdit' }));
        render(<VehicleAssignmentControl vehicleKey="VPSP 753" assignedUlId="ul-paris-15" assignedUlName="Paris 15" onAssigned={onAssigned} />);
        fireEvent.change(select(), { target: { value: '' } });
        await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Interdit'));
        expect(select().value).toBe('ul-paris-15');
        expect(onAssigned).not.toHaveBeenCalled();
    });

    it('se re-synchronise quand l\'attribution change ailleurs', () => {
        const { rerender } = render(<VehicleAssignmentControl vehicleKey="VPSP 753" assignedUlId={null} />);
        expect(select().value).toBe('');
        rerender(<VehicleAssignmentControl vehicleKey="VPSP 753" assignedUlId="ul-paris-15" assignedUlName="Paris 15" />);
        expect(select().value).toBe('ul-paris-15');
    });
});

describe('VehicleAssignmentCard', () => {
    const vehicle = (overrides: Partial<Vehicle> = {}) =>
        ({ id: 'V-753', name: 'VPSP 753', isDtOwned: true, assignedUlId: null, assignedUlName: null, ...overrides }) as Vehicle;

    it('porteur DT : contrôle d\'attribution', () => {
        render(<VehicleAssignmentCard vehicle={vehicle()} canAssign isAssignedUl={false} onAssigned={vi.fn()} />);
        expect(screen.getByLabelText('Attribution à une UL')).toBeTruthy();
    });

    it('UL attributaire : mention « Attribué par la DT », sans contrôle', () => {
        render(<VehicleAssignmentCard vehicle={vehicle({ assignedUlId: 'ul-paris-15', assignedUlName: 'Paris 15' })} canAssign={false} isAssignedUl onAssigned={vi.fn()} />);
        expect(screen.queryByLabelText('Attribution à une UL')).toBeNull();
        expect(screen.getByTestId('vehicle-assignment-card').textContent).toContain('Attribué par la DT');
    });

    it('masquée sans droit ni attribution, et hors véhicule de DT', () => {
        const { container, rerender } = render(<VehicleAssignmentCard vehicle={vehicle()} canAssign={false} isAssignedUl={false} onAssigned={vi.fn()} />);
        expect(container.innerHTML).toBe('');
        rerender(<VehicleAssignmentCard vehicle={vehicle({ isDtOwned: false })} canAssign isAssignedUl={false} onAssigned={vi.fn()} />);
        expect(container.innerHTML).toBe('');
    });
});
