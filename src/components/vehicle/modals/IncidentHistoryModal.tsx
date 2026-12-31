'use client';

import React, { useEffect, useState } from 'react';
import { Car, Cctv, CircleCheck, CircleX, FileDown, Pencil, Siren, Trash2, X } from 'lucide-react';
import StatusBadge from '@/components/ui/StatusBadge';
import { Vehicle } from '@/app/vehicles/[id]/types';
import { formatDate } from '@/app/vehicles/[id]/utils';
import styles from './modals.module.css';
import { useEscapeKey } from '@/lib/hooks/useEscapeKey';

interface Incident {
    id: string;
    vehicleId: string;
    /**
     * Identité du déclarant : ABSENTE de la réponse API pour un rapport d'autrui
     * (anonymisation faite côté serveur). Présente pour ses propres rapports et
     * pour les administrateurs — d'où l'optionalité.
     */
    userId?: string;
    userName?: string;
    userEmail?: string;
    /** Vrai si le rapport a été déclaré par l'utilisateur connecté. */
    isOwn: boolean;
    tripId: string | null;
    reservationId: string | null;
    type: 'FLASH' | 'ACCIDENT' | null;
    status: 'DRAFT' | 'SUBMITTED';
    occurredAt: string | null;
    createdAt: string;
    submittedAt: string | null;
    canEdit: boolean;
}

interface IncidentHistoryModalProps {
    vehicle: Vehicle;
    onClose: () => void;
    onEditDraft: (incidentId: string) => void;
}

