'use client';

import { useEffect, useRef } from 'react';
import { useSession } from 'next-auth/react';

/**
 * Déclenche une fois, après la connexion d'un compte sans UL, le rattachement automatique
 * (annuaire). Succès : la page est rechargée pour afficher l'UL. Dans tous les cas le
 * drapeau de session est levé pour ne pas relancer l'appel.
 */
export default function UlAutoAssign() {
    const { data: session, status, update } = useSession();
    const started = useRef(false);
    const pending = status === 'authenticated' && !!session?.user?.ulLookupPending;

    useEffect(() => {
        if (!pending || started.current) return;
        started.current = true;
        (async () => {
            let assigned = false;
            try {
                const res = await fetch('/api/me/ul-lookup', { method: 'POST' });
                if (res.ok) {
                    const data: { assigned?: boolean } = await res.json();
                    assigned = data.assigned === true;
                }
            } catch (e: unknown) {
                console.error("Rattachement automatique à l'UL :", e);
            }
            try {
                await update({ ulLookupDone: true });
            } catch (e: unknown) {
                console.error('Mise à jour de la session :', e);
            }
            if (assigned) window.location.reload();
        })();
    }, [pending, update]);

    return null;
}
