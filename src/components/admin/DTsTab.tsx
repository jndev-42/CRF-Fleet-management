'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Landmark, Pencil, Trash2, Check, X } from 'lucide-react';
import type { DirectionTerritoriale } from '@/lib/dt/validation';
import styles from './DTsTab.module.css';

interface DTsTabProps {
    showToast: (msg: string, type?: 'success' | 'error') => void;
}

/** Onglet « DT » (SUPER_ADMIN) : créer, renommer et supprimer les Directions Territoriales. */
export default function DTsTab({ showToast }: DTsTabProps) {
    const [dts, setDts] = useState<DirectionTerritoriale[]>([]);
    const [loading, setLoading] = useState(true);
    const [newName, setNewName] = useState('');
    const [editingId, setEditingId] = useState<string | null>(null);
    const [editName, setEditName] = useState('');
    const [busy, setBusy] = useState(false);

    // `showToast` n'est pas stable côté page : la garder en ref évite de relancer le chargement.
    const toastRef = useRef(showToast);
    useEffect(() => {
        toastRef.current = showToast;
    });

    const load = useCallback(async () => {
        try {
            const res = await fetch('/api/dt');
            const data = res.ok ? await res.json() as { dts?: DirectionTerritoriale[] } : { dts: [] };
            setDts(data.dts ?? []);
        } catch {
            toastRef.current('Erreur lors du chargement des DT', 'error');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        // Chargement initial depuis l'API (fetch dans l'effet : conventions des pages, cf. CLAUDE.md M-4)
        void load();
    }, [load]);

    async function call(url: string, method: 'POST' | 'PATCH' | 'DELETE', body: unknown, okMessage: string): Promise<boolean> {
        setBusy(true);
        try {
            const res = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: body === undefined ? undefined : JSON.stringify(body),
            });
            const data = await res.json() as { error?: string };
            if (!res.ok) throw new Error(data.error || 'Erreur serveur');
            toastRef.current(okMessage);
            await load();
            return true;
        } catch (e: unknown) {
            toastRef.current(e instanceof Error ? e.message : 'Erreur serveur', 'error');
            return false;
        } finally {
            setBusy(false);
        }
    }

    async function handleCreate(e: React.FormEvent) {
        e.preventDefault();
        const name = newName.trim();
        if (!name) return;
        if (await call('/api/dt', 'POST', { name }, `DT « ${name} » créée`)) setNewName('');
    }

    async function handleRename(id: string) {
        const name = editName.trim();
        if (!name) return;
        if (await call(`/api/dt/${id}`, 'PATCH', { name }, 'DT renommée')) setEditingId(null);
    }

    async function handleDelete(dt: DirectionTerritoriale) {
        if (!window.confirm(`Supprimer la DT « ${dt.name} » ?`)) return;
        await call(`/api/dt/${dt.id}`, 'DELETE', undefined, 'DT supprimée');
    }

    return (
        <div className={styles.container}>
            <p className={styles.help}>
                <Landmark className="icone-texte" aria-hidden="true" />
                Une Direction Territoriale regroupe des Unités Locales. Rattachez chaque UL à sa DT depuis l&apos;onglet « Unités Locales ».
            </p>

            <form className={styles.createRow} onSubmit={handleCreate}>
                <input
                    className="form-input"
                    type="text"
                    value={newName}
                    onChange={e => setNewName(e.target.value)}
                    placeholder="Nom de la nouvelle DT (ex : DT 75)"
                    aria-label="Nom de la nouvelle DT"
                />
                <button type="submit" className="btn btn-primary" disabled={busy || !newName.trim()}>Créer</button>
            </form>

            {loading ? (
                <div className="loading-container"><div className="loading-spinner" /></div>
            ) : dts.length === 0 ? (
                <p className="empty-state">Aucune DT pour le moment.</p>
            ) : (
                <ul className={styles.list}>
                    {dts.map(dt => (
                        <li key={dt.id} className={styles.item}>
                            {editingId === dt.id ? (
                                <>
                                    <input
                                        className="form-input"
                                        type="text"
                                        value={editName}
                                        onChange={e => setEditName(e.target.value)}
                                        aria-label={`Nouveau nom de ${dt.name}`}
                                    />
                                    <div className={styles.actions}>
                                        <button type="button" className="icon-btn" disabled={busy || !editName.trim()} onClick={() => handleRename(dt.id)} aria-label="Valider le nom"><Check size={20} aria-hidden="true" /></button>
                                        <button type="button" className="icon-btn" onClick={() => setEditingId(null)} aria-label="Annuler"><X size={20} aria-hidden="true" /></button>
                                    </div>
                                </>
                            ) : (
                                <>
                                    <span className={styles.itemName}>{dt.name}</span>
                                    <span className="vehicle-type-badge">{dt.ulCount} UL</span>
                                    <div className={styles.actions}>
                                        <button type="button" className="icon-btn" onClick={() => { setEditingId(dt.id); setEditName(dt.name); }} aria-label={`Renommer ${dt.name}`}><Pencil size={20} aria-hidden="true" /></button>
                                        <button type="button" className={`icon-btn ${styles.supprimer}`} disabled={busy || dt.ulCount > 0} title={dt.ulCount > 0 ? 'Détachez d\'abord les UL rattachées à cette DT' : undefined} onClick={() => handleDelete(dt)} aria-label={`Supprimer ${dt.name}`}><Trash2 size={20} aria-hidden="true" /></button>
                                    </div>
                                </>
                            )}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
