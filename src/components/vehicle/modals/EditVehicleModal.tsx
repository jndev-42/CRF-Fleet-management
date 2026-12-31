import React, { useState, useEffect } from 'react';
import { Vehicle } from '@/app/vehicles/[id]/types';
import { CircleX, ClipboardCheck, X } from 'lucide-react';
import { DesinfectionIcon, DsaIcon } from '@/components/icons';
import { useUL } from '@/lib/contexts/ULContext';
import styles from './modals.module.css';
import { useEscapeKey } from '@/lib/hooks/useEscapeKey';
import VehicleDocumentsField, { applyDocumentChanges, DocumentChanges, NO_DOCUMENT_CHANGES } from '@/components/vehicle/VehicleDocumentsField';
import VehiclePhotoField, { applyPhotoChange, PhotoChange } from '@/components/vehicle/VehiclePhotoField';
import VehicleAssignmentControl from '@/components/vehicle/VehicleAssignmentControl';
import { vehiclePhotoUrl } from '@/lib/vehiclePhoto';
import PollutionTrackingField from '@/components/vehicle/modals/PollutionTrackingField';
import VehicleMetadataFields, { EMPTY_VEHICLE_METADATA, metadataPayload, VehicleMetadataValues } from '@/components/vehicle/modals/VehicleMetadataFields';
import { isVpspVehicleType } from '@/lib/mission-types';
import { VEHICLE_TYPES, VEHICLE_TYPE_LABELS, canonicalVehicleType } from '@/lib/vehicleTypes';

/** Date stockée → valeur du champ date : les 10 premiers caractères s'ils forment `YYYY-MM-DD`, sinon vide. */
function toDateInput(value: string | null | undefined): string {
    const day = (value ?? '').slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : '';
}

function metadataFromVehicle(vehicle: Vehicle): VehicleMetadataValues {
    return {
        ...EMPTY_VEHICLE_METADATA,
        brand: vehicle.brand ?? '',
        model: vehicle.model ?? '',
        seats: vehicle.seats !== null && vehicle.seats !== undefined ? String(vehicle.seats) : '',
        insurance: vehicle.insurance ?? '',
        bausSerialNumber: vehicle.bausSerialNumber ?? '',
    };
}

interface EditVehicleModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: (updatedData: { name: string; [key: string]: unknown }) => void;
    vehicle: Vehicle;
    /** Porteur DT de la DT d'un véhicule propre de DT : contrôle « Attribution à une UL » (enregistré dès le choix). */
    canAssign?: boolean;
    onAssigned?: (assignedUlId: string | null, assignedUlName: string | null) => void;
}

