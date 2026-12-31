'use client';

import { useEffect, useState } from 'react';
import { CalendarX, ChevronRight, X } from 'lucide-react';
import StatusBadge from '@/components/ui/StatusBadge';
import { useEscapeKey } from '@/lib/hooks/useEscapeKey';
import styles from './modals.module.css';

interface ExpiringItem {
    batchId: string;
    quantity: number;
    expiryDate: string;
    itemId: string;
    itemName: string;
    category: string | null;
}

interface ExpiringSoonModalProps {
    stockId?: string;
    onClose: () => void;
    onOpenBatches: (itemId: string, itemName: string) => void;
}

export default function ExpiringSoonModal({ stockId, onClose, onOpenBatches }: ExpiringSoonModalProps) {
    useEscapeKey(onClose);
    const [items, setItems] = useState<ExpiringItem[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        async function fetchExpiring() {
            try {
                const url = stockId ? `/api/inventory/expiring-soon?stockId=${encodeURIComponent(stockId)}` : '/api/inventory/expiring-soon';
                const res = await fetch(url);
                if (res.ok) {
                    const data = await res.json();
                    setItems(data.items);
                }
            } catch (e) {
                console.error('Erreur fetch expiring:', e);
            } finally {
                setLoading(false);
            }
        }
        fetchExpiring();
    }, [stockId]);

    const formatDate = (dateStr: string) => {
        const d = new Date(dateStr);
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${day}/${month}/${year}`;
    };

    const isExpired = (dateStr: string) => {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        return new Date(dateStr) < today;
    };

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className={`modal ${styles.wide}`} onClick={e => e.stopPropagation()}>
                <div className="modal-header">
                    <h2 className="modal-title">Périmé bientôt (sous 1 mois)</h2>
                    <button type="button" className="modal-close" onClick={onClose} aria-label="Fermer la fenêtre">
                        <X size={20} aria-hidden="true" />
                    </button>
                </div>
                <div className="modal-body">
                    {loading ? (
                        <p>Chargement...</p>
                    ) : items.length === 0 ? (
                        <div className="empty-state">Aucun article ne périme bientôt.</div>
                    ) : (
                        <>
                            <p className={styles.hint}>
                                Cliquez sur une ligne pour voir le détail des lots.
                            </p>
                            <div className={styles.tableWrapper}>
                                <table className={styles.table}>
                                    <thead>
                                        <tr>
                                            <th>Article</th>
                                            <th>Catégorie</th>
                                            <th>Péremption</th>
                                            <th className={styles.number}>Quantité</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {items.map(item => {
                                            const expired = isExpired(item.expiryDate);
                                            return (
                                                <tr
                                                    key={item.batchId}
                                                    onClick={() => {
                                                        onClose();
                                                        onOpenBatches(item.itemId, item.itemName);
                                                    }}
                                                    className={`${styles.clickable}${expired ? ` ${styles.expired}` : ''}`}
                                                    title={`Voir les lots de « ${item.itemName} »`}
                                                >
                                                    <td className={styles.name}>
                                                        {item.itemName}
                                                        <ChevronRight size={16} aria-hidden="true" />
                                                    </td>
                                                    <td data-label="Catégorie" className={styles.muted}>{item.category || '-'}</td>
                                                    <td data-label="Péremption">
                                                        <span>
                                                            <span className={expired ? styles.late : styles.soon}>{formatDate(item.expiryDate)}</span>
                                                            {expired && (
                                                                <StatusBadge tone="danger" icon={CalendarX} className={styles.badgeGap}>Périmé</StatusBadge>
                                                            )}
                                                        </span>
                                                    </td>
                                                    <td data-label="Quantité" className={styles.number}>
                                                        {item.quantity}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </>
                    )}
                </div>
                <div className="modal-footer">
                    <button className="btn btn-secondary" onClick={onClose}>Fermer</button>
                </div>
            </div>
        </div>
    );
}
