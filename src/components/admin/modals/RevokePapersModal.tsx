'use client';

import { useState } from 'react';
import { X } from 'lucide-react';
import { useEscapeKey } from '@/lib/hooks/useEscapeKey';
import { INVALIDATION_GRACE_DAYS } from '@/lib/licenseStatus';

interface RevokePapersModalProps {
    user: { email: string; name: string | null };
    onClose: () => void;
    onConfirm: () => Promise<void>;
}

export default function RevokePapersModal({ user, onClose, onConfirm }: RevokePapersModalProps) {
    const [submitting, setSubmitting] = useState(false);
    useEscapeKey(onClose);

    async function handleConfirm() {
        setSubmitting(true);
        await onConfirm();
    }

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal" role="dialog" aria-modal="true" aria-labelledby="revoke-papers-title" onClick={e => e.stopPropagation()} style={{ maxWidth: '450px' }}>
                <div className="modal-header">
                    <h2 id="revoke-papers-title" className="modal-title">Annuler la vérification des papiers</h2>
                    <button className="modal-close" onClick={onClose} aria-label="Fermer la modale"><X size={20} aria-hidden="true" /></button>
                </div>
                <div className="modal-body">
                    <p style={{ lineHeight: '1.5' }}>
                        Les papiers de <strong>{user.name || user.email}</strong> ne seront plus validés. Sans nouvelle validation, l&apos;emprunt de véhicules sera bloqué dans {INVALIDATION_GRACE_DAYS} jours. Un message l&apos;en informera tout de suite.
                    </p>
                </div>
                <div className="modal-footer">
                    <button className="btn btn-secondary" onClick={onClose}>Retour</button>
                    <button className="btn btn-danger" onClick={handleConfirm} disabled={submitting}>
                        {submitting ? 'Annulation…' : 'Annuler la vérification'}
                    </button>
                </div>
            </div>
        </div>
    );
}
