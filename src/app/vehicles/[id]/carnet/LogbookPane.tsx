import { useEffect, useRef } from 'react';
import { Skeleton } from '@/components/ui/Skeleton';
import type { LogbookTripDetail } from '@/lib/logbook/types';
import LoadError from './LoadError';
import TripDetail from './TripDetail';
import { useJson } from './useJson';
import styles from './carnet.module.css';

interface Props {
    apiBase: string;
    selectedKey: string;
    /** Téléphone : le détail remplace la liste. */
    fullScreen: boolean;
    onClose: () => void;
}

/** Volet de détail de la ligne choisie ; il se charge séparément du registre. */
export default function LogbookPane({ apiBase, selectedKey, fullScreen, onClose }: Props) {
    const ref = useRef<HTMLElement>(null);

    useEffect(() => {
        if (!fullScreen) return;
        ref.current?.focus({ preventScroll: true });
        window.scrollTo(0, 0);
        const onKeyDown = (e: KeyboardEvent) => {
            // Échap ferme d'abord la visionneuse de photos si elle est ouverte.
            if (e.key === 'Escape' && !document.querySelector('.modal-overlay')) onClose();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
        // eslint-disable-next-line react-hooks/exhaustive-deps -- onClose change à chaque rendu ; seul le passage en plein écran doit reprendre le focus
    }, [fullScreen]);

    return (
        <aside ref={ref} tabIndex={-1} aria-label="Détail de la ligne choisie" className={styles.pane}>
            {fullScreen && <button type="button" className={`back-link ${styles.back}`} onClick={onClose}>← Carnet de bord</button>}
            <TripPane apiBase={apiBase} tripId={selectedKey.replace(/^trip:/, '')} />
        </aside>
    );
}

function TripPane({ apiBase, tripId }: { apiBase: string; tripId: string }) {
    const { data, error, loading, reload } = useJson<LogbookTripDetail>(`${apiBase}/${encodeURIComponent(tripId)}`);
    if (error) return <LoadError message={error.message} onRetry={reload} />;
    if (loading || !data) {
        return <div aria-busy="true" aria-label="Chargement du détail" style={{ display: 'grid', gap: 12 }}>{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} height={20} />)}</div>;
    }
    return <TripDetail trip={data} />;
}
