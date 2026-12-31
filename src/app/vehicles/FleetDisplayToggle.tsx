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
            className="segments"
        >
            {options.map(({ value, label, Icon }) => (
                <button
                    key={value}
                    type="button"
                    aria-pressed={mode === value}
                    onClick={() => onChange(value)}
                >
                    <Icon size={16} aria-hidden="true" />
                    {label}
                </button>
            ))}
        </div>
    );
}
