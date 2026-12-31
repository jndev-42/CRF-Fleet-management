import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import VehicleInteractiveSVG from '@/components/vehicle/VehicleInteractiveSVG';

describe('VehicleInteractiveSVG', () => {
    it('appelle onZoneClick avec l\'id de la zone cliquée', () => {
        const onZoneClick = vi.fn();
        render(<VehicleInteractiveSVG selectedZones={[]} onZoneClick={onZoneClick} />);

        fireEvent.click(screen.getByRole('button', { name: 'Avant' }));

        expect(onZoneClick).toHaveBeenCalledWith('front');
    });

    it('signale la zone sélectionnée par son état, une coche et la couleur du thème, sans couleur en dur', () => {
        render(<VehicleInteractiveSVG selectedZones={['front']} onZoneClick={vi.fn()} />);

        const zoneButton = screen.getByRole('button', { name: 'Avant' });
        const otherButton = screen.getByRole('button', { name: 'Arrière' });
        expect(zoneButton.getAttribute('aria-pressed')).toBe('true');
        expect(zoneButton.className).toContain('labelSelected');
        expect(zoneButton.querySelector('.lucide-check')).toBeTruthy();
        expect(zoneButton.getAttribute('style')).toBeNull();
        expect(otherButton.getAttribute('aria-pressed')).toBe('false');
        expect(otherButton.className).not.toContain('labelSelected');
    });
});
