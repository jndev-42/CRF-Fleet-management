import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import EmailText from '@/components/ui/EmailText';

describe('EmailText', () => {
    it('propose la coupure juste avant le « @ » sans changer le texte', () => {
        const { container } = render(<EmailText email="prenom.nom@exemple.fr" />);
        expect(container.innerHTML).toBe('prenom.nom<wbr>@exemple.fr');
        expect(container.textContent).toBe('prenom.nom@exemple.fr');
    });

    it('rend tel quel un texte sans « @ », et rien sans adresse', () => {
        expect(render(<EmailText email="anonyme" />).container.innerHTML).toBe('anonyme');
        expect(render(<EmailText email={null} />).container.innerHTML).toBe('');
    });
});
