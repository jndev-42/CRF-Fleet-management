'use client';

import React, { useEffect, useState } from 'react';
import { ClipboardCheck, X } from 'lucide-react';
import { useEscapeKey } from '@/lib/hooks/useEscapeKey';
import type { MechanicalCheckRecord } from '@/lib/mechanicalCheck';
import MechanicalCheckDetails from '@/components/vehicle/MechanicalCheckDetails';
import styles from './modals.module.css';

interface MechanicalCheckHistoryModalProps {
    vehicleName: string;
    onClose: () => void;
}

export default function MechanicalCheckHistoryModal({
    vehicleName,
    onClose,
}: MechanicalCheckHistoryModalProps) {
    useEscapeKey(onClose, true);
    const [checks, setChecks] = useState<MechanicalCheckRecord[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let active = true;
        fetch(`/api/vehicles/${encodeURIComponent(vehicleName)}/mechanical-checks`)
            .then(async res => {
                const data = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(data.error || 'Erreur de chargement');
                if (active) setChecks(Array.isArray(data.checks) ? data.checks : []);
            })
            .catch(err => {
                if (active) setError(err instanceof Error ? err.message : 'Erreur de connexion');
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => { active = false; };
    }, [vehicleName]);

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div
                className="modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="modal-mech-history-title"
                onClick={e => e.stopPropagation()}
            >
                <div className="modal-header">
                    <h2 id="modal-mech-history-title" className="modal-title">
                        Historique des vérifications mécaniques — {vehicleName}
                    </h2>
                    <button className="modal-close" onClick={onClose} aria-label="Fermer">
                        <X size={20} aria-hidden="true" />
                    </button>
                </div>
                <div className={`modal-body ${styles.corps}`}>
                    {loading && <p style={{ color: 'var(--gris)' }}>Chargement...</p>}
                    {!loading && error && (
                        <div className="alerte danger" role="alert">{error}</div>
                    )}
                    {!loading && !error && checks.length === 0 && (
                        <div className="empty-state" style={{ padding: '24px 0' }}>
                            <div className="empty-state-icon"><ClipboardCheck size={28} aria-hidden="true" /></div>
                            <div className="empty-state-title">Aucune vérification enregistrée</div>
                        </div>
                    )}
                    {!loading && !error && checks.length > 0 && (
                        <div style={{ display: 'grid', gap: 16 }}>
                            {checks.map(check => (
                                <section key={check.id} className={styles.section}>
                                    <MechanicalCheckDetails check={check} />
                                </section>
                            ))}
                        </div>
                    )}
                </div>
                <div className="modal-footer">
                    <button type="button" className="btn btn-secondary" onClick={onClose}>
                        Fermer
                    </button>
                </div>
            </div>
        </div>
    );
}
