import React, { useState } from 'react';
import { CircleX, X } from 'lucide-react';
import { Vehicle } from '@/app/vehicles/[id]/types';
import styles from './modals.module.css';
import { useEscapeKey } from '@/lib/hooks/useEscapeKey';
import { canonicalVehicleType } from '@/lib/vehicleTypes';

interface EditRevisionIntervalsModalProps {
    vehicle: Vehicle;
    onClose: () => void;
    onSuccess: (updatedVehicle: Vehicle) => void;
}

export default function EditRevisionIntervalsModal({ vehicle, onClose, onSuccess }: EditRevisionIntervalsModalProps) {
    useEscapeKey(onClose);
    const [firstRegistrationDate, setFirstRegistrationDate] = useState<string>(vehicle.firstRegistrationDate ?? '');
    const [revisionKmInterval, setRevisionKmInterval] = useState<number | ''>(vehicle.revisionKmInterval ?? '');
    const [revisionYearInterval, setRevisionYearInterval] = useState<number | ''>(vehicle.revisionYearInterval ?? '');
    const [pollutionTracking, setPollutionTracking] = useState<boolean>(!!vehicle.pollutionTracking);
    const [nextCtDateOverride, setNextCtDateOverride] = useState<string>(vehicle.nextCtDateOverride ?? '');
    const [nextPollutionDateOverride, setNextPollutionDateOverride] = useState<string>(vehicle.nextPollutionDateOverride ?? '');
    const [loading, setLoading] = useState(false);
    // Une remorque n'a ni contrôle technique ni contrôle pollution.
    const isTrailer = canonicalVehicleType(vehicle.type) === 'Remorque';
    const [error, setError] = useState<string | null>(null);

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setLoading(true);
        setError(null);

        const payload: {
            firstRegistrationDate?: string;
            revisionKmInterval?: number;
            revisionYearInterval?: number;
            pollutionTracking?: boolean;
            nextCtDateOverride?: string | null;
            nextPollutionDateOverride?: string | null;
        } = {};
        if (firstRegistrationDate) payload.firstRegistrationDate = firstRegistrationDate;
        if (revisionKmInterval !== '') payload.revisionKmInterval = revisionKmInterval;
        if (revisionYearInterval !== '') payload.revisionYearInterval = revisionYearInterval;
        if (!isTrailer) {
            // Date vide = retour au calcul automatique (`null`).
            payload.pollutionTracking = pollutionTracking;
            payload.nextCtDateOverride = nextCtDateOverride || null;
            payload.nextPollutionDateOverride = pollutionTracking ? nextPollutionDateOverride || null : null;
        }

        try {
            const res = await fetch(`/api/vehicles/${encodeURIComponent(vehicle.name)}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });

            if (!res.ok) {
                const data = await res.json();
                throw new Error(data.error || 'Erreur lors de la mise à jour');
            }

            const updatedVehicle = await res.json();
            onSuccess(updatedVehicle);
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'Erreur lors de la mise à jour');
            setLoading(false);
        }
    };

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 400 }}>
                <div className="modal-header">
                    <h2 className="modal-title">Entretien et échéances</h2>
                    <button className="modal-close" onClick={onClose} aria-label="Fermer"><X size={20} aria-hidden="true" /></button>
                </div>
                <form onSubmit={handleSubmit}>
                    <div className={`modal-body ${styles.corps}`}>
                        {error && (
                            <div className={`alerte danger ${styles.message}`}>
                                <CircleX size={18} aria-hidden="true" />
                                <span>{error}</span>
                            </div>
                        )}
                        <div className="form-group">
                            <label className="form-label" htmlFor="firstRegistrationDate">Date de MEC (1ère immatriculation)</label>
                            <input
                                id="firstRegistrationDate"
                                type="date"
                                className="form-input"
                                value={firstRegistrationDate}
                                onChange={(e) => setFirstRegistrationDate(e.target.value)}
                            />
                        </div>
                        <div className="form-group">
                            <label className="form-label" htmlFor="revisionKmInterval">Intervalle de révision (km)</label>
                            <input
                                id="revisionKmInterval"
                                type="number"
                                className="form-input"
                                value={revisionKmInterval}
                                onChange={(e) => setRevisionKmInterval(e.target.value ? parseInt(e.target.value, 10) : '')}
                                min={1}
                                placeholder="ex : 20000"
                            />
                        </div>
                        <div className="form-group">
                            <label className="form-label" htmlFor="revisionYearInterval">Intervalle de révision (années)</label>
                            <input
                                id="revisionYearInterval"
                                type="number"
                                className="form-input"
                                value={revisionYearInterval}
                                onChange={(e) => setRevisionYearInterval(e.target.value ? parseInt(e.target.value, 10) : '')}
                                min={1}
                                max={10}
                                placeholder="ex : 1"
                            />
                        </div>
                        {!isTrailer && (
                            <>
                                <OverrideDateField
                                    id="nextCtDateOverride"
                                    label="Prochain contrôle technique (date ajustée)"
                                    value={nextCtDateOverride}
                                    onChange={setNextCtDateOverride}
                                />
                                <div className="form-group">
                                    <label className={styles.case}>
                                        <input
                                            type="checkbox"
                                            checked={pollutionTracking}
                                            onChange={(e) => setPollutionTracking(e.target.checked)}
                                        />
                                        <span>Suivi du contrôle pollution</span>
                                    </label>
                                </div>
                                {pollutionTracking && (
                                    <OverrideDateField
                                        id="nextPollutionDateOverride"
                                        label="Prochain contrôle pollution (date ajustée)"
                                        value={nextPollutionDateOverride}
                                        onChange={setNextPollutionDateOverride}
                                    />
                                )}
                            </>
                        )}
                    </div>
                    <div className="modal-footer">
                        <button type="button" className="btn btn-secondary" onClick={onClose} disabled={loading}>Annuler</button>
                        <button type="submit" className="btn btn-primary" disabled={loading}>
                            {loading ? 'Enregistrement...' : 'Enregistrer'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

/**
 * Date de surcharge d'une échéance : vide = calcul automatique. Le bouton « Revenir au
 * calcul automatique » vide le champ (enregistré `null`).
 */
function OverrideDateField({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) {
    return (
        <div className="form-group">
            <label className="form-label" htmlFor={id}>{label}</label>
            <input
                id={id}
                type="date"
                className="form-input"
                value={value}
                onChange={(e) => onChange(e.target.value)}
            />
            {value ? (
                <button
                    type="button"
                    className={`btn btn-secondary btn-sm ${styles.champSuivant}`}
                    onClick={() => onChange('')}
                >
                    Revenir au calcul automatique
                </button>
            ) : (
                <div className="form-hint">
                    Laisser vide pour utiliser le calcul automatique.
                </div>
            )}
        </div>
    );
}
