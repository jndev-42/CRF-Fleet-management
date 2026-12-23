'use client';

import { useCallback } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { DEFAULT_DT_FILTERS, buildDtFilterParams } from './dtFilters';

/**
 * Vue « Points d'attention » de `/vehicles`, portée par l'URL (`?vue=attention&ul=<id UL>`, `ul=dt`
 * pour les véhicules propres de la DT). `canUse` faux (rôle insuffisant) : la vue est ignorée.
 * La quitter revient à `useDtFilters` / `useFleetTrackingView`, qui retirent aussi `ul`.
 */
export function useAttentionView(canUse: boolean) {
    const searchParams = useSearchParams();
    const router = useRouter();
    const pathname = usePathname();

    const isAttention = canUse && searchParams.get('vue') === 'attention';
    const ul = isAttention ? searchParams.get('ul') : null;

    /** Ouvre la vue, filtrée sur une UL ou non (`null`). */
    const open = useCallback((nextUl: string | null) => {
        const params = buildDtFilterParams(new URLSearchParams(searchParams.toString()), false, DEFAULT_DT_FILTERS);
        params.set('vue', 'attention');
        if (nextUl) params.set('ul', nextUl);
        router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    }, [searchParams, router, pathname]);

    return { isAttention, ul, open };
}
