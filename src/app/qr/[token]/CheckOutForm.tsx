'use client';

import { useState } from 'react';
import { ClipboardCheck, Hourglass, KeyRound, TriangleAlert } from 'lucide-react';
import ChecklistItems from '@/components/vehicle/ChecklistItems';
import MechanicalCheckForm, {
    createInitialMechanicalCheckFormValue,
    toMechanicalCheckSubmission,
    validateMechanicalCheckFormValue,
    type MechanicalCheckFormValue,
} from '@/components/vehicle/MechanicalCheckForm';
import UserCombobox from '@/components/ui/UserCombobox';
import DataCorrectionFields from '@/components/vehicle/DataCorrectionFields';
import { useQrDrivers } from './useQrDrivers';
import type { QRVehicle } from './types';
import styles from '../qr.module.css';
import { missionTypesForVehicle, missionTypeLabel } from '@/lib/mission-types';
import { DEFAULT_MIN_FUEL_RETURN_PERCENT, fuelThresholdLabel } from '@/lib/maintenanceUtils';
import { submitWithMileageDecreaseConfirm } from '@/components/vehicle/submitWithMileageDecreaseConfirm';

export default function CheckOutForm({
    vehicle,
    token,
    onSuccess,
}: {
    vehicle: QRVehicle;
    token: string;
    onSuccess: () => void;
}) {
    const [form, setForm] = useState({
        missionType: 'DPS',
        missionName: '',
        missionLeadName: '',
        conditionOut: 'Bon état',
        cleanlinessOut: 'Propre',
        commentsOut: '',
        parkingOut: vehicle.parkingSpot || '',
    });
    const drivers = useQrDrivers(token);
    const [secondDriverId, setSecondDriverId] = useState('');
    const [checklistOut, setChecklistOut] = useState<Record<string, boolean>>({});
    const [dataIncorrect, setDataIncorrect] = useState(false);
    // Chaîne vide autorisée : un champ vidé ne doit pas devenir 0 km.
    const [correctedMileage, setCorrectedMileage] = useState<number | ''>(vehicle.mileage);
    const [correctedFuel, setCorrectedFuel] = useState(vehicle.fuelLevel);
    // Seules les valeurs que l'utilisateur a modifiées sont envoyées. On suit la saisie
    // plutôt que de comparer à la valeur stockée : pour un véhicule connecté, le serveur
    // part de la télémétrie, et ressaisir la valeur stockée est une vraie correction.
    const [mileageTouched, setMileageTouched] = useState(false);
    const [fuelTouched, setFuelTouched] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const mechanicalCheckDue = vehicle.mechanicalCheckStatus?.due === true;
    const [doMechanicalCheckNow, setDoMechanicalCheckNow] = useState(false);
    const [mechanicalCheckForm, setMechanicalCheckForm] = useState<MechanicalCheckFormValue>(createInitialMechanicalCheckFormValue);

    async function postCheckout(confirmMileageDecrease: boolean) {
        const isDsaChecked = checklistOut[`dsa-checkout-${vehicle.id}`] || false;
        const sendMileage = dataIncorrect && mileageTouched && correctedMileage !== '';
        const sendFuel = dataIncorrect && fuelTouched;

        return fetch(`/api/qr/${token}/checkout`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                missionType: form.missionType,
                missionName: form.missionName || undefined,
                missionLeadName: form.missionLeadName.trim() || undefined,
                conditionOut: form.conditionOut,
                cleanlinessOut: form.cleanlinessOut,
                parkingOut: form.parkingOut || undefined,
                commentsOut: form.commentsOut || undefined,
                dsaChecked: isDsaChecked,
                secondDriverId: secondDriverId || undefined,
                checklistOut: Object.keys(checklistOut).length > 0 ? checklistOut : undefined,
                dataIncorrect: (sendMileage || sendFuel) || undefined,
                correctedMileage: sendMileage ? correctedMileage : undefined,
                correctedFuel: sendFuel ? correctedFuel : undefined,
                confirmMileageDecrease: confirmMileageDecrease || undefined,
                mechanicalCheck: mechanicalCheckDue && doMechanicalCheckNow
                    ? toMechanicalCheckSubmission(mechanicalCheckForm)
                    : undefined,
            }),
        });
    }

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        if (mechanicalCheckDue && doMechanicalCheckNow) {
            const mechErr = validateMechanicalCheckFormValue(mechanicalCheckForm, false);
            if (mechErr) {
                setError(mechErr);
                return;
            }
        }
        setSubmitting(true);
        setError(null);

        try {
            // Kilométrage corrigé à la baisse : le serveur exige une confirmation explicite.
            const res = await submitWithMileageDecreaseConfirm(postCheckout, "Confirmer l'emprunt avec ce kilométrage ?");
            if (!res) return;
            const json = await res.json();
            if (res.ok) {
                onSuccess();
            } else {
                setError(json.error || 'Erreur lors de la prise du véhicule');
            }
        } catch {
            setError('Erreur de connexion');
        } finally {
            setSubmitting(false);
        }
    }

    const missionTypes = missionTypesForVehicle(vehicle.type);
    const conditions = ['Bon état', 'Acceptable', 'Dégradé', 'Problème signalé'];
    const cleanlinesses = ['Propre', 'Correct', 'Sale'];

    return (
        <form onSubmit={handleSubmit} className={styles.form}>
            {error && (
                <div className="alerte danger" role="alert">
                    <TriangleAlert size={18} aria-hidden="true" />
                    <div>{error}</div>
                </div>
            )}

            <DataCorrectionFields
                idPrefix="qr-checkout"
                connected={vehicle.connection?.status === 'CONNECTED'}
                fuelType={vehicle.fuelType}
                dataIncorrect={dataIncorrect}
                correctedMileage={correctedMileage}
                correctedFuel={correctedFuel}
                onDataIncorrectChange={setDataIncorrect}
                knownMileage={vehicle.mileage}
                onMileageChange={value => { setCorrectedMileage(value); setMileageTouched(true); }}
                onFuelChange={value => { setCorrectedFuel(value); setFuelTouched(true); }}
            />
            {vehicle.fuelType !== 'Électrique' && (
                <div className="form-hint" style={{ marginTop: -8 }}>
                    En dessous de {fuelThresholdLabel(vehicle.minFuelReturnPercent ?? DEFAULT_MIN_FUEL_RETURN_PERCENT)}, le plein doit avoir été fait sinon le signaler
                </div>
            )}

            <div>
                <label className="form-label">
                    2ème conducteur (optionnel)
                </label>
                <UserCombobox
                    users={drivers}
                    value={secondDriverId}
                    onChange={setSecondDriverId}
                    defaultLabel="— Aucun —"
                    placeholder="Rechercher..."
                />
            </div>

            <div>
                <label className="form-label" htmlFor="qr-checkout-mission-type">
                    Type de mission *
                </label>
                <select
                    id="qr-checkout-mission-type"
                    className="form-select"
                    value={form.missionType}
                    onChange={e => setForm(f => ({ ...f, missionType: e.target.value }))}
                    required
                >
                    {missionTypes.map(t => <option key={t} value={t}>{missionTypeLabel(t)}</option>)}
                </select>
            </div>

            <div>
                <label className="form-label">
                    Nom de la mission
                </label>
                <input
                    className="form-input"
                    type="text"
                    placeholder="Ex : DPS Football Stade de France"
                    value={form.missionName}
                    onChange={e => setForm(f => ({ ...f, missionName: e.target.value }))}
                />
            </div>

            <div>
                <label className="form-label" htmlFor="qr-mission-lead">
                    Responsable de la mission
                </label>
                <input
                    id="qr-mission-lead"
                    className="form-input"
                    type="text"
                    placeholder="si applicable (CI, CDPE…)"
                    maxLength={120}
                    value={form.missionLeadName}
                    onChange={e => setForm(f => ({ ...f, missionLeadName: e.target.value }))}
                />
            </div>

            <div>
                <label className="form-label">
                    État du véhicule *
                </label>
                <select
                    className="form-select"
                    value={form.conditionOut}
                    onChange={e => setForm(f => ({ ...f, conditionOut: e.target.value }))}
                    required
                >
                    {conditions.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
            </div>

            <div>
                <label className="form-label">
                    Propreté
                </label>
                <select
                    className="form-select"
                    value={form.cleanlinessOut}
                    onChange={e => setForm(f => ({ ...f, cleanlinessOut: e.target.value }))}
                >
                    {cleanlinesses.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
            </div>

            <ChecklistItems
                vehicleId={vehicle.id}
                qrToken={token}
                type="checkout"
                responses={checklistOut}
                onChange={setChecklistOut}
            />

            {mechanicalCheckDue && (
                <div style={{ display: 'grid', gap: 10 }}>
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
                                        setError(null);
                                    }}
                                >
                                    <ClipboardCheck size={15} aria-hidden="true" />
                                    {doMechanicalCheckNow ? 'La faire plus tard' : 'Faire la vérification maintenant'}
                                </button>
                            </div>
                        </div>
                    </div>
                    {doMechanicalCheckNow && (
                        <MechanicalCheckForm
                            value={mechanicalCheckForm}
                            onChange={next => {
                                setMechanicalCheckForm(next);
                                if (error) setError(null);
                            }}
                            disabled={submitting}
                            idPrefix="qr-checkout-mech"
                        />
                    )}
                </div>
            )}

            <div>
                <label className="form-label">
                    Commentaires
                </label>
                <textarea
                    className="form-textarea"
                    placeholder="Remarques optionnelles..."
                    value={form.commentsOut}
                    onChange={e => setForm(f => ({ ...f, commentsOut: e.target.value }))}
                />
            </div>

            <button
                type="submit"
                className="btn btn-primary btn-lg"
                disabled={submitting}
            >
                {submitting ? <Hourglass size={18} aria-hidden="true" /> : <KeyRound size={18} aria-hidden="true" />}
                {submitting ? 'Prise en cours...' : 'Confirmer l\'emprunt'}
            </button>
        </form>
    );
}
