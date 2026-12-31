'use client';

import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useEscapeKey } from '@/lib/hooks/useEscapeKey';
import styles from './modals.module.css';

interface InvStockLog {
    id: string;
    itemId: string;
    change: number;
    userName: string;
    timestamp: string;
    note: string | null;
}

interface Props {
    itemId: string;
    itemName: string;
    onClose: () => void;
}

export default function InventoryHistoryModal({ itemId, itemName, onClose }: Props) {
    useEscapeKey(onClose);
    const [logs, setLogs] = useState<InvStockLog[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetch(`/api/inventory/history?itemId=${itemId}`)
            .then(res => { if (!res.ok) throw new Error(`Erreur HTTP ${res.status}`); return res.json(); })
            .then(data => {
                setLogs(data.logs || []);
                setLoading(false);
            })
            .catch(err => {
                console.error(err);
                setLoading(false);
            });
    }, [itemId]);

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className={`modal ${styles.wide}`} onClick={e => e.stopPropagation()}>
                <div className="modal-header">
                    <h2 className="modal-title">{`Historique : ${itemName}`}</h2>
                    <button type="button" className="modal-close" onClick={onClose} aria-label="Fermer la fenêtre">
                        <X size={20} aria-hidden="true" />
                    </button>
                </div>
                <div className="modal-body">
                    {loading ? (
                        <p>Chargement...</p>
                    ) : logs.length === 0 ? (
                        <p>Aucun historique pour cet article.</p>
                    ) : (
                        <div className={`${styles.tableWrapper} ${styles.scroll}`}>
                            <table className={styles.table}>
                                <thead>
                                    <tr>
                                        <th>Date</th>
                                        <th>Utilisateur</th>
                                        <th>Action</th>
                                        <th>Note</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {logs.map(log => (
                                        <tr key={log.id}>
                                            <td>{new Date(log.timestamp).toLocaleString('fr-FR')}</td>
                                            <td data-label="Utilisateur">{log.userName}</td>
                                            <td data-label="Action" className={log.change > 0 ? styles.positive : styles.negative}>
                                                {log.change > 0 ? `+${log.change}` : log.change}
                                            </td>
                                            <td data-label="Note" className={styles.muted}>{log.note || '—'}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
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
