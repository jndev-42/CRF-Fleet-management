import React, { useState, useEffect } from 'react';
import { ClipboardCheck, X } from 'lucide-react';
import { DesinfectionIcon, DsaIcon } from '@/components/icons';
import { useUL } from '@/lib/contexts/ULContext';
import styles from './modals.module.css';
import { useEscapeKey } from '@/lib/hooks/useEscapeKey';
import VehicleDocumentsField, { applyDocumentChanges, DocumentChanges, NO_DOCUMENT_CHANGES } from '@/components/vehicle/VehicleDocumentsField';
import VehiclePhotoField, { applyPhotoChange, PhotoChange } from '@/components/vehicle/VehiclePhotoField';
import PollutionTrackingField from '@/components/vehicle/modals/PollutionTrackingField';
import { defaultPollutionTracking } from '@/lib/maintenanceUtils';
import VehicleMetadataFields, { EMPTY_VEHICLE_METADATA, metadataPayload, VehicleMetadataValues } from '@/components/vehicle/modals/VehicleMetadataFields';
import { isVpspVehicleType } from '@/lib/mission-types';
import { VEHICLE_TYPES, VEHICLE_TYPE_LABELS } from '@/lib/vehicleTypes';

interface AddVehicleModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
}

export default function AddVehicleModal({ isOpen, onClose, onSuccess }: AddVehicleModalProps) {
    useEscapeKey(onClose, isOpen);
    const { activeUL } = useUL();
    const [form, setForm] = useState({
        name: '',
        type: 'VL',
        plate: '',
        parkingSpotSelection: 'Autre',
        parkingSpotCustom: '',
        fuelLevel: 100,
        mileage: 0,
        fuelType: 'Essence',
        transmission: 'Manuelle',
        hasDSA: false,
        desinfTracking: false,
        desinfOnReturn: false,
        desinfIntervalMonths: 3,
        mechanicalCheckEnabled: false,
        notes: '',
        maxFuelCapacity: '',
        maxBatteryCapacityKwh: '',
        firstRegistrationDate: '',
        revisionKmInterval: '',
        revisionYearInterval: '',
    });
    const [metadata, setMetadata] = useState<VehicleMetadataValues>(EMPTY_VEHICLE_METADATA);
    const [vin, setVin] = useState('');
    // Suivi pollution : suit le défaut du type et du carburant tant que l'utilisateur n'y a pas touché.
    const [pollutionChoice, setPollutionChoice] = useState<boolean | null>(null);
    // Une remorque n'a pas de contrôle pollution : jamais de suivi, case masquée.
    const isTrailer = form.type === 'Remorque';
    const isVpspForm = isVpspVehicleType(form.type);
    const desinfOnReturnChecked = isVpspForm ? form.desinfOnReturn : form.desinfTracking;
    const pollutionTracking = !isTrailer && (pollutionChoice ?? defaultPollutionTracking(form.type, form.fuelType));
    const [documents, setDocuments] = useState<DocumentChanges>(NO_DOCUMENT_CHANGES);
    const [photo, setPhoto] = useState<PhotoChange>({ kind: 'keep' });
    const [submitting, setSubmitting] = useState(false);
    const [defaultParkingSpots, setDefaultParkingSpots] = useState<string[]>([]);

    useEffect(() => {
        if (!isOpen) return;
        // La modale reste montée entre deux ouvertures : des documents ou une photo choisis
        // pour une création précédente ne doivent jamais partir sur le véhicule suivant.
        setDocuments(NO_DOCUMENT_CHANGES);
        setPhoto({ kind: 'keep' });
        setPollutionChoice(null);
        setVin('');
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
                setForm(f => ({
                    ...f,
                    parkingSpotSelection: spots.length > 0 ? spots[0] : 'Autre'
                }));
            })
            .catch(console.error);
    }, [isOpen, activeUL?.id]);

    if (!isOpen) return null;

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        setSubmitting(true);

        const finalParkingSpot = form.parkingSpotSelection === 'Autre'
            ? form.parkingSpotCustom
            : form.parkingSpotSelection;

        try {
            const res = await fetch('/api/vehicles', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name: form.name,
                    type: form.type,
                    plate: form.plate,
                    parkingSpot: finalParkingSpot,
                    fuelLevel: Number(form.fuelLevel),
                    mileage: Number(form.mileage),
                    fuelType: form.fuelType,
                    transmission: form.transmission,
                    hasDSA: form.hasDSA,
                    desinfTracking: form.desinfTracking,
                    desinfOnReturn: isVpspForm ? form.desinfOnReturn : false,
                    mechanicalCheckEnabled: form.mechanicalCheckEnabled,
                    pollutionTracking,
                    desinfIntervalMonths: isVpspForm ? form.desinfIntervalMonths : undefined,
                    notes: form.notes || undefined,
                    maxFuelCapacity: form.maxFuelCapacity ? parseInt(form.maxFuelCapacity) || undefined : undefined,
                    maxBatteryCapacityKwh: form.maxBatteryCapacityKwh ? parseInt(form.maxBatteryCapacityKwh) || undefined : undefined,
                    firstRegistrationDate: form.firstRegistrationDate || undefined,
                    revisionKmInterval: form.revisionKmInterval ? parseInt(form.revisionKmInterval) || undefined : undefined,
                    revisionYearInterval: form.revisionYearInterval ? parseInt(form.revisionYearInterval) || undefined : undefined,
                    ...metadataPayload(metadata, isVpspVehicleType(form.type)),
                    vin: vin.trim() || null,
                }),
            });
            if (res.ok) {
                // Les documents et la photo partent dans des requêtes dédiées, une fois le
                // véhicule créé : leur échec ne doit pas annuler la création.
                if (documents.add.length > 0 || photo.kind === 'replace') {
                    const created = await res.json().catch(() => null) as { name?: string } | null;
                    const vehicleName = created?.name || form.name;
                    const documentsError = await applyDocumentChanges(vehicleName, documents);
                    if (documentsError) {
                        alert(`Véhicule créé, document(s) non enregistré(s) :\n${documentsError}\nVous pouvez les joindre à nouveau depuis la modification du véhicule.`);
                    }
                    const photoError = await applyPhotoChange(vehicleName, photo);
                    if (photoError) {
                        alert(`Véhicule créé, photo non enregistrée : ${photoError}\nVous pouvez la déposer à nouveau depuis la modification du véhicule.`);
                    }
                }
                onSuccess();
            } else {
                const data = await res.json();
                alert(data.error || 'Erreur lors de la création');
            }
        } catch {
            alert('Erreur de connexion');
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h2 className="modal-title">Ajouter un véhicule</h2>
                    <button className="modal-close" onClick={onClose} aria-label="Fermer"><X size={20} aria-hidden="true" /></button>
                </div>
                <form onSubmit={handleSubmit}>
                    <div className={`modal-body ${styles.corps}`}>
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
                                    >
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
                                    <label className="form-label" htmlFor="add-vehicle-vin">VIN</label>
                                    <input
                                        id="add-vehicle-vin"
                                        className="form-input"
                                        maxLength={32}
                                        value={vin}
                                        onChange={(e) => setVin(e.target.value.toUpperCase())}
                                    />
                                </div>
                            </div>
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
                                        {defaultParkingSpots.map(spot => (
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
                                            required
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
                                    <label className="form-label">Kilométrage initial *</label>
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
                            {!isTrailer && <PollutionTrackingField checked={pollutionTracking} onChange={setPollutionChoice} />}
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
                                    <label className="form-label">Date de MEC (1ère immatriculation) *</label>
                                    <input
                                        type="date"
                                        className="form-input"
                                        value={form.firstRegistrationDate}
                                        onChange={(e) => setForm({ ...form, firstRegistrationDate: e.target.value })}
                                        required
                                    />
                                </div>
                            </div>
                            <div className="form-row">
                                <div className="form-group">
                                    <label className="form-label">Intervalle révision (km) *</label>
                                    <input
                                        type="number"
                                        min="1"
                                        className="form-input"
                                        placeholder="ex: 15000"
                                        value={form.revisionKmInterval}
                                        onChange={(e) => setForm({ ...form, revisionKmInterval: e.target.value })}
                                        required
                                    />
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Intervalle révision (années) *</label>
                                    <input
                                        type="number"
                                        min="1"
                                        max="10"
                                        className="form-input"
                                        placeholder="ex: 1"
                                        value={form.revisionYearInterval}
                                        onChange={(e) => setForm({ ...form, revisionYearInterval: e.target.value })}
                                        required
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
                                documents={[]}
                                value={documents}
                                onChange={setDocuments}
                                disabled={submitting}
                            />
                            <VehiclePhotoField
                                currentSrc={null}
                                value={photo}
                                onChange={setPhoto}
                                disabled={submitting}
                            />
                        </section>
                    </div>
                    <div className="modal-footer">
                        <button type="button" className="btn btn-secondary" onClick={onClose}>
                            Annuler
                        </button>
                        <button type="submit" className="btn btn-primary" disabled={submitting}>
                            {submitting ? 'Création...' : 'Créer le véhicule'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
