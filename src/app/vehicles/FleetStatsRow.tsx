'use client';

import styles from './FleetStatsRow.module.css';

export type FleetFilter = 'ALL' | 'AVAILABLE' | 'IN_USE' | 'MAINTENANCE';

interface FleetStatsRowProps {
    /** `null` = compteur indisponible (Vue DT, période invalide) : affiché « — ». */
    stats: {
        total: number | null;
        available: number | null;
        inUse: number | null;
        maintenance: number | null;
    };
    /** Filtre courant de la liste ; sans lui (Vue DT, qui a son panneau), les compteurs ne se cliquent pas. */
    filter?: FleetFilter;
    onFilter?: (filter: FleetFilter) => void;
}

/**
 * Les quatre compteurs de flotte. En Vue UL, ils sont aussi les filtres de la liste, posée
 * juste en dessous. Porte les ancrages `data-tour` « stats » et « filters » du tour guidé.
 */
export default function FleetStatsRow({ stats, filter, onFilter }: FleetStatsRowProps) {
    const counters: { key: FleetFilter; label: string; value: number | null; tone?: string }[] = [
        { key: 'ALL', label: onFilter ? 'Tous' : 'Total', value: stats.total },
        { key: 'AVAILABLE', label: 'Disponibles', value: stats.available, tone: styles.succes },
        { key: 'IN_USE', label: 'En mission', value: stats.inUse, tone: styles.attente },
        { key: 'MAINTENANCE', label: 'Maintenance', value: stats.maintenance, tone: styles.danger },
    ];

    return (
        <div data-tour="stats">
            <div
                className={styles.row}
                {...(onFilter ? { role: 'group', 'aria-label': 'Filtrer les véhicules par statut', 'data-tour': 'filters' } : {})}
            >
                {counters.map(({ key, label, value, tone = '' }) => {
                    const content = (
                        <>
                            <span className={styles.value}>{value ?? '—'}</span>
                            {' '}
                            <span className={styles.label}>{label}</span>
                        </>
                    );
                    return onFilter ? (
                        <button key={key} type="button" className={`${styles.stat} ${tone}`} aria-pressed={filter === key} onClick={() => onFilter(key)}>
                            {content}
                        </button>
                    ) : (
                        <div key={key} className={`${styles.stat} ${tone}`}>{content}</div>
                    );
                })}
            </div>
        </div>
    );
}
