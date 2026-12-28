import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

let mockPathname = '/vehicles';
const mockSignOut = vi.fn();
const mockDetachDevice = vi.fn();
const mockSwitchUL = vi.fn();
const mockSwitchDT = vi.fn();
let mockDTs: { availableDTs: { id: string; name: string; slug: string; ulId: string }[]; activeDT: { id: string; name: string; slug: string; ulId: string } | null } = { availableDTs: [], activeDT: null };
type Visibility = 'available' | 'admin_only' | 'super_admin_only' | 'disabled';
let mockGetVisibility = vi.fn<(key: string) => Visibility>(() => 'available');
let mockIsFeatureEnabled = vi.fn<(feature: string) => boolean>(() => true);
let mockUL: {
    activeUL: { id: string; name: string } | null;
    availableULs: { id: string; name: string }[];
    isMultiUL: boolean;
    switchUL: typeof mockSwitchUL;
} = {
    activeUL: { id: 'ul-1', name: 'Paris 18' },
    availableULs: [{ id: 'ul-1', name: 'Paris 18' }],
    isMultiUL: false,
    switchUL: mockSwitchUL,
};

vi.mock('next/navigation', () => ({
    usePathname: () => mockPathname,
}));

vi.mock('next-auth/react', () => ({
    signOut: (...args: unknown[]) => mockSignOut(...args),
}));

vi.mock('@/components/PushProvider', () => ({
    usePush: () => ({
        status: 'unsupported',
        subscribe: async () => false,
        unsubscribe: async () => undefined,
        detachDevice: (...args: unknown[]) => mockDetachDevice(...args),
    }),
}));

vi.mock('@/lib/contexts/MenuSettingsContext', () => ({
    useMenuSettings: () => ({ getVisibility: mockGetVisibility, isFeatureEnabled: mockIsFeatureEnabled }),
}));

let mockSeasonal: { theme: string | null; hidden: boolean; toggleHidden: () => void } = {
    theme: null,
    hidden: false,
    toggleHidden: () => undefined,
};
vi.mock('@/lib/contexts/SeasonalThemeContext', () => ({
    useSeasonalTheme: () => mockSeasonal,
}));

vi.mock('@/lib/contexts/ULContext', () => ({
    useUL: () => ({ ...mockDTs, switchDT: mockSwitchDT, ...mockUL }),
}));

vi.mock('@/components/NotificationBell', () => ({
    NotificationBell: () => <div data-testid="notification-bell" />,
}));

import Navbar from '@/components/Navbar';

beforeEach(() => {
    vi.clearAllMocks();
    mockPathname = '/vehicles';
    mockSeasonal = { theme: null, hidden: false, toggleHidden: vi.fn() };
    mockGetVisibility = vi.fn<(key: string) => Visibility>(() => 'available');
    mockIsFeatureEnabled = vi.fn<(feature: string) => boolean>(() => true);
    mockUL = {
        activeUL: { id: 'ul-1', name: 'Paris 18' },
        availableULs: [{ id: 'ul-1', name: 'Paris 18' }],
        isMultiUL: false,
        switchUL: mockSwitchUL,
    };
    mockDTs = { availableDTs: [], activeDT: null };
});

