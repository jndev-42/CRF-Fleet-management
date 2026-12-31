import React, { useState, useEffect, useCallback } from 'react';
import { GripVertical, Settings, Trash2, X } from 'lucide-react';

export interface ChecklistItemType {
    id: string;
    vehicleId: string;
    label: string;
    type: 'checkout' | 'checkin';
    required: boolean;
    order: number;
    createdAt: string;
}

interface ChecklistManagerProps {
    vehicleId: string;
    vehicleName: string;
    onClose: () => void;
}

/**
 * Admin modal to manage custom checklists (check-out and check-in) for a vehicle.
 */
export default function ChecklistManager({ vehicleId, vehicleName, onClose }: ChecklistManagerProps) {
    const [items, setItems] = useState<ChecklistItemType[]>([]);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState<'checkout' | 'checkin'>('checkout');
    const [draggedItem, setDraggedItem] = useState<string | null>(null);

    // New item form
    const [newItemLabel, setNewItemLabel] = useState('');
    const [newItemRequired, setNewItemRequired] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    const fetchItems = useCallback(async () => {
        try {
            setLoading(true);
            const res = await fetch(`/api/vehicles/${vehicleId}/checklist`);
            if (!res.ok) throw new Error();
            const data: ChecklistItemType[] = await res.json();
            setItems(data);
        } catch (error) {
            console.error('Failed to fetch checklist items', error);
        } finally {
            setLoading(false);
        }
    }, [vehicleId]);

    useEffect(() => {
        fetchItems();
    }, [fetchItems]);

    const activeItems = items.filter(i => i.type === activeTab).sort((a, b) => a.order - b.order);

    async function handleAddItem(e: React.FormEvent) {
        e.preventDefault();
        if (!newItemLabel.trim()) return;

        setSubmitting(true);
        try {
            const res = await fetch(`/api/vehicles/${vehicleId}/checklist`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    label: newItemLabel.trim(),
                    type: activeTab,
                    required: newItemRequired
                })
            });
            if (!res.ok) throw new Error();

            setNewItemLabel('');
            setNewItemRequired(false);
            await fetchItems();
        } catch {
            alert("Erreur lors de l'ajout de l'item");
        } finally {
            setSubmitting(false);
        }
    }

    async function handleDeleteItem(id: string) {
        if (!confirm('Supprimer cet item ?')) return;
        try {
            const res = await fetch(`/api/checklist/${id}`, { method: 'DELETE' });
            if (!res.ok) throw new Error();
            setItems(prev => prev.filter(i => i.id !== id));
        } catch {
            alert('Erreur lors de la suppression');
        }
    }

    async function handleToggleRequired(item: ChecklistItemType) {
        // Optimistic toggle
        const newVal = !item.required;
        setItems(prev => prev.map(i => i.id === item.id ? { ...i, required: newVal } : i));
        try {
            const res = await fetch(`/api/checklist/${item.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ required: newVal })
            });
            if (!res.ok) throw new Error();
        } catch {
            setItems(prev => prev.map(i => i.id === item.id ? { ...i, required: !newVal } : i));
            alert('Erreur lors de la modification');
        }
    }

    async function handleDrop(e: React.DragEvent, targetId: string) {
        e.preventDefault();
        const draggedId = e.dataTransfer.getData('text/plain');
        if (!draggedId || draggedId === targetId) return;

        const currentTabItems = items.filter(i => i.type === activeTab).sort((a, b) => a.order - b.order);
        const draggedIndex = currentTabItems.findIndex(i => i.id === draggedId);
        const targetIndex = currentTabItems.findIndex(i => i.id === targetId);

        if (draggedIndex === -1 || targetIndex === -1) return;

        const newItems = [...currentTabItems];
        const [removed] = newItems.splice(draggedIndex, 1);
        newItems.splice(targetIndex, 0, removed);

        // Update local orders
        const updatedItems = newItems.map((item, index) => ({ ...item, order: index }));

        // Optimistically update state
        setItems(prev => {
            const otherItems = prev.filter(i => i.type !== activeTab);
            return [...otherItems, ...updatedItems];
        });
        setDraggedItem(null);

        // Persist order asynchronously
        try {
            await Promise.all(
                updatedItems.map(item =>
                    fetch(`/api/checklist/${item.id}`, {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ order: item.order })
                    })
                )
            );
        } catch (error) {
            console.error('Failed to persist reordering', error);
            // Re-fetch to sync if failed
            fetchItems();
        }
    }

    return (
        <div className="modal-overlay" onClick={onClose} style={{ zIndex: 1000 }}>
            <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: '500px' }}>
                <div className="modal-header">
                    <h2 className="modal-title">
                        <Settings size={18} aria-hidden="true" />
                        {`Checklist • ${vehicleName}`}
                    </h2>
                    <button className="modal-close" onClick={onClose} aria-label="Fermer">
                        <X size={20} aria-hidden="true" />
                    </button>
                </div>

                <div className="modal-body" style={{ paddingTop: 8 }}>
                    {/* Tabs */}
                    <div className="tab-bar">
                        {(['checkout', 'checkin'] as const).map(tab => (
                            <button
                                key={tab}
                                onClick={() => setActiveTab(tab)}
                                className={`tab-btn ${activeTab === tab ? 'active' : ''}`}
                            >
                                {tab === 'checkout' ? 'Prise (Départ)' : 'Rendu (Retour)'}
                            </button>
                        ))}
                    </div>

                    {/* Active Tab Content */}
                    {loading ? (
                        <div style={{ padding: 20, textAlign: 'center', color: 'var(--gris)' }}>Chargement...</div>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                            {activeItems.length === 0 ? (
                                <div style={{
                                    padding: '24px', textAlign: 'center', background: 'var(--fond-sourd)',
                                    borderRadius: 'var(--radius-md)', color: 'var(--gris)', fontSize: 14
                                }}>
                                    Aucun item dans cette checklist.
                                </div>
                            ) : (
                                activeItems.map(item => (
                                    <div
                                        key={item.id}
                                        draggable
                                        onDragStart={(e) => {
                                            setDraggedItem(item.id);
                                            e.dataTransfer.setData('text/plain', item.id);
                                            e.dataTransfer.effectAllowed = 'move';
                                        }}
                                        onDragOver={(e) => e.preventDefault()}
                                        onDrop={(e) => handleDrop(e, item.id)}
                                        onDragEnd={() => setDraggedItem(null)}
                                        style={{
                                            display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
                                            padding: '8px 12px', background: 'var(--fond)', border: '1px solid var(--trait)',
                                            borderRadius: 'var(--radius-md)',
                                            cursor: 'grab',
                                            opacity: draggedItem === item.id ? 0.5 : 1
                                        }}>
                                        <GripVertical size={18} aria-hidden="true" style={{ color: 'var(--gris)', cursor: 'grab' }} />
                                        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
                                            <span style={{ fontSize: 14, fontWeight: 500, overflowWrap: 'anywhere' }}>
                                                {item.label}
                                            </span>
                                            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--gris)', cursor: item.id.startsWith('dsa-') ? 'not-allowed' : 'pointer', width: 'fit-content' }}>
                                                <input
                                                    type="checkbox"
                                                    checked={item.required}
                                                    onChange={() => {
                                                        if (!item.id.startsWith('dsa-')) {
                                                            handleToggleRequired(item);
                                                        }
                                                    }}
                                                    disabled={item.id.startsWith('dsa-')}
                                                    style={{ accentColor: 'var(--encre)' }}
                                                />
                                                Obligatoire
                                            </label>
                                        </div>
                                        {!item.id.startsWith('dsa-') && (
                                            <button
                                                onClick={() => handleDeleteItem(item.id)}
                                                className="icon-btn"
                                                title="Supprimer l'item"
                                                aria-label="Supprimer l'item"
                                            >
                                                <Trash2 size={18} aria-hidden="true" />
                                            </button>
                                        )}
                                    </div>
                                ))
                            )}

                            {/* Add Item Form */}
                            <form onSubmit={handleAddItem} style={{
                                marginTop: 12, paddingTop: 16, borderTop: '1px solid var(--trait)',
                                display: 'flex', flexDirection: 'column', gap: 12
                            }}>
                                <span style={{ fontSize: 14, fontWeight: 600 }}>Ajouter un item</span>
                                <input
                                    className="form-input"
                                    placeholder="Libellé de la vérification..."
                                    value={newItemLabel}
                                    onChange={e => setNewItemLabel(e.target.value)}
                                    required
                                />
                                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 44, fontSize: 14, cursor: 'pointer' }}>
                                        <input
                                            type="checkbox"
                                            checked={newItemRequired}
                                            onChange={e => setNewItemRequired(e.target.checked)}
                                            style={{ width: 18, height: 18, accentColor: 'var(--encre)' }}
                                        />
                                        Bloquant (obligatoire)
                                    </label>
                                    <button
                                        type="submit"
                                        className="btn btn-primary"
                                        disabled={submitting || !newItemLabel.trim()}
                                    >
                                        {submitting ? '...' : 'Ajouter'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
