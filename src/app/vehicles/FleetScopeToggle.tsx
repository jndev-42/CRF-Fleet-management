'use client';

import styles from './attention.module.css';

export type FleetScopeView = 'ul' | 'dt' | 'attention';

interface Props {
    view: FleetScopeView;
    onSelect: (view: FleetScopeView) => void;
    /** Vue globale proposée. */
    showGlobal: boolean;
    /** Vue « Points d'attention » proposée (responsables véhicule). */
    showAttention: boolean;
    /** Véhicules ayant un point d'attention dans tout le périmètre ; `null` : inconnu, bouton sans nombre. */
    attentionCount: number | null;
    dtActive: boolean;
    dtName?: string | null;
    ulName?: string;
}

/** Groupe de vues de la flotte : UL (ou véhicules de la DT), vue globale, points d'attention. */
export default function FleetScopeToggle({ view, onSelect, showGlobal, showAttention, attentionCount, dtActive, dtName, ulName }: Props) {
    const button = (target: FleetScopeView, children: React.ReactNode) => (
        <button
            type="button"
            className={`btn ${view === target ? 'btn-primary' : 'btn-secondary'} ${styles.scopeButton}`}
            aria-pressed={view === target}
            onClick={() => onSelect(target)}
        >
            {children}
        </button>
    );

    return (
        <div role="group" aria-label="Véhicules affichés" className={styles.scopeGroup}>
            {button('ul', dtActive ? `🏢 Véhicules de la DT (${dtName})` : ulName ? `🏢 Vue UL (${ulName})` : '🏢 Vue UL')}
            {showGlobal && button('dt', dtActive ? '🌐 Vue globale' : `🌐 Vue globale (${dtName})`)}
            {showAttention && button('attention', (
                <>
                    <span><span aria-hidden="true">⚠️ </span>Points d&apos;attention</span>
                    {attentionCount !== null && (
                        <>
                            {' '}
                            <span className={styles.count} aria-hidden="true">{attentionCount}</span>
                            <span className={styles.srOnly}>{vehicleCountLabel(attentionCount)}</span>
                        </>
                    )}
                </>
            ))}
        </div>
    );
}

export function vehicleCountLabel(count: number): string {
    return `${count} véhicule${count > 1 ? 's' : ''}`;
}
