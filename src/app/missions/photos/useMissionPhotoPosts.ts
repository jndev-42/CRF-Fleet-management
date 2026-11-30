'use client';

import { useCallback, useEffect, useState } from 'react';

export interface MissionPhotoPost {
    id: string;
    mission_name: string;
    mission_type: 'DPS' | 'PAPS';
    mission_date: string;
    start_time: string | null;
    end_time: string | null;
    folder_id: string;
    /** `null` si le stockage n'a pas pu être lu. */
    photo_count: number | null;
}

export interface MissionPhotoFilters {
    from: string;
    to: string;
    q: string;
}

export const EMPTY_FILTERS: MissionPhotoFilters = { from: '', to: '', q: '' };
const PAGE_SIZE = 20;
const SEARCH_DEBOUNCE_MS = 300;

/**
 * Postes de secours de l'UL active et leurs photos (`GET /api/missions/photos`).
 * La recherche par nom est temporisée ; tout changement de filtre ramène à la
 * première page. Les données sont rechargées au changement d'UL active.
 */
export function useMissionPhotoPosts(enabled: boolean, ulId: string | undefined) {
    const [filters, setFilters] = useState<MissionPhotoFilters>(EMPTY_FILTERS);
    const [debouncedQ, setDebouncedQ] = useState('');
    const [page, setPage] = useState(1);
    // Résultat étiqueté par la requête qui l'a produit : « chargement » se déduit
    // d'une étiquette périmée, sans setState synchrone dans l'effet.
    const [result, setResult] = useState<{ key: string; posts: MissionPhotoPost[]; total: number; error: string | null }>(
        { key: '', posts: [], total: 0, error: null },
    );

    useEffect(() => {
        const t = setTimeout(() => setDebouncedQ(filters.q.trim()), SEARCH_DEBOUNCE_MS);
        return () => clearTimeout(t);
    }, [filters.q]);

    const updateFilters = useCallback((patch: Partial<MissionPhotoFilters>) => {
        setFilters(f => ({ ...f, ...patch }));
        setPage(1);
    }, []);

    const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
    if (filters.from) params.set('from', filters.from);
    if (filters.to) params.set('to', filters.to);
    if (debouncedQ) params.set('q', debouncedQ);
    const query = params.toString();
    const requestKey = `${ulId ?? ''}?${query}`;

    useEffect(() => {
        if (!enabled) return;
        const controller = new AbortController();
        fetch(`/api/missions/photos?${query}`, { signal: controller.signal })
            .then(async res => {
                const data = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(data.error || 'Erreur de chargement');
                setResult({ key: requestKey, posts: data.posts ?? [], total: data.total ?? 0, error: null });
            })
            .catch((e: unknown) => {
                if (controller.signal.aborted) return;
                console.error('Erreur chargement des postes', e);
                setResult({ key: requestKey, posts: [], total: 0, error: e instanceof Error ? e.message : String(e) });
            });
        return () => controller.abort();
    }, [enabled, requestKey, query]);

    const loading = result.key !== requestKey;
    const { posts, total, error } = result;
    const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

    return { filters, updateFilters, resetFilters: () => updateFilters(EMPTY_FILTERS), page, setPage, pageCount, posts, total, loading, error };
}
