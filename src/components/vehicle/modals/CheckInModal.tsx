import React, { useState, useEffect, useRef } from 'react';
import { CircleCheck, ClipboardCheck, Info, Siren, TriangleAlert, Wifi, X } from 'lucide-react';
import { DesinfectionIcon } from '@/components/icons';
import { Trip, Vehicle } from '@/app/vehicles/[id]/types';
import { isVehicleConnected, formatDate } from '@/app/vehicles/[id]/utils';
import { useUL } from '@/lib/contexts/ULContext';
import FuelBar, { fuelTone } from '@/components/vehicle/FuelBar';
import { DEFAULT_MIN_FUEL_RETURN_PERCENT, fuelThresholdLabel } from '@/lib/maintenanceUtils';
import ChecklistItems from '../ChecklistItems';
import MechanicalCheckForm, {
    createInitialMechanicalCheckFormValue,
    toCheckInMechanicalCheckPayload,
    validateMechanicalCheckFormValue,
    type MechanicalCheckFormValue,
} from '@/components/vehicle/MechanicalCheckForm';
import UserCombobox from '@/components/ui/UserCombobox';
import PhotoPicker from '@/components/ui/PhotoPicker';
import StatusBadge from '@/components/ui/StatusBadge';
import IncidentReportModal from './IncidentReportModal';
import PhotosRequiredModal from './PhotosRequiredModal';
import MarineApprovedOverlay from '@/components/ui/MarineApprovedOverlay';
import styles from './modals.module.css';
import { uploadMediaSafely } from '@/lib/imageCompression';
import { useEscapeKey } from '@/lib/hooks/useEscapeKey';
import MileageAnomalyModal from '@/components/ui/MileageAnomalyModal';
import CompletedMaintenanceFields, {
    EMPTY_COMPLETED_MAINTENANCE,
    completedMaintenancePayload,
} from '../CompletedMaintenanceFields';
import { MAINTENANCE_MISSION_TYPE, isVpspVehicleType } from '@/lib/mission-types';
import DesinfLevelsHelp from '@/components/vehicle/DesinfLevelsHelp';
import { requiresDesinfOnReturn, desinfTypeLabel, DESINF_RETURN_CHOICES, NO_DESINF } from '@/lib/desinfOnReturn';
import {
    MAX_KM_PER_DAY,
    checkMileageAnomaly,
    elapsedDays,
    formatElapsed,
    negativeMileageMessage,
} from '@/lib/utils/mileageAnomaly';

interface CheckInModalProps {
    vehicle: Vehicle;
    trip: Trip;
    onClose: () => void;
    /** Called after the API request completes successfully */
    onSuccess: () => void;
    /** Called after the API request completes successfully (triggers data refetch) */
    onRefetch?: () => void;
    /** Pre-filled disinfection responsable ID (from DesinfPreCheckinModal) */
    initialDesinfResponsableId?: string;
    /** Pre-filled disinfection lot number (from DesinfPreCheckinModal) */
    initialDesinfLotNumber?: string;
    /** UL ID of the current user — animation only shown for Paris 18 */
    currentUserUlId?: string;
}

/**
 * Modal shown when a user is returning a vehicle.
 * Collects returning mileage, condition, issues, and photos.
 */