export default function IncidentHistoryModal({ vehicle, onClose, onEditDraft }: IncidentHistoryModalProps) {
    useEscapeKey(onClose);
    const [incidents, setIncidents] = useState<Incident[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [downloadingId, setDownloadingId] = useState<string | null>(null);
    const [deletingId, setDeletingId] = useState<string | null>(null);

    useEffect(() => {
        fetchIncidents();
        // eslint-disable-next-line react-hooks/exhaustive-deps -- fetchIncidents est redéfinie à chaque rendu ; seul vehicle.name doit déclencher un refetch
    }, [vehicle.name]);

    async function fetchIncidents() {
        try {
            const res = await fetch(`/api/vehicles/${vehicle.name}/incidents`);
            if (!res.ok) {
                throw new Error('Erreur lors de la récupération des incidents');
            }
            const data = await res.json();
            setIncidents(data.incidents);
        } catch (err) {
            console.error(err);
            setError('Erreur de connexion');
        } finally {
            setLoading(false);
        }
    }

    async function handleDeleteDraft(reportId: string) {
        if (!confirm("Êtes-vous sûr de vouloir supprimer ce brouillon ?")) return;
        
        setDeletingId(reportId);
        try {
            const res = await fetch(`/api/incidents/${reportId}`, { method: 'DELETE' });
            if (res.ok) {
                fetchIncidents();
            } else {
                const data = await res.json();
                alert(data.error || 'Erreur lors de la suppression');
            }
        } catch (err) {
            console.error(err);
            alert('Erreur de connexion lors de la suppression');
        } finally {
            setDeletingId(null);
        }
    }

    async function handleDownloadPdf(reportId: string) {
        setDownloadingId(reportId);
        try {
            const pdfRes = await fetch(`/api/incidents/${reportId}/pdf`);
            if (pdfRes.ok) {
                const blob = await pdfRes.blob();
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `incident-report-${reportId}.pdf`;
                a.click();
                window.URL.revokeObjectURL(url);
            } else {
                const pdfData = await pdfRes.json();
                alert(pdfData.error || 'Erreur lors de la génération du PDF');
            }
        } catch (err) {
            console.error(err);
            alert('Erreur de connexion lors du téléchargement');
        } finally {
            setDownloadingId(null);
        }
    }

    function formatOccurredAt(dateStr: string | null) {
        if (!dateStr) return 'Inconnue';
        const parts = dateStr.split('T');
        if (parts.length === 2) {
            const dateParts = parts[0].split('-');
            if (dateParts.length === 3) {
                return `${dateParts[2]}/${dateParts[1]}/${dateParts[0]} à ${parts[1]}`;
            }
        }
        return dateStr;
    }

    return (
        <div className="modal-overlay" onClick={onClose} style={{ zIndex: 10001 }}>
            <div className="modal" role="dialog" aria-modal="true" style={{ maxWidth: '800px' }} onClick={e => e.stopPropagation()}>
                <div className="modal-header">
                    <h2 className="modal-title">{`Historique des incidents - ${vehicle.name}`}</h2>
                    <button className="modal-close" onClick={onClose} aria-label="Fermer la modale"><X size={20} aria-hidden="true" /></button>
                </div>

                <div className="modal-body">
                    {loading ? (
                        <div className={styles.chargement}>Chargement...</div>
                    ) : error ? (
                        <div className="alerte danger">
                            <CircleX size={18} aria-hidden="true" />
                            <span>{error}</span>
                        </div>
                    ) : incidents.length === 0 ? (
                        <div className="empty-state">
                            <div className="empty-state-icon"><CircleCheck size={32} aria-hidden="true" /></div>
                            Aucun incident enregistré pour ce véhicule.
                        </div>
                    ) : (
                        <div className={styles.incidents}>
                            {incidents.map(incident => (
                                <div key={incident.id} className={styles.incident}>
                                    <div className={styles.incidentInfos}>
                                        <div className={styles.incidentTete}>
                                            <span className={styles.incidentType}>
                                                {incident.type === 'FLASH'
                                                    ? <Cctv size={18} aria-hidden="true" />
                                                    : incident.type === 'ACCIDENT'
                                                        ? <Car size={18} aria-hidden="true" />
                                                        : <Siren size={18} aria-hidden="true" />}
                                                {incident.type === 'FLASH' ? 'Flash radar' : incident.type === 'ACCIDENT' ? 'Accident' : 'Incident non défini'}
                                            </span>
                                            {incident.status === 'SUBMITTED'
                                                ? <StatusBadge tone="succes" icon={CircleCheck}>Validé</StatusBadge>
                                                : <StatusBadge tone="neutre" icon={Pencil}>Brouillon</StatusBadge>}
                                        </div>
                                        <div className={styles.incidentDetails}>
                                            <div><strong>Date :</strong> {formatOccurredAt(incident.occurredAt)}</div>
                                            <div>
                                                <strong>Auteur :</strong> {incident.userName || incident.userEmail || 'Anonyme'}
                                                {incident.isOwn && <span className={`vehicle-type-badge ${styles.vous}`}>Vous</span>}
                                            </div>
                                            {incident.submittedAt && (
                                                <div><strong>Soumis le :</strong> {formatDate(incident.submittedAt)}</div>
                                            )}
                                        </div>
                                    </div>
                                    <div className={styles.incidentActions}>
                                        {incident.status === 'SUBMITTED' && (
                                            <button
                                                className="btn btn-secondary"
                                                onClick={() => handleDownloadPdf(incident.id)}
                                                disabled={downloadingId === incident.id}
                                            >
                                                <FileDown size={16} aria-hidden="true" />
                                                {downloadingId === incident.id ? 'Génération...' : 'Télécharger PDF'}
                                            </button>
                                        )}
                                        {incident.status === 'DRAFT' && incident.canEdit && (
                                            <>
                                                <button
                                                    className="btn btn-secondary"
                                                    onClick={() => onEditDraft(incident.id)}
                                                >
                                                    <Pencil size={16} aria-hidden="true" />
                                                    Continuer
                                                </button>
                                                <button
                                                    className={`icon-btn ${styles.supprimer}`}
                                                    onClick={() => handleDeleteDraft(incident.id)}
                                                    disabled={deletingId === incident.id}
                                                    aria-label="Supprimer le brouillon"
                                                >
                                                    {deletingId === incident.id ? '...' : <Trash2 size={20} aria-hidden="true" />}
                                                </button>
                                            </>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                <div className="modal-footer">
                    <button className="btn btn-secondary" onClick={onClose}>Fermer</button>
                </div>
            </div>
        </div>
    );
}
