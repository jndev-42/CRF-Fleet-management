import { useCallback, useEffect, useState } from 'react';

interface JsonState<T> {
    /** Requête à laquelle `error` répond. */
    key: string | null;
    data: T | null;
    error: { status: number; message: string } | null;
}

/**
 * Lecture JSON d'une URL (`null` : rien à lire). `data` garde la dernière réponse réussie pendant
 * un nouveau chargement ou après une erreur : le registre reste affiché.
 */
export function useJson<T>(url: string | null) {
    const [attempt, setAttempt] = useState(0);
    const [state, setState] = useState<JsonState<T>>({ key: null, data: null, error: null });
    const key = url ? `${attempt}|${url}` : null;

    useEffect(() => {
        if (!url) return;
        const controller = new AbortController();
        (async () => {
            try {
                const res = await fetch(url, { cache: 'no-store', signal: controller.signal });
                const body = await res.json().catch(() => null);
                if (controller.signal.aborted) return;
                if (!res.ok) {
                    setState(prev => ({ key, data: prev.data, error: { status: res.status, message: body?.error || 'Erreur de chargement' } }));
                    return;
                }
                setState({ key, data: body as T, error: null });
            } catch (e: unknown) {
                if (controller.signal.aborted) return;
                console.error('Erreur de chargement du carnet de bord :', e);
                setState(prev => ({ key, data: prev.data, error: { status: 0, message: 'Erreur de connexion' } }));
            }
        })();
        return () => controller.abort();
    }, [url, key]);

    const reload = useCallback(() => setAttempt(n => n + 1), []);
    const loading = key !== null && state.key !== key;
    return { data: state.data, error: loading ? null : state.error, loading, reload };
}