export default function EditVehicleModal({ isOpen, onClose, onSuccess, vehicle, canAssign = false, onAssigned }: EditVehicleModalProps) {
    useEscapeKey(onClose, isOpen);
    const { activeUL } = useUL();
    const [form, setForm] = useState({
        name: vehicle.name || '',
        // Type hors liste (donnée ancienne) : laissé vide pour obliger à en choisir un.
        type: canonicalVehicleType(vehicle.type) ?? '',
        plate: vehicle.plate || '',
        parkingSpotSelection: 'Autre',
        parkingSpotCustom: '',
        fuelLevel: vehicle.fuelLevel ?? 100,
        mileage: vehicle.mileage ?? 0,
        fuelType: vehicle.fuelType || 'Essence',
        transmission: vehicle.transmission || 'Manuelle',
        hasDSA: !!vehicle.hasDSA,
        desinfTracking: !!vehicle.desinfTracking,
        desinfOnReturn: !!vehicle.desinfOnReturn,
        pollutionTracking: !!vehicle.pollutionTracking,
        mechanicalCheckEnabled: !!vehicle.mechanicalCheckEnabled,
        desinfIntervalMonths: vehicle.desinfIntervalMonths ?? 3,
        notes: vehicle.notes || '',
        maxFuelCapacity: vehicle.maxFuelCapacity ? String(vehicle.maxFuelCapacity) : '',
        maxBatteryCapacityKwh: vehicle.maxBatteryCapacityKwh ? String(vehicle.maxBatteryCapacityKwh) : '',
        firstRegistrationDate: toDateInput(vehicle.firstRegistrationDate),
        revisionKmInterval: vehicle.revisionKmInterval ? String(vehicle.revisionKmInterval) : '',
        revisionYearInterval: vehicle.revisionYearInterval ? String(vehicle.revisionYearInterval) : '',
    });
    const [metadata, setMetadata] = useState<VehicleMetadataValues>(() => metadataFromVehicle(vehicle));
    const [documents, setDocuments] = useState<DocumentChanges>(NO_DOCUMENT_CHANGES);
    const [photo, setPhoto] = useState<PhotoChange>({ kind: 'keep' });
    const [submitting, setSubmitting] = useState(false);
    const [defaultParkingSpots, setDefaultParkingSpots] = useState<string[]>([]);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    useEffect(() => {
        if (!isOpen) return;

        setErrorMsg(null);
        setDocuments(NO_DOCUMENT_CHANGES);
        setPhoto({ kind: 'keep' });

        // Fetch parking spots from active UL
        fetch('/api/ul')
            .then(r => { if (!r.ok) throw new Error(`Erreur HTTP ${r.status}`); return r.json(); })
            .then(ulData => {
                const uls: Array<{ id: string; defaultParkingSpots?: string[] }> = ulData?.uls || [];
                const currentUlId = activeUL?.id;
                
                let spots: string[] = [];
                if (currentUlId) {
                    const foundUl = uls.find(u => u.id === currentUlId);
                    if (foundUl?.defaultParkingSpots) {
                        spots = foundUl.defaultParkingSpots;
                    }
                }
                setDefaultParkingSpots(spots);
            })
            .catch(console.error);

        const currentSpot = vehicle.parkingSpot || '';
        // Re-initialize form values when opening modal with current vehicle props
        setForm({
            name: vehicle.name || '',
            type: canonicalVehicleType(vehicle.type) ?? '',
            plate: vehicle.plate || '',
            parkingSpotSelection: currentSpot || 'Autre',
            parkingSpotCustom: '',
            fuelLevel: vehicle.fuelLevel ?? 100,
            mileage: vehicle.mileage ?? 0,
            fuelType: vehicle.fuelType || 'Essence',
            transmission: vehicle.transmission || 'Manuelle',
            hasDSA: !!vehicle.hasDSA,
            desinfTracking: !!vehicle.desinfTracking,
            desinfOnReturn: !!vehicle.desinfOnReturn,
            pollutionTracking: !!vehicle.pollutionTracking,
            mechanicalCheckEnabled: !!vehicle.mechanicalCheckEnabled,
            desinfIntervalMonths: vehicle.desinfIntervalMonths ?? 3,
            notes: vehicle.notes || '',
            maxFuelCapacity: vehicle.maxFuelCapacity ? String(vehicle.maxFuelCapacity) : '',
            maxBatteryCapacityKwh: vehicle.maxBatteryCapacityKwh ? String(vehicle.maxBatteryCapacityKwh) : '',
            firstRegistrationDate: toDateInput(vehicle.firstRegistrationDate),
            revisionKmInterval: vehicle.revisionKmInterval ? String(vehicle.revisionKmInterval) : '',
            revisionYearInterval: vehicle.revisionYearInterval ? String(vehicle.revisionYearInterval) : '',
        });
        setMetadata(metadataFromVehicle(vehicle));
    }, [isOpen, vehicle, activeUL?.id]);

    if (!isOpen) return null;

    const isVpspForm = isVpspVehicleType(form.type);
    const desinfOnReturnChecked = isVpspForm ? form.desinfOnReturn : form.desinfTracking;

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        setSubmitting(true);
        setErrorMsg(null);

        const finalParkingSpot = form.parkingSpotSelection === 'Autre'
            ? form.parkingSpotCustom.trim()
            : form.parkingSpotSelection;

        const payload = {
            name: form.name.trim(),
            type: form.type,
            plate: form.plate.trim(),
            parkingSpot: finalParkingSpot || null,
            fuelLevel: Number(form.fuelLevel),
            mileage: Number(form.mileage),
            fuelType: form.fuelType,
            transmission: form.transmission,
            hasDSA: form.hasDSA,
            desinfTracking: form.desinfTracking,
            desinfOnReturn: isVpspForm ? form.desinfOnReturn : false,
            pollutionTracking: form.type !== 'Remorque' && form.pollutionTracking,
            mechanicalCheckEnabled: form.mechanicalCheckEnabled,
            desinfIntervalMonths: isVpspForm ? form.desinfIntervalMonths : undefined,
            notes: form.notes.trim() || null,
            maxFuelCapacity: form.maxFuelCapacity ? parseInt(form.maxFuelCapacity) || null : null,
            maxBatteryCapacityKwh: form.maxBatteryCapacityKwh ? parseInt(form.maxBatteryCapacityKwh) || null : null,
            firstRegistrationDate: form.firstRegistrationDate || null,
            revisionKmInterval: form.revisionKmInterval ? parseInt(form.revisionKmInterval) || null : null,
            revisionYearInterval: form.revisionYearInterval ? parseInt(form.revisionYearInterval) || null : null,
            ...metadataPayload(metadata, isVpspVehicleType(form.type)),
        };

        try {
            const res = await fetch(`/api/vehicles/${encodeURIComponent(vehicle.name)}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });
            const data = await res.json();
            if (res.ok) {
                // Après la modification seulement, et sous le nom éventuellement renommé.
                const documentsError = await applyDocumentChanges(payload.name, documents);
                if (documentsError) {
                    alert(`Véhicule modifié, problème sur les documents :\n${documentsError}`);
                }
                const photoError = await applyPhotoChange(payload.name, photo);
                if (photoError) {
                    alert(`Véhicule modifié, photo non enregistrée : ${photoError}`);
                }
                onSuccess({ ...payload, name: payload.name });
                onClose();
            } else {
                setErrorMsg(data.error || 'Erreur lors de la modification du véhicule');
            }
        } catch {
            setErrorMsg('Erreur de connexion');
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h2 className="modal-title">Éditer le véhicule</h2>
                    <button className="modal-close" onClick={onClose} aria-label="Fermer"><X size={20} aria-hidden="true" /></button>
                </div>
                <form onSubmit={handleSubmit} data-testid="edit-vehicle-form">
                    <div className={`modal-body ${styles.corps}`}>
                        {errorMsg && (
                            <div className={`alerte danger ${styles.message}`}>
                                <CircleX size={18} aria-hidden="true" />
                                <span>{errorMsg}</span>
                            </div>
                        )}
                        <section className={styles.section}>
                            <h3 className={styles.sectionTitre}>Identification</h3>
                            <div className="form-row">
                                <div className="form-group">
                                    <label className="form-label">Indicatif * (ex: VPSP 753)</label>
                                    <input
                                        className="form-input"
                                        value={form.name}
                                        onChange={(e) => setForm({ ...form, name: e.target.value })}
                                        required
                                    />
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Type *</label>
                                    <select
                                        className="form-select"
                                        value={form.type}
                                        onChange={(e) => setForm({ ...form, type: e.target.value })}
                                        required
                                    >
                                        {form.type === '' && <option value="" disabled>Choisir un type</option>}
                                        {VEHICLE_TYPES.map((t) => (
                                            <option key={t} value={t}>{VEHICLE_TYPE_LABELS[t]}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                            <VehicleMetadataFields
                                values={metadata}
                                onChange={(patch) => setMetadata((m) => ({ ...m, ...patch }))}
                                isVpsp={isVpspVehicleType(form.type)}
                            />
                            <div className="form-row">
                                <div className="form-group">
                                    <label className="form-label">Immatriculation *</label>
                                    <input
                                        className="form-input"
                                        value={form.plate}
                                        onChange={(e) => setForm({ ...form, plate: e.target.value })}
                                        required
                                    />
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Lieu de stationnement habituel *</label>
                                    <select
                                        className="form-select"
                                        value={form.parkingSpotSelection}
                                        onChange={(e) => setForm({ ...form, parkingSpotSelection: e.target.value })}
                                    >
                                        {Array.from(new Set([...defaultParkingSpots, ...(vehicle.parkingSpot ? [vehicle.parkingSpot] : [])])).map(spot => (
                                            <option key={spot} value={spot}>{spot}</option>
                                        ))}
                                        <option value="Autre">Autre</option>
                                    </select>
                                    {form.parkingSpotSelection === 'Autre' && (
                                        <input
                                            className={`form-input ${styles.champSuivant}`}
                                            placeholder="Précisez la place..."
                                            value={form.parkingSpotCustom}
                                            onChange={(e) => setForm({ ...form, parkingSpotCustom: e.target.value })}
                                        />
                                    )}
                                </div>
                            </div>
                        </section>

                        <section className={styles.section}>
                            <h3 className={styles.sectionTitre}>Énergie et compteur</h3>
                            <div className="form-row">
                                <div className="form-group">
                                    <label className="form-label">Énergie *</label>
                                    <select
                                        className="form-select"
                                        value={form.fuelType}
                                        onChange={(e) => setForm({ ...form, fuelType: e.target.value, maxFuelCapacity: '', maxBatteryCapacityKwh: '' })}
                                    >
                                        <option value="Essence">Essence</option>
                                        <option value="Diesel">Diesel</option>
                                        <option value="Électrique">Électrique</option>
                                        <option value="Non applicable">Non applicable</option>
                                    </select>
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Boîte de vitesses *</label>
                                    <select
                                        className="form-select"
                                        value={form.transmission}
                                        onChange={(e) => setForm({ ...form, transmission: e.target.value })}
                                    >
                                        <option value="Manuelle">Manuelle</option>
                                        <option value="Automatique">Automatique</option>
                                    </select>
                                </div>
                            </div>
                            <div className="form-row">
                                <div className="form-group">
                                    <label className="form-label">Kilométrage *</label>
                                    <input
                                        type="number"
                                        className="form-input"
                                        value={form.mileage}
                                        onChange={(e) => setForm({ ...form, mileage: parseInt(e.target.value) || 0 })}
                                        required
                                    />
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Niveau de carburant/batterie (%) *</label>
                                    <input
                                        type="number"
                                        min="0"
                                        max="100"
                                        className="form-input"
                                        value={form.fuelLevel}
                                        onChange={(e) => setForm({ ...form, fuelLevel: parseInt(e.target.value) || 0 })}
                                        required
                                    />
                                </div>
                            </div>
                            {form.fuelType !== 'Électrique' && form.fuelType !== 'Non applicable' && (
                                <div className="form-row">
                                    <div className="form-group">
                                        <label className="form-label">Capacité du réservoir (L) — Optionnel</label>
                                        <input
                                            type="number"
                                            min="1"
                                            max="300"
                                            className="form-input"
                                            placeholder="ex: 50"
                                            value={form.maxFuelCapacity}
                                            onChange={(e) => setForm({ ...form, maxFuelCapacity: e.target.value })}
                                        />
                                    </div>
                                </div>
                            )}
                            {form.fuelType === 'Électrique' && (
                                <div className="form-row">
                                    <div className="form-group">
                                        <label className="form-label">Capacité batterie (kWh) — Optionnel</label>
                                        <input
                                            type="number"
                                            min="1"
                                            max="200"
                                            className="form-input"
                                            placeholder="ex: 52"
                                            value={form.maxBatteryCapacityKwh}
                                            onChange={(e) => setForm({ ...form, maxBatteryCapacityKwh: e.target.value })}
                                        />
                                    </div>
                                </div>
                            )}
                        </section>

                        <section className={styles.section}>
                            <h3 className={styles.sectionTitre}>Équipement et suivi</h3>
                            <div className="form-group">
                                <label className={styles.case}>
                                    <input
                                        type="checkbox"
                                        checked={form.hasDSA}
                                        onChange={(e) => setForm({ ...form, hasDSA: e.target.checked })}
                                    />
                                    <span className={styles.caseTitre}><DsaIcon className="icone-texte" aria-hidden="true" />Le véhicule est équipé d&apos;un DSA</span>
                                </label>
                            </div>
                            {isVpspForm && (
                                <div className="form-group">
                                    <label className="form-label" htmlFor="desinfIntervalMonths">Désinfection tous les…</label>
                                    <select
                                        id="desinfIntervalMonths"
                                        className="form-select"
                                        value={form.desinfIntervalMonths}
                                        onChange={(e) => setForm({ ...form, desinfIntervalMonths: Number(e.target.value) })}
                                    >
                                        <option value={1}>1 mois</option>
                                        <option value={2}>2 mois</option>
                                        <option value={3}>3 mois</option>
                                    </select>
                                </div>
                            )}
                            {/* Désinfection à chaque retour : `desinfTracking` pour un non-VPSP, `desinfOnReturn` pour un VPSP (en plus de la périodicité ci-dessus). */}
                            <div className="form-group">
                                <label className={styles.case}>
                                    <input
                                        type="checkbox"
                                        checked={desinfOnReturnChecked}
                                        onChange={(e) => setForm(isVpspForm
                                            ? { ...form, desinfOnReturn: e.target.checked }
                                            : { ...form, desinfTracking: e.target.checked })}
                                    />
                                    <div>
                                        <span className={styles.caseTitre}><DesinfectionIcon className="icone-texte" aria-hidden="true" />Activer le suivi de la désinfection</span>
                                        <div className={styles.caseAide}>
                                            {isVpspForm
                                                ? 'Lot et type demandés à chaque retour, en plus de la désinfection périodique.'
                                                : 'Des champs supplémentaires seront demandés à chaque retour du véhicule.'}
                                        </div>
                                    </div>
                                </label>
                            </div>
                            {form.type !== 'Remorque' && (
                                <PollutionTrackingField
                                    checked={form.pollutionTracking}
                                    onChange={(checked) => setForm({ ...form, pollutionTracking: checked })}
                                />
                            )}
                            <div className="form-group">
                                <label className={styles.case}>
                                    <input
                                        type="checkbox"
                                        checked={form.mechanicalCheckEnabled}
                                        onChange={(e) => setForm({ ...form, mechanicalCheckEnabled: e.target.checked })}
                                    />
                                    <div>
                                        <span className={styles.caseTitre}><ClipboardCheck className="icone-texte" aria-hidden="true" />Vérification mécanique mensuelle</span>
                                        <div className={styles.caseAide}>
                                            Une checklist mécanique est demandée au premier emprunt de chaque mois.
                                        </div>
                                    </div>
                                </label>
                            </div>
                        </section>

                        <section className={styles.section}>
                            <h3 className={styles.sectionTitre}>Entretien</h3>
                            <div className="form-row">
                                <div className="form-group">
                                    <label className="form-label">Date de MEC (1ère immatriculation)</label>
                                    <input
                                        type="date"
                                        className="form-input"
                                        value={form.firstRegistrationDate}
                                        onChange={(e) => setForm({ ...form, firstRegistrationDate: e.target.value })}
                                    />
                                </div>
                            </div>
                            <div className="form-row">
                                <div className="form-group">
                                    <label className="form-label">Intervalle révision (km)</label>
                                    <input
                                        type="number"
                                        min="1"
                                        className="form-input"
                                        placeholder="ex: 15000"
                                        value={form.revisionKmInterval}
                                        onChange={(e) => setForm({ ...form, revisionKmInterval: e.target.value })}
                                    />
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Intervalle révision (années)</label>
                                    <input
                                        type="number"
                                        min="1"
                                        max="10"
                                        className="form-input"
                                        placeholder="ex: 1"
                                        value={form.revisionYearInterval}
                                        onChange={(e) => setForm({ ...form, revisionYearInterval: e.target.value })}
                                    />
                                </div>
                            </div>
                        </section>

                        <section className={styles.section}>
                            <h3 className={styles.sectionTitre}>Notes et documents</h3>
                            <div className="form-group">
                                <label className="form-label">Notes (Optionnel)</label>
                                <textarea
                                    className="form-textarea"
                                    rows={3}
                                    placeholder="Informations supplémentaires..."
                                    value={form.notes}
                                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                                />
                            </div>
                            <VehicleDocumentsField
                                documents={vehicle.documents ?? []}
                                value={documents}
                                onChange={setDocuments}
                                disabled={submitting}
                            />
                            <VehiclePhotoField
                                currentSrc={vehiclePhotoUrl(`/api/vehicles/${encodeURIComponent(vehicle.name)}/photo`, vehicle.photoUpdatedAt)}
                                value={photo}
                                onChange={setPhoto}
                                disabled={submitting}
                            />
                        </section>
                        {canAssign && vehicle.isDtOwned && (
                            <VehicleAssignmentControl
                                vehicleKey={vehicle.name}
                                assignedUlId={vehicle.assignedUlId ?? null}
                                assignedUlName={vehicle.assignedUlName ?? null}
                                onAssigned={onAssigned}
                            />
                        )}
                    </div>
                    <div className="modal-footer">
                        <button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>
                            Annuler
                        </button>
                        <button type="submit" className="btn btn-primary" disabled={submitting}>
                            {submitting ? 'Enregistrement...' : 'Enregistrer les modifications'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
