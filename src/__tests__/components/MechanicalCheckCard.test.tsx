// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import MechanicalCheckCard from '@/components/vehicle/MechanicalCheckCard';

describe('MechanicalCheckCard', () => {
    it('affiche l’état à effectuer ce mois-ci et déclenche onClick', () => {
        const onClick = vi.fn();
        render(
            <MechanicalCheckCard
                status={{
                    enabled: true,
                    month: '2026-12',
                    due: true,
                    completedAt: null,
                    hasIssues: false,
                    hasUnresolvedIssues: false,
                    totalCount: 0,
                }}
                onClick={onClick}
            />,
        );
        expect(screen.getByText('Vérification mécanique')).toBeTruthy();
        expect(screen.getByText('À effectuer ce mois-ci')).toBeTruthy();
        fireEvent.click(screen.getByRole('button'));
        expect(onClick).toHaveBeenCalledTimes(1);
    });

    it('affiche l’état effectué avec problème non corrigé et la date', () => {
        render(
            <MechanicalCheckCard
                status={{
                    enabled: true,
                    month: '2026-12',
                    due: false,
                    completedAt: '2026-12-15T10:00:00.000Z',
                    hasIssues: true,
                    hasUnresolvedIssues: true,
                    totalCount: 3,
                }}
                onClick={() => {}}
            />,
        );
        expect(screen.getByText('Problème non corrigé')).toBeTruthy();
        expect(screen.getByText(/Réalisée le 15\/12\/2026/)).toBeTruthy();
    });
});
