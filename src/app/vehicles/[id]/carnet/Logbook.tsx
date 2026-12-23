import { useEffect, useRef, type ReactNode } from 'react';
import Link from 'next/link';
import Pagination from '@/components/Pagination';
import type { LogbookResponse } from '@/lib/logbook/types';
import { plural } from './format';
import LoadError from './LoadError';
import LogbookRegister, { entryKey, rowDomId, targetKey } from './LogbookRegister';
import LogbookPane from './LogbookPane';
import { useJson } from './useJson';
import { useLogbookUrl } from './useLogbookUrl';
import { useNarrow } from './useNarrow';
import styles from './carnet.module.css';

interface Props {
    /** Segment d'URL : identifiant du véhicule. */
    vehicleRef: string;
    skeleton: ReactNode;
    notFound: ReactNode;
}

export default function Logbook({ vehicleRef, skeleton, notFound }: Props) {
    const { page, selected, update } = useLogbookUrl();
    const narrow = useNarrow();
    // Le segment dynamique arrive encodé : on le décode avant de le ré-encoder.
    const apiBase = `/api/vehicles/${encodeURIComponent(safeDecode(vehicleRef))}/logbook`;
    const { data, error, loading, reload } = useJson<LogbookResponse>(`${apiBase}?page=${page}`);

    // Sur ordinateur, la ligne la plus récente est choisie d'office.
    const first = data?.entries[0];
    const selectedKey = selected ?? (!narrow && first ? targetKey(first) : null);
    const showDetailOnly = narrow && selected !== null;

    // Téléphone : en revenant du détail, la liste retrouve sa position et la ligne son focus.
    const returnTo = useRef<{ key: string; scrollY: number } | null>(null);
    useEffect(() => {
        if (showDetailOnly || !returnTo.current) return;
        const { key, scrollY } = returnTo.current;
        returnTo.current = null;
        document.getElementById(rowDomId(key))?.focus({ preventScroll: true });
        window.scrollTo(0, scrollY);
    }, [showDetailOnly]);

    const select = (key: string, rowKey: string) => {
        if (key === selected) return;
        if (narrow && !selected) returnTo.current = { key: rowKey, scrollY: window.scrollY };
        update({ ligne: key }, narrow ? 'push' : 'replace');
    };

    if (error && (error.status === 404 || error.status === 403)) return notFound;
    if (!data) {
        return error ? <LoadError message={error.message} onRetry={reload} /> : skeleton;
    }

    const { vehicle, entries, totals } = data;
    return (
        <>
            <div hidden={showDetailOnly}>
                <Link href={`/vehicles/${encodeURIComponent(vehicle.name)}`} className="back-link">← Retour à la fiche {vehicle.name}</Link>
                <div className={styles.head}>
                    <h1 className="page-title">Carnet de bord · {vehicle.name}</h1>
                    <p className={styles.summary}>{[vehicle.type, vehicle.plate, vehicle.ulName].filter(Boolean).join(' · ')}</p>
                </div>
            </div>

            <div className={styles.layout}>
                <div hidden={showDetailOnly} className={styles.registerCard}>
                    {error && <LoadError message={error.message} onRetry={reload} />}
                    {entries.length === 0 ? (
                        <div className="empty-state"><div className="empty-state-title">Aucune sortie enregistrée pour ce véhicule.</div></div>
                    ) : (
                        <LogbookRegister entries={entries} selectedKey={selectedKey} onSelect={select} busy={loading} />
                    )}
                    {entries.length > 0 && (
                        <div className={styles.footer}>
                            <Pagination
                                label="Pagination du carnet de bord"
                                summary={[
                                    plural(totals.trips, 'sortie'),
                                    totals.incidents > 0 && plural(totals.incidents, 'incident'),
                                    totals.upkeep > 0 && plural(totals.upkeep, 'entretien'),
                                ].filter(Boolean).join(' · ')}
                                page={data.page}
                                totalPages={data.totalPages}
                                onChange={p => update({ page: p === 1 ? null : String(p), ligne: null })}
                            />
                        </div>
                    )}
                </div>
                {selectedKey && (
                    <LogbookPane
                        key={selectedKey}
                        apiBase={apiBase}
                        selectedKey={selectedKey}
                        entry={entries.find(e => entryKey(e) === selectedKey)}
                        onOpenTrip={tripId => update({ ligne: `trip:${tripId}` })}
                        fullScreen={showDetailOnly}
                        onClose={() => update({ ligne: null }, 'replace')}
                    />
                )}
            </div>
        </>
    );
}

function safeDecode(value: string): string {
    try {
        return decodeURIComponent(value);
    } catch {
        return value;
    }
}
