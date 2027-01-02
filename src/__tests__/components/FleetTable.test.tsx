/**
 * Tests RTL — tableau de la flotte : tri par en-tête (aria-sort), colonne UL en Vue DT,
 * lien vers la fiche, ligne cliquable, échéances mises en évidence.
 */
import { render, screen, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

import FleetTable from '@/app/vehicles/FleetTable';
import type { DashboardVehicle, FleetTableData } from '@/app/vehicles/types';
import { addDays, parisDay } from '@/lib/fleetTracking/controls';

function vehicle(name: string, overrides: Partial<DashboardVehicle> = {}, table: Partial<FleetTableData> = {}): DashboardVehicle {
    return {
        id: name, name, type: 'VL', plate: `${name}-PL`, status: 'AVAILABLE', hasActiveMaintenance: false,
        parkingSpot: null, fuelLevel: 50, mileage: 1000, hasDSA: false, notes: null, vin: null, connection: null,
        fuelType: null, transmission: null, photoUpdatedAt: null, trips: [], ulName: 'Paris 18',
        fleetTable: {
            brand: null, model: null, firstRegistrationDate: null, seats: null, insurance: null, bausSerialNumber: null,
            nextCtDate: null, nextPollutionDate: null, nextRevisionDate: null, nextRevisionRemainingKm: null, nextDesinfDate: null,
            lastMechanicalCheckDate: null,
            ...table,
        },
        ...overrides,
    };
}

const firstColumn = () => screen.getAllByRole('row').slice(1).map(r => within(r).getAllByRole('cell')[0].textContent);

beforeEach(() => push.mockReset());

describe('FleetTable', () => {
    const vehicles = [vehicle('VPSP 10', { mileage: 50 }), vehicle('VPSP 9', { mileage: 900 }), vehicle('VL 1', { mileage: 300 })];

    it('tri initial par Indicatif, puis clic sur un en-tête : ascendant puis descendant', () => {
        render(<FleetTable vehicles={vehicles} columns={['name', 'mileage']} isDtView={false} />);
        expect(firstColumn()).toEqual(['VL 1', 'VPSP 9', 'VPSP 10']);
        expect(screen.getByRole('columnheader', { name: /Indicatif/ }).getAttribute('aria-sort')).toBe('ascending');

        fireEvent.click(screen.getByRole('button', { name: /Kilométrage/ }));
        expect(firstColumn()).toEqual(['VPSP 10', 'VL 1', 'VPSP 9']);
        expect(screen.getByRole('columnheader', { name: /Kilométrage/ }).getAttribute('aria-sort')).toBe('ascending');
        expect(screen.getByRole('columnheader', { name: /Indicatif/ }).getAttribute('aria-sort')).toBe('none');

        fireEvent.click(screen.getByRole('button', { name: /Kilométrage/ }));
        expect(firstColumn()).toEqual(['VPSP 9', 'VL 1', 'VPSP 10']);
        expect(screen.getByRole('columnheader', { name: /Kilométrage/ }).getAttribute('aria-sort')).toBe('descending');
    });

    it('colonne UL absente en Vue UL, présente et triée en premier en Vue DT', () => {
        const { unmount } = render(<FleetTable vehicles={vehicles} columns={['ul', 'name']} isDtView={false} />);
        expect(screen.queryByRole('columnheader', { name: /^UL/ })).toBeNull();
        unmount();

        const dt = [vehicle('A', { ulName: 'Paris 7' }), vehicle('B', { ulName: 'DT 75 (DT)', assignedUlName: 'Paris 15' })];
        render(<FleetTable vehicles={dt} columns={['ul', 'name']} isDtView />);
        expect(screen.getByRole('columnheader', { name: /^UL/ }).getAttribute('aria-sort')).toBe('ascending');
        expect(firstColumn()).toEqual(['DT 75 (DT) → Paris 15', 'Paris 7']);
    });

    it('Indicatif : lien vers la fiche ; clic sur la ligne : navigation', () => {
        render(<FleetTable vehicles={[vehicle('VL 1')]} columns={['name', 'plate']} isDtView={false} />);
        expect(screen.getByRole('link', { name: 'VL 1' }).getAttribute('href')).toBe('/vehicles/VL 1');
        fireEvent.click(screen.getByText('VL 1-PL'));
        expect(push).toHaveBeenCalledWith('/vehicles/VL 1');
    });

    it('Vue DT hors DT active : fiche en lecture seule ; DT active : gestion', () => {
        const { unmount } = render(<FleetTable vehicles={[vehicle('VL 1')]} columns={['name']} isDtView />);
        expect(screen.getByRole('link', { name: 'VL 1' }).getAttribute('href')).toBe('/vehicles/VL 1?dtView=true');
        unmount();
        render(<FleetTable vehicles={[vehicle('VL 1')]} columns={['name']} isDtView manageable />);
        expect(screen.getByRole('link', { name: 'VL 1' }).getAttribute('href')).toBe('/vehicles/VL 1');
    });

    it('échéances dépassée et proche signalées, dates au format jj/mm/aaaa', () => {
        const today = parisDay();
        const past = addDays(today, -1);
        const soon = addDays(today, 10);
        render(
            <FleetTable
                vehicles={[vehicle('A', {}, { nextCtDate: past }), vehicle('B', {}, { nextCtDate: soon }), vehicle('C', {}, { nextCtDate: '2099-01-01' })]}
                columns={['name', 'nextCtDate']}
                isDtView={false}
            />,
        );
        const fmt = (d: string) => d.split('-').reverse().join('/');
        expect(screen.getByText(fmt(past)).getAttribute('title')).toBe('Échéance dépassée');
        expect(screen.getByText(fmt(soon)).getAttribute('title')).toBe('Échéance sous 30 jours');
        expect(screen.getByText('01/01/2099').getAttribute('title')).toBeNull();
    });

    it('Dernière vérif. méca. : affiche la date au format jj/mm/aaaa sans alerte d\'échéance et trie par date', () => {
        render(
            <FleetTable
                vehicles={[
                    vehicle('A', {}, { lastMechanicalCheckDate: null }),
                    vehicle('B', {}, { lastMechanicalCheckDate: '2026-12-15' }),
                    vehicle('C', {}, { lastMechanicalCheckDate: '2027-01-02' }),
                ]}
                columns={['name', 'lastMechanicalCheckDate']}
                isDtView={false}
            />,
        );
        expect(screen.getByText('15/12/2026').getAttribute('title')).toBeNull();
        expect(screen.getByText('02/01/2027').getAttribute('title')).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: /Dernière vérif\. méca\./ }));
        expect(firstColumn()).toEqual(['B', 'C', 'A']);
        fireEvent.click(screen.getByRole('button', { name: /Dernière vérif\. méca\./ }));
        expect(firstColumn()).toEqual(['C', 'B', 'A']);
    });

    it('statut, kilométrage et carburant mis en forme', () => {
        render(<FleetTable vehicles={[vehicle('A', { status: 'IN_USE', mileage: 12345, fuelLevel: 40 })]} columns={['name', 'status', 'mileage', 'fuelLevel']} isDtView={false} />);
        expect(screen.getByText('En mission')).toBeTruthy();
        expect(screen.getByText(/12\s345 km/)).toBeTruthy();
        expect(screen.getByText(/40 %/)).toBeTruthy();
    });

    it('Exporter (CSV) : lignes dans l\'ordre du tri, colonnes visibles, nom du fichier', async () => {
        let blob: Blob | null = null;
        const createObjectURL = vi.fn((b: Blob) => { blob = b; return 'blob:x'; });
        Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });
        const clicked: string[] = [];
        const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
            clicked.push(this.download);
        });

        render(<FleetTable vehicles={vehicles} columns={['name', 'mileage']} isDtView={false} exportName="Paris 18" />);
        fireEvent.click(screen.getByRole('button', { name: /Kilométrage/ }));
        fireEvent.click(screen.getByRole('button', { name: /Exporter \(CSV\)/ }));

        expect(clicked).toEqual([`flotte-paris-18-${parisDay()}.csv`]);
        const text = await (blob as unknown as Blob).text();
        expect(text.replace(/^\uFEFF/, '').split('\r\n').slice(0, 4)).toEqual([
            'Indicatif;Kilométrage', 'VPSP 10;50', 'VL 1;300', 'VPSP 9;900',
        ]);
        click.mockRestore();
    });
});
