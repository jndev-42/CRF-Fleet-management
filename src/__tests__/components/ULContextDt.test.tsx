/**
 * Tests RTL — ULProvider avec une DT active : l'UL active est l'UL d'appui de la DT
 * (absente de `availableULs`), synthétisée au nom de la DT ; hors DT, comportement inchangé.
 */
import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const state = vi.hoisted(() => ({ session: null as Record<string, unknown> | null }));
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: state.session, update: vi.fn() }) }));

import { ULProvider, useUL } from '@/lib/contexts/ULContext';

const ULS = [
    { id: 'ul-paris-18', name: 'Paris 18', slug: 'paris-18', isHome: true, dtId: 'dt-dt-75', dtCode: 'DT 75' },
    { id: 'ul-paris-17', name: 'Paris 17', slug: 'paris-17', isHome: false, dtId: 'dt-dt-75', dtCode: 'DT 75' },
];
const DTS = [{ id: 'dt-dt-75', name: 'DT 75', slug: 'dt-75', ulId: 'ul-paris-18' }];

function Probe() {
    const { activeUL, activeDT } = useUL();
    return <div data-testid="p">{`${activeUL?.id ?? '-'}|${activeUL?.name ?? '-'}|${activeUL?.dtId ?? '-'}|${activeDT?.id ?? '-'}`}</div>;
}
const renderProbe = () => {
    render(<ULProvider><Probe /></ULProvider>);
    return screen.getByTestId('p').textContent;
};

beforeEach(() => {
    state.session = { user: { ulId: 'ul-paris-18', availableULs: ULS, availableDTs: DTS, dtId: null } };
});

describe('ULProvider', () => {
    it('DT active : l\'UL active est l\'UL d\'appui, au nom de la DT, rattachée à la DT', () => {
        state.session = { user: { ulId: 'ul-dt-dt-75', availableULs: ULS, availableDTs: DTS, dtId: 'dt-dt-75' } };
        expect(renderProbe()).toBe('ul-dt-dt-75|DT 75|dt-dt-75|dt-dt-75');
    });

    it('vue UL : l\'UL de session, aucune DT active', () => {
        expect(renderProbe()).toBe('ul-paris-18|Paris 18|dt-dt-75|-');
    });

    it('vue UL : une UL de session inconnue retombe sur la première UL disponible', () => {
        state.session = { user: { ulId: 'ul-inconnue', availableULs: ULS, availableDTs: DTS, dtId: null } };
        expect(renderProbe()).toBe('ul-paris-18|Paris 18|dt-dt-75|-');
    });

    it('dtId absent des DT sélectionnables : pas de DT active, UL réelle conservée', () => {
        state.session = { user: { ulId: 'ul-paris-17', availableULs: ULS, availableDTs: [], dtId: 'dt-dt-75' } };
        expect(renderProbe()).toBe('ul-paris-17|Paris 17|dt-dt-75|-');
    });
});
