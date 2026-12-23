import { useEffect, useRef } from 'react';
import { Skeleton } from '@/components/ui/Skeleton';
import type { LogbookEntry, LogbookTripDetail } from '@/lib/logbook/types';
import IncidentDetail from './IncidentDetail';
import LoadError from './LoadError';
import TripDetail from './TripDetail';
import UpkeepDetail from './UpkeepDetail';
import { useJson } from './useJson';
import styles from './carnet.module.css';

interface Props {
    apiBase: string;
    selectedKey: string;
    /** Ligne choisie ; `undefined` pour une sortie d'une autre page. */
    entry: LogbookEntry | undefined;
    onOpenTrip: (tripId: string) => void;
    /** Téléphone : le détail remplace la liste. */
    fullScreen: boolean;
    onClose: () => void;
}

/** Volet de détail de la ligne choisie ; il se charge séparément du registre. */
export default function LogbookPane({ apiBase, selectedKey, entry, onOpenTrip, fullScreen, onClose }: Props) {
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
            {selectedKey.startsWith('trip:') ? <TripPane apiBase={apiBase} tripId={selectedKey.slice('trip:'.length)} />
                : entry?.kind === 'incident' ? <IncidentDetail incident={entry} onOpenTrip={onOpenTrip} />
                    : entry && entry.kind !== 'trip' ? <UpkeepDetail upkeep={entry} />
                        : <p>Cette ligne ne fait plus partie de la page affichée.</p>}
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
