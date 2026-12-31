'use client';

import { useState, useEffect } from 'react';
import { CircleX, Sparkles, X } from 'lucide-react';
import { DesinfectionIcon } from '@/components/icons';
import StatusBadge from '@/components/ui/StatusBadge';
import type { DesinfectionRecord } from '@/app/vehicles/[id]/types';
import styles from './modals.module.css';
import { useEscapeKey } from '@/lib/hooks/useEscapeKey';
import { displayDesinfType } from '@/lib/desinfOnReturn';

interface DesinfHistoryModalProps {
    vehicleId: string;
    vehicleName: string;
    onClose: () => void;
}

/**
 * Modal affichant la main courante des désinfections d'un véhicule VPSP.
 * Fetche GET /api/vehicles/[name]/desinfections et affiche un tableau.
 */
export default function DesinfHistoryModal({ vehicleId, vehicleName, onClose }: DesinfHistoryModalProps) {
    useEscapeKey(onClose);
    const [desinfections, setDesinfections] = useState<DesinfectionRecord[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        fetch(`/api/vehicles/${encodeURIComponent(vehicleName)}/desinfections`)
            .then(res => { if (!res.ok) throw new Error(`Erreur HTTP ${res.status}`); return res.json(); })
            .then(data => {
                if (data.desinfections) {
                    setDesinfections(data.desinfections);
                } else {
                    setError(data.error || 'Erreur lors du chargement');
                }
            })
            .catch(() => setError('Erreur de connexion'))
            .finally(() => setLoading(false));
    }, [vehicleId, vehicleName]);

    function formatDate(iso: string) {
        return new Date(iso).toLocaleDateString('fr-FR', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
        });
    }

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div
                className="modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="modal-desinf-title"
                onClick={e => e.stopPropagation()}
                style={{ maxWidth: 640 }}
            >
                <div className="modal-header">
                    <h2 id="modal-desinf-title" className="modal-title">
                        <DesinfectionIcon size={18} aria-hidden="true" />
                        {`Désinfections — ${vehicleName}`}
                    </h2>
                    <button className="modal-close" onClick={onClose} aria-label="Fermer la modale">
                        <X size={20} aria-hidden="true" />
                    </button>
                </div>

                <div className="modal-body">
                    {loading && (
                        <div className={styles.chargement}>
                            Chargement...
                        </div>
                    )}

                    {!loading && error && (
                        <div className="alerte danger">
                            <CircleX size={18} aria-hidden="true" />
                            <span>{error}</span>
                        </div>
                    )}

                    {!loading && !error && desinfections.length === 0 && (
                        <div className="empty-state">
                            <div className="empty-state-icon"><DesinfectionIcon size={32} aria-hidden="true" /></div>
                            <div className="empty-state-title">Aucune désinfection enregistrée</div>
                        </div>
                    )}

                    {!loading && !error && desinfections.length > 0 && (
                        <div className={styles.tableauCadre}>
                            <table className={styles.tableau}>
                                <thead>
                                    <tr>
                                        <th>Date</th>
                                        <th>Type</th>
                                        <th>Responsable</th>
                                        <th>N° de lot</th>
                                        <th>Conducteur</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {desinfections.map(d => {
                                        // Mission « Désinfection » (VPSP) : affichée « Complète ».
                                        const type = displayDesinfType(d.missionType, d.desinfType);
                                        return (
                                            <tr key={d.id}>
                                                <td data-label="Date">{formatDate(d.checkInAt)}</td>
                                                <td data-label="Type">
                                                    {!type
                                                        ? '—'
                                                        : type === 'complète'
                                                            ? <StatusBadge tone="succes" icon={Sparkles}>Complète</StatusBadge>
                                                            : <StatusBadge tone="info" icon={DesinfectionIcon}>Simple</StatusBadge>}
                                                </td>
                                                <td data-label="Responsable">{d.desinfResponsable || '—'}</td>
                                                <td data-label="N° de lot" className={styles.plaque}>{d.desinfLotNumber || '—'}</td>
                                                <td data-label="Conducteur" className={styles.sourd}>{d.driverName || '—'}</td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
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
