import { useSyncExternalStore } from 'react';

/** Sous cette largeur, le détail remplace la liste (EXPERIENCE.md, « Responsive »). */
const QUERY = '(max-width: 899px)';

function subscribe(onChange: () => void) {
    const mql = window.matchMedia(QUERY);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
}

/** Une seule colonne ? `false` au rendu serveur, puis suit la largeur de la fenêtre. */
export function useNarrow(): boolean {
    return useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false);
}
