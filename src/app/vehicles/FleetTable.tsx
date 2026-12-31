'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowUp, ArrowUpDown, Download } from 'lucide-react';
import { parisDay } from '@/lib/fleetTracking/controls';
import type { FleetTableColumn } from '@/lib/fleetView/preference';
import { DT_STATUS_META } from './dtFilters';
import {
    deadlineLevel,
    defaultFleetSort,
    displayedColumns,
    fleetStatusOf,
    formatFleetDay,
    nextSort,
    sortFleetVehicles,
    type FleetColumnDef,
    type FleetTableSort,
} from './fleetTableColumns';
import { buildFleetCsv, fleetCsvFileName } from './fleetTableCsv';
import type { DashboardVehicle } from './types';
import styles from './FleetTable.module.css';

interface Props {
    vehicles: DashboardVehicle[];
    /** Colonnes visibles (préférence du compte). */
    columns: readonly FleetTableColumn[];
    /** Vue DT / Vue globale : colonne UL, statut de disponibilité sur la période. */
    isDtView: boolean;
    /** Vue DT d'un porteur DT sur sa DT active : fiches ouvertes en gestion. */
    manageable?: boolean;
    /** UL ou DT affichée : nom du fichier exporté (`flotte-<nom>-<date>.csv`). */
    exportName?: string | null;
}

/** Télécharge `content` sous `fileName` (navigateur). */
function downloadCsv(content: string, fileName: string) {
    const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    // Révocation différée : Safari et certains Firefox annulent le téléchargement sinon.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const fr = new Intl.NumberFormat('fr-FR');

function vehicleHref(v: DashboardVehicle, isDtView: boolean, manageable: boolean): string {
    // Même lien que la carte (`VehicleCard`) : lecture seule en Vue DT hors DT active.
    return `/vehicles/${v.name}${isDtView && !manageable ? '?dtView=true' : ''}`;
}

function Cell({ def, vehicle, isDtView, today, href }: {
    def: FleetColumnDef; vehicle: DashboardVehicle; isDtView: boolean; today: string; href: string;
}) {
    if (def.id === 'name') {
        return <Link href={href} prefetch={false} className={styles.nameLink} onClick={e => e.stopPropagation()}>{vehicle.name}</Link>;
    }
    if (def.id === 'status') {
        const meta = DT_STATUS_META[fleetStatusOf(vehicle, isDtView)];
        return (
            <span className={`status-badge ${meta.className}`}>
                <meta.icon size={14} aria-hidden="true" />
                {meta.badge}
            </span>
        );
    }
    if (def.id === 'ul') {
        return (
            <>
                {vehicle.ulName ?? ''}
                {vehicle.assignedUlName && <span className={styles.muted}> → {vehicle.assignedUlName}</span>}
            </>
        );
    }
    const value = def.value(vehicle, { isDtView });
    if (value === null) return null;
    if (def.kind === 'date') {
        const remainingKm = def.id === 'nextRevisionDate' ? vehicle.fleetTable?.nextRevisionRemainingKm ?? null : null;
        const level = def.deadline ? deadlineLevel(String(value), today, remainingKm) : null;
        const label = formatFleetDay(String(value));
        if (!level) return <>{label}</>;
        return (
            <span className={styles[level]} title={level === 'overdue' ? 'Échéance dépassée' : 'Échéance sous 30 jours'}>
                {label}
            </span>
        );
    }
    if (def.id === 'mileage') return <>{fr.format(Number(value))} km</>;
    if (def.id === 'fuelLevel') return <>{fr.format(Number(value))} %</>;
    if (def.kind === 'number') return <>{fr.format(Number(value))}</>;
    return <>{String(value)}</>;
}

/** Tableau triable de la flotte : une ligne par véhicule, clic sur une ligne → fiche du véhicule. */
export default function FleetTable({ vehicles, columns, isDtView, manageable = false, exportName }: Props) {
    const router = useRouter();
    const defs = useMemo(() => displayedColumns(columns, isDtView), [columns, isDtView]);
    const [sortState, setSort] = useState<FleetTableSort>(() => defaultFleetSort(isDtView));
    // Colonne de tri masquée (ou UL hors Vue DT) : tri par défaut, sinon Indicatif (toujours affiché).
    const shown = (s: FleetTableSort) => defs.some(d => d.id === s.column);
    const fallback = defaultFleetSort(isDtView);
    const effectiveSort: FleetTableSort = shown(sortState) ? sortState
        : shown(fallback) ? fallback
            : { column: 'name', direction: 'asc' };
    const { column: sortColumn, direction: sortDirection } = effectiveSort;
    const rows = useMemo(
        () => sortFleetVehicles(vehicles, { column: sortColumn, direction: sortDirection }, isDtView),
        [vehicles, sortColumn, sortDirection, isDtView],
    );
    const today = parisDay();

    return (
        <>
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 8 }}>
            <button
                type="button"
                className="btn btn-secondary"
                style={{ fontSize: 13, padding: '6px 12px', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                onClick={() => downloadCsv(buildFleetCsv(rows, defs, isDtView), fleetCsvFileName(exportName, today))}
            >
                <Download size={15} aria-hidden="true" />
                Exporter (CSV)
            </button>
        </div>
        <div className={styles.wrapper}>
            <table className={styles.table} aria-label="Véhicules de la flotte">
                <thead>
                    <tr>
                        {defs.map(def => {
                            const active = effectiveSort.column === def.id;
                            const Icon = !active ? ArrowUpDown : effectiveSort.direction === 'asc' ? ArrowUp : ArrowDown;
                            return (
                                <th
                                    key={def.id}
                                    scope="col"
                                    className={def.numeric ? styles.numeric : undefined}
                                    aria-sort={active ? (effectiveSort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}
                                >
                                    <button
                                        type="button"
                                        className={`${styles.sortButton} ${active ? styles.sortActive : ''}`}
                                        onClick={() => setSort(nextSort(effectiveSort, def.id))}
                                    >
                                        {def.label}
                                        <Icon size={13} aria-hidden="true" style={{ opacity: active ? 1 : 0.4 }} />
                                    </button>
                                </th>
                            );
                        })}
                    </tr>
                </thead>
                <tbody>
                    {rows.map(vehicle => {
                        const href = vehicleHref(vehicle, isDtView, manageable);
                        return (
                            <tr
                                key={vehicle.id}
                                className={styles.row}
                                onClick={e => {
                                    // Clic avec modificateur (nouvel onglet) ou sélection de texte : pas de navigation.
                                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                                    if (window.getSelection()?.toString()) return;
                                    router.push(href);
                                }}
                            >
                                {defs.map(def => (
                                    <td key={def.id} className={def.numeric ? styles.numeric : undefined}>
                                        <Cell def={def} vehicle={vehicle} isDtView={isDtView} today={today} href={href} />
                                    </td>
                                ))}
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
        </>
    );
}
