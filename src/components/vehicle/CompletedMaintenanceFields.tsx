'use client';

import { Wrench } from 'lucide-react';

/** Opérations cochées au retour d'un trajet « Révision / Contrôle technique ». */
export interface CompletedMaintenanceValue {
    ct: boolean;
    revision: boolean;
    pollution: boolean;
}

export const EMPTY_COMPLETED_MAINTENANCE: CompletedMaintenanceValue = { ct: false, revision: false, pollution: false };

interface CompletedMaintenanceFieldsProps {
    value: CompletedMaintenanceValue;
    onChange: (value: CompletedMaintenanceValue) => void;
    /** Case « Contrôle pollution » proposée seulement si le suivi pollution est actif. */
    pollutionTracking: boolean;
    /** Préfixe des `id` HTML (deux formulaires peuvent coexister). */
    idPrefix: string;
}

/**
 * Section « Opérations effectuées » du retour d'un passage au garage : cases facultatives,
 * toutes décochées par défaut (rendez-vous reporté ou simple dépôt). Chaque case cochée
 * crée le passage d'entretien correspondant, daté du jour au kilométrage de retour.
 */
export default function CompletedMaintenanceFields({ value, onChange, pollutionTracking, idPrefix }: CompletedMaintenanceFieldsProps) {
    const options: { key: keyof CompletedMaintenanceValue; label: string }[] = [
        { key: 'ct', label: 'Contrôle technique' },
        { key: 'revision', label: 'Révision' },
        ...(pollutionTracking ? [{ key: 'pollution' as const, label: 'Contrôle pollution' }] : []),
    ];

    return (
        <fieldset
            style={{
                margin: '0 0 20px',
                padding: '14px 16px',
                background: 'var(--fond)',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--trait)',
            }}
        >
            <legend style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, fontSize: 14, padding: '0 4px' }}>
                <Wrench size={16} aria-hidden="true" /> Opérations effectuées
            </legend>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
                {options.map(({ key, label }) => (
                    <label key={key} htmlFor={`${idPrefix}-${key}`} style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 36, cursor: 'pointer', fontSize: 14 }}>
                        <input
                            id={`${idPrefix}-${key}`}
                            type="checkbox"
                            checked={value[key]}
                            onChange={e => onChange({ ...value, [key]: e.target.checked })}
                            style={{ width: 18, height: 18, cursor: 'pointer', accentColor: 'var(--encre)' }}
                        />
                        {label}
                    </label>
                ))}
            </div>
            <div className="form-hint" style={{ marginTop: 8 }}>
                Facultatif : chaque opération cochée est ajoutée à l&apos;historique d&apos;entretien, datée d&apos;aujourd&apos;hui au kilométrage de retour.
            </div>
        </fieldset>
    );
}

/** Corps envoyé à l'API : seulement les cases cochées (la pollution seulement si suivie). */
export function completedMaintenancePayload(value: CompletedMaintenanceValue, pollutionTracking: boolean) {
    return {
        ct: value.ct || undefined,
        revision: value.revision || undefined,
        pollution: (pollutionTracking && value.pollution) || undefined,
    };
}
