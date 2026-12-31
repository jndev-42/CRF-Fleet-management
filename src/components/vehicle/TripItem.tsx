import React, { useState } from 'react';
import { Camera, CameraOff, ChevronDown, ChevronUp, CircleCheck, ClipboardCheck, Hourglass, Pencil, Route, Siren, Trash2 } from 'lucide-react';
import StatusBadge from '@/components/ui/StatusBadge';
import MechanicalCheckDetails, { mechanicalCheckBadgeProps } from '@/components/vehicle/MechanicalCheckDetails';
import { Trip, Vehicle } from '@/app/vehicles/[id]/types';
import { formatDate } from '@/app/vehicles/[id]/utils';
import { canManageVehicles } from '@/lib/roles';
import { isR2Ref } from '@/lib/media/refs';
import { displayDesinfType, desinfTypeLabel, NO_DESINF } from '@/lib/desinfOnReturn';
import { desinfBadge } from './desinfBadge';
import styles from './TripItem.module.css';

/** Relevé Renault pas encore confirmé. */
function PendingValidation() {
    return (
        <span title="Validation des données auprès de Renault en cours..." className={styles.pending}>
            <Hourglass size={12} aria-hidden="true" />
            Vérification...
        </span>
    );
}

interface TripItemProps {
    trip: Trip;
    vehicle: Vehicle;
    userRoles: string[];
    onDelete: (tripId: string) => Promise<void>;
    onViewPhotos: (folderId: string) => void;
    onEditCheckOut?: (trip: Trip) => void;
}

/**
 * Renders a single trip log detailing checkout and check-in times, mileage, fuel, and incident reports.
 */
