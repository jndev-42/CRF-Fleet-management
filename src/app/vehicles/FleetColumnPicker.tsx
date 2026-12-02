'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Columns3 } from 'lucide-react';
import {
    ALWAYS_VISIBLE_COLUMNS,
    DEFAULT_FLEET_TABLE_COLUMNS,
    FLEET_TABLE_COLUMNS,
    normalizeFleetTableColumns,
    type FleetTableColumn,
} from '@/lib/fleetView/preference';
import { FLEET_COLUMN_DEFS } from './fleetTableColumns';

interface Props {
    columns: readonly FleetTableColumn[];
    onChange: (columns: FleetTableColumn[]) => void;
    /** Vue DT / Vue globale : la colonne UL est proposée ; ailleurs elle n'existe pas. */
    isDtView: boolean;
}

/**
 * Choix des colonnes visibles du tableau de la flotte. L'Indicatif reste toujours affiché ;
 * « Réinitialiser » revient au jeu par défaut. Le choix est enregistré sur le compte.
 */
export default function FleetColumnPicker({ columns, onChange, isDtView }: Props) {
    const [open, setOpen] = useState(false);
    const rootRef = useRef<HTMLDivElement>(null);
    const buttonRef = useRef<HTMLButtonElement>(null);
    const panelId = useId();

    useEffect(() => {
        if (!open) return;
        const onPointer = (e: PointerEvent) => {
            if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
        };
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return;
            setOpen(false);
            buttonRef.current?.focus();
        };
        document.addEventListener('pointerdown', onPointer);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('pointerdown', onPointer);
            document.removeEventListener('keydown', onKey);
        };
    }, [open]);

    const options = FLEET_TABLE_COLUMNS.filter(c => isDtView || c !== 'ul');
    const toggle = (column: FleetTableColumn, checked: boolean) => {
        const next = checked ? [...columns, column] : columns.filter(c => c !== column);
        onChange(normalizeFleetTableColumns(next));
    };

    return (
        <div ref={rootRef} style={{ position: 'relative' }}>
            <button
                ref={buttonRef}
                type="button"
                className="btn btn-secondary"
                style={{ fontSize: 13, padding: '6px 12px', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                aria-expanded={open}
                aria-controls={panelId}
                onClick={() => setOpen(o => !o)}
            >
                <Columns3 size={15} aria-hidden="true" />
                Colonnes
            </button>
            {open && (
                <div
                    id={panelId}
                    role="group"
                    aria-label="Colonnes affichées"
                    style={{
                        position: 'absolute',
                        right: 0,
                        top: 'calc(100% + 6px)',
                        zIndex: 20,
                        minWidth: 220,
                        maxHeight: '60vh',
                        overflowY: 'auto',
                        padding: 12,
                        background: 'var(--bg-card)',
                        border: '1px solid var(--border-primary)',
                        borderRadius: 'var(--radius-md)',
                        boxShadow: 'var(--shadow-lg)',
                    }}
                >
                    {options.map(c => {
                        const locked = ALWAYS_VISIBLE_COLUMNS.includes(c);
                        return (
                            <label key={c} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 0', fontSize: 13, cursor: locked ? 'default' : 'pointer' }}>
                                <input
                                    type="checkbox"
                                    checked={locked || columns.includes(c)}
                                    disabled={locked}
                                    onChange={e => toggle(c, e.target.checked)}
                                />
                                {FLEET_COLUMN_DEFS[c].label}
                            </label>
                        );
                    })}
                    <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ marginTop: 8, width: '100%', fontSize: 12, padding: '4px 8px' }}
                        onClick={() => onChange([...DEFAULT_FLEET_TABLE_COLUMNS])}
                    >
                        Réinitialiser
                    </button>
                </div>
            )}
        </div>
    );
}
