'use client';

import { Car, Wrench } from 'lucide-react';

interface Props {
    isTracking: boolean;
    onChange: (tracking: boolean) => void;
}

/** Bascule « Flotte / Suivi technique » de `/vehicles`, réservée aux gestionnaires véhicules. */
export default function FleetViewToggle({ isTracking, onChange }: Props) {
    return (
        <div role="group" aria-label="Vue de la page Véhicules" className="segments">
            <button type="button" aria-pressed={!isTracking} onClick={() => onChange(false)}>
                <Car size={16} aria-hidden="true" />
                Flotte
            </button>
            <button type="button" aria-pressed={isTracking} onClick={() => onChange(true)}>
                <Wrench size={16} aria-hidden="true" />
                Suivi technique
            </button>
        </div>
    );
}