describe('Navbar', () => {
    it('affiche le bouton du thème saisonnier et le bascule quand un thème est actif', () => {
        mockSeasonal = { theme: 'vendanges-montmartre', hidden: false, toggleHidden: vi.fn() };
        render(<Navbar user={{ email: 'user@test.com', roles: ['CHVL'] }} />);
        fireEvent.click(screen.getByLabelText('Masquer le thème'));
        expect(mockSeasonal.toggleHidden).toHaveBeenCalledTimes(1);
    });

    it('n\'affiche pas le bouton du thème sans thème actif', () => {
        render(<Navbar user={{ email: 'user@test.com', roles: ['CHVL'] }} />);
        expect(screen.queryByLabelText(/le thème/)).toBeNull();
    });

    it('affiche seulement le logo et le toggle de thème sans utilisateur', () => {
        render(<Navbar />);
        expect(screen.getByText('Martine')).toBeTruthy();
        expect(screen.queryByLabelText('Ouvrir le menu de navigation')).toBeNull();
    });

    it('affiche le menu de navigation pour un utilisateur connecté', () => {
        render(<Navbar user={{ email: 'user@test.com', roles: ['CHVL'] }} />);
        expect(screen.getByLabelText('Ouvrir le menu de navigation')).toBeTruthy();
        expect(screen.getByText('Véhicules')).toBeTruthy();
        expect(screen.getByText('Frais')).toBeTruthy();
    });

    it('masque Missions/Administration et l\'entrée Stock pour un rôle CHVL basique (seul Uniforme est dans Inventaire)', () => {
        render(<Navbar user={{ email: 'user@test.com', roles: ['CHVL'] }} />);
        expect(screen.queryByText('Uniformes')).toBeNull();
        expect(screen.queryByText('Missions')).toBeNull();
        expect(screen.queryByText('Administration')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: /Inventaire/, hidden: true }));
        expect(screen.getByRole('link', { name: 'Uniforme', hidden: true }).getAttribute('href')).toBe('/uniforms');
        expect(screen.queryByRole('link', { name: 'Stock', hidden: true })).toBeNull();
    });

    it('affiche Administration pour un admin', () => {
        render(<Navbar user={{ email: 'admin@test.com', roles: ['ADMIN'] }} />);
        expect(screen.getByText('Administration')).toBeTruthy();
        expect(screen.getByText('Inventaire')).toBeTruthy();
    });

    it('masque Statistiques pour un utilisateur INACTIF', () => {
        render(<Navbar user={{ email: 'inactif@test.com', roles: ['INACTIF'] }} />);
        expect(screen.queryByText('Statistiques')).toBeNull();
        expect(screen.queryByTestId('notification-bell')).toBeNull();
    });

    it('masque Statistiques et la cloche pour un compte cumulant INACTIF et un rôle actif', () => {
        // AC-E3 — miroir client d'api/stats ; la barrière réelle reste la route.
        render(<Navbar user={{ email: 'mixte@test.com', roles: ['INACTIF', 'CHVL'] }} />);
        expect(screen.queryByText('Statistiques')).toBeNull();
        expect(screen.queryByTestId('notification-bell')).toBeNull();
    });

    it('admin_only : masqué pour un CADRE, visible pour un ADMIN', () => {
        mockGetVisibility = vi.fn((key: string) => (key === 'stats' ? 'admin_only' : 'available'));
        const { unmount } = render(<Navbar user={{ email: 'cadre@test.com', roles: ['CADRE'] }} />);
        expect(screen.queryByText('Statistiques')).toBeNull();
        unmount();
        render(<Navbar user={{ email: 'admin@test.com', roles: ['ADMIN'] }} />);
        expect(screen.getByText('Statistiques')).toBeTruthy();
    });

    it('menu Uniformes admin_only : sous-entrée Uniforme visible pour RESP_UNIFORME, masquée pour un CADRE (qui garde Stock)', () => {
        mockGetVisibility = vi.fn((key: string) => (key === 'uniforms' ? 'admin_only' : 'available'));
        const { unmount } = render(<Navbar user={{ email: 'ru@test.com', roles: ['RESP_UNIFORME'] }} />);
        fireEvent.click(screen.getByRole('button', { name: /Inventaire/, hidden: true }));
        expect(screen.getByRole('link', { name: 'Uniforme', hidden: true })).toBeTruthy();
        expect(screen.queryByRole('link', { name: 'Stock', hidden: true })).toBeNull();
        unmount();
        render(<Navbar user={{ email: 'cadre@test.com', roles: ['CADRE'] }} />);
        fireEvent.click(screen.getByRole('button', { name: /Inventaire/, hidden: true }));
        expect(screen.getByRole('link', { name: 'Stock', hidden: true })).toBeTruthy();
        expect(screen.queryByRole('link', { name: 'Uniforme', hidden: true })).toBeNull();
    });

    it('menu Inventaire admin_only : sous-entrée Stock visible pour RESP_INVENTAIRE, masquée pour un RESP_UNIFORME', () => {
        mockGetVisibility = vi.fn((key: string) => (key === 'inventory' ? 'admin_only' : 'available'));
        const { unmount } = render(<Navbar user={{ email: 'ri@test.com', roles: ['RESP_INVENTAIRE'] }} />);
        fireEvent.click(screen.getByRole('button', { name: /Inventaire/, hidden: true }));
        expect(screen.getByRole('link', { name: 'Stock', hidden: true })).toBeTruthy();
        unmount();
        render(<Navbar user={{ email: 'ru@test.com', roles: ['RESP_UNIFORME'] }} />);
        fireEvent.click(screen.getByRole('button', { name: /Inventaire/, hidden: true }));
        expect(screen.queryByRole('link', { name: 'Stock', hidden: true })).toBeNull();
        expect(screen.getByRole('link', { name: 'Uniforme', hidden: true })).toBeTruthy();
    });

    describe('Sous-menu Inventaire', () => {
        it('affiche Stock (/inventory) et Uniforme (/uniforms) sans lien Uniformes de premier niveau pour ADMIN et RESP_INVENTAIRE', () => {
            for (const roles of [['ADMIN'], ['SUPER_ADMIN'], ['RESP_INVENTAIRE']]) {
                const { unmount } = render(<Navbar user={{ email: 'u@test.com', roles }} />);
                expect(screen.queryByText('Uniformes')).toBeNull();
                const toggle = screen.getByRole('button', { name: /Inventaire/, hidden: true });
                expect(toggle.getAttribute('data-tour')).toBe('nav-inventory');
                expect(toggle.getAttribute('aria-haspopup')).toBe('true');
                expect(toggle.getAttribute('aria-expanded')).toBe('false');
                expect(toggle.getAttribute('aria-controls')).toBe('nav-inventory-menu');
                fireEvent.click(toggle);
                expect(toggle.getAttribute('aria-expanded')).toBe('true');
                expect(screen.getByRole('link', { name: 'Stock', hidden: true }).getAttribute('href')).toBe('/inventory');
                expect(screen.getByRole('link', { name: 'Uniforme', hidden: true }).getAttribute('href')).toBe('/uniforms');
                unmount();
            }
        });

        it('n\'affiche que Stock pour un RESP_INVENTAIRE quand uniforms est en admin_only', () => {
            mockGetVisibility = vi.fn((key: string) => (key === 'uniforms' ? 'admin_only' : 'available'));
            render(<Navbar user={{ email: 'ri@test.com', roles: ['RESP_INVENTAIRE'] }} />);
            fireEvent.click(screen.getByRole('button', { name: /Inventaire/, hidden: true }));
            expect(screen.getByRole('link', { name: 'Stock', hidden: true })).toBeTruthy();
            expect(screen.queryByRole('link', { name: 'Uniforme', hidden: true })).toBeNull();
        });

        it('masque entièrement le menu Inventaire pour INACTIF ou lorsque les deux sous-menus sont désactivés', () => {
            const { unmount: unmountInactive } = render(<Navbar user={{ email: 'inactif@test.com', roles: ['INACTIF', 'ADMIN'] }} />);
            expect(screen.queryByRole('button', { name: /Inventaire/, hidden: true })).toBeNull();
            expect(screen.queryByText('Stock')).toBeNull();
            expect(screen.queryByText('Uniforme')).toBeNull();
            unmountInactive();

            mockGetVisibility = vi.fn((key: string) => (key === 'inventory' || key === 'uniforms' ? 'disabled' : 'available'));
            render(<Navbar user={{ email: 'admin@test.com', roles: ['ADMIN'] }} />);
            expect(screen.queryByRole('button', { name: /Inventaire/, hidden: true })).toBeNull();
            expect(screen.queryByText('Stock')).toBeNull();
            expect(screen.queryByText('Uniforme')).toBeNull();
        });

        it('marque Inventaire et Stock actifs sur /inventory et ses sous-routes', () => {
            for (const path of ['/inventory', '/inventory/lots']) {
                mockPathname = path;
                const { unmount } = render(<Navbar user={{ email: 'admin@test.com', roles: ['ADMIN'] }} />);
                const toggle = screen.getByRole('button', { name: /Inventaire/, hidden: true });
                expect(toggle.className).toContain('active');
                fireEvent.click(toggle);
                const stockLink = screen.getByRole('link', { name: 'Stock', hidden: true });
                const uniformLink = screen.getByRole('link', { name: 'Uniforme', hidden: true });
                expect(stockLink.className).toContain('active');
                expect(stockLink.getAttribute('aria-current')).toBe('page');
                expect(uniformLink.className).not.toContain('active');
                expect(uniformLink.getAttribute('aria-current')).toBeNull();
                unmount();
            }
        });

        it('marque Inventaire et Uniforme actifs sur /uniforms et ses sous-routes', () => {
            for (const path of ['/uniforms', '/uniforms/loans']) {
                mockPathname = path;
                const { unmount } = render(<Navbar user={{ email: 'admin@test.com', roles: ['ADMIN'] }} />);
                const toggle = screen.getByRole('button', { name: /Inventaire/, hidden: true });
                expect(toggle.className).toContain('active');
                fireEvent.click(toggle);
                const stockLink = screen.getByRole('link', { name: 'Stock', hidden: true });
                const uniformLink = screen.getByRole('link', { name: 'Uniforme', hidden: true });
                expect(uniformLink.className).toContain('active');
                expect(uniformLink.getAttribute('aria-current')).toBe('page');
                expect(stockLink.className).not.toContain('active');
                expect(stockLink.getAttribute('aria-current')).toBeNull();
                unmount();
            }
        });

        it('se ferme sur Escape, clic extérieur et clic sur un sous-lien (en fermant aussi le tiroir mobile)', () => {
            render(<Navbar user={{ email: 'admin@test.com', roles: ['ADMIN'] }} />);
            const toggle = screen.getByRole('button', { name: /Inventaire/, hidden: true });

            // Escape
            fireEvent.click(toggle);
            expect(toggle.getAttribute('aria-expanded')).toBe('true');
            fireEvent.keyDown(document, { key: 'Escape' });
            expect(toggle.getAttribute('aria-expanded')).toBe('false');
            expect(screen.queryByRole('link', { name: 'Stock', hidden: true })).toBeNull();

            // Clic extérieur
            fireEvent.click(toggle);
            expect(toggle.getAttribute('aria-expanded')).toBe('true');
            fireEvent.mouseDown(document.body);
            expect(toggle.getAttribute('aria-expanded')).toBe('false');

            // Clic sur un sous-lien avec tiroir mobile ouvert
            const burger = screen.getByLabelText('Ouvrir le menu de navigation');
            fireEvent.click(burger);
            expect(burger.getAttribute('aria-expanded')).toBe('true');
            fireEvent.click(toggle);
            fireEvent.click(screen.getByRole('link', { name: 'Uniforme', hidden: true }));
            expect(toggle.getAttribute('aria-expanded')).toBe('false');
            expect(burger.getAttribute('aria-expanded')).toBe('false');
        });

        it('se démonte et reste fermé après masquage (bascule DT) puis réaffichage', () => {
            const dt = { id: 'dt-75', name: 'DT 75', slug: 'dt-75', ulId: 'ul-1' };
            mockDTs = { availableDTs: [dt], activeDT: null };
            const user = { email: 'admin@test.com', roles: ['DT', 'ADMIN'] };
            const { rerender } = render(<Navbar user={user} />);

            const toggle = screen.getByRole('button', { name: /Inventaire/, hidden: true });
            fireEvent.click(toggle);
            expect(toggle.getAttribute('aria-expanded')).toBe('true');
            expect(screen.getByRole('link', { name: 'Stock', hidden: true })).toBeTruthy();

            // Bascule vers une DT sans clic extérieur : le sous-menu est masqué et démonté
            mockDTs = { availableDTs: [dt], activeDT: dt };
            rerender(<Navbar user={user} />);
            expect(screen.queryByRole('button', { name: /Inventaire/, hidden: true })).toBeNull();
            expect(screen.queryByRole('link', { name: 'Stock', hidden: true })).toBeNull();

            // Retour à l'UL : le sous-menu réapparaît fermé
            mockDTs = { availableDTs: [dt], activeDT: null };
            rerender(<Navbar user={user} />);
            const reopenedToggle = screen.getByRole('button', { name: /Inventaire/, hidden: true });
            expect(reopenedToggle.getAttribute('aria-expanded')).toBe('false');
            expect(screen.queryByRole('link', { name: 'Stock', hidden: true })).toBeNull();
        });
    });

    it('RESP_MISSION : menu Missions visible (même en admin_only), pas d\'Administration', () => {
        mockGetVisibility = vi.fn((key: string) => (key === 'missions' ? 'admin_only' : 'available'));
        const { unmount } = render(<Navbar user={{ email: 'rm@test.com', roles: ['RESP_MISSION'] }} />);
        expect(screen.getByText('Missions')).toBeTruthy();
        expect(screen.queryByText('Administration')).toBeNull();
        unmount();
        render(<Navbar user={{ email: 'cadre@test.com', roles: ['CADRE'] }} />);
        expect(screen.queryByText('Missions')).toBeNull();
    });

    it('Missions : sous-menu Rapports et Photos pour un ADMIN', () => {
        render(<Navbar user={{ email: 'admin@test.com', roles: ['ADMIN'] }} />);
        const toggle = screen.getByRole('button', { name: /Missions/, hidden: true });
        expect(toggle.getAttribute('aria-expanded')).toBe('false');
        fireEvent.click(toggle);
        expect(screen.getByRole('link', { name: 'Rapports', hidden: true }).getAttribute('href')).toBe('/missions');
        expect(screen.getByRole('link', { name: 'Photos', hidden: true }).getAttribute('href')).toBe('/missions/photos');
    });

    it('Missions : RESP_COMMUNICATION ne voit que Photos', () => {
        render(<Navbar user={{ email: 'com@test.com', roles: ['RESP_COMMUNICATION'] }} />);
        fireEvent.click(screen.getByRole('button', { name: /Missions/, hidden: true }));
        expect(screen.getByRole('link', { name: 'Photos', hidden: true })).toBeTruthy();
        expect(screen.queryByRole('link', { name: 'Rapports', hidden: true })).toBeNull();
        expect(screen.queryByText('Administration')).toBeNull();
    });

    it('Missions : CI/RPAPS ne voit que Rapports', () => {
        render(<Navbar user={{ email: 'ci@test.com', roles: ['CI/RPAPS'] }} />);
        fireEvent.click(screen.getByRole('button', { name: /Missions/, hidden: true }));
        expect(screen.getByRole('link', { name: 'Rapports', hidden: true })).toBeTruthy();
        expect(screen.queryByRole('link', { name: 'Photos', hidden: true })).toBeNull();
    });

    it('Missions : admin_only masque Photos au RESP_COMMUNICATION, menu désactivé le masque à tous', () => {
        mockGetVisibility = vi.fn((key: string) => (key === 'missions' ? 'admin_only' : 'available'));
        const { unmount } = render(<Navbar user={{ email: 'com@test.com', roles: ['RESP_COMMUNICATION'] }} />);
        expect(screen.queryByText('Missions')).toBeNull();
        unmount();
        mockGetVisibility = vi.fn((key: string) => (key === 'missions' ? 'disabled' : 'available'));
        render(<Navbar user={{ email: 'admin@test.com', roles: ['ADMIN'] }} />);
        expect(screen.queryByText('Missions')).toBeNull();
    });

    it('Missions : marque Photos comme page active sur /missions/photos', () => {
        mockPathname = '/missions/photos';
        render(<Navbar user={{ email: 'admin@test.com', roles: ['ADMIN'] }} />);
        fireEvent.click(screen.getByRole('button', { name: /Missions/, hidden: true }));
        expect(screen.getByRole('link', { name: 'Photos', hidden: true }).getAttribute('aria-current')).toBe('page');
        expect(screen.getByRole('link', { name: 'Rapports', hidden: true }).getAttribute('aria-current')).toBeNull();
    });

    it('super_admin_only : masqué pour un ADMIN, visible pour un SUPER_ADMIN', () => {
        mockGetVisibility = vi.fn((key: string) => (key === 'stats' ? 'super_admin_only' : 'available'));
        const { unmount } = render(<Navbar user={{ email: 'admin@test.com', roles: ['ADMIN'] }} />);
        expect(screen.queryByText('Statistiques')).toBeNull();
        unmount();
        render(<Navbar user={{ email: 'sa@test.com', roles: ['SUPER_ADMIN'] }} />);
        expect(screen.getByText('Statistiques')).toBeTruthy();
    });

    it('le menu Frais suit son réglage de visibilité', () => {
        mockGetVisibility = vi.fn((key: string) => (key === 'expenses' ? 'disabled' : 'available'));
        render(<Navbar user={{ email: 'chvl@test.com', roles: ['CHVL'] }} />);
        expect(screen.queryByText('Frais')).toBeNull();
        expect(screen.getByText('Véhicules')).toBeTruthy();
    });

    it('ouvre et ferme le menu mobile via le bouton burger', () => {
        render(<Navbar user={{ email: 'user@test.com', roles: ['CHVL'] }} />);
        const burger = screen.getByLabelText('Ouvrir le menu de navigation');
        expect(burger.getAttribute('aria-expanded')).toBe('false');

        fireEvent.click(burger);
        expect(burger.getAttribute('aria-expanded')).toBe('true');
    });

    it('désabonne l\'appareil du push puis appelle signOut lors du clic sur Déconnexion', async () => {
        const order: string[] = [];
        mockDetachDevice.mockImplementation(async () => { order.push('detach'); });
        mockSignOut.mockImplementation(() => { order.push('signOut'); });
        render(<Navbar user={{ email: 'user@test.com', roles: ['CHVL'] }} />);
        fireEvent.click(screen.getByLabelText('Se déconnecter'));
        await waitFor(() => expect(mockSignOut).toHaveBeenCalledWith({ callbackUrl: '/login' }));
        expect(order).toEqual(['detach', 'signOut']);
    });

    it('se déconnecte après 3 s même si le désabonnement push ne se termine jamais', async () => {
        vi.useFakeTimers();
        try {
            mockDetachDevice.mockImplementation(() => new Promise<void>(() => {}));
            render(<Navbar user={{ email: 'user@test.com', roles: ['CHVL'] }} />);
            fireEvent.click(screen.getByLabelText('Se déconnecter'));
            await vi.advanceTimersByTimeAsync(2999);
            expect(mockSignOut).not.toHaveBeenCalled();
            await vi.advanceTimersByTimeAsync(1);
            expect(mockSignOut).toHaveBeenCalledWith({ callbackUrl: '/login' });
        } finally {
            vi.useRealTimers();
        }
    });

    it('affiche un sélecteur d\'UL en mode multi-UL', () => {
        mockUL = {
            activeUL: { id: 'ul-1', name: 'Paris 18' },
            availableULs: [{ id: 'ul-1', name: 'Paris 18' }, { id: 'ul-2', name: 'Lyon 3' }],
            isMultiUL: true,
            switchUL: mockSwitchUL,
        };
        render(<Navbar user={{ email: 'user@test.com', roles: ['CHVL'] }} />);
        expect(screen.getByLabelText('Changer d\'Unité Locale')).toBeTruthy();
    });

    it('change d\'UL via le sélecteur', () => {
        mockUL = {
            activeUL: { id: 'ul-1', name: 'Paris 18' },
            availableULs: [{ id: 'ul-1', name: 'Paris 18' }, { id: 'ul-2', name: 'Lyon 3' }],
            isMultiUL: true,
            switchUL: mockSwitchUL,
        };
        render(<Navbar user={{ email: 'user@test.com', roles: ['CHVL'] }} />);
        fireEvent.change(screen.getByLabelText('Changer d\'Unité Locale'), { target: { value: 'ul:ul-2' } });
        expect(mockSwitchUL).toHaveBeenCalledWith('ul-2');
    });

    describe('Directions territoriales', () => {
        const dt = { id: 'dt-dt-75', name: 'DT 75', slug: 'dt-75', ulId: 'ul-1' };

        it('propose la DT dans le sélecteur même avec une seule UL, et bascule dessus', () => {
            mockDTs = { availableDTs: [dt], activeDT: null };
            render(<Navbar user={{ email: 'dt@test.com', roles: ['DT'] }} />);
            const select = screen.getByLabelText('Changer d\'Unité Locale ou de Direction Territoriale');
            expect(screen.getByRole('option', { name: 'DT 75' })).toBeTruthy();
            fireEvent.change(select, { target: { value: 'dt:dt-dt-75' } });
            expect(mockSwitchDT).toHaveBeenCalledWith('dt-dt-75');
            expect(mockSwitchUL).not.toHaveBeenCalled();
        });

        it('DT active : le menu se limite à Véhicules et Statistiques', () => {
            mockDTs = { availableDTs: [dt], activeDT: dt };
            render(<Navbar user={{ email: 'dt@test.com', roles: ['DT', 'ADMIN', 'CHVL'] }} />);
            expect(screen.getByText('Véhicules')).toBeTruthy();
            expect(screen.getByText('Statistiques')).toBeTruthy();
            for (const label of ['Frais', 'Inventaire', 'Missions', 'Uniformes', 'Administration']) {
                expect(screen.queryByText(label)).toBeNull();
            }
        });

        it('DT active : Statistiques masqué quand le menu est désactivé par l\'administration', () => {
            mockDTs = { availableDTs: [dt], activeDT: dt };
            mockGetVisibility = vi.fn((key: string) => (key === 'stats' ? 'disabled' : 'available'));
            render(<Navbar user={{ email: 'dt@test.com', roles: ['DT'] }} />);
            expect(screen.queryByText('Statistiques')).toBeNull();
        });

        it('DT active : Statistiques masqué sans rôle DT ou pour un compte INACTIF', () => {
            mockDTs = { availableDTs: [dt], activeDT: dt };
            const { unmount } = render(<Navbar user={{ email: 'x@test.com', roles: ['CHVL'] }} />);
            expect(screen.queryByText('Statistiques')).toBeNull();
            unmount();
            render(<Navbar user={{ email: 'x@test.com', roles: ['DT', 'INACTIF'] }} />);
            expect(screen.queryByText('Statistiques')).toBeNull();
        });
    });

    describe('Fonctionnalités par UL', () => {
        it('masque les modules désactivés sur l\'UL et le menu groupé Inventaire quand Inventaire et Uniformes sont désactivés', () => {
            mockIsFeatureEnabled = vi.fn((f: string) => f === 'missions');
            render(<Navbar user={{ email: 'admin@test.com', roles: ['ADMIN'] }} />);
            expect(screen.getByText('Véhicules')).toBeTruthy();
            expect(screen.queryByText('Frais')).toBeNull();
            expect(screen.queryByText('Inventaire')).toBeNull();
            expect(screen.getByText('Missions')).toBeTruthy();
        });

        it('actualise immédiatement les entrées de navigation lors d\'un changement d\'UL', () => {
            let disabledOnCurrentUl = false;
            mockIsFeatureEnabled = vi.fn((f: string) => (f === 'expenses' ? !disabledOnCurrentUl : true));
            const { rerender } = render(<Navbar user={{ email: 'user@test.com', roles: ['CHVL'] }} />);
            expect(screen.getByText('Frais')).toBeTruthy();

            disabledOnCurrentUl = true;
            rerender(<Navbar user={{ email: 'user@test.com', roles: ['CHVL'] }} />);
            expect(screen.queryByText('Frais')).toBeNull();
            expect(screen.getByText('Véhicules')).toBeTruthy();
        });
    });
});
