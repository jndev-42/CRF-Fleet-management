import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Check, CheckCheck, CircleCheck, Hourglass, Pencil, Plus, RefreshCw, TriangleAlert, UserRound, X } from 'lucide-react';
import StatusBadge from '@/components/ui/StatusBadge';
import styles from './Reservation.module.css';
import UserCombobox from '@/components/ui/UserCombobox';
import { canManageReservations } from '@/lib/roles';
import { canReserveForSelf, getReservationEligibility } from '@/lib/vehicleReservationEligibility';
import ReservationFormModal from './modals/ReservationFormModal';
import { UNASSIGNED_DRIVER_NAME, isUnassignedDriverName } from '@/lib/reservationDriver';
import Pagination from '@/components/Pagination';

interface Reservation {
    id: string;
    vehicleId: string;
    userEmail: string;
    userName: string;
    startTime: string;
    endTime: string;
    reason: string | null;
    status: 'PENDING' | 'VALIDATED';
    createdAt: string;
    recurrenceGroupId?: string | null;
}

interface ReservationBlockProps {
    vehicleId: string;
    vehicleType: string;
    currentUserEmail: string | null;
    userRoles: string[];
    onActiveReservationChange?: (isReservedByOther: boolean) => void;
    licenseBlocked?: boolean;
    readOnly?: boolean;
}

const PAGE_SIZE = 5;

