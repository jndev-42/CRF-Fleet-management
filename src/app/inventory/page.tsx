'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { CalendarClock, CalendarDays, CalendarX, History, Package, Pencil, Plus, Trash2, TriangleAlert } from 'lucide-react';
import StatusBadge from '@/components/ui/StatusBadge';
import AddItemModal from '@/components/inventory/modals/AddItemModal';
import EditItemModal from '@/components/inventory/modals/EditItemModal';
import InventoryHistoryModal from '@/components/inventory/modals/InventoryHistoryModal';
import ItemBatchesModal from '@/components/inventory/modals/ItemBatchesModal';
import ExpiringSoonModal from '@/components/inventory/modals/ExpiringSoonModal';
import LowStockModal from '@/components/inventory/modals/LowStockModal';
import StockTabs from '@/components/inventory/StockTabs';
import StockQRCodeModal from '@/components/inventory/modals/StockQRCodeModal';
import StockModal from '@/components/inventory/modals/StockModal';
import ImportCsvModal from '@/components/inventory/modals/ImportCsvModal';
import { InvStockListRow } from '@/lib/inventory/stocks';
import { canManageInventory } from '@/lib/roles';
import styles from './page.module.css';
import Pagination from '@/components/Pagination';

interface InvItem {
    id: string;
    name: string;
    category: string | null;
    quantity: number;
    notes: string | null;
    updatedAt: string;
    nearestExpiry: string | null;
    minStock: number | null;
}

interface Pagination {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
}

