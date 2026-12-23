import type { KeyboardEvent } from 'react';
import type { LogbookEntry, LogbookTripRow } from '@/lib/logbook/types';
import { NO_DESINF } from '@/lib/desinfOnReturn';
import { desinfLabel, hours, number, shortDay } from './format';
import styles from './carnet.module.css';

/** Identifiant d'une ligne dans l'URL et dans le registre. */
export const entryKey = (entry: { kind: string; id: string }): string => `${entry.kind}:${entry.id}`;
/** Identifiant DOM de la ligne, pour lui rendre le focus. */
export const rowDomId = (key: string): string => `carnet-${key}`;

interface Props {
    entries: LogbookEntry[];
    selectedKey: string | null;
    onSelect: (key: string) => void;
    busy: boolean;
}

const COLUMNS = ['Date', 'Mission', 'Conducteur', 'Km', 'Checklist', 'Désinf.'];

/** Registre du carnet : un tableau lu ligne à ligne, en cartes sur téléphone. */
export default function LogbookRegister({ entries, selectedKey, onSelect, busy }: Props) {
    // Une seule ligne dans l'ordre de tabulation ; les flèches passent de l'une à l'autre.
    const tabKey = entries.some(e => entryKey(e) === selectedKey) ? selectedKey : entries[0] && entryKey(entries[0]);

    const handleKeyDown = (e: KeyboardEvent<HTMLTableRowElement>, index: number) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelect(entryKey(entries[index]));
            return;
        }
        const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
        const next = step ? entries[index + step] : undefined;
        if (!next) return;
        e.preventDefault();
        document.getElementById(rowDomId(entryKey(next)))?.focus();
        if (e.currentTarget.dataset.follow === 'true') onSelect(entryKey(next));
    };

    return (
        <table role="grid" aria-label="Registre du carnet de bord" aria-busy={busy} className={`${styles.register} ${busy ? styles.busy : ''}`}>
            <thead role="rowgroup">
                <tr role="row">
                    {COLUMNS.map(label => <th key={label} role="columnheader" scope="col">{label}</th>)}
                </tr>
            </thead>
            <tbody role="rowgroup">
                {entries.map((entry, index) => {
                    const key = entryKey(entry);
                    const selected = key === selectedKey;
                    return (
                        <tr
                            key={key}
                            id={rowDomId(key)}
                            role="row"
                            aria-selected={selected}
                            tabIndex={key === tabKey ? 0 : -1}
                            data-follow={selectedKey !== null}
                            className={`${styles.row} ${selected ? styles.selected : ''}`}
                            onClick={() => onSelect(key)}
                            onKeyDown={e => handleKeyDown(e, index)}
                        >
                            <TripCells trip={entry} />
                        </tr>
                    );
                })}
            </tbody>
        </table>
    );
}

function TripCells({ trip }: { trip: LogbookTripRow }) {
    const { checklist, desinfType } = trip;
    return (
        <>
            <td role="gridcell">
                <strong>{shortDay(trip.checkOutAt)}</strong>
                <span className={styles.sub}>{hours(trip.checkOutAt, trip.checkInAt)}</span>
            </td>
            <td role="gridcell">
                {trip.missionType ?? '—'}
                {!trip.checkInAt && <span className={`${styles.badge} ${styles.warn}`}>En cours</span>}
                {trip.missionName && <span className={styles.sub}>{trip.missionName}</span>}
            </td>
            <td role="gridcell">
                {trip.driverName ?? 'Conducteur inconnu'}
                {trip.secondDriverName && <span className={styles.sub}>{trip.secondDriverName}</span>}
            </td>
            <td role="gridcell" data-label="Km">{number(trip.distanceKm)}</td>
            <td role="gridcell" data-label="Checklist">
                {checklist
                    ? <span className={`${styles.badge} ${checklist.checked === checklist.total ? styles.ok : styles.warn}`}>{checklist.checked}/{checklist.total}</span>
                    : '—'}
            </td>
            <td role="gridcell" data-label="Désinf.">
                {desinfType
                    ? <span className={`${styles.badge} ${desinfType === NO_DESINF ? styles.neutral : styles.ok}`}>{desinfLabel(desinfType)}</span>
                    : '—'}
            </td>
        </>
    );
}
