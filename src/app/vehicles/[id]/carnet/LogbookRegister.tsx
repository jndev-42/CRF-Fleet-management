import type { KeyboardEvent } from 'react';
import { CircleCheck, CornerDownRight, Pencil, Route, Siren, TriangleAlert, Wrench } from 'lucide-react';
import { desinfBadge } from '@/components/vehicle/desinfBadge';
import { mechanicalCheckBadgeProps } from '@/components/vehicle/MechanicalCheckDetails';
import StatusBadge from '@/components/ui/StatusBadge';
import type { LogbookEntry, LogbookIncident, LogbookTripRow, LogbookUpkeep } from '@/lib/logbook/types';
import { calendarLabel, desinfLabel, hours, incidentDate, incidentLabel, incidentMention, number, periodLabel, shortDay, upkeepLabel } from './format';
import styles from './carnet.module.css';

/** Identifiant d'une ligne dans l'URL et dans le registre. */
export const entryKey = (entry: { kind: string; id: string }): string => `${entry.kind}:${entry.id}`;
/** Identifiant DOM de la ligne, pour lui rendre le focus. */
export const rowDomId = (key: string): string => `carnet-${key}`;
/** Détail ouvert par une ligne : un incident lié ouvre celui de sa sortie. */
export const targetKey = (entry: LogbookEntry): string =>
    entry.kind === 'incident' && entry.linked && entry.gap ? `trip:${entry.gap.tripId}` : entryKey(entry);

interface Props {
    entries: LogbookEntry[];
    selectedKey: string | null;
    /** `rowKey` : ligne d'origine, à qui rendre le focus. */
    onSelect: (key: string, rowKey: string) => void;
    busy: boolean;
}

const COLUMNS = ['Date', 'Mission', 'Conducteur', 'Km', 'Checklist', 'Désinf.'];

/** Registre du carnet : un tableau lu ligne à ligne, en cartes sur téléphone. */
export default function LogbookRegister({ entries, selectedKey, onSelect, busy }: Props) {
    // Une seule ligne dans l'ordre de tabulation ; les flèches passent de l'une à l'autre.
    const tabKey = entries.some(e => entryKey(e) === selectedKey) ? selectedKey : entries[0] && entryKey(entries[0]);

    const choose = (entry: LogbookEntry) => onSelect(targetKey(entry), entryKey(entry));

    const handleKeyDown = (e: KeyboardEvent<HTMLTableRowElement>, index: number) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            choose(entries[index]);
            return;
        }
        const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
        const next = step ? entries[index + step] : undefined;
        if (!next) return;
        e.preventDefault();
        document.getElementById(rowDomId(entryKey(next)))?.focus();
        if (e.currentTarget.dataset.follow === 'true') choose(next);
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
                            className={`${styles.row} ${rowStyle(entry)} ${selected ? styles.selected : ''}`}
                            onClick={() => choose(entry)}
                            onKeyDown={e => handleKeyDown(e, index)}
                        >
                            {entry.kind === 'trip' ? <TripCells trip={entry} />
                                : entry.kind === 'incident' ? <IncidentCell incident={entry} />
                                    : <UpkeepCell upkeep={entry} />}
                        </tr>
                    );
                })}
            </tbody>
        </table>
    );
}

function rowStyle(entry: LogbookEntry): string {
    if (entry.kind === 'incident') return entry.linked ? styles.incident : `${styles.incident} ${styles.unlinked}`;
    return entry.kind === 'trip' ? '' : styles.upkeep;
}

function IncidentCell({ incident }: { incident: LogbookIncident }) {
    const Icon = incident.linked ? CornerDownRight : Siren;
    return (
        <td role="gridcell" colSpan={COLUMNS.length}>
            <Icon className="icone-texte" aria-hidden="true" />
            <strong>{incidentLabel(incident.type)}</strong>
            {incident.status === 'DRAFT' && <StatusBadge tone="neutre" icon={Pencil} className={styles.badge}>Brouillon</StatusBadge>}
            {' '}· {incidentDate(incident)} · {incidentMention(incident)}
        </td>
    );
}

function UpkeepCell({ upkeep }: { upkeep: LogbookUpkeep }) {
    return (
        <td role="gridcell" colSpan={COLUMNS.length}>
            <Wrench className="icone-texte" aria-hidden="true" />
            {upkeep.kind === 'maintenance'
                ? <><strong>{upkeepLabel(upkeep.type)}</strong> · {calendarLabel(upkeep.day)}{upkeep.mileage !== null && ` · ${number(upkeep.mileage)} km`}</>
                : <><strong>Immobilisation</strong> · {periodLabel(upkeep)} · {upkeep.reason}</>}
        </td>
    );
}

function TripCells({ trip }: { trip: LogbookTripRow }) {
    const { checklist, desinfType, mechanicalCheck } = trip;
    const mech = mechanicalCheck ? mechanicalCheckBadgeProps(mechanicalCheck) : null;
    return (
        <>
            <td role="gridcell">
                <strong>{shortDay(trip.checkOutAt)}</strong>
                <span className={styles.sub}>{hours(trip.checkOutAt, trip.checkInAt)}</span>
            </td>
            <td role="gridcell">
                {trip.missionType ?? '—'}
                {!trip.checkInAt && <StatusBadge tone="attente" icon={Route} className={styles.badge}>En cours</StatusBadge>}
                {trip.missionName && <span className={styles.sub}>{trip.missionName}</span>}
            </td>
            <td role="gridcell">
                {trip.driverName ?? 'Conducteur inconnu'}
                {trip.secondDriverName && <span className={styles.sub}>{trip.secondDriverName}</span>}
            </td>
            <td role="gridcell" data-label="Km">{number(trip.distanceKm)}</td>
            <td role="gridcell" data-label="Checklist">
                {checklist
                    ? <StatusBadge {...(checklist.checked === checklist.total ? { tone: 'succes', icon: CircleCheck } : { tone: 'attention', icon: TriangleAlert })}>{checklist.checked}/{checklist.total}</StatusBadge>
                    : (!mech ? '—' : null)}
                {mech && (
                    <StatusBadge tone={mech.tone} icon={mech.icon} className={styles.badge}>
                        {mech.label}
                    </StatusBadge>
                )}
            </td>
            <td role="gridcell" data-label="Désinf.">
                {desinfType
                    ? <StatusBadge {...desinfBadge(desinfType)}>{desinfLabel(desinfType)}</StatusBadge>
                    : '—'}
            </td>
        </>
    );
}
