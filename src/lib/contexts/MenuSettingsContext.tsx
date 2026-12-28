'use client';

import { createContext, useContext, useEffect, useState, useCallback, useRef, ReactNode } from 'react';
import { useSession } from 'next-auth/react';

import type { MenuVisibility } from '@/lib/menuVisibility';
import {
    DEFAULT_UL_FEATURES,
    isUlFeatureEnabled,
    parseUlFeatures,
    type UlFeatures,
    type UlOptionalFeature,
} from '@/lib/ul-features';

export type { MenuVisibility };

export interface MenuSetting {
    menu_key: string;
    visibility: MenuVisibility;
}

interface MenuSettingsContextValue {
    settings: MenuSetting[];
    ulFeatures: UlFeatures;
    loading: boolean;
    getVisibility: (key: string) => MenuVisibility;
    isFeatureEnabled: (feature: UlOptionalFeature) => boolean;
    refresh: () => void;
}

const MenuSettingsContext = createContext<MenuSettingsContextValue>({
    settings: [],
    ulFeatures: DEFAULT_UL_FEATURES,
    loading: true,
    getVisibility: () => 'available',
    isFeatureEnabled: () => true,
    refresh: () => undefined,
});

export function MenuSettingsProvider({ children }: { children: ReactNode }) {
    const { data: session } = useSession();
    const activeUlId = session?.user?.ulId ?? null;
    const activeDtId = session?.user?.dtId ?? null;

    const [settings, setSettings] = useState<MenuSetting[]>([]);
    const [ulFeatures, setUlFeatures] = useState<UlFeatures>(DEFAULT_UL_FEATURES);
    const [loading, setLoading] = useState(true);
    const abortRef = useRef<AbortController | null>(null);

    const fetchSettings = useCallback(async () => {
        abortRef.current?.abort();
        const controller = new AbortController();
        abortRef.current = controller;

        try {
            const res = await fetch('/api/settings/menus', { signal: controller.signal });
            if (res.ok && !controller.signal.aborted) {
                const data = await res.json();
                setSettings(data.settings ?? []);
                setUlFeatures(data.ulFeatures ? parseUlFeatures(data.ulFeatures) : { ...DEFAULT_UL_FEATURES });
            }
        } catch (err) {
            if (err instanceof DOMException && err.name === 'AbortError') return;
            // Non-fatal: default to 'available' and all UL features enabled on error
        } finally {
            if (!controller.signal.aborted) {
                setLoading(false);
            }
        }
    }, []);

    useEffect(() => {
        void fetchSettings();
        return () => abortRef.current?.abort();
    }, [fetchSettings, activeUlId, activeDtId]);

    const getVisibility = useCallback((key: string): MenuVisibility => {
        if (loading) return 'available';
        const found = settings.find(s => s.menu_key === key);
        return found?.visibility ?? 'available';
    }, [settings, loading]);

    const isFeatureEnabled = useCallback((feature: UlOptionalFeature): boolean => {
        if (loading) return true;
        return isUlFeatureEnabled(ulFeatures, feature);
    }, [ulFeatures, loading]);

    return (
        <MenuSettingsContext.Provider value={{ settings, ulFeatures, loading, getVisibility, isFeatureEnabled, refresh: fetchSettings }}>
            {children}
        </MenuSettingsContext.Provider>
    );
}

export function useMenuSettings(): MenuSettingsContextValue {
    return useContext(MenuSettingsContext);
}
