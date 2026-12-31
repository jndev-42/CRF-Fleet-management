'use client';

import React, { useState } from 'react';
import { ClipboardCheck, CircleX, X } from 'lucide-react';
import { useEscapeKey } from '@/lib/hooks/useEscapeKey';
import MechanicalCheckForm, {
    createInitialMechanicalCheckFormValue,
    toMechanicalCheckSubmission,
    validateMechanicalCheckFormValue,
    type MechanicalCheckFormValue,
} from '@/components/vehicle/MechanicalCheckForm';
import styles from './modals.module.css';

interface MechanicalCheckModalProps {
    vehicleName: string;
    /** Si fourni, poste sur la route QR `/api/qr/[token]/mechanical-checks`, sinon sur `/api/vehicles/[name]/mechanical-checks`. */
    qrToken?: string;
    onClose: () => void;
    onSuccess: () => void;
}

export default function MechanicalCheckModal({
    vehicleName,
    qrToken,
    onClose,
    onSuccess,
}: MechanicalCheckModalProps) {
    useEscapeKey(onClose, true);
    const [formValue, setFormValue] = useState<MechanicalCheckFormValue>(createInitialMechanicalCheckFormValue);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        const validationError = validateMechanicalCheckFormValue(formValue, false);
        if (validationError) {
            setError(validationError);
            return;
        }

        setSubmitting(true);
        setError(null);
        try {
            const endpoint = qrToken
                ? `/api/qr/${encodeURIComponent(qrToken)}/mechanical-checks`
                : `/api/vehicles/${encodeURIComponent(vehicleName)}/mechanical-checks`;
            const res = await fetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(toMechanicalCheckSubmission(formValue)),
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok) {
                onSuccess();
            } else {
                setError(data.error || "Erreur lors de l'enregistrement de la vérification mécanique");
            }
        } catch {
            setError('Erreur de connexion');
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div
                className="modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="modal-mechanical-check-title"
                onClick={e => e.stopPropagation()}
            >
                <div className="modal-header">
                    <h2 id="modal-mechanical-check-title" className="modal-title">
                        Vérification mécanique — {vehicleName}
                    </h2>
                    <button className="modal-close" onClick={onClose} aria-label="Fermer">
                        <X size={20} aria-hidden="true" />
                    </button>
                </div>
                <form onSubmit={handleSubmit}>
                    <div className={`modal-body ${styles.corps}`}>
                        {error && (
                            <div className={`alerte danger ${styles.message}`} role="alert">
                                <CircleX size={18} aria-hidden="true" />
                                <span>{error}</span>
                            </div>
                        )}
                        <p style={{ margin: 0, fontSize: 14, color: 'var(--gris)' }}>
                            Passez en revue chaque point de contrôle. Si un problème est signalé, une précision est obligatoire.
                        </p>
                        <MechanicalCheckForm
                            value={formValue}
                            onChange={next => {
                                setFormValue(next);
                                if (error) setError(null);
                            }}
                            disabled={submitting}
                            idPrefix="modal-mech"
                        />
                    </div>
                    <div className="modal-footer">
                        <button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>
                            Annuler
                        </button>
                        <button type="submit" className="btn btn-primary" disabled={submitting}>
                            <ClipboardCheck size={16} aria-hidden="true" />
                            {submitting ? 'Enregistrement...' : 'Valider la vérification'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
