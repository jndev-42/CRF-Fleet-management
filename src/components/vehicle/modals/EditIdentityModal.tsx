import React, { useState } from 'react';
import { CircleX, X } from 'lucide-react';
import type { Vehicle } from '@/app/vehicles/[id]/types';
import { isVpspVehicleType } from '@/lib/mission-types';
import styles from './modals.module.css';
import { useEscapeKey } from '@/lib/hooks/useEscapeKey';
import VehicleMetadataFields, { metadataPayload, type VehicleMetadataValues } from './VehicleMetadataFields';

interface EditIdentityModalProps {
    vehicle: Vehicle;
    onClose: () => void;
    onSuccess: () => void;
}

/** `YYYY-MM-DD` d'une valeur stockée (horodatage complet toléré), sinon vide. */
function toDateInput(value: string | null | undefined): string {
    return value && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : '';
}

/**
 * Édition de la carte « Identification » depuis la fiche : marque, modèle, date de MEC, places,
 * assurance, N° Série BAUS (VPSP) et VIN. Le VIN reste en lecture seule dès qu'une connexion
 * constructeur existe : il en est la clé et seul son flux l'écrit.
 */
export default function EditIdentityModal({ vehicle, onClose, onSuccess }: EditIdentityModalProps) {
    useEscapeKey(onClose);
    const isVpsp = isVpspVehicleType(vehicle.type);
    const vinLocked = vehicle.connection != null;
    const [metadata, setMetadata] = useState<VehicleMetadataValues>({
        brand: vehicle.brand ?? '',
        model: vehicle.model ?? '',
        seats: vehicle.seats !== null && vehicle.seats !== undefined ? String(vehicle.seats) : '',
        insurance: vehicle.insurance ?? '',
        bausSerialNumber: vehicle.bausSerialNumber ?? '',
    });
    const [firstRegistrationDate, setFirstRegistrationDate] = useState(toDateInput(vehicle.firstRegistrationDate));
    const [vin, setVin] = useState(vehicle.vin ?? '');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError(null);
        const body: Record<string, unknown> = {
            ...metadataPayload(metadata, isVpsp),
            firstRegistrationDate: firstRegistrationDate || null,
        };
        if (!vinLocked) body.vin = vin.trim() || null;
        try {
            const res = await fetch(`/api/vehicles/${encodeURIComponent(vehicle.name)}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });
            if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                throw new Error(data.error || 'Erreur lors de la mise à jour');
            }
            onSuccess();
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'Erreur lors de la mise à jour');
            setLoading(false);
        }
    };

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 520 }}>
                <div className="modal-header">
                    <h2 className="modal-title">Éditer l&apos;identification</h2>
                    <button className="modal-close" onClick={onClose} aria-label="Fermer"><X size={20} aria-hidden="true" /></button>
                </div>
                <form onSubmit={handleSubmit}>
                    <div className={`modal-body ${styles.corps}`}>
                        {error && (
                            <div role="alert" className={`alerte danger ${styles.message}`}>
                                <CircleX size={18} aria-hidden="true" />
                                <span>{error}</span>
                            </div>
                        )}
                        <VehicleMetadataFields
                            values={metadata}
                            onChange={(patch) => setMetadata((prev) => ({ ...prev, ...patch }))}
                            isVpsp={isVpsp}
                        />
                        <div className="form-row">
                            <div className="form-group">
                                <label className="form-label" htmlFor="identity-mec">Date de MEC (1ère immatriculation)</label>
                                <input
                                    id="identity-mec"
                                    type="date"
                                    className="form-input"
                                    value={firstRegistrationDate}
                                    onChange={(e) => setFirstRegistrationDate(e.target.value)}
                                />
                            </div>
                            <div className="form-group">
                                <label className="form-label" htmlFor="identity-vin">VIN</label>
                                <input
                                    id="identity-vin"
                                    className="form-input"
                                    maxLength={32}
                                    value={vin}
                                    onChange={(e) => setVin(e.target.value.toUpperCase())}
                                    disabled={vinLocked}
                                    title={vinLocked ? 'Géré par la connexion constructeur' : undefined}
                                />
                                {vinLocked && (
                                    <small className="form-hint">Géré par la connexion constructeur</small>
                                )}
                            </div>
                        </div>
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
