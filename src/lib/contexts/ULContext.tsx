'use client';

import { createContext, useContext, useCallback, ReactNode } from 'react';
import { useSession } from 'next-auth/react';

export type ULEntry = {
    id: string;
    name: string;
    slug: string;
    isHome: boolean;
    dtId?: string | null;
    dtCode?: string | null;
};

export type DTEntry = {
    id: string;
    name: string;
    slug: string;
    ulId: string;
};

interface ULContextValue {
    activeUL: ULEntry | null;
    availableULs: ULEntry[];
    switchUL: (ulId: string) => Promise<void>;
    isMultiUL: boolean;
    /** DT sélectionnables (porteur du rôle DT ; SUPER_ADMIN : toutes). */
    availableDTs: DTEntry[];
    /** DT active (vue structure DT), null en vue UL. */
    activeDT: DTEntry | null;
    switchDT: (dtId: string) => Promise<void>;
}

const ULContext = createContext<ULContextValue>({
    activeUL: null,
    availableULs: [],
    switchUL: async () => undefined,
    isMultiUL: false,
    availableDTs: [],
    activeDT: null,
    switchDT: async () => undefined,
});

export function ULProvider({ children }: { children: ReactNode }) {
    const { data: session, update } = useSession();

    const availableULs = (session?.user?.availableULs as ULEntry[] | undefined) ?? [];
    const ulId = session?.user?.ulId as string | undefined;
    const activeUL = availableULs.find(ul => ul.id === ulId) ?? availableULs[0] ?? null;

    const availableDTs = (session?.user?.availableDTs as DTEntry[] | undefined) ?? [];
    const dtId = session?.user?.dtId as string | null | undefined;
    const activeDT = (dtId ? availableDTs.find(d => d.id === dtId) : null) ?? null;

    const switchDT = useCallback(async (newDtId: string) => {
        await update({ dtId: newDtId });
    }, [update]);

    const switchUL = useCallback(async (newUlId: string) => {
        await update({ ulId: newUlId });
    }, [update]);

    return (
        <ULContext.Provider value={{
            activeUL,
            availableULs,
            switchUL,
            isMultiUL: availableULs.length > 1,
            availableDTs,
            activeDT,
            switchDT,
        }}>
            {children}
        </ULContext.Provider>
    );
}

export function useUL(): ULContextValue {
    return useContext(ULContext);
}
