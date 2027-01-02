import { useState } from 'react';
import { CircleCheck, ClipboardCheck, Pencil, Route, UserRoundPlus } from 'lucide-react';
import { DesinfectionIcon } from '@/components/icons';
import { canManageVehicles } from '@/lib/roles';
import UserCombobox from '@/components/ui/UserCombobox';
import { formatDate } from './utils';
import type { Trip } from './types';
import styles from './banners.module.css';

interface ActiveTripBannerProps {
    activeTrip: Trip;
    userRoles: string[];
    currentUserEmail: string | null;
    users: { id: string; name: string; email: string; ulIds?: string[] }[];
    canCheckIn: boolean;
    mechanicalCheckDue?: boolean;
    mechanicalCheckDone?: boolean;
    onShowMechanicalCheck?: () => void;
    onShowDesinfPre: () => void;
    onEditCheckOut: (trip: Trip) => void;
    onCheckIn: () => void;
    onSecondDriverAdded: () => void;
    showToast: (message: string, type?: string) => void;
}

export default function ActiveTripBanner({
    activeTrip,
    userRoles,
    currentUserEmail,
    users,
    canCheckIn,
    mechanicalCheckDue = false,
    mechanicalCheckDone = false,
    onShowMechanicalCheck,
    onShowDesinfPre,
    onEditCheckOut,
    onCheckIn,
    onSecondDriverAdded,
    showToast,
}: ActiveTripBannerProps) {
    const [showAddSecondDriver, setShowAddSecondDriver] = useState(false);
    const [secondDriverId, setSecondDriverId] = useState('');
    const [submittingSecondDriver, setSubmittingSecondDriver] = useState(false);

    async function handleAddSecondDriver(e: React.FormEvent<HTMLFormElement>) {
        e.preventDefault();
        if (!secondDriverId) return;

        setSubmittingSecondDriver(true);
        const match = users.find(u => u.id === secondDriverId);
        if (!match) {
            alert('Utilisateur introuvable');
            setSubmittingSecondDriver(false);
            return;
        }

        try {
            const res = await fetch(`/api/trips/${activeTrip.id}/second-driver`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ secondDriverId: match.id }),
            });

            if (res.ok) {
                setShowAddSecondDriver(false);
                setSecondDriverId('');
                onSecondDriverAdded();
                showToast('2ème conducteur ajouté avec succès !');
            } else {
                const data = await res.json();
                alert(data.error || 'Erreur lors de l\'ajout du 2ème conducteur');
            }
        } catch (error) {
            console.error('Erreur:', error);
            alert('Erreur de connexion');
        } finally {
            setSubmittingSecondDriver(false);
        }
    }

    const canManage = canManageVehicles(userRoles);
    const showDesinf = activeTrip.missionType === 'Désinfection' && canManage;
    const showMechanicalCheckBtn = canCheckIn && mechanicalCheckDue && Boolean(onShowMechanicalCheck);
    const showSecondDriver = !activeTrip.secondDriverName && (currentUserEmail === activeTrip.driverEmail || canManage);
    const drivers = [activeTrip.driverName, activeTrip.secondDriverName].filter(Boolean).join(' & ');

    return (
        <div role="status" aria-live="polite" className={`alerte attente ${styles.banner}`}>
            <Route size={20} aria-hidden="true" />
            <div className={styles.content}>
                <div className={styles.text}>
                    <div className={styles.title}>{`En mission avec ${drivers}`}</div>
                    <div className={styles.meta}>
                        Depuis le {formatDate(activeTrip.checkOutAt)}
                        {' — '}{activeTrip.missionType}
                        {activeTrip.missionName && ` : ${activeTrip.missionName}`}
                    </div>

                    {(showDesinf || showMechanicalCheckBtn || mechanicalCheckDone || showSecondDriver || canManage) && (
                        <div className={styles.actions}>
                            {showMechanicalCheckBtn && onShowMechanicalCheck && (
                                <button className="btn btn-secondary btn-sm" onClick={onShowMechanicalCheck}>
                                    <ClipboardCheck size={16} aria-hidden="true" />
                                    Vérification mécanique
                                </button>
                            )}
                            {mechanicalCheckDone && (
                                <span className="btn btn-secondary btn-sm" style={{ cursor: 'default', opacity: 0.9 }}>
                                    <CircleCheck size={16} aria-hidden="true" />
                                    Vérif. mécanique effectuée
                                </span>
                            )}
                            {showDesinf && (
                                <button className="btn btn-secondary btn-sm" onClick={onShowDesinfPre}>
                                    {activeTrip.desinfResponsable
                                        ? <CircleCheck size={16} aria-hidden="true" />
                                        : <DesinfectionIcon size={16} aria-hidden="true" />}
                                    {activeTrip.desinfResponsable ? 'Infos désinf. saisies' : 'Saisir infos désinf.'}
                                </button>
                            )}
                            {showSecondDriver && (!showAddSecondDriver ? (
                                <button className="btn btn-secondary btn-sm" onClick={() => setShowAddSecondDriver(true)}>
                                    <UserRoundPlus size={16} aria-hidden="true" />
                                    Ajouter 2nd cond.
                                </button>
                            ) : (
                                <form onSubmit={handleAddSecondDriver} className={styles.driverForm}>
                                    <div className={styles.driverPicker}>
                                        <UserCombobox
                                            users={users}
                                            value={secondDriverId}
                                            onChange={setSecondDriverId}
                                            hideDefault
                                            emptyLabel="Sélectionner un utilisateur..."
                                        />
                                    </div>
                                    <button type="submit" className="btn btn-success btn-sm" disabled={submittingSecondDriver || !secondDriverId}>
                                        {submittingSecondDriver ? '...' : 'Valider'}
                                    </button>
                                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowAddSecondDriver(false)}>
                                        Annuler
                                    </button>
                                </form>
                            ))}
                            {canManage && (
                                <button className="btn btn-secondary btn-sm" onClick={() => onEditCheckOut(activeTrip)}>
                                    <Pencil size={16} aria-hidden="true" />
                                    Modifier la prise
                                </button>
                            )}
                        </div>
                    )}
                </div>
                <button
                    className={`btn btn-success ${!canCheckIn ? 'disabled' : ''}`}
                    onClick={() => { if (canCheckIn) onCheckIn(); }}
                    disabled={!canCheckIn}
                    title={!canCheckIn ? "Seul l'emprunteur ou un admin peut rendre ce véhicule" : ""}
                >
                    <CircleCheck size={16} aria-hidden="true" />
                    Rendre
                </button>
            </div>
        </div>
    );
}
