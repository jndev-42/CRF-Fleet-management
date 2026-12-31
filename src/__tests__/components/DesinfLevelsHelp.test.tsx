import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect } from 'vitest';
import DesinfLevelsHelp from '@/components/vehicle/DesinfLevelsHelp';

const toggle = () => screen.getByRole('button', { name: 'Quel niveau choisir ?' });

describe('DesinfLevelsHelp', () => {
    it('fermée au départ, s\'ouvre puis se referme au clic', async () => {
        const user = userEvent.setup();
        render(<DesinfLevelsHelp vpsp={false} />);
        const panel = document.getElementById(toggle().getAttribute('aria-controls')!)!;
        expect(panel.hidden).toBe(true);
        await user.click(toggle());
        expect(panel.hidden).toBe(false);
        expect(toggle().getAttribute('aria-expanded')).toBe('true');
        await user.click(toggle());
        expect(panel.hidden).toBe(true);
    });

    it('s\'ouvre au clavier et décrit les deux niveaux d\'un VL', async () => {
        const user = userEvent.setup();
        render(<DesinfLevelsHelp vpsp={false} />);
        await user.tab();
        await user.keyboard('{Enter}');
        expect(toggle().getAttribute('aria-expanded')).toBe('true');
        expect(screen.getByText('🧼 Simple')).toBeTruthy();
        expect(screen.getByText('✨ Complète (quotidienne)')).toBeTruthy();
        expect(screen.getByText(/maraude ou d’une mission de secours/)).toBeTruthy();
        expect(screen.getByText(/Surfanios/)).toBeTruthy();
        expect(screen.queryByText(/victime|garde/)).toBeNull();
        expect(screen.queryByText(/Trimestrielle/)).toBeNull();
    });

    it('donne les consignes propres au VPSP et rappelle que la trimestrielle passe par la mission Désinfection', () => {
        render(<DesinfLevelsHelp vpsp />);
        expect(screen.getByText('Après une mission logistique :')).toBeTruthy();
        expect(screen.queryByText(/victime/)).toBeNull();
        expect(screen.getByText('À la fin d’une garde :')).toBeTruthy();
        expect(screen.queryByText(/Surfanios|maraude/)).toBeNull();
        expect(screen.getByText('📅 Trimestrielle')).toBeTruthy();
        expect(screen.getByText(/mission « Désinfection »/)).toBeTruthy();
    });

    it('ne valide pas le formulaire qui la contient', () => {
        render(<DesinfLevelsHelp vpsp />);
        expect(toggle().getAttribute('type')).toBe('button');
    });
});
