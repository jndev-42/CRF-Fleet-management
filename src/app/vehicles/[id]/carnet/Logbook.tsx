import { useEffect, useRef, type ReactNode } from 'react';
import Link from 'next/link';
import { ClipboardList } from 'lucide-react';
import Pagination from '@/components/Pagination';
import type { LogbookResponse } from '@/lib/logbook/types';
import { plural } from './format';
import LoadError from './LoadError';
import LogbookFilters from './LogbookFilters';
import LogbookRegister, { entryKey, rowDomId, targetKey } from './LogbookRegister';
import LogbookPane from './LogbookPane';
import { useJson } from './useJson';
import { apiQuery, useLogbookUrl } from './useLogbookUrl';
import { useNarrow } from './useNarrow';
import styles from './carnet.module.css';

interface Props {
    /** Segment d'URL : identifiant du véhicule. */
    vehicleRef: string;
    skeleton: ReactNode;
    notFound: ReactNode;
}

export default function Logbook({ vehicleRef, skeleton, notFound }: Props) {
    const { view, update, refine } = useLogbookUrl();
    const { selected } = view;
    const narrow = useNarrow();
    // Le segment dynamique arrive encodé : on le décode avant de le ré-encoder.
    const apiBase = `/api/vehicles/${encodeURIComponent(safeDecode(vehicleRef))}/logbook`;
    // Dates inversées : rien n'est demandé, la liste précédente reste.
    const invalidRange = view.from !== null && view.to !== null && view.from > view.to;
    const { data, error, loading, reload } = useJson<LogbookResponse>(invalidRange ? null : `${apiBase}?${apiQuery(view)}`);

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
    if (!data && !error && !invalidRange) return skeleton;

    const vehicle = data?.vehicle;
    const entries = data?.entries ?? [];
    return (
        <>
            <div hidden={showDetailOnly}>
                <Link href={vehicle ? `/vehicles/${encodeURIComponent(vehicle.name)}` : '/vehicles'} className="back-link">
                    ← {vehicle ? `Retour à la fiche ${vehicle.name}` : 'Retour aux véhicules'}
                </Link>
                <div className={styles.head}>
                    <h1 className="page-title">{`Carnet de bord${vehicle ? ` · ${vehicle.name}` : ''}`}</h1>
                    <p className="page-description">{[vehicle?.type, vehicle?.plate, vehicle?.ulName].filter(Boolean).join(' · ')}</p>
                </div>
                <LogbookFilters view={view} refine={refine} />
            </div>

            <div className={styles.layout}>
                <div hidden={showDetailOnly} className={styles.registerCard}>
                    {error && <LoadError message={error.message} onRetry={reload} />}
                    {data && (entries.length > 0 ? (
                        <>
                            <LogbookRegister entries={entries} selectedKey={selectedKey} onSelect={select} busy={loading} />
                            <div className={styles.footer}>
                                <Pagination
                                    label="Pagination du carnet de bord"
                                    summary={totalsLabel(data.totals)}
                                    page={data.page}
                                    totalPages={data.totalPages}
                                    onChange={p => update({ page: p === 1 ? null : String(p), ligne: null })}
                                />
                            </div>
                        </>
                    ) : data.empty ? (
                        <div className="empty-state"><div className="empty-state-icon"><ClipboardList size={32} aria-hidden="true" /></div><div className="empty-state-title">Aucune sortie enregistrée pour ce véhicule.</div></div>
                    ) : (
                        <div className="empty-state">
                            <div className="empty-state-title">Rien sur cette période.</div>
                            <button type="button" className={`btn btn-secondary ${styles.action}`} onClick={() => refine({ periode: 'all', du: null, au: null, afficher: null })}>Tout afficher</button>
                        </div>
                    ))}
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

function totalsLabel({ trips, incidents, upkeep }: LogbookResponse['totals']): string {
    return [
        (trips > 0 || incidents + upkeep === 0) && plural(trips, 'sortie'),
        incidents > 0 && plural(incidents, 'incident'),
        upkeep > 0 && plural(upkeep, 'entretien'),
    ].filter(Boolean).join(' · ');
}

function safeDecode(value: string): string {
    try {
        return decodeURIComponent(value);
    } catch {
        return value;
    }
}
