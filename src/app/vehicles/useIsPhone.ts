'use client';

import { useSyncExternalStore } from 'react';

/** Largeur sous laquelle la flotte s'affiche toujours en cartes (breakpoint mobile de `globals.css`). */
export const PHONE_MEDIA_QUERY = '(max-width: 768px)';

function subscribe(onChange: () => void) {
    const mql = window.matchMedia(PHONE_MEDIA_QUERY);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
}

/** Écran de téléphone ? `false` au rendu serveur, puis suit la largeur de la fenêtre. */
export function useIsPhone(): boolean {
    return useSyncExternalStore(
        subscribe,
        () => window.matchMedia(PHONE_MEDIA_QUERY).matches,
        () => false,
    );
}
