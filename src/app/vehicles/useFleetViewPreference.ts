'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
    DEFAULT_FLEET_VIEW_PREFERENCE,
    mergeFleetViewPreference,
    parseFleetViewPreference,
    type FleetTableColumn,
    type FleetViewMode,
    type FleetViewPreference,
} from '@/lib/fleetView/preference';

/**
 * Préférence d'affichage de la flotte du compte connecté (`/api/me/fleet-view`).
 * `enabled` faux (rôle sans vue tableau) : aucun appel, cartes et colonnes par défaut.
 * Les changements s'appliquent tout de suite à l'écran, puis sont enregistrés ; un échec
 * d'enregistrement est journalisé sans annuler le choix de la session en cours.
 */
export function useFleetViewPreference(enabled: boolean) {
    const [preference, setPreference] = useState<FleetViewPreference>(DEFAULT_FLEET_VIEW_PREFERENCE);
    const [loaded, setLoaded] = useState(false);
    // Un choix fait avant la fin du chargement ne doit pas être écrasé par la réponse du GET.
    const touched = useRef(false);

    useEffect(() => {
        if (!enabled) return;
        let cancelled = false;
        fetch('/api/me/fleet-view')
            .then(res => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
            .then((data: unknown) => {
                if (!cancelled && !touched.current) setPreference(parseFleetViewPreference(JSON.stringify(data)));
            })
            .catch((e: unknown) => console.error("Préférence d'affichage de la flotte illisible :", e))
            .finally(() => { if (!cancelled) setLoaded(true); });
        return () => { cancelled = true; };
    }, [enabled]);

    const save = useCallback((patch: { mode?: FleetViewMode; columns?: FleetTableColumn[] }) => {
        touched.current = true;
        setPreference(current => mergeFleetViewPreference(current, patch));
        fetch('/api/me/fleet-view', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(patch),
        })
            .then(res => { if (!res.ok) throw new Error(`HTTP ${res.status}`); })
            .catch((e: unknown) => console.error("Préférence d'affichage de la flotte non enregistrée :", e));
    }, []);

    const setMode = useCallback((mode: FleetViewMode) => save({ mode }), [save]);
    const setColumns = useCallback((columns: FleetTableColumn[]) => save({ columns }), [save]);

    return {
        preference: enabled ? preference : DEFAULT_FLEET_VIEW_PREFERENCE,
        loaded: enabled ? loaded : true,
        setMode,
        setColumns,
    };
}
