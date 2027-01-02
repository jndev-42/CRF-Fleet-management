import React, { useState, useEffect, useRef } from 'react';
import { ClipboardCheck, KeyRound, Lock, Siren, TriangleAlert, Wifi, X } from 'lucide-react';
import { Vehicle } from '@/app/vehicles/[id]/types';
import { isVehicleConnected } from '@/app/vehicles/[id]/utils';

import ChecklistItems from '../ChecklistItems';
import MechanicalCheckForm, {
    createInitialMechanicalCheckFormValue,
    toMechanicalCheckSubmission,
    validateMechanicalCheckFormValue,
    type MechanicalCheckFormValue,
} from '@/components/vehicle/MechanicalCheckForm';
import DataCorrectionFields from '@/components/vehicle/DataCorrectionFields';
import UserCombobox from '@/components/ui/UserCombobox';
import PhotoPicker from '@/components/ui/PhotoPicker';
import StatusBadge from '@/components/ui/StatusBadge';
import IncidentReportModal from './IncidentReportModal';
import PhotosRequiredModal from './PhotosRequiredModal';
import styles from './modals.module.css';
import { uploadMediaSafely } from '@/lib/imageCompression';
import { useEscapeKey } from '@/lib/hooks/useEscapeKey';
import { missionTypesForVehicle, missionTypeLabel } from '@/lib/mission-types';
import { DEFAULT_MIN_FUEL_RETURN_PERCENT, fuelThresholdLabel } from '@/lib/maintenanceUtils';
import { submitWithMileageDecreaseConfirm } from '@/components/vehicle/submitWithMileageDecreaseConfirm';

interface CheckOutModalProps {
    vehicle: Vehicle;
    onClose: () => void;
    /** Called after the API request completes successfully */
    onSuccess: () => void;
    /** Called after the API request completes successfully (triggers data refetch) */
    onRefetch?: () => void;
}

/**
 * Modal shown when a user is checking out (taking) a vehicle.
 * Collects mission type, vehicle condition, and optional photos.
 * onSuccess is called only after the API request completes successfully.
 */
