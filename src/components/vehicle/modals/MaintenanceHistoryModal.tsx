'use client';

import { useState, useEffect, useCallback } from 'react';
import { CircleX, Trash2, Wrench, X } from 'lucide-react';
import type { Vehicle, MaintenanceRecord } from '@/app/vehicles/[id]/types';
import styles from './modals.module.css';
import { useEscapeKey } from '@/lib/hooks/useEscapeKey';
import Pagination from '@/components/Pagination';

interface MaintenanceHistoryModalProps {
    vehicle: Vehicle;
    isAdmin: boolean;
    onClose: () => void;
    onSuccess: () => void;
}

const TYPE_LABELS: Record<string, string> = {
    CT: 'Contrôle technique',
    REVISION: 'Révision',
    CT_REVISION: 'CT + Révision',
    POLLUTION: 'Contrôle pollution',
};

function formatDate(dateStr: string): string {
    return new Date(dateStr).toLocaleDateString('fr-FR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
    });
}

const defaultForm = { date: '', type: 'CT' as 'CT' | 'REVISION' | 'CT_REVISION' | 'POLLUTION', mileage: '' };

/**
 * Modal affichant l'historique des contrôles techniques et révisions d'un véhicule.
 * Les admins peuvent ajouter ou supprimer des entrées.
 */
