import React, { useState } from 'react';
import { TriangleAlert, X } from 'lucide-react';
import { Vehicle } from '@/app/vehicles/[id]/types';
import styles from './modals.module.css';
import { useEscapeKey } from '@/lib/hooks/useEscapeKey';

interface DeleteConfirmationModalProps {
    vehicle: Vehicle;
    onClose: () => void;
    onSuccess: () => void;
}

/**
 * Confirmation modal before permanently deleting a vehicle 
 * and its trip history from the database.
 */
export default function DeleteConfirmationModal({ vehicle, onClose, onSuccess }: DeleteConfirmationModalProps) {
    useEscapeKey(onClose);
    const [confirmName, setConfirmName] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const isMatch = confirmName === vehicle.name;

    async function handleDelete(e: React.FormEvent) {
        e.preventDefault();
        if (!isMatch) return;
        setSubmitting(true);
        try {
            const res = await fetch(`/api/vehicles/${encodeURIComponent(vehicle.name)}`, {
                method: 'DELETE',
            });
            if (res.ok) {
                onSuccess();
            } else {
                const data = await res.json();
                alert(data.error || 'Erreur lors de la suppression');
            }
        } catch {
            alert('Erreur de connexion');
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h2 className="modal-title"><TriangleAlert size={18} aria-hidden="true" />{`Supprimer ${vehicle.name}`}</h2>
                    <button className="modal-close" onClick={onClose} aria-label="Fermer"><X size={20} aria-hidden="true" /></button>
                </div>
                <form onSubmit={handleDelete}>
                    <div className="modal-body">
                        <p className={styles.texte}>
                            Êtes-vous sûr de vouloir supprimer définitivement le véhicule <strong>{vehicle.name}</strong> ?<br />
                            Cette action supprimera également tout l&apos;historique de ses trajets ({vehicle.trips.length} trajets associés).
                        </p>
                        <div className="form-group">
                            <label className="form-label">
                                Veuillez taper <strong>{vehicle.name}</strong> pour confirmer :
                            </label>
                            <input
                                className="form-input"
                                value={confirmName}
                                onChange={(e) => setConfirmName(e.target.value)}
                                placeholder={vehicle.name}
                                style={isMatch ? { borderColor: 'var(--succes-texte)' } : undefined}
                                required
                            />
                        </div>
                    </div>
                    <div className="modal-footer">
                        <button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>
                            Annuler
                        </button>
                        <button
                            type="submit"
                            className="btn btn-danger"
                            disabled={!isMatch || submitting}
                        >
                            {submitting ? 'Suppression...' : 'Confirmer la suppression'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
