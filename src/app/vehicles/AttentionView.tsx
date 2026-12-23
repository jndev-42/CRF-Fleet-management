'use client';

import { DashboardSkeletons } from '@/components/ui/Skeleton';
import { DT_OWN_FILTER, filterByUl, resolveUlFilter, type AttentionResponse } from '@/lib/fleetTracking/attention';
import AttentionVehicleBlock from './AttentionVehicleBlock';
import { vehicleCountLabel } from './FleetScopeToggle';
import styles from './attention.module.css';

interface Props {
    data: AttentionResponse | null;
    error: string | null;
    onRetry: () => void;
    /** Filtre demandé par l'URL. */
    ul: string | null;
    onUlChange: (ul: string | null) => void;
}

/** Vue « Points d'attention » : véhicules du plus au moins urgent, filtrables par UL quand la DT est active. */
export default function AttentionView({ data, error, onRetry, ul, onUlChange }: Props) {
    if (error) {
        return (
            <div className="empty-state" role="alert">
                <div className="empty-state-title">{error}</div>
                <button type="button" className="btn btn-primary" onClick={onRetry}>Réessayer</button>
            </div>
        );
    }
    if (!data) {
        return (
            <div role="status" aria-label="Chargement des points d'attention…">
                <DashboardSkeletons count={3} />
            </div>
        );
    }

    const filter = resolveUlFilter(ul, data);
    const vehicles = filterByUl(data.vehicles, filter);

    return (
        <>
            <div className={styles.bar}>
                <h2 className="section-title"><span role="status">{vehicleCountLabel(vehicles.length)}</span></h2>
                {data.scope === 'dt' && (
                    <label className={styles.filter}>
                        Unité locale
                        <select className={styles.select} value={filter ?? ''} onChange={e => onUlChange(e.target.value || null)}>
                            <option value="">toutes</option>
                            <option value={DT_OWN_FILTER}>Véhicules de la DT</option>
                            {data.uls.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
                        </select>
                    </label>
                )}
            </div>

            {vehicles.length === 0 ? (
                <div className="empty-state">
                    <div className="empty-state-title">
                        {filter === null
                            ? "Aucun point d'attention."
                            : filter === DT_OWN_FILTER
                                ? "Aucun point d'attention pour les véhicules de la DT."
                                : "Aucun point d'attention pour cette unité locale."}
                    </div>
                    {filter !== null && (
                        <button type="button" className="btn btn-secondary" onClick={() => onUlChange(null)}>Voir toutes les UL</button>
                    )}
                </div>
            ) : vehicles.map(v => <AttentionVehicleBlock key={v.id} vehicle={v} uls={data.uls} />)}
        </>
    );
}