export default function MaintenanceHistoryModal({
    vehicle,
    isAdmin,
    onClose,
    onSuccess,
}: MaintenanceHistoryModalProps) {
    useEscapeKey(onClose);
    const [records, setRecords] = useState<MaintenanceRecord[]>([]);
    const [total, setTotal] = useState(0);
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [showForm, setShowForm] = useState(false);
    const [form, setForm] = useState(defaultForm);
    const [submitting, setSubmitting] = useState(false);
    const [deleting, setDeleting] = useState<string | null>(null);

    const vehicleName = encodeURIComponent(vehicle.name);

    const fetchRecords = useCallback(async (p: number) => {
        setLoading(true);
        setError(null);
        try {
            const res = await fetch(`/api/vehicles/${vehicleName}/maintenance?page=${p}`);
            const data = await res.json();
            if (res.ok) {
                setRecords(data.records);
                setTotal(data.total);
                setPage(data.page);
                setTotalPages(data.totalPages);
            } else {
                setError(data.error || 'Erreur lors du chargement');
            }
        } catch {
            setError('Erreur de connexion');
        } finally {
            setLoading(false);
        }
    }, [vehicleName]);

    useEffect(() => {
        fetchRecords(1);
    }, [fetchRecords]);

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        setSubmitting(true);
        try {
            const body: Record<string, unknown> = {
                date: form.date,
                type: form.type,
            };
            if ((form.type === 'REVISION' || form.type === 'CT_REVISION') && form.mileage) {
                body.mileage = parseInt(form.mileage);
            }
            const res = await fetch(`/api/vehicles/${vehicleName}/maintenance`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });
            if (res.ok) {
                setForm(defaultForm);
                setShowForm(false);
                await fetchRecords(1);
                onSuccess();
            } else {
                const data = await res.json();
                alert(data.error || 'Erreur lors de la création');
            }
        } catch {
            alert('Erreur de connexion');
        } finally {
            setSubmitting(false);
        }
    }

    async function handleDelete(recordId: string) {
        if (!window.confirm('Supprimer cet enregistrement ?')) return;
        setDeleting(recordId);
        try {
            const res = await fetch(`/api/vehicles/${vehicleName}/maintenance/${recordId}`, {
                method: 'DELETE',
            });
            if (res.ok) {
                const newPage = records.length === 1 && page > 1 ? page - 1 : page;
                await fetchRecords(newPage);
                onSuccess();
            } else {
                const data = await res.json();
                alert(data.error || 'Erreur lors de la suppression');
            }
        } catch {
            alert('Erreur de connexion');
        } finally {
            setDeleting(null);
        }
    }

    const showMileage = form.type === 'REVISION' || form.type === 'CT_REVISION';

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div
                className="modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="modal-maintenance-title"
                onClick={e => e.stopPropagation()}
                style={{ maxWidth: 680 }}
            >
                <div className="modal-header">
                    <h2 id="modal-maintenance-title" className="modal-title">
                        {`Entretien — ${vehicle.name}`}
                    </h2>
                    <button className="modal-close" onClick={onClose} aria-label="Fermer la modale">
                        <X size={20} aria-hidden="true" />
                    </button>
                </div>

                <div className={`modal-body ${styles.corps}`}>
                    {isAdmin && (
                        <div className={styles.message}>
                            {!showForm ? (
                                <button
                                    className="btn btn-primary"
                                    onClick={() => setShowForm(true)}
                                >
                                    + Ajouter
                                </button>
                            ) : (
                                <form onSubmit={handleSubmit} className={styles.encart}>
                                    <div className="form-row">
                                        <div className="form-group">
                                            <label className="form-label">Date *</label>
                                            <input
                                                type="date"
                                                className="form-input"
                                                value={form.date}
                                                onChange={e => setForm({ ...form, date: e.target.value })}
                                                required
                                            />
                                        </div>
                                        <div className="form-group">
                                            <label className="form-label">Type *</label>
                                            <select
                                                className="form-select"
                                                value={form.type}
                                                onChange={e => setForm({ ...form, type: e.target.value as typeof form.type })}
                                            >
                                                <option value="CT">Contrôle technique</option>
                                                <option value="REVISION">Révision</option>
                                                <option value="CT_REVISION">Les deux</option>
                                                <option value="POLLUTION">Contrôle pollution</option>
                                            </select>
                                        </div>
                                    </div>
                                    {showMileage && (
                                        <div className="form-group">
                                            <label className="form-label">Kilométrage</label>
                                            <input
                                                type="number"
                                                min="0"
                                                className="form-input"
                                                placeholder="ex: 62000"
                                                value={form.mileage}
                                                onChange={e => setForm({ ...form, mileage: e.target.value })}
                                            />
                                        </div>
                                    )}
                                    <div className={styles.encartActions}>
                                        <button type="submit" className="btn btn-primary" disabled={submitting}>
                                            {submitting ? 'Enregistrement...' : 'Valider'}
                                        </button>
                                        <button type="button" className="btn btn-secondary" onClick={() => { setShowForm(false); setForm(defaultForm); }}>
                                            Annuler
                                        </button>
                                    </div>
                                </form>
                            )}
                        </div>
                    )}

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

                    {!loading && !error && total === 0 && (
                        <div className="empty-state">
                            <div className="empty-state-icon"><Wrench size={32} aria-hidden="true" /></div>
                            <div className="empty-state-title">Aucun enregistrement</div>
                        </div>
                    )}

                    {!loading && !error && records.length > 0 && (
                        <>
                            <div className={styles.tableauCadre}>
                                <table className={styles.tableau}>
                                    <thead>
                                        <tr>
                                            <th>Date</th>
                                            <th>Type</th>
                                            <th>Kilométrage</th>
                                            {isAdmin && <th className={styles.aDroite}>Actions</th>}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {records.map(r => (
                                            <tr key={r.id}>
                                                <td data-label="Date">{formatDate(r.date)}</td>
                                                <td data-label="Type">{TYPE_LABELS[r.type] ?? r.type}</td>
                                                <td data-label="Kilométrage" className={styles.sourd}>
                                                    {r.mileage !== null ? `${r.mileage.toLocaleString('fr-FR')} km` : '—'}
                                                </td>
                                                {isAdmin && (
                                                    <td className={styles.aDroite}>
                                                        <button
                                                            className={`icon-btn ${styles.supprimer}`}
                                                            onClick={() => handleDelete(r.id)}
                                                            disabled={deleting === r.id}
                                                            aria-label="Supprimer cet enregistrement"
                                                        >
                                                            {deleting === r.id ? '...' : <Trash2 size={20} aria-hidden="true" />}
                                                        </button>
                                                    </td>
                                                )}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>

                            {totalPages > 1 && (
                                <div className={styles.section}>
                                    <Pagination label="Pagination de l'historique" page={page} totalPages={totalPages} onChange={fetchRecords} />
                                </div>
                            )}
                        </>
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
