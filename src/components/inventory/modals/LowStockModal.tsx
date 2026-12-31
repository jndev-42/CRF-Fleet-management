'use client';

import { useEffect, useState } from 'react';
import { ChevronRight, CircleCheck, Package, TriangleAlert, Truck, X } from 'lucide-react';
import StatusBadge from '@/components/ui/StatusBadge';
import { useEscapeKey } from '@/lib/hooks/useEscapeKey';
import styles from './modals.module.css';

interface LowStockItem {
    id: string;
    name: string;
    category: string | null;
    quantity: number;
    minStock: number;
    orderedAt: string | null;
}

interface LowStockModalProps {
    stockId?: string;
    canManage?: boolean;
    onClose: () => void;
    onOpenBatches: (itemId: string, itemName: string) => void;
}

/** Horodatage UTC (« 2026-11-15 10:30:00 » ou ISO) → « 15/11 » à l'heure de Paris (repli « — » si illisible). */
function formatOrderedDay(orderedAt: string): string {
    const iso = orderedAt.replace(' ', 'T');
    const date = new Date(/(Z|[+-]\d{2}:?\d{2})$/.test(iso) ? iso : `${iso}Z`);
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit' });
}

export default function LowStockModal({ stockId, canManage = false, onClose, onOpenBatches }: LowStockModalProps) {
    useEscapeKey(onClose);
    const [items, setItems] = useState<LowStockItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const url = stockId ? `/api/inventory/low-stock?stockId=${encodeURIComponent(stockId)}` : '/api/inventory/low-stock';
        fetch(url)
            .then(r => { if (!r.ok) throw new Error(`Erreur HTTP ${r.status}`); return r.json(); })
            .then(d => setItems(d.items ?? []))
            .catch(e => console.error(e))
            .finally(() => setLoading(false));
    }, [stockId]);

    const toggleOrdered = async (item: LowStockItem) => {
        const previous = item.orderedAt;
        const ordered = !previous;
        setError(null);
        // Mise à jour optimiste, annulée en cas d'échec.
        const apply = (orderedAt: string | null) =>
            setItems(list => list.map(i => (i.id === item.id ? { ...i, orderedAt } : i)));
        apply(ordered ? new Date().toISOString() : null);
        try {
            const res = await fetch('/api/inventory/low-stock', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ itemId: item.id, ordered }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || `Erreur HTTP ${res.status}`);
            apply(data.orderedAt ?? null);
        } catch (e: unknown) {
            console.error(e);
            apply(previous);
            setError(e instanceof Error ? e.message : 'Erreur lors du marquage');
        }
    };

    const deficit = (item: LowStockItem) => item.minStock - item.quantity;

    /** Stock vide : danger. Entamé mais sous le seuil : attention. */
    const deficitTone = (item: LowStockItem) => (item.quantity <= 0 ? 'danger' : 'attention');

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className={`modal ${styles.wide}`} onClick={e => e.stopPropagation()}>
                <div className="modal-header">
                    <h2 className="modal-title"><Package size={18} aria-hidden="true" />
                        <span>Stock faible</span></h2>
                    <button type="button" className="modal-close" onClick={onClose} aria-label="Fermer la fenêtre">
                        <X size={20} aria-hidden="true" />
                    </button>
                </div>
                <div className="modal-body">
                    {loading ? (
                        <p>Chargement...</p>
                    ) : items.length === 0 ? (
                        <div className="empty-state">
                            <div className="empty-state-icon"><CircleCheck size={32} aria-hidden="true" /></div>
                            <p>Tous les stocks sont au-dessus du seuil minimum.</p>
                        </div>
                    ) : (
                        <>
                            <p className={styles.hint}>
                                {items.length} article{items.length > 1 ? 's' : ''} en dessous du stock minimum.
                                Cliquez sur une ligne pour voir les lots.
                            </p>
                            {error && (
                                <div className={`alerte danger ${styles.message}`} role="alert">
                                    <TriangleAlert size={18} aria-hidden="true" />
                                    <div>{error}</div>
                                </div>
                            )}
                            <div className={styles.tableWrapper}>
                                <table className={styles.table}>
                                    <thead>
                                        <tr>
                                            <th>Article</th>
                                            <th>Catégorie</th>
                                            <th className={styles.number}>Stock actuel</th>
                                            <th className={styles.number}>Minimum</th>
                                            <th className={styles.number}>Déficit</th>
                                            <th>Commande</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {items.map(item => (
                                            <tr
                                                key={item.id}
                                                onClick={() => {
                                                    onClose();
                                                    onOpenBatches(item.id, item.name);
                                                }}
                                                className={styles.clickable}
                                                title={`Voir les lots de « ${item.name} »`}
                                            >
                                                <td className={styles.name}>
                                                    {item.name}
                                                    <ChevronRight size={16} aria-hidden="true" />
                                                </td>
                                                <td data-label="Catégorie" className={styles.muted}>
                                                    {item.category || '—'}
                                                </td>
                                                <td data-label="Stock actuel" className={styles.number} style={{ color: `var(--${deficitTone(item)}-texte)` }}>
                                                    {item.quantity}
                                                </td>
                                                <td data-label="Minimum" className={styles.number}>
                                                    {item.minStock}
                                                </td>
                                                <td data-label="Déficit" className={styles.number}>
                                                    <span className={`status-badge ${deficitTone(item)}`}>
                                                        -{deficit(item)}
                                                    </span>
                                                </td>
                                                <td className={styles.orderCell}>
                                                    {canManage ? (
                                                        <button
                                                            type="button"
                                                            aria-pressed={!!item.orderedAt}
                                                            className={`btn btn-sm ${item.orderedAt ? 'btn-success' : 'btn-secondary'}`}
                                                            onClick={e => { e.stopPropagation(); toggleOrdered(item); }}
                                                            title={item.orderedAt ? 'Retirer le repère « commandé »' : 'Marquer comme commandé'}
                                                        >
                                                            <Truck size={16} aria-hidden="true" />
                                                            {item.orderedAt ? `Commandé le ${formatOrderedDay(item.orderedAt)}` : 'Marquer commandé'}
                                                        </button>
                                                    ) : item.orderedAt ? (
                                                        <StatusBadge tone="succes" icon={Truck}>{`Commandé le ${formatOrderedDay(item.orderedAt)}`}</StatusBadge>
                                                    ) : null}
                                                </td>
                                            </tr>
                                        ))}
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
