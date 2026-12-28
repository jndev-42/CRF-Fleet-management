import { useCallback, useMemo } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { DEFAULT_PERIOD, FILTERS, PERIODS, isDay, type Filter, type Period } from '@/lib/logbook/view';

/** Vue du carnet : ce que l'URL porte. */
export interface LogbookView {
    page: number;
    /** Ligne choisie (`trip:<id>`…). */
    selected: string | null;
    /** Raccourci actif ; `null` dès qu'une date est saisie. */
    period: Period | null;
    from: string | null;
    to: string | null;
    filter: Filter;
}

const oneOf = <T extends string>(values: readonly T[], value: string | null, fallback: T): T =>
    values.includes(value as T) ? value as T : fallback;
const day = (value: string | null): string | null => (isDay(value) ? value : null);

/** État du carnet porté par l'URL. Recharger, partager ou revenir en arrière garde la vue. */
export function useLogbookUrl() {
    const router = useRouter();
    const pathname = usePathname();
    const params = useSearchParams();

    const view = useMemo<LogbookView>(() => {
        const from = day(params.get('du'));
        const to = day(params.get('au'));
        return {
            page: Math.max(1, Math.floor(Number(params.get('page'))) || 1),
            selected: params.get('ligne'),
            period: from || to ? null : oneOf(PERIODS, params.get('periode'), DEFAULT_PERIOD),
            from,
            to,
            filter: oneOf(FILTERS, params.get('afficher'), 'all'),
        };
    }, [params]);

    const update = useCallback((changes: Record<string, string | null>, mode: 'push' | 'replace' = 'push') => {
        const next = new URLSearchParams(params.toString());
        for (const [key, value] of Object.entries(changes)) {
            if (value === null) next.delete(key);
            else next.set(key, value);
        }
        const query = next.toString();
        router[mode](query ? `${pathname}?${query}` : pathname, { scroll: false });
    }, [params, pathname, router]);

    /** Change la période ou le filtre : retour à la page 1, sans ligne choisie. */
    const refine = useCallback((changes: Record<string, string | null>, mode?: 'push' | 'replace') =>
        update({ page: null, ligne: null, ...changes }, mode), [update]);

    return { view, update, refine };
}

/** Paramètres de l'API pour cette vue. */
export function apiQuery({ page, period, from, to, filter }: LogbookView): string {
    const query = new URLSearchParams({ page: String(page), filter });
    if (period) query.set('period', period);
    if (from) query.set('from', from);
    if (to) query.set('to', to);
    return query.toString();
}
