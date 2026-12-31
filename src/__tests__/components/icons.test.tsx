import { render, screen } from '@testing-library/react';
import { Wrench } from 'lucide-react';
import { describe, expect, it } from 'vitest';
import { VehicleTypeIcon } from '@/components/icons';
import StatusBadge from '@/components/ui/StatusBadge';
import VehicleFuelGauge from '@/app/vehicles/VehicleFuelGauge';
import { VEHICLE_TYPES } from '@/lib/vehicleTypes';

const iconClass = (type: string | null | undefined) => {
    const { container, unmount } = render(<VehicleTypeIcon type={type} />);
    const name = container.querySelector('svg')!.getAttribute('class')!;
    unmount();
    return name;
};

describe('VehicleTypeIcon', () => {
    it('une icône distincte par type', () => {
        expect(new Set(VEHICLE_TYPES.map(iconClass)).size).toBe(VEHICLE_TYPES.length);
    });

    it('graphie libre reconnue, voiture pour un type inconnu', () => {
        expect(iconClass(' vpsp ')).toBe(iconClass('VPSP'));
        expect(iconClass('Trottinette')).toBe(iconClass('VL'));
        expect(iconClass(null)).toBe(iconClass('VL'));
    });
});

describe('StatusBadge', () => {
    it('porte le ton, une icône masquée aux lecteurs d\'écran et le mot', () => {
        render(<StatusBadge tone="danger" icon={Wrench}>Maintenance</StatusBadge>);
        const badge = screen.getByText('Maintenance');
        expect(badge.className).toBe('status-badge danger');
        expect(badge.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    });
});

describe('VehicleFuelGauge', () => {
    const gauge = (fuelLevel: number) =>
        render(<VehicleFuelGauge vehicle={{ fuelType: 'Essence', fuelLevel }} renaultData={undefined} tourAnchor={false} />).container;

    it('rouge sous 25 % seulement', () => {
        expect(gauge(24).querySelector('.fuel-gauge.low')).toBeTruthy();
        expect(gauge(25).querySelector('.fuel-gauge.low')).toBeNull();
    });
});