export default function InventoryPage() {
    const { data: session, status } = useSession();
    const router = useRouter();

    const [stocks, setStocks] = useState<InvStockListRow[]>([]);
    const [activeStockId, setActiveStockId] = useState<string>('');
    const [stockModalState, setStockModalState] = useState<{
        isOpen: boolean;
        mode: 'create' | 'rename' | 'duplicate';
        stockToRename?: InvStockListRow;
        stockToDuplicate?: InvStockListRow;
    }>({ isOpen: false, mode: 'create' });
    /** Stock dont la modale QR est ouverte, `null` sinon. */
    const [qrStock, setQrStock] = useState<InvStockListRow | null>(null);
    const [showImportCsv, setShowImportCsv] = useState(false);

    const [items, setItems] = useState<InvItem[]>([]);
    const [pagination, setPagination] = useState<Pagination | null>(null);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [categoryFilter, setCategoryFilter] = useState('');
    const [categories, setCategories] = useState<string[]>([]);
    const [showAddItem, setShowAddItem] = useState(false);
    const [showExpiringSoon, setShowExpiringSoon] = useState(false);
    const [showLowStock, setShowLowStock] = useState(false);
    const [editItem, setEditItem] = useState<InvItem | null>(null);
    const [historyItemId, setHistoryItemId] = useState<string | null>(null);
    const [batchItemId, setBatchItemId] = useState<string | null>(null);
    const [batchItemName, setBatchItemName] = useState('');
    const [adjusting, setAdjusting] = useState<Record<string, boolean>>({});
    const [customChanges, setCustomChanges] = useState<Record<string, string>>({});
    const [deleting, setDeleting] = useState<Record<string, boolean>>({});

    useEffect(() => {
        if (status === 'unauthenticated') {
            router.push('/login');
        }
    }, [status, router]);

    // Charger les stocks (une seule fois — ne doit pas se re-déclencher quand
    // cet effet vient lui-même de définir activeStockId, cf. audit L3)
    useEffect(() => {
        if (status !== 'authenticated') return;
        const controller = new AbortController();
        fetch('/api/inventory/stocks', { signal: controller.signal })
            .then(r => { if (!r.ok) throw new Error(`Erreur HTTP ${r.status}`); return r.json(); })
            .then(d => {
                const list: InvStockListRow[] = d.stocks ?? [];
                setStocks(list);
                setActiveStockId(prev => prev || (list.length > 0 ? list[0].id : prev));
            })
            .catch(e => { if (e.name !== 'AbortError') console.error('Erreur fetch stocks:', e); });
        return () => controller.abort();
    }, [status]);

    // Charger la liste des catégories à chaque changement de stock actif —
    // annule la requête précédente pour éviter qu'une réponse tardive de
    // l'ancien stock n'écrase les catégories du stock nouvellement sélectionné.
    useEffect(() => {
        if (status !== 'authenticated' || !activeStockId) return;
        const controller = new AbortController();
        fetch(`/api/inventory?categoriesOnly=1&stockId=${encodeURIComponent(activeStockId)}`, { signal: controller.signal })
            .then(r => { if (!r.ok) throw new Error(`Erreur HTTP ${r.status}`); return r.json(); })
            .then(d => setCategories(d.categories ?? []))
            .catch(e => { if (e.name !== 'AbortError') console.error('Erreur fetch catégories:', e); });
        return () => controller.abort();
    }, [status, activeStockId]);

    const userRoles = (session?.user?.roles ?? ['GUEST']) as string[];
    const isAdmin = canManageInventory(userRoles);

    const fetchInventoryAbortRef = useRef<AbortController | null>(null);

    const fetchInventory = useCallback(async () => {
        if (!activeStockId) return;
        fetchInventoryAbortRef.current?.abort();
        const controller = new AbortController();
        fetchInventoryAbortRef.current = controller;
        setLoading(true);
        try {
            const params = new URLSearchParams();
            params.set('stockId', activeStockId);
            if (search) params.set('search', search);
            if (categoryFilter) params.set('category', categoryFilter);
            params.set('page', page.toString());
            params.set('pageSize', '20');

            const res = await fetch(`/api/inventory?${params.toString()}`, { signal: controller.signal });
            if (res.ok) {
                const data = await res.json();
                setItems(data.items);
                setPagination(data.pagination);
            }
        } catch (e) {
            if (e instanceof Error && e.name === 'AbortError') return;
            console.error('Erreur fetch inventaire:', e);
        } finally {
            if (fetchInventoryAbortRef.current === controller) setLoading(false);
        }
    }, [search, categoryFilter, page, activeStockId]);

    useEffect(() => {
        if (status === 'authenticated' && activeStockId) {
            fetchInventory();
        }
        return () => fetchInventoryAbortRef.current?.abort();
    }, [status, activeStockId, fetchInventory]);

    const handleCreateStock = async (name: string) => {
        const res = await fetch('/api/inventory/stocks', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name }),
        });
        if (res.ok) {
            const newStock = await res.json();
            setStocks(prev => [...prev, newStock]);
            setActiveStockId(newStock.id);
            setSearch('');
            setCategoryFilter('');
            setPage(1);
        } else {
            const data = await res.json();
            throw new Error(data.error || 'Erreur lors de la création du stock');
        }
    };

    const handleDuplicateStock = async (name: string, options?: { copyStock: boolean }) => {
        const source = stockModalState.stockToDuplicate;
        if (!source) {
            throw new Error('Stock source introuvable');
        }

        const res = await fetch('/api/inventory/stocks/duplicate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                sourceStockId: source.id,
                name,
                copyStock: options?.copyStock ?? false,
            }),
        });

        if (res.ok) {
            const newStock = await res.json();
            setStocks(prev => [...prev, newStock]);
            setActiveStockId(newStock.id);
            // Mêmes remises à zéro que la création et la suppression : sans elles, la
            // recherche et la pagination du stock source resteraient appliquées au
            // nouveau stock, qui semblerait vide.
            setSearch('');
            setCategoryFilter('');
            setPage(1);
        } else {
            const data = await res.json();
            throw new Error(data.error || 'Erreur lors de la duplication du stock');
        }
    };

    /**
     * Après un import CSV, la liste des stocks est rechargée depuis l'API plutôt
     * qu'étendue localement : la réponse d'import ne porte que `stockId`, pas la
     * ligne `InvStockList` complète attendue par les onglets.
     */
    const handleImportSuccess = async (result: { stockId: string; itemCount: number }) => {
        try {
            const res = await fetch('/api/inventory/stocks');
            if (res.ok) {
                const data = await res.json();
                setStocks(data.stocks ?? []);
                // N'active le nouvel onglet qu'après confirmation que le refetch l'a bien
                // renvoyé : sinon `activeStockId` pointerait sur un stock absent de `stocks`
                // et aucun onglet n'apparaîtrait actif.
                setActiveStockId(result.stockId);
                setSearch('');
                setCategoryFilter('');
                setPage(1);
            }
        } catch (e) {
            console.error('Erreur rechargement stocks après import:', e);
        }
    };

    const handleRenameStock = async (name: string) => {
        if (!stockModalState.stockToRename) return;
        const stockId = stockModalState.stockToRename.id;
        const res = await fetch('/api/inventory/stocks', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: stockId, name }),
        });
        if (res.ok) {
            setStocks(prev => prev.map(s => s.id === stockId ? { ...s, name } : s));
        } else {
            const data = await res.json();
            throw new Error(data.error || 'Erreur lors du renommage du stock');
        }
    };

    const handleDeleteStock = async (stockToDelete: InvStockListRow) => {
        if (!confirm(`Supprimer le stock "${stockToDelete.name}" ?\nATTENTION : Cette action supprimera TOUS les articles qu'il contient.`)) return;

        try {
            const res = await fetch(`/api/inventory/stocks?id=${stockToDelete.id}`, { method: 'DELETE' });
            if (res.ok) {
                const updated = stocks.filter(s => s.id !== stockToDelete.id);
                setStocks(updated);
                if (activeStockId === stockToDelete.id) {
                    setActiveStockId(updated[0]?.id || '');
                    setSearch('');
                    setCategoryFilter('');
                    setPage(1);
                }
            } else {
                const data = await res.json();
                alert(data.error || 'Erreur lors de la suppression du stock');
            }
        } catch {
            alert('Erreur de connexion');
        }
    };

    const handleDelete = async (item: InvItem) => {
        if (!confirm(`Supprimer l'article "${item.name}" ? Cette action est irréversible.`)) return;
        setDeleting(prev => ({ ...prev, [item.id]: true }));
        try {
            const res = await fetch(`/api/inventory?id=${item.id}`, { method: 'DELETE' });
            if (res.ok) {
                setItems(prev => prev.filter(i => i.id !== item.id));
            } else {
                const data = await res.json() as { error?: string };
                alert(data.error || 'Erreur lors de la suppression');
            }
        } catch {
            alert('Erreur de connexion');
        } finally {
            setDeleting(prev => ({ ...prev, [item.id]: false }));
        }
    };

    const handleAdjust = async (itemId: string, change: number) => {
        if (adjusting[itemId]) return;
        if (change === 0) return;

        setAdjusting(prev => ({ ...prev, [itemId]: true }));
        try {
            const res = await fetch('/api/inventory/adjust', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ 
                    itemId, 
                    change, 
                    note: change > 0 ? `Ajout manuel (${change})` : `Retrait manuel (${Math.abs(change)})` 
                }),
            });

            if (res.ok) {
                const data = await res.json();
                setItems(prev => prev.map(item =>
                    item.id === itemId ? { ...item, quantity: data.newQuantity } : item
                ));
                // Clear custom input
                setCustomChanges(prev => ({ ...prev, [itemId]: '' }));
            }
        } catch (e) {
            console.error('Erreur ajustement stock:', e);
        } finally {
            setAdjusting(prev => ({ ...prev, [itemId]: false }));
        }
    };

    if (status === 'loading') {
        return <div><p>Chargement...</p></div>;
    }

    function getExpiryDisplay(dateStr: string | null): { label: string; state: 'none' | 'late' | 'soon' | 'ok' } {
        if (!dateStr) return { label: '—', state: 'none' };
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const expiry = new Date(dateStr);
        expiry.setHours(0, 0, 0, 0);
        const diffMs = expiry.getTime() - today.getTime();
        const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
        
        const year = expiry.getFullYear();
        const month = String(expiry.getMonth() + 1).padStart(2, '0');
        const day = String(expiry.getDate()).padStart(2, '0');
        const label = `${day}/${month}/${year}`;

        if (diffDays < 0) return { label, state: 'late' };
        if (diffDays <= 31) return { label, state: 'soon' };
        return { label, state: 'ok' };
    }

    return (
        <div>
            <div className={`page-header ${styles.header}`}>
                <h1 className="page-title">Inventaire du Stock</h1>
                <div className={styles.headerActions}>
                    <button className="btn btn-secondary" onClick={() => setShowLowStock(true)}>
                        <Package size={16} aria-hidden="true" />
                        Stock faible
                    </button>
                    <button className="btn btn-secondary" onClick={() => setShowExpiringSoon(true)}>
                        <CalendarClock size={16} aria-hidden="true" />
                        Périmé bientôt
                    </button>
                    {isAdmin && (
                        <button className="btn btn-primary" onClick={() => setShowAddItem(true)}>
                            <Plus size={16} aria-hidden="true" />
                            Nouvel article
                        </button>
                    )}
                </div>
            </div>

            {stocks.length > 0 && (
                <StockTabs
                    stocks={stocks}
                    activeStockId={activeStockId}
                    isAdmin={isAdmin}
                    onSelectStock={id => {
                        setActiveStockId(id);
                        setSearch('');
                        setCategoryFilter('');
                        setPage(1);
                    }}
                    onOpenCreate={() => setStockModalState({ isOpen: true, mode: 'create' })}
                    onOpenImport={() => setShowImportCsv(true)}
                    onOpenRename={stock => setStockModalState({ isOpen: true, mode: 'rename', stockToRename: stock })}
                    onOpenDuplicate={stock => setStockModalState({ isOpen: true, mode: 'duplicate', stockToDuplicate: stock })}
                    onOpenQrCode={setQrStock}
                    onDeleteStock={handleDeleteStock}
                />
            )}

            <div className={styles.toolbar}>
                <input
                    className={`form-input ${styles.search}`}
                    placeholder="Rechercher un matériel (nom, catégorie)..."
                    value={search}
                    onChange={e => {
                        setSearch(e.target.value);
                        setPage(1);
                    }}
                />

                {categories.length > 0 && (
                    <div className={styles.categories}>
                        <button
                            className={`filter-btn${categoryFilter === '' ? ' active' : ''}`}
                            aria-pressed={categoryFilter === ''}
                            onClick={() => { setCategoryFilter(''); setPage(1); }}
                        >
                            Tous
                        </button>
                        {categories.map(cat => (
                            <button
                                key={cat as string}
                                className={`filter-btn${categoryFilter === cat ? ' active' : ''}`}
                                aria-pressed={categoryFilter === cat}
                                onClick={() => { setCategoryFilter(cat as string); setPage(1); }}
                            >
                                {cat as string}
                            </button>
                        ))}
                    </div>
                )}
            </div>

            <div className={styles.tableContainer}>
                <table className={styles.table}>
                    <thead>
                        <tr>
                            <th>Nom</th>
                            <th>Catégorie</th>
                            <th className={styles.number}>Quantité</th>
                            <th>Péremption</th>
                            {isAdmin && <th>Actions</th>}
                        </tr>
                    </thead>
                    <tbody>
                        {loading && items.length === 0 ? (
                            <tr><td colSpan={isAdmin ? 5 : 4} className={styles.empty}>Chargement...</td></tr>
                        ) : items.length === 0 ? (
                            <tr><td colSpan={isAdmin ? 5 : 4} className={styles.empty}>Aucun article trouvé</td></tr>
                        ) : (
                            items.map(item => {
                                const expiry = getExpiryDisplay(item.nearestExpiry);
                                // Même seuil que le récap « Stock faible » (strictement sous le minimum).
                                const isLow = item.minStock !== null && item.quantity < item.minStock;
                                const quantityTone = item.quantity <= 0 ? styles.out : isLow ? styles.low : styles.enough;
                                return (
                                    <tr key={item.id}>
                                        <td>
                                            <div className={styles.name}>{item.name}</div>
                                            <div className={styles.rowActions}>
                                                <button className={styles.rowAction} onClick={() => setHistoryItemId(item.id)}>
                                                    <History size={16} aria-hidden="true" />
                                                    Historique
                                                </button>
                                                <button
                                                    className={styles.rowAction}
                                                    onClick={() => {
                                                        setBatchItemId(item.id);
                                                        setBatchItemName(item.name);
                                                    }}
                                                >
                                                    <CalendarDays size={16} aria-hidden="true" />
                                                    Péremptions
                                                </button>
                                                {isAdmin && (
                                                    <>
                                                        <button className={styles.rowAction} onClick={() => setEditItem(item)}>
                                                            <Pencil size={16} aria-hidden="true" />
                                                            Modifier
                                                        </button>
                                                        <button
                                                            className={`${styles.rowAction} ${styles.rowDanger}`}
                                                            onClick={() => handleDelete(item)}
                                                            disabled={deleting[item.id]}
                                                        >
                                                            <Trash2 size={16} aria-hidden="true" />
                                                            Supprimer
                                                        </button>
                                                    </>
                                                )}
                                            </div>
                                        </td>
                                        <td data-label="Catégorie">
                                            <span className="vehicle-type-badge">{item.category || 'Général'}</span>
                                        </td>
                                        <td data-label="Quantité" className={styles.number}>
                                            <div>
                                                <span className={`${styles.quantity} ${quantityTone}`}>{item.quantity}</span>
                                                {isLow && (
                                                    <StatusBadge tone="attention" icon={TriangleAlert} className={styles.badge}>Stock faible</StatusBadge>
                                                )}
                                            </div>
                                        </td>
                                        <td data-label="Péremption" className={styles.expiry}>
                                            {expiry.state === 'late' ? (
                                                <StatusBadge tone="danger" icon={CalendarX}>{`Périmé ${expiry.label}`}</StatusBadge>
                                            ) : expiry.state === 'soon' ? (
                                                <StatusBadge tone="attention" icon={CalendarClock}>{expiry.label}</StatusBadge>
                                            ) : expiry.label}
                                        </td>
                                        {isAdmin && (
                                            <td>
                                                <div className={styles.adjust}>
                                                    <div className={styles.steps}>
                                                        <button
                                                            className={styles.step}
                                                            onClick={() => handleAdjust(item.id, -10)}
                                                            disabled={adjusting[item.id] || item.quantity < 10}
                                                        >
                                                            -10
                                                        </button>
                                                        <button
                                                            className={styles.step}
                                                            onClick={() => handleAdjust(item.id, -1)}
                                                            disabled={adjusting[item.id] || item.quantity <= 0}
                                                        >
                                                            -1
                                                        </button>
                                                        <button
                                                            className={styles.step}
                                                            onClick={() => handleAdjust(item.id, 1)}
                                                            disabled={adjusting[item.id]}
                                                        >
                                                            +1
                                                        </button>
                                                        <button
                                                            className={styles.step}
                                                            onClick={() => handleAdjust(item.id, 10)}
                                                            disabled={adjusting[item.id]}
                                                        >
                                                            +10
                                                        </button>
                                                    </div>
                                                    <div className={styles.custom}>
                                                        <input
                                                            type="number"
                                                            className={`form-input ${styles.customInput}`}
                                                            placeholder="Qté"
                                                            value={customChanges[item.id] || ''}
                                                            onChange={e => setCustomChanges(prev => ({ ...prev, [item.id]: e.target.value }))}
                                                        />
                                                        <button
                                                            className="btn btn-secondary"
                                                            disabled={adjusting[item.id] || !customChanges[item.id]}
                                                            onClick={() => {
                                                                const val = parseInt(customChanges[item.id]);
                                                                if (!isNaN(val)) handleAdjust(item.id, val);
                                                            }}
                                                        >
                                                            Ok
                                                        </button>
                                                    </div>
                                                </div>
                                            </td>
                                        )}
                                    </tr>
                                );
                            })
                        )}
                    </tbody>
                </table>
            </div>

            {pagination && pagination.totalPages > 1 && (
                <div className={styles.pagination}>
                    <Pagination label="Pagination de l'inventaire" page={page} totalPages={pagination.totalPages} onChange={setPage} />
                </div>
            )}

            <AddItemModal
                isOpen={showAddItem}
                stockId={activeStockId}
                onClose={() => setShowAddItem(false)}
                onSuccess={() => { fetchInventory(); }}
            />

            <EditItemModal
                isOpen={editItem !== null}
                item={editItem}
                onClose={() => setEditItem(null)}
                onSuccess={() => { setEditItem(null); fetchInventory(); }}
            />

            {historyItemId && (
                <InventoryHistoryModal
                    itemId={historyItemId}
                    itemName={items.find(i => i.id === historyItemId)?.name || ''}
                    onClose={() => setHistoryItemId(null)}
                />
            )}

            {batchItemId && (
                <ItemBatchesModal
                    itemId={batchItemId}
                    itemName={batchItemName || items.find(i => i.id === batchItemId)?.name || ''}
                    onClose={() => setBatchItemId(null)}
                    onBatchDeleted={fetchInventory}
                />
            )}

            {showExpiringSoon && (
                <ExpiringSoonModal
                    stockId={activeStockId}
                    onClose={() => setShowExpiringSoon(false)}
                    onOpenBatches={(itemId, itemName) => {
                        setBatchItemId(itemId);
                        setBatchItemName(itemName);
                    }}
                />
            )}

            {showLowStock && (
                <LowStockModal
                    stockId={activeStockId}
                    canManage={isAdmin}
                    onClose={() => setShowLowStock(false)}
                    onOpenBatches={(itemId, itemName) => {
                        setBatchItemId(itemId);
                        setBatchItemName(itemName);
                    }}
                />
            )}

            <StockModal
                isOpen={stockModalState.isOpen}
                mode={stockModalState.mode}
                initialName={
                    stockModalState.mode === 'duplicate'
                        ? `${stockModalState.stockToDuplicate?.name ?? ''} (copie)`
                        : (stockModalState.stockToRename?.name || '')
                }
                sourceStockName={stockModalState.stockToDuplicate?.name}
                onClose={() => setStockModalState({ isOpen: false, mode: 'create' })}
                onSubmit={
                    stockModalState.mode === 'create'
                        ? handleCreateStock
                        : stockModalState.mode === 'duplicate'
                            ? handleDuplicateStock
                            : handleRenameStock
                }
            />

            <ImportCsvModal
                isOpen={showImportCsv}
                onClose={() => setShowImportCsv(false)}
                onSuccess={handleImportSuccess}
            />

            {qrStock && (
                <StockQRCodeModal
                    stockId={qrStock.id}
                    stockName={qrStock.name}
                    userRoles={userRoles}
                    onClose={() => setQrStock(null)}
                />
            )}
        </div>
    );
}