export default function ReservationBlock({ vehicleId, vehicleType, currentUserEmail, userRoles, onActiveReservationChange, licenseBlocked = false, readOnly = false }: ReservationBlockProps) {
    const [reservations, setReservations] = useState<Reservation[]>([]);
    const [loading, setLoading] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [editingReservation, setEditingReservation] = useState<Reservation | null>(null);
    const [validating, setValidating] = useState<string | null>(null);
    const [page, setPage] = useState(1);

    // Bandeau d'alerte (conflits de récurrence), alimenté par le formulaire partagé
    // comme par la validation de groupe.
    const [recurrenceWarning, setRecurrenceWarning] = useState<string | null>(null);

    // Form fields (Edit)
    const [editStartDate, setEditStartDate] = useState('');
    const [editStartTime, setEditStartTime] = useState('');
    const [editEndDate, setEditEndDate] = useState('');
    const [editEndTime, setEditEndTime] = useState('');
    const [editReason, setEditReason] = useState('');
    const [editDriverSelection, setEditDriverSelection] = useState('');
    const [editingSubmitting, setEditingSubmitting] = useState(false);

    // Group actions
    const [cancellingGroup, setCancellingGroup] = useState<string | null>(null);
    const [validatingGroup, setValidatingGroup] = useState<string | null>(null);

    const [users, setUsers] = useState<{ id: string; name: string | null; email: string }[]>([]);

    const canValidate = canManageReservations(userRoles);
    const canManageDriver = canManageReservations(userRoles);
    const selfHidden = canManageDriver && !canReserveForSelf(userRoles, vehicleType);
    const canReserve = getReservationEligibility({ vehicleType, userRoles }).canReserve;

    const fetchReservations = useCallback(async () => {
        try {
            const res = await fetch(`/api/vehicles/${vehicleId}/reservations`);
            if (res.ok) {
                const data: Reservation[] = await res.json();
                setReservations(data);

                if (onActiveReservationChange) {
                    const now = new Date();
                    // Seule une réservation avec chauffeur désigné détenue par un TIERS
                    // bloque l'emprunt. Une « Chauffeur non décidé » n'a pas de
                    // détenteur opposable : elle est ignorée ici, comme côté serveur
                    // (`src/app/api/trips/route.ts`). Le filtre porte sur la liste
                    // entière, et non sur la première réservation active trouvée : une
                    // résa non attribuée ne doit pas masquer une résa nominative
                    // concomitante.
                    const blocking = data.find(r =>
                        r.status === 'VALIDATED' &&
                        new Date(r.startTime) <= now &&
                        new Date(r.endTime) >= now &&
                        !isUnassignedDriverName(r.userName) &&
                        r.userEmail !== currentUserEmail
                    );
                    onActiveReservationChange(!!blocking);
                }
            }
        } catch (e) {
            console.error('Failed to fetch reservations', e);
        } finally {
            setLoading(false);
        }
    }, [vehicleId, currentUserEmail, onActiveReservationChange]);

    useEffect(() => {
        fetchReservations();
    }, [fetchReservations]);

    useEffect(() => {
        if (!canManageDriver) return;
        fetch(`/api/users?vehicleType=${encodeURIComponent(vehicleType)}`)
            .then(res => { if (!res.ok) throw new Error(`Erreur HTTP ${res.status}`); return res.json(); })
            .then(data => { if (data.users) setUsers(data.users); })
            .catch(console.error);
    }, [canManageDriver, vehicleType]);

    // ── Pagination ─────────────────────────────────────────────────────────────
    const upcomingReservations = useMemo(
        () => reservations.filter(r => new Date(r.endTime) >= new Date()),
        [reservations]
    );
    const totalPages = Math.max(1, Math.ceil(upcomingReservations.length / PAGE_SIZE));
    const currentPage = Math.min(page, totalPages);
    const pagedReservations = useMemo(
        () => upcomingReservations.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE),
        [upcomingReservations, currentPage]
    );

    // Reset page when reservations change
    useEffect(() => {
        setPage(1);
    }, [vehicleId]);

    // ── Handlers ───────────────────────────────────────────────────────────────
    const handleOpenEdit = (res: Reservation) => {
        setEditingReservation(res);
        const start = new Date(res.startTime);
        const end = new Date(res.endTime);
        const pad = (n: number) => String(n).padStart(2, '0');
        setEditStartDate(`${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}`);
        setEditStartTime(`${pad(start.getHours())}:${pad(start.getMinutes())}`);
        setEditEndDate(`${end.getFullYear()}-${pad(end.getMonth() + 1)}-${pad(end.getDate())}`);
        setEditEndTime(`${pad(end.getHours())}:${pad(end.getMinutes())}`);
        setEditReason(res.reason || '');

        if (res.userName === UNASSIGNED_DRIVER_NAME) {
            setEditDriverSelection('UNASSIGNED');
        } else if (res.userEmail === currentUserEmail) {
            setEditDriverSelection('');
        } else {
            const match = users.find(u => u.email === res.userEmail);
            setEditDriverSelection(match ? match.id : '');
        }
    };

    const handleEditSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!editingReservation) return;
        setEditingSubmitting(true);
        try {
            const startISO = new Date(`${editStartDate}T${editStartTime}`).toISOString();
            const endISO = new Date(`${editEndDate}T${editEndTime}`).toISOString();

            const bodyPayload: Record<string, unknown> = {
                action: 'update',
                startTime: startISO,
                endTime: endISO,
                reason: editReason,
            };

            if (canManageDriver) {
                if (editDriverSelection === 'UNASSIGNED') {
                    bodyPayload.isUnassignedDriver = true;
                    bodyPayload.onBehalfOfUserId = 'UNASSIGNED';
                } else if (editDriverSelection) {
                    bodyPayload.onBehalfOfUserId = editDriverSelection;
                } else if (!selfHidden) {
                    const selfUser = users.find(u => u.email === currentUserEmail);
                    bodyPayload.onBehalfOfUserId = selfUser ? selfUser.id : 'SELF';
                }
            }

            const res = await fetch(`/api/reservations/${editingReservation.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(bodyPayload),
            });

            if (res.ok) {
                setEditingReservation(null);
                fetchReservations();
            } else {
                const data = await res.json();
                alert(data.error || 'Erreur lors de la modification');
            }
        } catch {
            alert('Erreur réseau');
        } finally {
            setEditingSubmitting(false);
        }
    };

    const handleDelete = async (id: string) => {
        if (!window.confirm('Voulez-vous vraiment annuler cette occurrence ?')) return;
        try {
            const res = await fetch(`/api/reservations/${id}`, { method: 'DELETE' });
            if (res.ok) {
                fetchReservations();
            } else {
                alert('Erreur lors de la suppression');
            }
        } catch {
            alert('Erreur réseau');
        }
    };

    const handleDeleteGroup = async (groupId: string) => {
        if (!window.confirm('Voulez-vous annuler toutes les occurrences FUTURES de cette réservation récurrente ?')) return;
        setCancellingGroup(groupId);
        try {
            const res = await fetch(`/api/reservations/recurrence/${groupId}`, { method: 'DELETE' });
            const data = await res.json();
            if (res.ok) {
                fetchReservations();
                if (data.deleted === 0) alert('Aucune occurrence future à annuler.');
            } else {
                alert(data.error || 'Erreur lors de la suppression du groupe');
            }
        } catch {
            alert('Erreur réseau');
        } finally {
            setCancellingGroup(null);
        }
    };

    const handleValidate = async (id: string) => {
        setValidating(id);
        try {
            const res = await fetch(`/api/reservations/${id}`, { method: 'PATCH' });
            if (res.ok) {
                fetchReservations();
            } else {
                const data = await res.json();
                alert(data.error || 'Erreur lors de la validation');
            }
        } catch {
            alert('Erreur réseau');
        } finally {
            setValidating(null);
        }
    };

    const handleValidateGroup = async (groupId: string) => {
        if (!window.confirm('Voulez-vous valider toutes les occurrences FUTURES en attente de cette récurrence ?')) return;
        setValidatingGroup(groupId);
        try {
            const res = await fetch(`/api/reservations/recurrence/${groupId}`, { method: 'PATCH' });
            const data = await res.json();
            if (res.ok) {
                fetchReservations();
                if (data.skipped > 0) {
                    setRecurrenceWarning(
                        `${data.validated} occurrence(s) validée(s). ${data.skipped} ignorée(s) (conflit) : ${data.skippedDates?.join(', ') || ''}`
                    );
                }
            } else {
                alert(data.error || 'Erreur lors de la validation du groupe');
            }
        } catch {
            alert('Erreur réseau');
        } finally {
            setValidatingGroup(null);
        }
    };

    // ── Rendu ──────────────────────────────────────────────────────────────────
    return (
        <div className={styles.container}>
            <div className={styles.header}>
                <h2 className="section-title">Réservations prévues</h2>
                {!readOnly && canReserve && (
                    <button
                        className="btn btn-secondary"
                        onClick={() => {
                            if (!licenseBlocked || canManageDriver) {
                                setRecurrenceWarning(null);
                                setShowModal(true);
                            }
                        }}
                        disabled={licenseBlocked && !canManageDriver}
                        title={licenseBlocked && !canManageDriver ? "Vos papiers n'ont pas été validés — réservation bloquée." : undefined}
                    >
                        <Plus size={16} aria-hidden="true" />
                        Réserver
                    </button>
                )}
            </div>

            {/* Bandeau alerte (conflits récurrence) */}
            {recurrenceWarning && (
                <div className={`alerte attention ${styles.recurrenceWarning}`}>
                    <TriangleAlert size={18} aria-hidden="true" />
                    <span>{recurrenceWarning}</span>
                    <button className="icon-btn" onClick={() => setRecurrenceWarning(null)} aria-label="Fermer">
                        <X size={20} aria-hidden="true" />
                    </button>
                </div>
            )}

            {loading ? (
                <div className={styles.loading}>Chargement des réservations...</div>
            ) : upcomingReservations.length === 0 ? (
                <div className={styles.empty}>Aucune réservation prévue pour le moment.</div>
            ) : (
                <>
                    <div className={styles.list}>
                        {pagedReservations.map(res => {
                            const start = new Date(res.startTime);
                            const end = new Date(res.endTime);
                            const canDelete = !readOnly && (canManageDriver || res.userEmail === currentUserEmail);
                            const canEdit = !readOnly && (canManageDriver || res.userEmail === currentUserEmail);
                            const isPending = res.status === 'PENDING';
                            const isUnassigned = res.userName === UNASSIGNED_DRIVER_NAME;
                            const isRecurring = !!res.recurrenceGroupId;
                            const groupId = res.recurrenceGroupId!;
                            const canActOnGroup = !readOnly && (canManageDriver || res.userEmail === currentUserEmail);

                            // Determine if group has any pending future occurrences visible (for group-validate button)
                            const groupHasPending = isRecurring && upcomingReservations.some(
                                r => r.recurrenceGroupId === groupId && r.status === 'PENDING'
                            );

                            return (
                                <div key={res.id} className={styles.item}>
                                    <div className={styles.itemInfo}>
                                        <div className={styles.badgeRow}>
                                            <StatusBadge tone={isPending ? 'attente' : 'succes'} icon={isPending ? Hourglass : CircleCheck}>
                                                {isPending ? 'En attente' : 'Validée'}
                                            </StatusBadge>
                                            {isRecurring && (
                                                <StatusBadge tone="neutre" icon={RefreshCw} title="Réservation récurrente">Récurrente</StatusBadge>
                                            )}
                                        </div>
                                        <div className={styles.itemDate}>
                                            Du <strong>{start.toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' })} à {start.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' })}</strong>
                                            {' '}au <strong>{end.toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' })} à {end.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' })}</strong>
                                        </div>
                                        <div className={styles.itemUser}>
                                            Par {isUnassigned ? (
                                                <StatusBadge tone="attention" icon={UserRound}>{UNASSIGNED_DRIVER_NAME}</StatusBadge>
                                            ) : (
                                                <strong>{res.userName}</strong>
                                            )}
                                            {res.reason && <span className={styles.itemReason}> - {res.reason}</span>}
                                        </div>

                                        {/* Actions de groupe — sous les infos */}
                                        {isRecurring && canActOnGroup && (
                                            <div className={styles.groupActions}>
                                                <span className={styles.groupActionsLabel}>Groupe :</span>
                                                {canValidate && groupHasPending && (
                                                    <button
                                                        onClick={() => handleValidateGroup(groupId)}
                                                        className="btn btn-secondary btn-sm"
                                                        disabled={validatingGroup === groupId}
                                                        aria-label="Valider toutes les occurrences futures"
                                                        title="Valider toutes les occurrences futures en attente"
                                                    >
                                                        {validatingGroup === groupId ? '...' : <><CheckCheck size={16} aria-hidden="true" />Valider tout</>}
                                                    </button>
                                                )}
                                                <button
                                                    onClick={() => handleDeleteGroup(groupId)}
                                                    className="btn btn-secondary btn-sm"
                                                    disabled={cancellingGroup === groupId}
                                                    aria-label="Annuler toutes les occurrences futures"
                                                    title="Annuler toutes les occurrences futures de cette récurrence"
                                                >
                                                    {cancellingGroup === groupId ? '...' : <><X size={16} aria-hidden="true" />Annuler tout</>}
                                                </button>
                                            </div>
                                        )}
                                    </div>

                                    {/* Actions individuelles */}
                                    <div className={styles.itemActions}>
                                        {canEdit && (
                                            <button
                                                onClick={() => handleOpenEdit(res)}
                                                className="btn btn-secondary btn-sm"
                                                aria-label="Modifier cette occurrence"
                                                title="Modifier cette occurrence"
                                            >
                                                <Pencil size={16} aria-hidden="true" />
                                                Modifier
                                            </button>
                                        )}
                                        {!readOnly && canValidate && isPending && (
                                            <button
                                                onClick={() => handleValidate(res.id)}
                                                className="btn btn-success btn-sm"
                                                disabled={validating === res.id}
                                                aria-label="Valider cette occurrence"
                                                title="Valider uniquement cette occurrence"
                                            >
                                                {validating === res.id ? '...' : <><Check size={16} aria-hidden="true" />Valider</>}
                                            </button>
                                        )}
                                        {canDelete && (
                                            <button
                                                onClick={() => handleDelete(res.id)}
                                                className={`icon-btn ${styles.deleteBtn}`}
                                                aria-label="Annuler cette occurrence"
                                                title="Annuler uniquement cette occurrence"
                                            >
                                                <X size={20} aria-hidden="true" />
                                            </button>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    {totalPages > 1 && (
                        <div className={styles.pagination}>
                            <Pagination
                                label="Pagination des réservations"
                                page={currentPage}
                                totalPages={totalPages}
                                onChange={setPage}
                                summary={`${upcomingReservations.length} réservations`}
                                compact
                            />
                        </div>
                    )}
                </>
            )}

            {/* Modal de création — formulaire partagé avec la réservation rapide */}
            {showModal && (
                <ReservationFormModal
                    vehicleId={vehicleId}
                    vehicleType={vehicleType}
                    currentUserEmail={currentUserEmail}
                    userRoles={userRoles}
                    onClose={() => setShowModal(false)}
                    onSuccess={({ recurrenceWarning: warning }) => {
                        setShowModal(false);
                        setRecurrenceWarning(warning);
                        fetchReservations();
                    }}
                />
            )}

            {/* Modal de modification */}
            {editingReservation && (
                <div className="modal-overlay" onClick={() => setEditingReservation(null)} style={{ zIndex: 1000 }}>
                    <div className="modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: 440 }}>
                        <h3 className="modal-title">Modifier la réservation</h3>
                        {editingReservation.recurrenceGroupId && (
                            <p className={styles.pendingNotice} style={{ marginBottom: 0 }}>
                                <RefreshCw className="icone-texte" aria-hidden="true" />
                                Cette occurrence fait partie d&apos;une réservation récurrente. Seule cette occurrence sera modifiée.
                            </p>
                        )}
                        <form onSubmit={handleEditSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginTop: '16px' }}>
                            {canManageDriver ? (
                                <div className={styles.formGroup}>
                                    <label>Chauffeur</label>
                                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                                        <div style={{ flex: 1 }}>
                                            <UserCombobox
                                                users={users}
                                                value={editDriverSelection}
                                                onChange={setEditDriverSelection}
                                                excludeEmail={currentUserEmail ?? undefined}
                                                defaultLabel="Moi-même"
                                                hideDefault={selfHidden}
                                            />
                                        </div>
                                        <button
                                            type="button"
                                            className={`${styles.quickChBtn} ${editDriverSelection === 'UNASSIGNED' ? styles.quickChBtnActive : ''}`}
                                            onClick={() => setEditDriverSelection(editDriverSelection === 'UNASSIGNED' ? '' : 'UNASSIGNED')}
                                            title={`Indiquer ${UNASSIGNED_DRIVER_NAME}`}
                                        >
                                            {UNASSIGNED_DRIVER_NAME}
                                        </button>
                                    </div>
                                    {editDriverSelection === 'UNASSIGNED' && (
                                        <p className={styles.pendingNotice} style={{ marginTop: 4 }}>
                                            Réservation configurée sans chauffeur désigné.
                                        </p>
                                    )}
                                </div>
                            ) : (
                                <div className={styles.formGroup}>
                                    <label>Chauffeur</label>
                                    <div className="form-input" style={{ background: 'var(--fond-sourd)', color: 'var(--gris)', cursor: 'not-allowed' }}>
                                        {editingReservation.userName}
                                    </div>
                                </div>
                            )}
                            <div className={styles.formRow}>
                                <div className={styles.formGroup}>
                                    <label>Date de début</label>
                                    <input type="date" required value={editStartDate} onChange={e => setEditStartDate(e.target.value)} className="form-input" />
                                </div>
                                <div className={styles.formGroup}>
                                    <label>Heure</label>
                                    <input type="time" required value={editStartTime} onChange={e => setEditStartTime(e.target.value)} className="form-input" />
                                </div>
                            </div>
                            <div className={styles.formRow}>
                                <div className={styles.formGroup}>
                                    <label>Date de fin</label>
                                    <input type="date" required value={editEndDate} onChange={e => setEditEndDate(e.target.value)} className="form-input" min={editStartDate} />
                                </div>
                                <div className={styles.formGroup}>
                                    <label>Heure</label>
                                    <input type="time" required value={editEndTime} onChange={e => setEditEndTime(e.target.value)} className="form-input" />
                                </div>
                            </div>
                            <div className={styles.formGroup}>
                                <label>Motif / Mission (Optionnel)</label>
                                <input type="text" value={editReason} onChange={e => setEditReason(e.target.value)} className="form-input" placeholder="Ex: Réserve pour une maraude" />
                            </div>
                            <div className={styles.formActions}>
                                <button type="button" className="btn btn-secondary" onClick={() => setEditingReservation(null)}>
                                    Annuler
                                </button>
                                <button type="submit" className="btn btn-primary" disabled={editingSubmitting || (selfHidden && !editDriverSelection)}>
                                    {editingSubmitting ? '...' : 'Enregistrer les modifications'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
