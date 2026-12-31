'use client';

import { useState, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { Globe, House, Info, KeyRound, Plus, X } from 'lucide-react';
import RoleChips from '../RoleChips';
import styles from './ManageUserULsModal.module.css';
import RoleLegend from '@/components/users/RoleLegend';
import { isSuperAdmin, ROLES } from '@/lib/roles';
import type { User, ULEntry } from '../types';
import { useEscapeKey } from '@/lib/hooks/useEscapeKey';

interface UserULPermission {
    ulId: string;
    isHome: boolean;
    roles: string[];
}

interface ManageUserULsModalProps {
    user: User;
    availableULs: ULEntry[];
    availableRoles: string[];
    onClose: () => void;
    showToast: (msg: string, type?: 'success' | 'error') => void;
    onRefreshUsers?: () => void;
}

export default function ManageUserULsModal({
    user,
    availableULs,
    availableRoles,
    onClose,
    showToast,
    onRefreshUsers,
}: ManageUserULsModalProps) {
    useEscapeKey(onClose);
    const { data: session, update } = useSession();
    const [uls, setUls] = useState<UserULPermission[]>([]);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);

    const actorRoles = (session?.user?.roles || []) as string[];
    const isSuper = isSuperAdmin(actorRoles);
    const actorUlId = session?.user?.ulId || '';

    useEffect(() => {
        // Load user's existing UL rights
        fetch(`/api/users/${encodeURIComponent(user.email)}/ul`)
            .then(res => res.ok ? res.json() : { uls: [] })
            .then((data: { uls?: Array<{ id: string; isHome: boolean; roles: string[] }> }) => {
                const mapped = (data.uls || []).map((ul) => ({
                    ulId: ul.id,
                    isHome: !!ul.isHome,
                    roles: (ul.isHome && (!ul.roles || ul.roles.length === 0)) ? user.roles : (ul.roles || [])
                }));
                setUls(mapped);
            })
            .catch(() => showToast("Erreur lors de la récupération des droits", "error"))
            .finally(() => setLoading(false));
    }, [user, showToast]);

    function addRow() {
        setUls(prev => [...prev, { ulId: '', isHome: false, roles: [] }]);
    }

    function removeRow(index: number) {
        setUls(prev => prev.filter((_, i) => i !== index));
    }

    function updateRow<K extends keyof UserULPermission>(index: number, field: K, value: UserULPermission[K]) {
        setUls(prev => prev.map((row, i) => i === index ? { ...row, [field]: value } : row));
    }

    function toggleRoleInRow(rowIndex: number, role: string) {
        const row = uls[rowIndex];
        const newRoles = row.roles.includes(role)
            ? row.roles.filter(r => r !== role)
            : [...row.roles, role];
        updateRow(rowIndex, 'roles', newRoles);
    }

    async function handleSave(e: React.FormEvent) {
        e.preventDefault();
        // Validation: no empty UL selections (except if they are deleted), no duplicate ULs
        const validUls = uls.filter(u => u.ulId);
        const uniqueUlIds = new Set(validUls.map(u => u.ulId));
        if (uniqueUlIds.size !== validUls.length) {
            showToast("Chaque Unité Locale ne peut être sélectionnée qu'une seule fois.", "error");
            return;
        }

        setSubmitting(true);
        try {
            const res = await fetch(`/api/users/${encodeURIComponent(user.email)}/ul`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ uls: validUls }),
            });
            if (!res.ok) {
                const errData = await res.json();
                throw new Error(errData.error || "Erreur de sauvegarde");
            }
            showToast("Droits UL mis à jour avec succès");
            if (user.email === session?.user?.email) {
                await update();
            }
            if (onRefreshUsers) {
                onRefreshUsers();
            }
            onClose();
        } catch (err: unknown) {
            const errorMsg = err instanceof Error ? err.message : "Erreur de sauvegarde";
            showToast(errorMsg, "error");
        } finally {
            setSubmitting(false);
        }
    }

    // Filter available ULs for the dropdown (exclude ULs that are already selected, except for the current row)
    const getAvailableULsForDropdown = (currentRowUlId: string) => {
        const list = availableULs.filter(ul =>
            ul.id === currentRowUlId || !uls.some(row => row.ulId === ul.id)
        );
        if (!isSuper) {
            return list.filter(ul => ul.id === actorUlId);
        }
        return list;
    };

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 750 }}>
                <div className="modal-header">
                    <h2 className="modal-title"><KeyRound size={18} aria-hidden="true" /><span>{`Gérer les droits UL pour ${user.name || user.email}`}</span></h2>
                    <button type="button" className="modal-close" onClick={onClose} aria-label="Fermer"><X size={20} aria-hidden="true" /></button>
                </div>
                <form onSubmit={handleSave}>
                    <div className="modal-body">
                        {loading ? (
                            <div className="loading-container" style={{ padding: '32px 0' }}>
                                <div className="loading-spinner" />
                            </div>
                        ) : (
                            <div className={styles.sections}>
                                <RoleLegend />

                                {/* Droits Home */}
                                <section className={styles.section}>
                                    <h3 className={styles.titre}>
                                        <House size={16} aria-hidden="true" />
                                        Unité Locale Principale (Appartenance)
                                    </h3>
                                    {uls.filter(u => u.isHome).map((row) => {
                                        const originalIdx = uls.indexOf(row);
                                        const ulName = availableULs.find(u => u.id === row.ulId)?.name || row.ulId || 'default';
                                        const isRowDisabled = !isSuper && row.ulId !== actorUlId;
                                        return (
                                            <div key={row.ulId} className={`detail-card ${styles.ligne}`}>
                                                <div className={styles.nom}>Unité Locale {ulName}</div>
                                                <RoleChips
                                                    roles={availableRoles}
                                                    selected={row.roles}
                                                    onToggle={role => toggleRoleInRow(originalIdx, role)}
                                                    isDisabled={() => isRowDisabled}
                                                />
                                                <p className="form-hint">
                                                    <Info className="icone-texte" aria-hidden="true" />
                                                    Si aucun rôle n&apos;est sélectionné, l&apos;utilisateur utilisera ses rôles globaux sur cette UL.
                                                </p>
                                            </div>
                                        );
                                    })}
                                    {uls.filter(u => u.isHome).length === 0 && (
                                        <p className={styles.vide}>Aucune UL principale (appartenance : default).</p>
                                    )}
                                </section>

                                {/* Droits Externes */}
                                <section className={styles.section}>
                                    <div className={styles.entete}>
                                        <h3 className={styles.titre}>
                                            <Globe size={16} aria-hidden="true" />
                                            Droits additionnels (Autres ULs)
                                        </h3>
                                        {(isSuper || !uls.some(u => u.ulId === actorUlId)) && (
                                            <button type="button" className="btn btn-secondary btn-sm" onClick={addRow}>
                                                <Plus size={16} aria-hidden="true" />
                                                Ajouter des droits externes
                                            </button>
                                        )}
                                    </div>

                                    {uls.filter(u => !u.isHome).length === 0 ? (
                                        <p className={styles.vide}>
                                            Aucun droit externe configuré. L&apos;utilisateur n&apos;a accès qu&apos;à son UL principale.
                                        </p>
                                    ) : (
                                        uls.map((row, idx) => {
                                            if (row.isHome) return null;
                                            const isRowDisabled = !isSuper && !!row.ulId && row.ulId !== actorUlId;
                                            return (
                                                <div key={idx} className={`detail-card ${styles.ligne}`}>
                                                    <div className={styles.choix}>
                                                        <select
                                                            className="form-select"
                                                            aria-label="Unité Locale des droits externes"
                                                            value={row.ulId}
                                                            onChange={e => updateRow(idx, 'ulId', e.target.value)}
                                                            disabled={isRowDisabled}
                                                            required
                                                        >
                                                            <option value="" disabled>Choisir une Unité Locale...</option>
                                                            {getAvailableULsForDropdown(row.ulId).map(ul => (
                                                                <option key={ul.id} value={ul.id}>
                                                                    Unité Locale {ul.name}
                                                                </option>
                                                            ))}
                                                        </select>
                                                        {!isRowDisabled && (
                                                            <button type="button" className="btn btn-danger" onClick={() => removeRow(idx)}>
                                                                Supprimer
                                                            </button>
                                                        )}
                                                    </div>
                                                    {/* INACTIF ne vaut que sur l'UL de rattachement : l'API le refuse en 400
                                                        ailleurs. L'interface ne doit pas permettre de composer une requête qui
                                                        sera refusée — et c'est elle qui tarit l'arrivée de nouvelles lignes
                                                        non conformes. */}
                                                    <RoleChips
                                                        roles={availableRoles}
                                                        selected={row.roles}
                                                        onToggle={role => toggleRoleInRow(idx, role)}
                                                        isDisabled={role => isRowDisabled || role === ROLES.INACTIF}
                                                        titleFor={role => role === ROLES.INACTIF ? "INACTIF ne s'attribue que sur l'UL de rattachement" : undefined}
                                                    />
                                                </div>
                                            );
                                        })
                                    )}
                                </section>
                            </div>
                        )}
                    </div>
                    <div className="modal-footer">
                        <button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>
                            Annuler
                        </button>
                        <button type="submit" className="btn btn-primary" disabled={submitting || loading}>
                            {submitting ? 'Sauvegarde...' : 'Enregistrer les droits'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
