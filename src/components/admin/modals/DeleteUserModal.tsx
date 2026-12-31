'use client';

import { TriangleAlert, X } from 'lucide-react';
import { useEscapeKey } from '@/lib/hooks/useEscapeKey';

interface DeleteUserModalProps {
    userToDelete: { email: string; name: string | null };
    onClose: () => void;
    onConfirm: () => Promise<void>;
}

export default function DeleteUserModal({ userToDelete, onClose, onConfirm }: DeleteUserModalProps) {
    useEscapeKey(onClose);
    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: '450px' }}>
                <div className="modal-header">
                    <h2 className="modal-title">Confirmation de suppression</h2>
                    <button type="button" className="modal-close" onClick={onClose} aria-label="Fermer"><X size={20} aria-hidden="true" /></button>
                </div>
                <div className="modal-body">
                    <p style={{ marginBottom: '16px', lineHeight: '1.5' }}>
                        Êtes-vous sûr de vouloir supprimer l&apos;utilisateur <strong>{userToDelete.name || userToDelete.email}</strong> ?
                    </p>
                    <div className="alerte danger">
                        <TriangleAlert size={18} aria-hidden="true" />
                        <span>Cette action est irréversible. Les données liées aux missions (conducteur) seront anonymisées mais le compte sera définitivement supprimé.</span>
                    </div>
                </div>
                <div className="modal-footer">
                    <button className="btn btn-secondary" onClick={onClose}>
                        Annuler
                    </button>
                    <button className="btn btn-danger" onClick={onConfirm}>
                        Supprimer définitivement
                    </button>
                </div>
            </div>
        </div>
    );
}
