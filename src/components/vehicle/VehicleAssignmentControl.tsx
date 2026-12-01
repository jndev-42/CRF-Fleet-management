'use client';

import { useCallback, useId, useState } from 'react';

export interface AssignableUl {
    id: string;
    name: string;
}

interface VehicleAssignmentControlProps {
    /** Nom (ou id) du véhicule : segment `[id]` de `/api/vehicles/[id]/assignment`. */
    vehicleKey: string;
    /** UL attributaire actuelle, `null` si le véhicule est géré par la DT. */
    assignedUlId: string | null;
    /** Nom de l'UL attributaire actuelle (affiché avant le chargement de la liste). */
    assignedUlName?: string | null;
    /** Appelé après un enregistrement réussi. */
    onAssigned?: (assignedUlId: string | null, assignedUlName: string | null) => void;
    /** Rendu compact (cartes du tableau de bord). */
    compact?: boolean;
}

const NONE = '';

/**
 * Contrôle « Attribution à une UL » d'un véhicule propre de DT, réservé au rôle DT (`hasDTRole`) :
 * l'appelant ne le rend que dans ce cas. La liste des UL éligibles (UL réelles de la même DT)
 * n'est chargée qu'à la première interaction ; le choix est enregistré immédiatement
 * (`PATCH /api/vehicles/[id]/assignment`).
 */
export default function VehicleAssignmentControl({
    vehicleKey, assignedUlId, assignedUlName = null, onAssigned, compact = false,
}: VehicleAssignmentControlProps) {
    const selectId = useId();
    const [uls, setUls] = useState<AssignableUl[] | null>(null);
    const [value, setValue] = useState<string>(assignedUlId ?? NONE);
    // Re-synchronise la sélection quand l'attribution change ailleurs (ex. fenêtre de modification).
    const [syncedProp, setSyncedProp] = useState(assignedUlId);
    if (syncedProp !== assignedUlId) {
        setSyncedProp(assignedUlId);
        setValue(assignedUlId ?? NONE);
    }
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [saved, setSaved] = useState(false);

    const url = `/api/vehicles/${encodeURIComponent(vehicleKey)}/assignment`;

    const loadUls = useCallback(async () => {
        if (uls || loading) return;
        setLoading(true);
        try {
            const res = await fetch(url);
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data?.error || `Erreur HTTP ${res.status}`);
            setUls(Array.isArray(data.uls) ? data.uls : []);
        } catch (e: unknown) {
            console.error('Chargement des UL attribuables impossible :', e);
            setError(e instanceof Error ? e.message : 'Chargement impossible');
        } finally {
            setLoading(false);
        }
    }, [uls, loading, url]);

    const handleChange = async (next: string) => {
        const previous = value;
        setValue(next);
        setSaving(true);
        setError(null);
        setSaved(false);
        try {
            const res = await fetch(url, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ assignedUlId: next === NONE ? null : next }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data?.error || `Erreur HTTP ${res.status}`);
            setSaved(true);
            onAssigned?.(data.assignedUlId ?? null, data.assignedUlName ?? null);
        } catch (e: unknown) {
            console.error("Modification de l'attribution impossible :", e);
            setValue(previous);
            setError(e instanceof Error ? e.message : 'Enregistrement impossible');
        } finally {
            setSaving(false);
        }
    };

    // Avant le chargement, seule l'attribution actuelle est connue.
    const options: AssignableUl[] = uls
        ?? (assignedUlId ? [{ id: assignedUlId, name: assignedUlName ?? 'UL attributaire' }] : []);

    return (
        <div className="form-group" style={compact ? { margin: 0 } : undefined}>
            <label htmlFor={selectId} className="form-label" style={compact ? { fontSize: 12, marginBottom: 4 } : undefined}>
                Attribution à une UL
            </label>
            <select
                id={selectId}
                className="form-select"
                value={value}
                disabled={saving}
                onFocus={loadUls}
                onMouseDown={loadUls}
                onChange={e => handleChange(e.target.value)}
                aria-busy={loading || saving}
                style={compact ? { fontSize: 13, padding: '6px 8px' } : undefined}
            >
                <option value={NONE}>Aucune (géré par la DT)</option>
                {options.map(ul => (
                    <option key={ul.id} value={ul.id}>{ul.name}</option>
                ))}
            </select>
            {error && (
                <div role="alert" style={{ fontSize: 12, color: 'var(--status-maintenance)', marginTop: 4 }}>{error}</div>
            )}
            {saved && !error && (
                <div role="status" style={{ fontSize: 12, color: 'var(--status-available)', marginTop: 4 }}>Attribution enregistrée</div>
            )}
            {!compact && !error && !saved && (
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
                    L&apos;UL attributaire gère le véhicule au quotidien ; il reste un véhicule de la DT. Enregistré dès le choix.
                </div>
            )}
        </div>
    );
}
