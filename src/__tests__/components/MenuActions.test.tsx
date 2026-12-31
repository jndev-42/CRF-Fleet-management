import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import MenuActions from '@/components/ui/MenuActions';

function setup() {
    const onClick = vi.fn();
    const { container } = render(
        <>
            <MenuActions><button type="button" onClick={onClick}>Éditer</button></MenuActions>
            <p>Dehors</p>
        </>,
    );
    const details = container.querySelector('details')!;
    details.open = true;
    return { details, onClick };
}

describe('MenuActions', () => {
    it('lance l\'action choisie et se referme', () => {
        const { details, onClick } = setup();
        fireEvent.click(screen.getByText('Éditer'));
        expect(onClick).toHaveBeenCalledTimes(1);
        expect(details.open).toBe(false);
    });

    it('se referme au clic dehors, pas au clic dedans', () => {
        const { details } = setup();
        fireEvent.mouseDown(screen.getByText('Éditer'));
        expect(details.open).toBe(true);
        fireEvent.mouseDown(screen.getByText('Dehors'));
        expect(details.open).toBe(false);
    });

    it('Échap referme et rend le focus au bouton', () => {
        const { details } = setup();
        fireEvent.keyDown(document, { key: 'Escape' });
        expect(details.open).toBe(false);
        expect(document.activeElement).toBe(details.querySelector('summary'));
    });
});