export default function CheckInModal({ vehicle, trip, onClose, onSuccess, onRefetch, initialDesinfResponsableId = '', initialDesinfLotNumber = '', currentUserUlId }: CheckInModalProps) {
    const { activeUL } = useUL();
    const [form, setForm] = useState<{
        mileageIn: number | '';
        fuelIn: number;
        parkingInSelection: string;
        parkingInCustom: string;
        conditionIn: string;
        cleanlinessIn: string;
        incident: string;
        commentsIn: string;
    }>({
        mileageIn: vehicle.mileage,
        fuelIn: vehicle.fuelLevel,
        parkingInSelection: 'Autre',
        parkingInCustom: trip.parkingOut || '',
        conditionIn: trip.conditionOut || 'Bon état',
        cleanlinessIn: trip.cleanlinessOut || 'Propre',
        incident: '',
        commentsIn: '',
    });

    const [defaultParkingSpots, setDefaultParkingSpots] = useState<string[]>([]);

    useEffect(() => {
        fetch('/api/ul')
            .then(r => { if (!r.ok) throw new Error(`Erreur HTTP ${r.status}`); return r.json(); })
            .then(ulData => {
                const targetUlId = currentUserUlId || activeUL?.id || vehicle.ulId;
                const uls: Array<{ id: string; defaultParkingSpots?: string[] }> = ulData?.uls || [];
                
                let spots: string[] = [];
                if (targetUlId) {
                    const activeUl = uls.find(u => u.id === targetUlId);
                    if (activeUl?.defaultParkingSpots) {
                        spots = activeUl.defaultParkingSpots;
                    }
                }

                setDefaultParkingSpots(spots);
                setForm(f => {
                    const currentSpot = trip.parkingOut || vehicle.parkingSpot;
                    if (currentSpot) {
                        const match = spots.find(s => s === currentSpot);
                        if (match) {
                            return { ...f, parkingInSelection: match, parkingInCustom: '' };
                        } else {
                            return { ...f, parkingInSelection: 'Autre', parkingInCustom: currentSpot };
                        }
                    }
                    return { ...f, parkingInSelection: spots[0] || 'Autre' };
                });
            })
            .catch(console.error);
    }, [vehicle.ulId, currentUserUlId, activeUL?.id, trip.parkingOut, vehicle.parkingSpot]);

    const [checklistIn, setChecklistIn] = useState<Record<string, boolean>>({});
    const [submitting, setSubmitting] = useState(false);
    const [photos, setPhotos] = useState<File[]>([]);
    const [desinfResponsableId, setDesinfResponsableId] = useState(initialDesinfResponsableId);
    const [desinfLotNumber, setDesinfLotNumber] = useState(initialDesinfLotNumber);
    const [desinfType, setDesinfType] = useState('');
    const [users, setUsers] = useState<{ id: string; name: string | null; email: string }[]>([]);
    // Booléen hissé hors de l'effet : `isVehicleConnected(vehicle)` y lirait l'objet `vehicle`
    // entier, que `exhaustive-deps` exigerait alors en dépendance — l'effet se rejouerait à
    // chaque nouvelle identité de `vehicle`. Une primitive garde les dépendances granulaires.
    const connected = isVehicleConnected(vehicle);
    const [loadingRenault, setLoadingRenault] = useState(connected);
    const [renaultError, setRenaultError] = useState(false);
    const [manualEntry, setManualEntry] = useState(!connected);
    const [showIncidentReport, setShowIncidentReport] = useState(false);
    const [showSuccessAnimation, setShowSuccessAnimation] = useState(false);
    const [mileageConfirm, setMileageConfirm] =
        useState<{ delta: number; maxKm: number; durationLabel: string } | null>(null);
    const showMileageConfirm = mileageConfirm !== null;
    // UL à photos obligatoires : sans photo, une fenêtre propose d'en prendre ou de continuer (dérogation tracée).
    const photosRequired = vehicle.checkoutPhotosRequired === true;
    const [showPhotosRequired, setShowPhotosRequired] = useState(false);
    const [highlightPhotos, setHighlightPhotos] = useState(false);
    const photosRef = useRef<HTMLDivElement>(null);
    /** Décision « Continuer sans photo », conservée jusqu'à l'envoi (la fenêtre d'anomalie km peut s'intercaler). */
    const photosSkippedRef = useRef(false);
    /** Dossier Drive déjà créé : évite de ré-uploader les photos au rejeu après un 400. */
    const uploadedFolderIdRef = useRef<string | undefined>(undefined);
    /** Anti-boucle : un second MILEAGE_CONFIRM_REQUIRED après confirmation affiche l'erreur brute. */
    const confirmSentRef = useRef(false);

    // Le hook pose son listener sur window : sans `enabled`, un seul Escape exécuterait
    // à la fois la fermeture de la modale imbriquée et celle du check-in (perte de saisie).
    useEscapeKey(onClose, !showMileageConfirm && !showIncidentReport && !showPhotosRequired);

    // form.mileageIn est typé `number | ''` : sans le garde typeof, un champ vidé
    // coercerait à 0 et produirait un faux 'negative' bloquant.
    const mileageAnomaly = manualEntry && typeof form.mileageIn === 'number'
        ? checkMileageAnomaly(form.mileageIn, trip.mileageOut, trip.checkOutAt)
        : null;

    const isDesinf = trip.missionType === 'Désinfection';
    const isMaintenanceTrip = trip.missionType === MAINTENANCE_MISSION_TYPE;
    const pollutionTracking = !!vehicle.pollutionTracking;
    const [completedMaintenance, setCompletedMaintenance] = useState(EMPTY_COMPLETED_MAINTENANCE);
    // Lot + type à chaque retour : non-VPSP avec desinfTracking, VPSP avec desinfOnReturn (jamais sur une mission Désinfection).
    const hasDesinfTracking = requiresDesinfOnReturn(vehicle, trip.missionType);
    // « Pas de désinf » : ni lot ni responsable, rien dans l'historique des désinfections.
    const noDesinf = desinfType === NO_DESINF;
    // Vérification mécanique mensuelle : déjà effectuée sur la sortie, ou due au retour.
    const mechanicalCheckAlreadyDone = trip.mechanicalCheck?.status === 'COMPLETED';
    const mechanicalCheckDue = vehicle.mechanicalCheckStatus?.due === true && !mechanicalCheckAlreadyDone;
    const [mechanicalCheckForm, setMechanicalCheckForm] = useState<MechanicalCheckFormValue>(createInitialMechanicalCheckFormValue);
    const [mechanicalCheckError, setMechanicalCheckError] = useState<string | null>(null);

    useEffect(() => {
        if (!isDesinf && !hasDesinfTracking) return;
        // Route dédiée : `GET /api/users` est réservé aux gestionnaires, un chauffeur y
        // recevait un 403 — liste vide, et retour d'une désinfection impossible.
        fetch(`/api/vehicles/${encodeURIComponent(vehicle.id)}/desinf-responsables`)
            .then(res => { if (!res.ok) throw new Error(`Erreur HTTP ${res.status}`); return res.json(); })
            .then(data => { if (data.users) setUsers(data.users); })
            .catch(console.error);
    }, [isDesinf, hasDesinfTracking, vehicle.id]);

    useEffect(() => {
        // Un véhicule CONNECTED porte toujours son VIN (écrit par le flux de connexion),
        // mais le garde explicite évite une URL `/api/renault/null` si la donnée diverge.
        if (connected && vehicle.vin) {
            fetch(`/api/renault/${encodeURIComponent(vehicle.vin)}`)
                .then(r => { if (!r.ok) throw new Error(`Erreur HTTP ${r.status}`); return r.json(); })
                .then(rData => {
                    if (rData.error) {
                        setRenaultError(true);
                        setManualEntry(true);
                    } else {
                        if (rData.totalMileage !== null) setForm(f => ({ ...f, mileageIn: rData.totalMileage }));
                        if (vehicle.fuelType === 'Électrique') {
                            if (rData.batteryLevel !== null) setForm(f => ({ ...f, fuelIn: rData.batteryLevel }));
                        } else if (rData.fuelQuantity !== null) {
                            const fuelPct = Math.min(Math.round((rData.fuelQuantity / (vehicle.maxFuelCapacity ?? 50)) * 100), 100);
                            setForm(f => ({ ...f, fuelIn: fuelPct }));
                        }
                    }
                })
                .catch(() => {
                    setRenaultError(true);
                    setManualEntry(true);
                })
                .finally(() => setLoadingRenault(false));
        }
    }, [connected, vehicle.vin, vehicle.fuelType, vehicle.maxFuelCapacity]);

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();

        if (isDesinf && (!desinfResponsableId || !desinfLotNumber.trim())) {
            alert('Le responsable de la désinfection et le numéro de lot sont obligatoires.');
            return;
        }

        if (hasDesinfTracking && (!desinfType || (!noDesinf && !desinfLotNumber.trim()))) {
            alert('Le numéro de lot et le type de désinfection sont obligatoires.');
            return;
        }

        if (mechanicalCheckDue) {
            const mechErr = validateMechanicalCheckFormValue(mechanicalCheckForm, true);
            if (mechErr) {
                setMechanicalCheckError(mechErr);
                return;
            }
            setMechanicalCheckError(null);
        }

        // Fenêtre photos AVANT toute écriture et avant la fenêtre d'anomalie km : une seule fenêtre à la fois.
        if (photosRequired && photos.length === 0) {
            setShowPhotosRequired(true);
            return;
        }

        await continueAfterPhotos(false);
    }

    function handleTakePhotos() {
        setShowPhotosRequired(false);
        setHighlightPhotos(true);
        photosRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    }

    function handleContinueWithoutPhotos() {
        setShowPhotosRequired(false);
        void continueAfterPhotos(true);
    }

    async function continueAfterPhotos(photosSkipped: boolean) {
        photosSkippedRef.current = photosSkipped;

        // Ouverture de la modale AVANT setSubmitting et AVANT l'upload Drive : sinon les photos
        // partiraient alors que l'utilisateur peut encore cliquer « Corriger ».
        if (mileageAnomaly === 'excessive') {
            setMileageConfirm({
                delta: (form.mileageIn as number) - trip.mileageOut,
                maxKm: MAX_KM_PER_DAY * elapsedDays(trip.checkOutAt),
                durationLabel: formatElapsed(trip.checkOutAt),
            });
            return;
        }

        await doSubmit(false);
    }

    async function doSubmit(confirmed: boolean) {
        if (confirmed) confirmSentRef.current = true;
        setSubmitting(true);

        try {
            const finalParkingIn = form.parkingInSelection === 'Autre'
                ? form.parkingInCustom
                : form.parkingInSelection;

            // L'upload a pu avoir lieu avant un 400 : on ne le rejoue pas.
            if (photos.length > 0 && !uploadedFolderIdRef.current) {
                // Sous le dossier de l'emprunt (`{préfixe}/rendu/`) s'il existe.
                const uploadResult = await uploadMediaSafely({
                    files: photos,
                    type: 'trip-photos',
                    vehicleId: vehicle.id,
                    stage: 'rendu',
                    tripId: trip.id,
                    existingFolderId: trip.driveFolderId || null,
                });

                if (!uploadResult.success) {
                    alert(uploadResult.error || 'Erreur lors de l\'upload des photos.');
                    setSubmitting(false);
                    return;
                }

                uploadedFolderIdRef.current = uploadResult.folderId;
            }
            const driveFolderId = uploadedFolderIdRef.current;

            const desinfResponsableUser = users.find(u => u.id === desinfResponsableId);
            const desinfResponsableName = desinfResponsableUser?.name || desinfResponsableUser?.email || undefined;

            const res = await fetch(`/api/trips/${trip.id}/checkin`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    mileageIn: manualEntry ? form.mileageIn : undefined,
                    fuelIn: manualEntry ? form.fuelIn : undefined,
                    parkingIn: finalParkingIn,
                    conditionIn: form.conditionIn,
                    cleanlinessIn: form.cleanlinessIn,
                    incident: form.incident,
                    commentsIn: form.commentsIn,
                    checklistIn: Object.keys(checklistIn).length > 0 ? checklistIn : undefined,
                    confirmMileageAnomaly: confirmed ? true : undefined,
                    driveFolderId,
                    // UL à photos obligatoires : un retour sans dossier de photos (aucune, ou envoi sans résultat) reste tracé.
                    photosSkipped: (photosSkippedRef.current || (photosRequired && !driveFolderId)) || undefined,
                    desinfResponsable: isDesinf ? desinfResponsableName : undefined,
                    desinfLotNumber: isDesinf ? desinfLotNumber.trim() : (hasDesinfTracking && !noDesinf ? desinfLotNumber.trim() : undefined),
                    desinfType: isDesinf ? undefined : (hasDesinfTracking ? desinfType : undefined),
                    completedMaintenance: isMaintenanceTrip
                        ? completedMaintenancePayload(completedMaintenance, pollutionTracking)
                        : undefined,
                    mechanicalCheck: mechanicalCheckDue
                        ? toCheckInMechanicalCheckPayload(mechanicalCheckForm)
                        : undefined,
                }),
            });

            if (res.ok) {
                // API completed successfully — show success animation only for Paris 18
                if (currentUserUlId === 'ul-paris-18') {
                    setShowSuccessAnimation(true);
                } else {
                    onSuccess();
                    onRefetch?.();
                }
            } else {
                const errorData = await res.json().catch(() => ({}));
                // Divergence d'horloge front/serveur : la modale est peuplée EXCLUSIVEMENT
                // depuis les valeurs que le serveur a réellement appliquées, jamais par recalcul local.
                if (errorData.code === 'MILEAGE_CONFIRM_REQUIRED' && !confirmSentRef.current) {
                    setMileageConfirm({
                        delta: errorData.delta,
                        maxKm: errorData.maxKm,
                        durationLabel: errorData.durationLabel,
                    });
                    setSubmitting(false);
                    return;
                }
                alert(errorData.error || 'Erreur lors du retour du véhicule');
                setSubmitting(false);
            }
        } catch (error) {
            console.error('Erreur de connexion lors du check-in:', error);
            alert('Erreur de connexion');
            setSubmitting(false);
        }
    }

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div
                className="modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="modal-checkin-title"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="modal-header">
                    <h2 id="modal-checkin-title" className="modal-title">{`Rendre ${vehicle.name}`}</h2>
                    <button className="modal-close" onClick={onClose} aria-label="Fermer la modale"><X size={20} aria-hidden="true" /></button>
                </div>
                <form onSubmit={handleSubmit}>
                    <div className={`modal-body ${styles.corps}`}>
                        <dl className={styles.faits}>
                            <div>
                                <dt>Chauffeur</dt>
                                <dd>{trip.driverName}</dd>
                            </div>
                            <div>
                                <dt>Départ</dt>
                                <dd>{formatDate(trip.checkOutAt)}</dd>
                            </div>
                            <div>
                                <dt>Mission</dt>
                                <dd>{`${trip.missionType}${trip.missionName ? ` — ${trip.missionName}` : ''}`}</dd>
                            </div>
                            <div>
                                <dt>Km au départ</dt>
                                <dd>{trip.mileageOut.toLocaleString('fr-FR')} km</dd>
                            </div>
                        </dl>

                        <section className={styles.section}>
                            <h3 className={styles.sectionTitre}>Relevé au retour</h3>
                            <div className="form-row">
                                {(manualEntry || !connected) && (
                                    <div className="form-group">
                                        <label className="form-label" htmlFor="checkin-mileage">
                                            Kilométrage actuel *
                                            {loadingRenault && <span className={styles.precision}>Chargement...</span>}
                                            {connected && !loadingRenault && !renaultError && <StatusBadge tone="succes" icon={Wifi} className={styles.etatConnexion}>Connecté</StatusBadge>}
                                            {renaultError && <StatusBadge tone="danger" icon={TriangleAlert} className={styles.etatConnexion}>Renault injoignable</StatusBadge>}
                                        </label>
                                        <input
                                            id="checkin-mileage"
                                            className="form-input"
                                            type="number"
                                            min={trip.mileageOut}
                                            value={form.mileageIn}
                                            onChange={(e) => {
                                                // Nouvelle valeur = nouvelle décision : la confirmation
                                                // précédente ne doit pas court-circuiter la modale.
                                                confirmSentRef.current = false;
                                                setForm({ ...form, mileageIn: e.target.value === '' ? '' : Number(e.target.value) });
                                            }}
                                            style={mileageAnomaly === 'negative' ? { borderColor: 'var(--danger-texte)' } : undefined}
                                            aria-invalid={mileageAnomaly === 'negative' ? true : undefined}
                                            required
                                        />
                                        {mileageAnomaly === 'negative' ? (
                                            <div className="form-hint" style={{ color: 'var(--danger-texte)' }}>
                                                {negativeMileageMessage(trip.mileageOut)}
                                            </div>
                                        ) : (
                                            <div className="form-hint">
                                                Min: {trip.mileageOut.toLocaleString('fr-FR')} km
                                            </div>
                                        )}
                                    </div>
                                )}
                                <div className="form-group">
                                    <label className="form-label" htmlFor="checkin-parking">Place de stationnement</label>
                                    <select
                                        id="checkin-parking"
                                        className="form-select"
                                        value={form.parkingInSelection}
                                        onChange={(e) => setForm({ ...form, parkingInSelection: e.target.value })}
                                    >
                                        {defaultParkingSpots.map(spot => (
                                            <option key={spot} value={spot}>{spot}</option>
                                        ))}
                                        <option value="Autre">Autre</option>
                                    </select>
                                    {form.parkingInSelection === 'Autre' && (
                                        <input
                                            className={`form-input ${styles.champSuivant}`}
                                            placeholder="Précisez la place..."
                                            value={form.parkingInCustom}
                                            onChange={(e) => setForm({ ...form, parkingInCustom: e.target.value })}
                                            required
                                        />
                                    )}
                                </div>
                            </div>

                            {/* Essence */}
                            {(manualEntry || !connected) && (
                                <div className="form-group">
                                    <label className="form-label" htmlFor="checkin-fuel">{vehicle.fuelType === 'Électrique' ? 'Niveau de batterie *' : (vehicle.fuelType === 'Diesel' ? 'Niveau de diesel *' : 'Niveau d\'essence *')} : {form.fuelIn}%</label>
                                    <input
                                        id="checkin-fuel"
                                        type="range"
                                        className={`fuel-slider ${fuelTone(form.fuelIn)}`}
                                        min={0}
                                        max={100}
                                        value={form.fuelIn}
                                        onChange={(e) => setForm({ ...form, fuelIn: Number(e.target.value) })}
                                        aria-label={vehicle.fuelType === 'Électrique' ? 'Niveau de batterie' : 'Niveau de carburant'}
                                        aria-valuemin={0}
                                        aria-valuemax={100}
                                        aria-valuenow={form.fuelIn}
                                    />
                                    <FuelBar level={form.fuelIn} electric={vehicle.fuelType === 'Électrique'} style={{ marginTop: 8 }} />
                                    {vehicle.fuelType !== 'Électrique' && (
                                        <div className="form-hint">
                                            En dessous de {fuelThresholdLabel(vehicle.minFuelReturnPercent ?? DEFAULT_MIN_FUEL_RETURN_PERCENT)}, le plein doit être fait avant le retour sinon le signaler
                                        </div>
                                    )}
                                </div>
                            )}

                            {connected && (
                                <div className="form-group">
                                    <label className={styles.case}>
                                        <input
                                            type="checkbox"
                                            checked={manualEntry}
                                            onChange={e => setManualEntry(e.target.checked)}
                                        />
                                        <span>{renaultError ? 'Renault injoignable : Saisie manuelle obligatoire' : 'Saisir manuellement le kilométrage/carburant'}</span>
                                    </label>
                                    {!manualEntry && !renaultError && (
                                        <div className="form-hint">
                                            <Info className="icone-texte" aria-hidden="true" />
                                            Les données remontent automatiquement depuis le véhicule.
                                        </div>
                                    )}
                                </div>
                            )}
                        </section>

                        <section className={styles.section}>
                            <h3 className={styles.sectionTitre}>État du véhicule</h3>
                            <div className="form-row">
                                <div className="form-group">
                                    <label className="form-label" htmlFor="checkin-condition">État du véhicule au retour *</label>
                                    <select
                                        id="checkin-condition"
                                        className="form-select"
                                        value={form.conditionIn}
                                        onChange={(e) => setForm({ ...form, conditionIn: e.target.value })}
                                    >
                                        <option value="Bon état">Bon état</option>
                                        <option value="Correct">Correct</option>
                                        <option value="Dégradé">Dégradé</option>
                                        <option value="Problème signalé">Problème à signaler</option>
                                    </select>
                                </div>
                                <div className="form-group">
                                    <label className="form-label" htmlFor="checkin-cleanliness">Propreté du véhicule</label>
                                    <select
                                        id="checkin-cleanliness"
                                        className="form-select"
                                        value={form.cleanlinessIn}
                                        onChange={(e) => setForm({ ...form, cleanlinessIn: e.target.value })}
                                    >
                                        <option value="Propre">Propre</option>
                                        <option value="Correct">Correct</option>
                                        <option value="Sale">Sale</option>
                                        <option value="Très sale">Très sale</option>
                                    </select>
                                </div>
                            </div>

                            {/* Checklists */}
                            <div className="form-group">
                                <ChecklistItems
                                    vehicleId={vehicle.id}
                                    type="checkin"
                                    responses={checklistIn}
                                    onChange={setChecklistIn}
                                />
                            </div>
                        </section>

                        {mechanicalCheckAlreadyDone && (
                            <div className="alerte succes" role="status">
                                <CircleCheck size={18} aria-hidden="true" />
                                <span>Vérification mécanique mensuelle déjà effectuée pour cette sortie.</span>
                            </div>
                        )}

                        {mechanicalCheckDue && (
                            <section className={styles.section}>
                                <h3 className={styles.sectionTitre}>
                                    <ClipboardCheck size={18} aria-hidden="true" />
                                    Vérification mécanique mensuelle *
                                </h3>
                                {mechanicalCheckError && (
                                    <div className="alerte danger" role="alert" style={{ marginBottom: 10 }}>
                                        <TriangleAlert size={16} aria-hidden="true" />
                                        <span>{mechanicalCheckError}</span>
                                    </div>
                                )}
                                <MechanicalCheckForm
                                    value={mechanicalCheckForm}
                                    onChange={next => {
                                        setMechanicalCheckForm(next);
                                        if (mechanicalCheckError) setMechanicalCheckError(null);
                                    }}
                                    allowSkip
                                    disabled={submitting}
                                    idPrefix="checkin-mech"
                                />
                            </section>
                        )}

                        {isMaintenanceTrip && (
                            <CompletedMaintenanceFields
                                value={completedMaintenance}
                                onChange={setCompletedMaintenance}
                                pollutionTracking={pollutionTracking}
                                idPrefix="checkin-maintenance"
                            />
                        )}

                        {/* Champs Désinfection — VPSP (mission Désinfection) */}
                        {isDesinf && (
                            <section className={styles.section}>
                                <h3 className={styles.sectionTitre}>
                                    <DesinfectionIcon size={18} aria-hidden="true" />
                                    Informations de désinfection
                                </h3>
                                <div className="form-group">
                                    <label className="form-label" htmlFor="checkin-desinf-responsable">
                                        Responsable de la désinf. *
                                    </label>
                                    <UserCombobox
                                        users={users}
                                        value={desinfResponsableId}
                                        onChange={setDesinfResponsableId}
                                        defaultLabel="— Sélectionner un responsable —"
                                        placeholder="Rechercher..."
                                    />
                                </div>
                                <div className="form-group">
                                    <label className="form-label" htmlFor="checkin-desinf-lot">
                                        Numéro de lot de désinf. *
                                    </label>
                                    <input
                                        id="checkin-desinf-lot"
                                        className="form-input"
                                        type="text"
                                        placeholder="Ex : LOT-2026-001"
                                        value={desinfLotNumber}
                                        onChange={e => setDesinfLotNumber(e.target.value)}
                                        required
                                    />
                                </div>
                            </section>
                        )}

                        {/* Champs Désinfection à chaque retour — option activée sur le véhicule (hors mission Désinfection) */}
                        {hasDesinfTracking && (
                            <section className={styles.section}>
                                <h3 className={styles.sectionTitre}>
                                    <DesinfectionIcon size={18} aria-hidden="true" />
                                    Désinfection du véhicule
                                </h3>
                                <div className="form-group">
                                    <label className="form-label" htmlFor="checkin-desinf-type">
                                        Type de désinfection *
                                    </label>
                                    <select
                                        id="checkin-desinf-type"
                                        className="form-select"
                                        value={desinfType}
                                        onChange={e => setDesinfType(e.target.value)}
                                        required
                                    >
                                        <option value="">— Choisir —</option>
                                        {DESINF_RETURN_CHOICES.map(c => (
                                            <option key={c} value={c}>{desinfTypeLabel(c)}</option>
                                        ))}
                                    </select>
                                    <DesinfLevelsHelp vpsp={isVpspVehicleType(vehicle.type)} />
                                </div>
                                {!noDesinf && (
                                <div className="form-group">
                                    <label className="form-label" htmlFor="checkin-desinf-lot-nonvpsp">
                                        Numéro de lot utilisé *
                                    </label>
                                    <input
                                        id="checkin-desinf-lot-nonvpsp"
                                        className="form-input"
                                        type="text"
                                        placeholder="Ex : LOT-2026-001"
                                        value={desinfLotNumber}
                                        onChange={e => setDesinfLotNumber(e.target.value)}
                                        required
                                    />
                                </div>
                                )}
                            </section>
                        )}

                        <section className={styles.section}>
                            <h3 className={styles.sectionTitre}>Incident et commentaires</h3>
                            <div className="form-group">
                                <label className="form-label" htmlFor="checkin-incident">Incident sur véhicule</label>
                                <textarea
                                    id="checkin-incident"
                                    className={`form-textarea ${styles.zoneCourte}`}
                                    placeholder="Décrire l'incident si applicable..."
                                    value={form.incident}
                                    onChange={(e) => setForm({ ...form, incident: e.target.value })}
                                />
                            </div>

                            {/* Commentaires */}
                            <div className="form-group">
                                <label className="form-label" htmlFor="checkin-comments">Commentaires après le poste</label>
                                <textarea
                                    id="checkin-comments"
                                    className={`form-textarea ${styles.zoneCourte}`}
                                    placeholder="Remarques sur le véhicule..."
                                    value={form.commentsIn}
                                    onChange={(e) => setForm({ ...form, commentsIn: e.target.value })}
                                />
                            </div>
                        </section>

                        <section className={styles.section}>
                            <h3 className={styles.sectionTitre}>Photos</h3>
                            {/* Optionnelles, ou obligatoires selon l'UL. */}
                            <div
                                ref={photosRef}
                                className={`${styles.photos} ${photos.length > 0 ? styles.photosFaites : ''} ${highlightPhotos && photos.length === 0 ? styles.photosAttendues : ''}`}
                            >
                                <PhotoPicker
                                    label={photosRequired ? 'Photos après le retour' : 'Photos après le retour (Optionnel)'}
                                    hint={photosRequired
                                        ? 'Au minimum 4 photos : avant, arrière, côté gauche et côté droit. Maximum 15 Mo par photo · 150 Mo max au total.'
                                        : 'Ces photos seront jointes à la sortie du véhicule. Maximum 15 Mo par photo · 150 Mo max au total.'}
                                    photos={photos}
                                    onPhotosChange={(next) => {
                                        // Le jeu de photos change : le dossier Drive déjà créé ne
                                        // correspond plus. Sans cette invalidation, un ajout de photo
                                        // après un 400 serait silencieusement jamais uploadé.
                                        uploadedFolderIdRef.current = undefined;
                                        setPhotos(next);
                                    }}
                                    maxSizeMB={15}
                                    maxTotalSizeMB={150}
                                />
                            </div>
                        </section>
                    </div>
                    <div className="modal-footer">
                        <button
                            type="button"
                            className={`btn btn-incident ${styles.actionGauche}`}
                            onClick={() => setShowIncidentReport(true)}
                        >
                            <Siren size={16} aria-hidden="true" />
                            Signaler incident
                        </button>

                        <button type="button" className="btn btn-secondary" onClick={onClose}>
                            Annuler
                        </button>
                        <button type="submit" className="btn btn-primary" disabled={submitting || mileageAnomaly === 'negative'}>
                            {!submitting && <CircleCheck size={16} aria-hidden="true" />}
                            {submitting ? 'En cours...' : 'Rendre le véhicule'}
                        </button>
                    </div>
                </form>
            </div>

            {showPhotosRequired && (
                <PhotosRequiredModal stage="retour" onTakePhotos={handleTakePhotos} onContinue={handleContinueWithoutPhotos} />
            )}

            {mileageConfirm !== null && (
                <MileageAnomalyModal
                    delta={mileageConfirm.delta}
                    durationLabel={mileageConfirm.durationLabel}
                    maxKm={mileageConfirm.maxKm}
                    onCancel={() => {
                        // « Corriger » : l'utilisateur repart d'une saisie, pas d'une confirmation.
                        confirmSentRef.current = false;
                        setMileageConfirm(null);
                    }}
                    onConfirm={() => {
                        setMileageConfirm(null);
                        void doSubmit(true);
                    }}
                />
            )}

            {showIncidentReport && (
                <IncidentReportModal
                    vehicle={vehicle}
                    tripId={trip.id}
                    onClose={() => setShowIncidentReport(false)}
                />
            )}

            {showSuccessAnimation && (
                <MarineApprovedOverlay
                    imageSrc="/mecano-pierro.png"
                    stampText="Pierre approved"
                    onAnimationComplete={() => {
                        setShowSuccessAnimation(false);
                        onSuccess();
                        onRefetch?.();
                    }}
                />
            )}
        </div>
    );
}