export default function TripItem({ trip, vehicle, userRoles, onDelete, onViewPhotos, onEditCheckOut }: TripItemProps) {
    const [showMechanicalCheck, setShowMechanicalCheck] = useState(false);
    const isAdmin = canManageVehicles(userRoles);
    // Trajet rendu seulement : mission « Désinfection » affichée « trimestrielle » ; « aucune » = retour sans désinfection.
    const desinfType = trip.checkInAt ? displayDesinfType(trip.missionType, trip.desinfType) : null;
    const desinf = desinfType ? { ...desinfBadge(desinfType), label: desinfTypeLabel(desinfType) } : null;
    const mechBadge = trip.mechanicalCheck ? mechanicalCheckBadgeProps(trip.mechanicalCheck) : null;
    return (
        <div className={`trip-item ${!trip.checkInAt ? 'active' : ''}`}>
            <div className={styles.head}>
                <div className={styles.identity}>
                    <div className={styles.driver}>{[trip.driverName, trip.secondDriverName].filter(Boolean).join(' & ')}</div>
                    <div className={styles.mission}>{trip.missionType}{trip.missionName ? ` — ${trip.missionName}` : ''}</div>
                    {trip.missionLeadName && <div className={styles.lead}>Responsable : {trip.missionLeadName}</div>}
                </div>
                {isAdmin && (
                    <div className={styles.actions}>
                        {!trip.checkInAt && onEditCheckOut && (
                            <button
                                className="icon-btn"
                                title="Modifier les informations de la prise du véhicule"
                                aria-label="Modifier les informations de la prise du véhicule"
                                onClick={() => onEditCheckOut(trip)}
                            >
                                <Pencil size={18} aria-hidden="true" />
                            </button>
                        )}
                        <button
                            className="icon-btn"
                            title="Supprimer cette sortie"
                            aria-label="Supprimer cette sortie"
                            onClick={() => onDelete(trip.id)}
                        >
                            <Trash2 size={18} aria-hidden="true" />
                        </button>
                    </div>
                )}
            </div>

            <div className={styles.badges}>
                <StatusBadge tone={trip.checkInAt ? 'succes' : 'attente'} icon={trip.checkInAt ? CircleCheck : Route}>
                    {trip.checkInAt ? 'Terminé' : 'En cours'}
                </StatusBadge>
                {desinf && <StatusBadge tone={desinf.tone} icon={desinf.icon}>{desinfType === NO_DESINF ? desinf.label : `Désinf. : ${desinf.label}`}</StatusBadge>}
                {mechBadge && <StatusBadge tone={mechBadge.tone} icon={mechBadge.icon}>{mechBadge.label}</StatusBadge>}
                {trip.photosSkipped && <StatusBadge tone="neutre" icon={CameraOff}>Départ sans photo</StatusBadge>}
                {trip.photosSkippedIn && <StatusBadge tone="neutre" icon={CameraOff}>Retour sans photo</StatusBadge>}
            </div>

            <div className={styles.facts}>
                <div className="trip-detail-item">
                    <span className="trip-detail-label">Départ</span>
                    <span className="trip-detail-value">{formatDate(trip.checkOutAt)}</span>
                </div>
                <div className="trip-detail-item">
                    <span className="trip-detail-label">Retour</span>
                    <span className="trip-detail-value">
                        {trip.checkInAt ? formatDate(trip.checkInAt) : '—'}
                    </span>
                </div>
                <div className="trip-detail-item">
                    <span className="trip-detail-label">Km départ</span>
                    <span className="trip-detail-value">{trip.mileageOut.toLocaleString('fr-FR')} km</span>
                </div>
                <div className="trip-detail-item">
                    <span className="trip-detail-label">Km retour</span>
                    <span className="trip-detail-value">
                        {trip.mileageIn ? (
                            <>
                                {trip.mileageIn.toLocaleString('fr-FR')} km
                                {trip.renaultDataValidated === 0 && trip.checkInAt && <PendingValidation />}
                            </>
                        ) : '—'}
                    </span>
                </div>
                <div className="trip-detail-item">
                    <span className="trip-detail-label">{vehicle.fuelType === 'Électrique' ? 'Batterie' : (vehicle.fuelType === 'Diesel' ? 'Diesel' : 'Essence')} départ</span>
                    <span className="trip-detail-value">{trip.fuelOut}%</span>
                </div>
                <div className="trip-detail-item">
                    <span className="trip-detail-label">{vehicle.fuelType === 'Électrique' ? 'Batterie' : (vehicle.fuelType === 'Diesel' ? 'Diesel' : 'Essence')} retour</span>
                    <span className="trip-detail-value">
                        {trip.fuelIn !== null ? (
                            <>
                                {trip.fuelIn}%
                                {trip.renaultDataValidated === 0 && trip.checkInAt && <PendingValidation />}
                            </>
                        ) : '—'}
                    </span>
                </div>
                <div className="trip-detail-item">
                    <span className="trip-detail-label">État départ</span>
                    <span className="trip-detail-value">{trip.conditionOut}</span>
                </div>
                <div className="trip-detail-item">
                    <span className="trip-detail-label">État retour</span>
                    <span className="trip-detail-value">{trip.conditionIn || '—'}</span>
                </div>
                <div className="trip-detail-item">
                    <span className="trip-detail-label">Propreté départ</span>
                    <span className="trip-detail-value">{trip.cleanlinessOut || '—'}</span>
                </div>
                <div className="trip-detail-item">
                    <span className="trip-detail-label">Propreté retour</span>
                    <span className="trip-detail-value">{trip.cleanlinessIn || '—'}</span>
                </div>
                {(desinf || trip.desinfLotNumber) && (
                    <div className="trip-detail-item">
                        <span className="trip-detail-label">Désinfection</span>
                        <span className="trip-detail-value">
                            <span>{desinf ? desinf.label : 'Effectuée'}</span>
                            {trip.desinfLotNumber ? ` (Lot ${trip.desinfLotNumber})` : ''}
                        </span>
                    </div>
                )}
            </div>


            {trip.incident && (
                <div className={`alerte danger ${styles.incident}`}>
                    <Siren size={18} aria-hidden="true" />
                    <div><strong>Incident :</strong> {trip.incident}</div>
                </div>
            )}

            {(trip.commentsOut || trip.commentsIn) && (
                <div className={styles.comments}>
                    {trip.commentsOut && <div><strong>Avant :</strong> {trip.commentsOut}</div>}
                    {trip.commentsIn && <div><strong>Après :</strong> {trip.commentsIn}</div>}
                </div>
            )}

            {trip.parkingPhoto && (
                // eslint-disable-next-line @next/next/no-img-element -- legacy data URL from upload; not a static asset, cannot be optimized by next/image
                <img src={trip.parkingPhoto} alt="Photo stationnement" className={styles.photo} />
            )}

            {/* Référence non R2 (id Drive résiduel) : aucune photo. */}
            {isR2Ref(trip.driveFolderId) && (
                <button
                    className={`btn btn-secondary btn-sm ${styles.photosBtn}`}
                    onClick={() => onViewPhotos(trip.driveFolderId as string)}
                >
                    <Camera size={16} aria-hidden="true" />
                    Voir les photos
                </button>
            )}

            {trip.mechanicalCheck && (
                <div style={{ marginTop: 10 }}>
                    <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        aria-expanded={showMechanicalCheck}
                        onClick={() => setShowMechanicalCheck(v => !v)}
                    >
                        <ClipboardCheck size={16} aria-hidden="true" />
                        {showMechanicalCheck ? 'Masquer la vérif. mécanique' : 'Voir la vérif. mécanique'}
                        {showMechanicalCheck ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}
                    </button>
                    {showMechanicalCheck && (
                        <div style={{ marginTop: 10 }}>
                            <MechanicalCheckDetails check={trip.mechanicalCheck} />
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
