import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import FleetStatsRow from '@/app/vehicles/FleetStatsRow';

const stats = { total: 9, available: 5, inUse: 3, maintenance: 1 };

describe('FleetStatsRow', () => {
    it('Vue UL : chaque compteur est un filtre, le filtre courant est marqué', () => {
        const onFilter = vi.fn();
        render(<FleetStatsRow stats={stats} filter="AVAILABLE" onFilter={onFilter} />);
        expect(screen.getByRole('group', { name: 'Filtrer les véhicules par statut' })).toBeTruthy();
        expect(screen.getByRole('button', { name: '5 Disponibles' }).getAttribute('aria-pressed')).toBe('true');
        expect(screen.getByRole('button', { name: '9 Tous' }).getAttribute('aria-pressed')).toBe('false');
        fireEvent.click(screen.getByRole('button', { name: '1 Maintenance' }));
        expect(onFilter).toHaveBeenCalledWith('MAINTENANCE');
    });

    it('Vue DT : simples compteurs, « — » quand le nombre est inconnu', () => {
        const { container } = render(<FleetStatsRow stats={{ total: null, available: null, inUse: null, maintenance: null }} />);
        expect(screen.queryByRole('button')).toBeNull();
        expect(screen.getAllByText('—')).toHaveLength(4);
        expect(container.querySelector('[data-tour="stats"]')).toBeTruthy();
    });
});
