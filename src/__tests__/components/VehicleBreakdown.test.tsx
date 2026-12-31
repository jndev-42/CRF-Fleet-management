import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import VehicleBreakdown from '@/components/stats/VehicleBreakdown';
import { formatAmountTooltip } from '@/components/stats/format';
import type { StatsData } from '@/components/stats/types';

type Vehicle = StatsData['byVehicle'][number];

function vehicle(id: string, conso: Partial<Vehicle>): Vehicle {
    return {
        vehicleId: id, vehicleName: id, tripCount: 1, percentOfTotal: 25, totalKm: 100,
        avgLPer100km: 0, avgKwhPer100km: 0, avgFuelDelta: 0, ...conso,
    } as Vehicle;
}

describe('VehicleBreakdown', () => {
    it('affiche les consommations avec une virgule, sinon le niveau perdu, sinon un tiret', () => {
        render(<VehicleBreakdown byVehicle={[
            vehicle('thermique', { avgLPer100km: 7.2 }),
            vehicle('electrique', { avgKwhPer100km: 18.4 }),
            vehicle('sans-conso', { avgFuelDelta: 12.4 }),
            vehicle('inconnu', {}),
        ]} />);

        expect(screen.getByText('7,2 L')).toBeTruthy();
        expect(screen.getByText('18,4 kWh')).toBeTruthy();
        expect(screen.getByText('−12%')).toBeTruthy();
        expect(screen.getByText('—')).toBeTruthy();
    });

    it("annonce l'absence de sortie", () => {
        render(<VehicleBreakdown byVehicle={[]} />);
        expect(screen.getByText('Aucune sortie sur cette période')).toBeTruthy();
    });
});

describe('formatAmountTooltip', () => {
    it('écrit le montant à la française, et 0 € sans valeur', () => {
        expect(formatAmountTooltip(584.56)).toEqual(['584,56\u00a0€', 'Montant']);
        expect(formatAmountTooltip(undefined)).toEqual(['0 €', 'Montant']);
    });
});