export default function CheckOutModal({ vehicle, onClose, onSuccess, onRefetch }: CheckOutModalProps) {
    // Find the last completed trip to pre-fill condition and cleanliness
    const lastTrip = vehicle.trips?.find(t => t.checkInAt);

    const [form, setForm] = useState({
        // driverName and driverEmail are display-only; the API resolves the driver from session server-side
        driverName: '',
        driverEmail: '',
        secondDriverId: '',
        missionType: 'DPS',
        missionName: '',
        missionLeadName: '',
        conditionOut: lastTrip?.conditionIn || 'Bon état',
        cleanlinessOut: lastTrip?.cleanlinessIn || 'Propre',
        parkingOut: vehicle.parkingSpot as string,
        commentsOut: '',
    });

    // Custom checklist responses
    const [checklistOut, setChecklistOut] = useState<Record<string, boolean>>({});
    // Vérification mécanique mensuelle (optionnelle au départ, réalisable aussi pendant la sortie ou au retour)
    const mechanicalCheckDue = vehicle.mechanicalCheckStatus?.due === true;
    const [doMechanicalCheckNow, setDoMechanicalCheckNow] = useState(false);
    const [mechanicalCheckForm, setMechanicalCheckForm] = useState<MechanicalCheckFormValue>(createInitialMechanicalCheckFormValue);
    const [mechanicalCheckError, setMechanicalCheckError] = useState<string | null>(null);

    const [dataIncorrect, setDataIncorrect] = useState(false);
    // Chaîne vide autorisée : un champ vidé doit rester vide (et bloquer la validation
    // via `required`), et non devenir 0 km.
    const [correctedMileage, setCorrectedMileage] = useState<number | ''>(vehicle.mileage);
    const [correctedFuel, setCorrectedFuel] = useState(vehicle.fuelLevel);

    const [submitting, setSubmitting] = useState(false);
    const [sessionLoading, setSessionLoading] = useState(true);
    const [users, setUsers] = useState<{ id: string; name: string | null; email: string }[]>([]);
    const [photos, setPhotos] = useState<File[]>([]);
    // UL à photos obligatoires : sans photo, une fenêtre propose d'en prendre ou de continuer (dérogation tracée).
    const photosRequired = vehicle.checkoutPhotosRequired === true;
    const [showPhotosRequired, setShowPhotosRequired] = useState(false);
    // Échap ferme la fenêtre « Photos obligatoires » (la sienne), pas toute la prise.
    useEscapeKey(onClose, !showPhotosRequired);
    const [highlightPhotos, setHighlightPhotos] = useState(false);
    const photosRef = useRef<HTMLDivElement>(null);
    // Booléen hissé hors de l'effet : `isVehicleConnected(vehicle)` y lirait l'objet `vehicle`
    // entier, que `exhaustive-deps` exigerait alors en dépendance — l'effet se rejouerait à
    // chaque nouvelle identité de `vehicle`. Une primitive garde les dépendances granulaires.
    const connected = isVehicleConnected(vehicle);
    const [loadingRenault, setLoadingRenault] = useState(connected);
    const [renaultError, setRenaultError] = useState(false);
    const [showIncidentReport, setShowIncidentReport] = useState(false);

    useEffect(() => {
        const sessionPromise = fetch('/api/auth/session')
            .then(res => { if (!res.ok) throw new Error(`Erreur HTTP ${res.status}`); return res.json(); })
            .then(session => {
                if (session?.user) {
                    setForm(f => ({
                        ...f,
                        driverName: session.user.name || '',
                        driverEmail: session.user.email || '',
                    }));
                }
                return session;
            })
            .catch(console.error)
            .finally(() => setSessionLoading(false));

        // Route dédiée : `GET /api/users` est réservé aux gestionnaires, un chauffeur y
        // recevait un 403 et voyait une liste vide.
        fetch(`/api/vehicles/${encodeURIComponent(vehicle.id)}/drivers`)
            .then(res => { if (!res.ok) throw new Error(`Erreur HTTP ${res.status}`); return res.json(); })
            .then(data => {
                if (data.users) setUsers(data.users);
            })
            .catch(console.error);

        // Fetch Renault data if connected
        if (connected && vehicle.vin) {
            fetch(`/api/renault/${encodeURIComponent(vehicle.vin)}`)
                .then(r => { if (!r.ok) throw new Error(`Erreur HTTP ${r.status}`); return r.json(); })
                .then(rData => {
                    if (rData.error) {
                        setRenaultError(true);
                        setDataIncorrect(true);
                    } else {
                        if (rData.totalMileage !== null) setCorrectedMileage(rData.totalMileage);
                        if (vehicle.fuelType === 'Électrique') {
                            if (rData.batteryLevel !== null) setCorrectedFuel(rData.batteryLevel);
                        } else if (rData.fuelQuantity !== null) {
                            const fuelPct = Math.min(Math.round((rData.fuelQuantity / (vehicle.maxFuelCapacity ?? 50)) * 100), 100);
                            setCorrectedFuel(fuelPct);
                        }
                    }
                })
                .catch(() => {
                    setRenaultError(true);
                    setDataIncorrect(true);
                })
                .finally(() => setLoadingRenault(false));
        }

        // Pre-fill missionName from the user's closest reservation (by startTime)
        Promise.all([
            sessionPromise,
            fetch(`/api/vehicles/${vehicle.id}/reservations`).then(r => { if (!r.ok) throw new Error(`Erreur HTTP ${r.status}`); return r.json(); }).catch(() => null),
        ]).then(([session, reservationsData]) => {
            const email = session?.user?.email;
            const reservations: Array<{ userEmail: string; reason?: string | null; startTime: string }> =
                Array.isArray(reservationsData) ? reservationsData : [];
            if (!email || reservations.length === 0) return;

            const userReservations = reservations.filter(r => r.userEmail === email && r.reason);
            if (userReservations.length === 0) return;

            const now = Date.now();
            const closest = userReservations.reduce((best, r) => {
                const diff = Math.abs(new Date(r.startTime).getTime() - now);
                const bestDiff = Math.abs(new Date(best.startTime).getTime() - now);
                return diff < bestDiff ? r : best;
            });

            if (closest.reason) {
                setForm(f => ({ ...f, missionName: closest.reason! }));
            }
        });
    }, [vehicle.id, vehicle.type, connected, vehicle.vin, vehicle.fuelType, vehicle.maxFuelCapacity]);

    function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        if (mechanicalCheckDue && doMechanicalCheckNow) {
            const err = validateMechanicalCheckFormValue(mechanicalCheckForm, false);
            if (err) {
                setMechanicalCheckError(err);
                return;
            }
            setMechanicalCheckError(null);
        }
        if (photosRequired && photos.length === 0) {
            setShowPhotosRequired(true);
            return;
        }
        void submitCheckOut(false);
    }

    function handleTakePhotos() {
        setShowPhotosRequired(false);
        setHighlightPhotos(true);
        photosRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    }

    function handleContinueWithoutPhotos() {
        setShowPhotosRequired(false);
        void submitCheckOut(true);
    }

    async function submitCheckOut(photosSkipped: boolean) {
        setSubmitting(true);

        try {
            let driveFolderId: string | undefined = undefined;
            if (photos.length > 0) {
                // Dossier R2 `trip-photos/{UL}/{véhicule}-{horodatage}-{xxxx}/emprunt/`,
                // construit par le serveur à partir du véhicule.
                const uploadResult = await uploadMediaSafely({
                    files: photos,
                    type: 'trip-photos',
                    vehicleId: vehicle.id,
                    stage: 'emprunt',
                });

                if (!uploadResult.success) {
                    alert(uploadResult.error || 'Erreur lors de l\'upload des photos.');
                    setSubmitting(false);
                    return;
                }

                driveFolderId = uploadResult.folderId;
            }

            const isDsaChecked = checklistOut[`dsa-checkout-${vehicle.id}`] || false;

            const postTrip = (confirmMileageDecrease: boolean) => fetch('/api/trips', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    vehicleId: vehicle.id,
                    missionType: form.missionType,
                    missionName: form.missionName || undefined,
                    missionLeadName: form.missionLeadName.trim() || undefined,
                    conditionOut: form.conditionOut,
                    cleanlinessOut: form.cleanlinessOut,
                    parkingOut: form.parkingOut || undefined,
                    commentsOut: form.commentsOut || undefined,
                    dsaChecked: isDsaChecked,
                    secondDriverId: form.secondDriverId || undefined,
                    driveFolderId,
                    // UL à photos obligatoires : une prise sans dossier de photos (aucune, ou envoi sans résultat) reste tracée.
                    photosSkipped: (photosSkipped || (photosRequired && !driveFolderId)) || undefined,
                    checklistOut: Object.keys(checklistOut).length > 0 ? checklistOut : undefined,
                    dataIncorrect: dataIncorrect || undefined,
                    correctedMileage: dataIncorrect && correctedMileage !== '' ? correctedMileage : undefined,
                    correctedFuel: dataIncorrect ? correctedFuel : undefined,
                    confirmMileageDecrease: confirmMileageDecrease || undefined,
                    mechanicalCheck: mechanicalCheckDue && doMechanicalCheckNow
                        ? toMechanicalCheckSubmission(mechanicalCheckForm)
                        : undefined,
                }),
            });

            // Kilométrage corrigé à la baisse : le serveur exige une confirmation explicite.
            const res = await submitWithMileageDecreaseConfirm(postTrip, 'Confirmer la prise du véhicule avec ce kilométrage ?');
            if (!res) {
                setSubmitting(false);
                return;
            }
            if (res.ok) {
                // API completed successfully — close modal and trigger refetch
                onSuccess();
                onRefetch?.();
            } else {
                const errorData = await res.json().catch(() => ({}));
                alert(errorData.error || 'Erreur lors de la prise du véhicule');
                setSubmitting(false);
            }
        } catch {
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
                aria-labelledby="modal-checkout-title"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="modal-header">
                    <h2 id="modal-checkout-title" className="modal-title">{`Prendre ${vehicle.name}`}</h2>
                    <button className="modal-close" onClick={onClose} aria-label="Fermer la modale"><X size={20} aria-hidden="true" /></button>
                </div>
                <form onSubmit={handleSubmit}>
                    <div className={`modal-body ${styles.corps}`}>
                        <dl className={styles.faits}>
                            <div>
                                <dt>Immatriculation</dt>
                                <dd className={styles.plaque}>{vehicle.plate}</dd>
                            </div>
                            <div>
                                <dt>{vehicle.fuelType === 'Électrique' ? 'Batterie' : (vehicle.fuelType === 'Diesel' ? 'Diesel' : 'Essence')}</dt>
                                <dd>{loadingRenault ? '...' : (dataIncorrect ? correctedFuel : vehicle.fuelLevel)}%</dd>
                            </div>
                            <div className={connected ? styles.large : undefined}>
                                <dt>Kilométrage</dt>
                                <dd>
                                    <span>{loadingRenault ? '...' : (dataIncorrect && correctedMileage !== '' ? correctedMileage : vehicle.mileage).toLocaleString('fr-FR')} km</span>
                                    {connected && !loadingRenault && !renaultError && <StatusBadge tone="succes" icon={Wifi}>Connecté</StatusBadge>}
                                    {renaultError && <StatusBadge tone="danger" icon={TriangleAlert}>Renault injoignable</StatusBadge>}
                                </dd>
                            </div>
                            {vehicle.hasDSA && (
                                <div>
                                    <dt>DSA</dt>
                                    <dd>Équipé</dd>
                                </div>
                            )}
                        </dl>

                        {/* Correction données véhicule */}
                        <DataCorrectionFields
                            idPrefix="checkout"
                            connected={connected}
                            fuelType={vehicle.fuelType}
                            dataIncorrect={dataIncorrect}
                            correctedMileage={correctedMileage}
                            correctedFuel={correctedFuel}
                            knownMileage={vehicle.mileage}
                            onDataIncorrectChange={setDataIncorrect}
                            onMileageChange={setCorrectedMileage}
                            onFuelChange={setCorrectedFuel}
                            style={{ marginBottom: 20 }}
                        />

                        <section className={styles.section}>
                            <h3 className={styles.sectionTitre}>Conducteurs</h3>
                            <div className="form-row">
                                <div className="form-group">
                                    <label className="form-label" htmlFor="checkout-driver-name">Votre nom *<span className={styles.precision}><Lock className="icone-texte" aria-hidden="true" />Rempli via Google</span></label>
                                    <input
                                        id="checkout-driver-name"
                                        className={`form-input ${styles.lectureSeule}`}
                                        placeholder={sessionLoading ? "Chargement..." : "Prénom NOM"}
                                        value={form.driverName}
                                        readOnly
                                        required
                                    />
                                </div>
                                <div className="form-group">
                                    <label className="form-label" htmlFor="checkout-driver-email">Email<span className={styles.precision}><Lock className="icone-texte" aria-hidden="true" />Rempli via Google</span></label>
                                    <input
                                        id="checkout-driver-email"
                                        className={`form-input ${styles.lectureSeule}`}
                                        type="email"
                                        placeholder={sessionLoading ? "Chargement..." : "pour recevoir le rapport"}
                                        value={form.driverEmail}
                                        readOnly
                                    />
                                </div>
                            </div>

                            {/* 2nd Conducteur */}
                            <div className="form-group">
                                <label className="form-label">2ème Conducteur (Optionnel)</label>
                                <UserCombobox
                                    users={users}
                                    value={form.secondDriverId}
                                    onChange={id => setForm({ ...form, secondDriverId: id })}
                                    defaultLabel="— Aucun —"
                                    placeholder="Rechercher..."
                                />
                            </div>
                        </section>

                        <section className={styles.section}>
                            <h3 className={styles.sectionTitre}>Mission</h3>
                            <div className="form-row">
                                <div className="form-group">
                                    <label className="form-label" htmlFor="checkout-mission-type">Type de mission *</label>
                                    <select
                                        id="checkout-mission-type"
                                        className="form-select"
                                        value={form.missionType}
                                        onChange={(e) => setForm({ ...form, missionType: e.target.value })}
                                    >
                                        {missionTypesForVehicle(vehicle.type).map(t => (
                                            <option key={t} value={t}>{missionTypeLabel(t)}</option>
                                        ))}
                                    </select>
                                </div>
                                <div className="form-group">
                                    <label className="form-label" htmlFor="checkout-mission-name">Nom de la mission</label>
                                    <input
                                        id="checkout-mission-name"
                                        className="form-input"
                                        placeholder="si applicable"
                                        value={form.missionName}
                                        onChange={(e) => setForm({ ...form, missionName: e.target.value })}
                                    />
                                    {vehicle.fuelType === 'Électrique' ? (
                                        <div className="form-hint">En dessous de 50%, merci de le signaler ou de recharger le véhicule</div>
                                    ) : (
                                        <div className="form-hint">En dessous de {fuelThresholdLabel(vehicle.minFuelReturnPercent ?? DEFAULT_MIN_FUEL_RETURN_PERCENT)}, le plein doit avoir été fait sinon le signaler</div>
                                    )}
                                </div>
                            </div>

                            <div className="form-group">
                                <label className="form-label" htmlFor="checkout-mission-lead">Responsable de la mission</label>
                                <input
                                    id="checkout-mission-lead"
                                    className="form-input"
                                    placeholder="si applicable (CI, CDPE…)"
                                    maxLength={120}
                                    value={form.missionLeadName}
                                    onChange={(e) => setForm({ ...form, missionLeadName: e.target.value })}
                                />
                            </div>
                        </section>

                        <section className={styles.section}>
                            <h3 className={styles.sectionTitre}>État du véhicule</h3>
                            <div className="form-row">
                                <div className="form-group">
                                    <label className="form-label" htmlFor="checkout-condition">État du véhicule *</label>
                                    <select
                                        id="checkout-condition"
                                        className="form-select"
                                        value={form.conditionOut}
                                        onChange={(e) => setForm({ ...form, conditionOut: e.target.value })}
                                    >
                                        <option value="Bon état">Bon état</option>
                                        <option value="Correct">Correct</option>
                                        <option value="Dégradé">Dégradé</option>
                                        <option value="Problème signalé">Problème à signaler</option>
                                    </select>
                                </div>
                                <div className="form-group">
                                    <label className="form-label" htmlFor="checkout-cleanliness">Propreté du véhicule</label>
                                    <select
                                        id="checkout-cleanliness"
                                        className="form-select"
                                        value={form.cleanlinessOut}
                                        onChange={(e) => setForm({ ...form, cleanlinessOut: e.target.value })}
                                    >
                                        <option value="Propre">Propre</option>
                                        <option value="Correct">Correct</option>
                                        <option value="Sale">Sale</option>
                                        <option value="Très sale">Très sale</option>
                                    </select>
                                </div>
                            </div>

                            {/* Custom Checklist */}
                            <ChecklistItems
                                vehicleId={vehicle.id}
                                type="checkout"
                                responses={checklistOut}
                                onChange={setChecklistOut}
                            />

                            {mechanicalCheckDue && (
                                <div className="form-group" style={{ marginTop: 12 }}>
                                    <div className="alerte attente" role="status">
                                        <ClipboardCheck size={18} aria-hidden="true" />
                                        <div style={{ display: 'grid', gap: 8, width: '100%' }}>
                                            <div>
                                                <strong>Vérification mécanique mensuelle attendue</strong>
                                                <div style={{ fontSize: 13 }}>
                                                    Aucune vérification mécanique n&apos;a encore été réalisée ce mois-ci pour ce véhicule. Vous pouvez la faire maintenant, pendant l&apos;emprunt ou au retour.
                                                </div>
                                            </div>
                                            <div>
                                                <button
                                                    type="button"
                                                    className="btn btn-secondary btn-sm"
                                                    onClick={() => {
                                                        setDoMechanicalCheckNow(v => !v);
                                                        setMechanicalCheckError(null);
                                                    }}
                                                >
                                                    <ClipboardCheck size={15} aria-hidden="true" />
                                                    {doMechanicalCheckNow ? 'La faire plus tard' : 'Faire la vérification maintenant'}
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                    {doMechanicalCheckNow && (
                                        <div style={{ marginTop: 12 }}>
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
                                                disabled={submitting}
                                                idPrefix="checkout-mech"
                                            />
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Commentaires */}
                            <div className="form-group">
                                <label className="form-label" htmlFor="checkout-comments">Commentaires avant le poste</label>
                                <textarea
                                    id="checkout-comments"
                                    className="form-textarea"
                                    placeholder="Remarques sur le véhicule..."
                                    value={form.commentsOut}
                                    onChange={(e) => setForm({ ...form, commentsOut: e.target.value })}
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
                                    label={photosRequired ? 'Photos avant départ' : 'Photos avant départ (Optionnel)'}
                                    hint={photosRequired
                                        ? 'Au minimum 4 photos : avant, arrière, côté gauche et côté droit. Maximum 15 Mo par photo · 150 Mo max au total.'
                                        : 'Ces photos seront jointes à la sortie du véhicule. Maximum 15 Mo par photo · 150 Mo max au total.'}
                                    photos={photos}
                                    onPhotosChange={setPhotos}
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
                        <button type="submit" className="btn btn-primary" disabled={submitting}>
                            {!submitting && <KeyRound size={16} aria-hidden="true" />}
                            {submitting ? 'En cours...' : 'Prendre le véhicule'}
                        </button>
                    </div>
                </form>
            </div>

            {showPhotosRequired && (
                <PhotosRequiredModal onTakePhotos={handleTakePhotos} onContinue={handleContinueWithoutPhotos} />
            )}

            {showIncidentReport && (
                <IncidentReportModal
                    vehicle={vehicle}
                    onClose={() => setShowIncidentReport(false)}
                />
            )}
        </div>
    );
}
