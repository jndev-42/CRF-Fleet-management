'use client';

import { useCallback, useEffect, useState } from 'react';
import type { AttentionResponse } from '@/lib/fleetTracking/attention';

export const ATTENTION_URL = '/api/fleet-tracking/attention';
const LOAD_ERROR = "Impossible de charger les points d'attention.";

interface AttentionState {
    /** Périmètre (UL ou DT active) auquel répondent `data` et `error`. */
    scopeKey: string | undefined | null;
    data: AttentionResponse | null;
    error: string | null;
}

const EMPTY: AttentionState = { scopeKey: null, data: null, error: null };

/**
 * Points d'attention du périmètre actif : une seule réponse pour le compteur du bouton et pour la
 * vue, chargée à part de la flotte. Relue à chaque passage de `enabled` à vrai ; les données d'un
 * autre périmètre ne sont jamais rendues.
 */
export function useAttention(enabled: boolean, scopeKey: string | undefined) {
    const [state, setState] = useState<AttentionState>(EMPTY);
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        if (!enabled) return;
        const controller = new AbortController();
        (async () => {
            try {
                const res = await fetch(ATTENTION_URL, { cache: 'no-store', signal: controller.signal });
                const body = await res.json().catch(() => null);
                if (controller.signal.aborted) return;
                setState(res.ok && body
                    ? { scopeKey, data: body as AttentionResponse, error: null }
                    : { scopeKey, data: null, error: body?.error || LOAD_ERROR });
            } catch (e: unknown) {
                if (controller.signal.aborted) return;
                console.error("Erreur de chargement des points d'attention :", e);
                setState({ scopeKey, data: null, error: LOAD_ERROR });
            }
        })();
        return () => controller.abort();
    }, [enabled, scopeKey, attempt]);

    /** Relit les données ; après une erreur, repasse d'abord en chargement. */
    const reload = useCallback(() => {
        setState(prev => (prev.error ? EMPTY : prev));
        setAttempt(n => n + 1);
    }, []);

    const current = state.scopeKey === scopeKey ? state : EMPTY;
    return { data: current.data, error: current.error, reload };
}
