import { useCallback } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

/** État du carnet porté par l'URL : page et ligne choisie. Recharger ou partager garde la vue. */
export function useLogbookUrl() {
    const router = useRouter();
    const pathname = usePathname();
    const params = useSearchParams();

    const update = useCallback((changes: Record<string, string | null>, mode: 'push' | 'replace' = 'push') => {
        const next = new URLSearchParams(params.toString());
        for (const [key, value] of Object.entries(changes)) {
            if (value === null) next.delete(key);
            else next.set(key, value);
        }
        const query = next.toString();
        router[mode](query ? `${pathname}?${query}` : pathname, { scroll: false });
    }, [params, pathname, router]);

    return { page: Math.max(1, Math.floor(Number(params.get('page'))) || 1), selected: params.get('ligne'), update };
}
