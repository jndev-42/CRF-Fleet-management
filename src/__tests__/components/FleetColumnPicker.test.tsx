/**
 * Tests RTL — choix des colonnes du tableau de la flotte : masquer / réafficher,
 * Indicatif verrouillé, colonne UL seulement en Vue DT, Réinitialiser, fermeture (Échap).
 */
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import FleetColumnPicker from '@/app/vehicles/FleetColumnPicker';
import { DEFAULT_FLEET_TABLE_COLUMNS, type FleetTableColumn } from '@/lib/fleetView/preference';

function setup(columns: FleetTableColumn[] = ['name', 'plate', 'vin'], isDtView = false) {
    const onChange = vi.fn();
    render(<FleetColumnPicker columns={columns} onChange={onChange} isDtView={isDtView} />);
    fireEvent.click(screen.getByRole('button', { name: /Colonnes/ }));
    return onChange;
}

describe('FleetColumnPicker', () => {
    it('fermé par défaut, ouvert au clic', () => {
        render(<FleetColumnPicker columns={['name']} onChange={vi.fn()} isDtView={false} />);
        const button = screen.getByRole('button', { name: /Colonnes/ });
        expect(button.getAttribute('aria-expanded')).toBe('false');
        expect(screen.queryByRole('group', { name: 'Colonnes affichées' })).toBeNull();
        fireEvent.click(button);
        expect(button.getAttribute('aria-expanded')).toBe('true');
        expect(screen.getByRole('group', { name: 'Colonnes affichées' })).toBeTruthy();
    });

    it('cases reflètent les colonnes visibles', () => {
        setup();
        expect((screen.getByLabelText('Immat') as HTMLInputElement).checked).toBe(true);
        expect((screen.getByLabelText('VIN') as HTMLInputElement).checked).toBe(true);
        expect((screen.getByLabelText('Marque') as HTMLInputElement).checked).toBe(false);
    });

    it('masquer une colonne', () => {
        const onChange = setup();
        fireEvent.click(screen.getByLabelText('VIN'));
        expect(onChange).toHaveBeenCalledWith(['name', 'plate']);
    });

    it('réafficher une colonne : ordre canonique', () => {
        const onChange = setup();
        fireEvent.click(screen.getByLabelText('Marque'));
        expect(onChange).toHaveBeenCalledWith(['name', 'plate', 'brand', 'vin']);
    });

    it('Indicatif coché et verrouillé', () => {
        setup();
        const name = screen.getByLabelText('Indicatif') as HTMLInputElement;
        expect(name.checked).toBe(true);
        expect(name.disabled).toBe(true);
    });

    it('colonne UL proposée seulement en Vue DT', () => {
        setup(['name'], false);
        expect(screen.queryByLabelText('UL')).toBeNull();
    });

    it('colonne UL en Vue DT', () => {
        const onChange = setup(['name'], true);
        fireEvent.click(screen.getByLabelText('UL'));
        expect(onChange).toHaveBeenCalledWith(['ul', 'name']);
    });

    it('Réinitialiser : jeu par défaut', () => {
        const onChange = setup();
        fireEvent.click(screen.getByRole('button', { name: 'Réinitialiser' }));
        expect(onChange).toHaveBeenCalledWith([...DEFAULT_FLEET_TABLE_COLUMNS]);
    });

    it('Échap ferme le panneau', () => {
        setup();
        fireEvent.keyDown(document, { key: 'Escape' });
        expect(screen.queryByRole('group', { name: 'Colonnes affichées' })).toBeNull();
        expect(document.activeElement).toBe(screen.getByRole('button', { name: /Colonnes/ }));
    });
});
