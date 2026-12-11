import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import UlBreakdown from '@/components/stats/UlBreakdown';

describe('UlBreakdown', () => {
  it('affiche une ligne par UL avec emprunts, part et kilomètres', () => {
    render(
      <UlBreakdown
        byUl={[
          { ulId: 'a', ulName: 'Paris 18', tripCount: 2, totalKm: 1500, percentOfTotal: 67 },
          { ulId: 'b', ulName: 'Véhicules de la DT', tripCount: 1, totalKm: 30, percentOfTotal: 33 },
        ]}
      />,
    );
    expect(screen.getByText('Paris 18')).toBeTruthy();
    expect(screen.getByText('Véhicules de la DT')).toBeTruthy();
    expect(screen.getByText('67%')).toBeTruthy();
    expect(screen.getAllByRole('row')).toHaveLength(3);
  });

  it('affiche un message quand il n\'y a aucune sortie', () => {
    render(<UlBreakdown byUl={[]} />);
    expect(screen.getByText('Aucune sortie sur cette période')).toBeTruthy();
  });
});
