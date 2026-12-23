import { render } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { MenuVisibility } from '@/lib/menuVisibility';
import type { UlOptionalFeature } from '@/lib/ul-features';

let mockPathname = '/vehicles';
const mockReplace = vi.fn();
let mockSession: { data: { user?: { roles?: string[] } } | null; status: 'authenticated' | 'loading' | 'unauthenticated' } = {
    data: { user: { roles: ['ADMIN'] } },
    status: 'authenticated',
};
let mockMenuLoading = false;
let mockGetVisibility = vi.fn<(key: string) => MenuVisibility>(() => 'available');
let mockIsFeatureEnabled = vi.fn<(feature: UlOptionalFeature) => boolean>(() => true);

vi.mock('next/navigation', () => ({
    usePathname: () => mockPathname,
    useRouter: () => ({ replace: mockReplace }),
}));

vi.mock('next-auth/react', () => ({
    useSession: () => mockSession,
}));

vi.mock('@/lib/contexts/MenuSettingsContext', () => ({
    useMenuSettings: () => ({
        loading: mockMenuLoading,
        getVisibility: mockGetVisibility,
        isFeatureEnabled: mockIsFeatureEnabled,
    }),
}));

import UlFeatureRouteGuard from '@/components/UlFeatureRouteGuard';

beforeEach(() => {
    vi.clearAllMocks();
    mockPathname = '/vehicles';
    mockSession = { data: { user: { roles: ['ADMIN'] } }, status: 'authenticated' };
    mockMenuLoading = false;
    mockGetVisibility = vi.fn(() => 'available');
    mockIsFeatureEnabled = vi.fn(() => true);
});

describe('UlFeatureRouteGuard', () => {
    it('redirige vers /vehicles quand un module est désactivé sur l\'UL active', () => {
        mockPathname = '/missions/new';
        mockIsFeatureEnabled = vi.fn((feature) => feature !== 'missions');

        render(<UlFeatureRouteGuard />);

        expect(mockReplace).toHaveBeenCalledTimes(1);
        expect(mockReplace).toHaveBeenCalledWith('/vehicles');
    });

    it('redirige vers /vehicles quand le module est activé sur l\'UL mais restreint globalement', () => {
        mockPathname = '/uniforms';
        mockSession = { data: { user: { roles: ['ADMIN'] } }, status: 'authenticated' };
        mockIsFeatureEnabled = vi.fn(() => true);
        mockGetVisibility = vi.fn((key) => (key === 'uniforms' ? 'super_admin_only' : 'available'));

        render(<UlFeatureRouteGuard />);

        expect(mockReplace).toHaveBeenCalledTimes(1);
        expect(mockReplace).toHaveBeenCalledWith('/vehicles');
    });

    it('ne redirige pas quand le module est activé sur l\'UL et autorisé globalement pour le rôle', () => {
        mockPathname = '/uniforms';
        mockSession = { data: { user: { roles: ['SUPER_ADMIN'] } }, status: 'authenticated' };
        mockIsFeatureEnabled = vi.fn(() => true);
        mockGetVisibility = vi.fn((key) => (key === 'uniforms' ? 'super_admin_only' : 'available'));

        render(<UlFeatureRouteGuard />);

        expect(mockReplace).not.toHaveBeenCalled();
    });

    it('ne redirige jamais sur /vehicles même si tous les modules optionnels sont désactivés', () => {
        mockPathname = '/vehicles';
        mockIsFeatureEnabled = vi.fn(() => false);
        mockGetVisibility = vi.fn(() => 'disabled');

        render(<UlFeatureRouteGuard />);

        expect(mockReplace).not.toHaveBeenCalled();
    });

    it('ne redirige pas tant que MenuSettingsContext est en chargement (loading=true)', () => {
        mockPathname = '/expenses';
        mockMenuLoading = true;
        mockIsFeatureEnabled = vi.fn(() => false);

        render(<UlFeatureRouteGuard />);

        expect(mockReplace).not.toHaveBeenCalled();
    });

    it('ne redirige pas quand la session n\'est pas authentifiée', () => {
        mockPathname = '/inventory';
        mockSession = { data: null, status: 'loading' };
        mockIsFeatureEnabled = vi.fn(() => false);

        render(<UlFeatureRouteGuard />);

        expect(mockReplace).not.toHaveBeenCalled();
    });
});
