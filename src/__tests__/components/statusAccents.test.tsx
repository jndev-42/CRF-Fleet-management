import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import FleetStatsRow from '@/app/vehicles/FleetStatsRow';
import DetailCard from '@/components/vehicle/DetailCard';
import { COLORS, SERIES_COLOR } from '@/components/stats/colors';

describe('accents de statut', () => {
    it('chaque compteur prend le ton de son statut, le total reste neutre', () => {
        render(<FleetStatsRow stats={{ total: 9, available: 5, inUse: 3, maintenance: 1 }} />);
        const tone = (label: string) => screen.getByText(label).parentElement?.className ?? '';
        expect(tone('Disponibles')).toMatch(/succes/);
        expect(tone('En mission')).toMatch(/attente/);
        expect(tone('Maintenance')).toMatch(/danger/);
        expect(tone('Total')).not.toMatch(/succes|attente|danger/);
    });

    it.each([['succes', /fondSucces/], ['attention', /fondAttention/], ['danger', /fondDanger/]] as const)(
        "la carte d'une échéance « %s » est teintée en entier", (tone, expected) => {
            const { container } = render(<DetailCard title="Entretien" value="CT" tone={tone} />);
            expect((container.firstChild as HTMLElement).className).toMatch(expected);
        });

    it('une carte sans échéance garde le fond ordinaire', () => {
        const { container } = render(<DetailCard title="Kilométrage" value="10 km" />);
        expect((container.firstChild as HTMLElement).className).not.toMatch(/fond/);
    });

    it('les graphiques commencent par une couleur, sans doublon', () => {
        expect(SERIES_COLOR).toBe('var(--serie-ciel)');
        expect(new Set(COLORS).size).toBe(COLORS.length);
    });
});
