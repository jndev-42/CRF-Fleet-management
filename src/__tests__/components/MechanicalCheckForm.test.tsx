// @vitest-environment jsdom
import React, { useState } from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import MechanicalCheckForm, {
    createInitialMechanicalCheckFormValue,
    validateMechanicalCheckFormValue,
    type MechanicalCheckFormValue,
} from '@/components/vehicle/MechanicalCheckForm';
import { MECHANICAL_CHECK_ITEMS } from '@/lib/mechanicalCheck';

function Wrapper({ allowSkip = false }: { allowSkip?: boolean }) {
    const [val, setVal] = useState<MechanicalCheckFormValue>(createInitialMechanicalCheckFormValue);
    const error = validateMechanicalCheckFormValue(val, allowSkip);
    return (
        <div>
            <MechanicalCheckForm value={val} onChange={setVal} allowSkip={allowSkip} />
            <div data-testid="validation-error">{error ?? 'VALID'}</div>
        </div>
    );
}

describe('MechanicalCheckForm', () => {
    it('affiche les 11 points de contrôle et exige un commentaire dès qu’un problème est sélectionné', () => {
        render(<Wrapper />);
        for (const item of MECHANICAL_CHECK_ITEMS) {
            expect(screen.getByText(item.label)).toBeTruthy();
        }
        expect(screen.getByTestId('validation-error').textContent).not.toBe('VALID');

        // Sélectionner "Problème non corrigé" sur le premier point -> affiche le champ précision
        const unresolvedRadios = screen.getAllByLabelText('Problème non corrigé');
        fireEvent.click(unresolvedRadios[0]);
        expect(screen.getByLabelText('Précision obligatoire *')).toBeTruthy();

        // Passer à "OK" -> masque le champ précision
        const okRadios = screen.getAllByLabelText('OK');
        fireEvent.click(okRadios[0]);
        expect(screen.queryByLabelText('Précision obligatoire *')).toBeNull();

        // Tout passer à OK -> valide
        for (const radio of okRadios) {
            fireEvent.click(radio);
        }
        expect(screen.getByTestId('validation-error').textContent).toBe('VALID');
    });

    it('permet l’esquive avec motif obligatoire lorsque allowSkip est activé', () => {
        render(<Wrapper allowSkip />);
        const skipCheckbox = screen.getByLabelText('Je ne fais pas la vérification demandée');
        fireEvent.click(skipCheckbox);

        // Motif vide -> invalide
        expect(screen.getByTestId('validation-error').textContent).not.toBe('VALID');

        // Saisie d'un motif -> valide
        const reasonInput = screen.getByLabelText('Motif obligatoire *');
        fireEvent.change(reasonInput, { target: { value: 'Départ sur intervention immédiate' } });
        expect(screen.getByTestId('validation-error').textContent).toBe('VALID');
    });
});
