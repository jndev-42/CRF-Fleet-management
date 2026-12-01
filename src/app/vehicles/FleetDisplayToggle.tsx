'use client';

import { LayoutGrid, Table2 } from 'lucide-react';
import type { FleetViewMode } from '@/lib/fleetView/preference';

interface Props {
    mode: FleetViewMode;
    onChange: (mode: FleetViewMode) => void;
}

/** Bascule « Cartes / Tableau » de la liste des véhicules (gestionnaires véhicules et DT, hors téléphone). */
export default function FleetDisplayToggle({ mode, onChange }: Props) {
    const options: { value: FleetViewMode; label: string; Icon: typeof LayoutGrid }[] = [
        { value: 'cards', label: 'Cartes', Icon: LayoutGrid },
        { value: 'table', label: 'Tableau', Icon: Table2 },
    ];
    return (
        <div
            role="group"
            aria-label="Affichage des véhicules"
            style={{ display: 'flex', gap: 4, background: 'var(--bg-secondary)', padding: 4, borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)' }}
        >
            {options.map(({ value, label, Icon }) => (
                <button
                    key={value}
                    type="button"
                    className={`btn ${mode === value ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ fontSize: 13, padding: '4px 12px', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                    aria-pressed={mode === value}
                    onClick={() => onChange(value)}
                >
                    <Icon size={15} aria-hidden="true" />
                    {label}
                </button>
            ))}
        </div>
    );
}
