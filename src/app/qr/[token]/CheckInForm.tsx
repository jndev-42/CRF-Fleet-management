'use client';

import { useEffect, useRef, useState } from 'react';
import { CircleCheck, ClipboardCheck, Hourglass, Radio, TriangleAlert } from 'lucide-react';
import { DesinfectionIcon } from '@/components/icons';
import ChecklistItems from '@/components/vehicle/ChecklistItems';
import MechanicalCheckForm, {
    createInitialMechanicalCheckFormValue,
    toCheckInMechanicalCheckPayload,
    validateMechanicalCheckFormValue,
    type MechanicalCheckFormValue,
} from '@/components/vehicle/MechanicalCheckForm';
import UserCombobox from '@/components/ui/UserCombobox';
import MileageAnomalyModal from '@/components/ui/MileageAnomalyModal';
import {
    MAX_KM_PER_DAY,
    checkMileageAnomaly,
    elapsedDays,
    formatElapsed,
    negativeMileageMessage,
} from '@/lib/utils/mileageAnomaly';
import type { QRVehicle } from './types';
import styles from '../qr.module.css';
import CompletedMaintenanceFields, {
    EMPTY_COMPLETED_MAINTENANCE,
    completedMaintenancePayload,
} from '@/components/vehicle/CompletedMaintenanceFields';
import { MAINTENANCE_MISSION_TYPE, isVpspVehicleType } from '@/lib/mission-types';
import DesinfLevelsHelp from '@/components/vehicle/DesinfLevelsHelp';
import { requiresDesinfOnReturn, desinfTypeLabel, DESINF_RETURN_CHOICES, NO_DESINF } from '@/lib/desinfOnReturn';
import { DEFAULT_MIN_FUEL_RETURN_PERCENT, fuelThresholdLabel } from '@/lib/maintenanceUtils';

export default function CheckInForm({
    vehicle,
    token,
    onSuccess,
}: {
    vehicle: QRVehicle;
    token: string;
    onSuccess: () => void;
}) {
    // Forme brute plutôt que le helper : la charge utile QR est réduite à `{ status }` (C7),
    // l'importer créerait une dépendance au type `Vehicle` complet depuis le parcours public.
    const isConnected = vehicle.connection?.status === 'CONNECTED';
    const isDesinf = vehicle.activeTrip?.missionType === 'Désinfection';
    // Lot + type à chaque retour : non-VPSP avec desinfTracking, VPSP avec desinfOnReturn (jamais sur une mission Désinfection).
    const hasDesinfTracking = requiresDesinfOnReturn(vehicle, vehicle.activeTrip?.missionType);
    const isMaintenanceTrip = vehicle.activeTrip?.missionType === MAINTENANCE_MISSION_TYPE;
    const pollutionTracking = !!vehicle.pollutionTracking;
    const mechanicalCheckAlreadyDone = vehicle.activeTrip?.mechanicalCheck?.status === 'COMPLETED';
    const mechanicalCheckDue = vehicle.mechanicalCheckStatus?.due === true && !mechanicalCheckAlreadyDone;

    const [form, setForm] = useState({
        conditionIn: 'Bon état',
        cleanlinessIn: 'Propre',
        incident: '',
        commentsIn: '',
        parkingIn: vehicle.parkingSpot || '',
        mileageIn: vehicle.mileage,
        fuelIn: vehicle.fuelLevel,
    });
    const [checklistIn, setChecklistIn] = useState<Record<string, boolean>>({});
    const [desinfResponsableId, setDesinfResponsableId] = useState('');
    const [desinfLotNumber, setDesinfLotNumber] = useState('');
    const [desinfType, setDesinfType] = useState('');
    // « Pas de désinf » : ni lot ni responsable, rien dans l'historique des désinfections.
    const noDesinf = desinfType === NO_DESINF;
    const [completedMaintenance, setCompletedMaintenance] = useState(EMPTY_COMPLETED_MAINTENANCE);
    const [mechanicalCheckForm, setMechanicalCheckForm] = useState<MechanicalCheckFormValue>(createInitialMechanicalCheckFormValue);
    const [users, setUsers] = useState<{ id: string; name: string | null; email: string }[]>([]);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [mileageConfirm, setMileageConfirm] =
        useState<{ delta: number; maxKm: number; durationLabel: string } | null>(null);
    /** Anti-boucle : un second MILEAGE_CONFIRM_REQUIRED après confirmation affiche l'erreur brute. */
    const confirmSentRef = useRef(false);

    // Ce formulaire n'a pas de bascule « saisie manuelle » : son équivalent strict est !isConnected,
    // qui conditionne déjà l'envoi de mileageIn. activeTrip peut être null → garde obligatoire.
    // Champ vidé : form.mileageIn est typé `number` et alimenté par Number(e.target.value),
    // donc vider le champ donne 0 (jamais ''), soit un 'negative' transitoire assumé —
    // l'input porte `required`, l'état n'est de toute façon pas soumettable. Le garde
    // `typeof === 'number'` de CheckInModal serait ici toujours vrai : ne pas le recopier.
    const activeTrip = vehicle.activeTrip;
    const mileageAnomaly = !isConnected && activeTrip
        ? checkMileageAnomaly(form.mileageIn, activeTrip.mileageOut, activeTrip.checkOutAt)
        : null;

    useEffect(() => {
        if (!isDesinf && !hasDesinfTracking) return;
        // Route dédiée : `GET /api/users` est réservé aux gestionnaires, un chauffeur y
        // recevait un 403 — liste vide, et retour d'une désinfection impossible.
        fetch(`/api/qr/${encodeURIComponent(token)}/desinf-responsables`)
            .then(res => { if (!res.ok) throw new Error(`Erreur HTTP ${res.status}`); return res.json(); })
            .then(data => { if (data.users) setUsers(data.users); })
            .catch(console.error);
    }, [isDesinf, hasDesinfTracking, token]);

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();

        if (isDesinf && (!desinfResponsableId || !desinfLotNumber.trim())) {
            setError('Le responsable de la désinfection et le numéro de lot sont obligatoires.');
            return;
        }

        if (hasDesinfTracking && (!desinfType || (!noDesinf && !desinfLotNumber.trim()))) {
            setError('Le numéro de lot et le type de désinfection sont obligatoires.');
            return;
        }

        if (mechanicalCheckDue) {
            const mechErr = validateMechanicalCheckFormValue(mechanicalCheckForm, true);
            if (mechErr) {
                setError(mechErr);
                return;
            }
        }

        // Modale ouverte avant tout envoi : « Corriger » ne doit déclencher aucune requête.
        if (mileageAnomaly === 'excessive' && activeTrip) {
            setMileageConfirm({
                delta: form.mileageIn - activeTrip.mileageOut,
                maxKm: MAX_KM_PER_DAY * elapsedDays(activeTrip.checkOutAt),
                durationLabel: formatElapsed(activeTrip.checkOutAt),
            });
            return;
        }

        await doSubmit(false);
    }

    async function doSubmit(confirmed: boolean) {
        if (confirmed) confirmSentRef.current = true;
        setSubmitting(true);
        setError(null);

        try {
            const desinfResponsableUser = users.find(u => u.id === desinfResponsableId);
            const desinfResponsableName = desinfResponsableUser?.name || desinfResponsableUser?.email || undefined;

            const body: Record<string, unknown> = {
                conditionIn: form.conditionIn,
                cleanlinessIn: form.cleanlinessIn,
                commentsIn: form.commentsIn || undefined,
                incident: form.incident || undefined,
                parkingIn: form.parkingIn || undefined,
                checklistIn: Object.keys(checklistIn).length > 0 ? checklistIn : undefined,
                desinfResponsable: isDesinf ? desinfResponsableName : undefined,
                desinfLotNumber: isDesinf ? desinfLotNumber.trim() : (hasDesinfTracking && !noDesinf ? desinfLotNumber.trim() : undefined),
                desinfType: isDesinf ? undefined : (hasDesinfTracking ? desinfType : undefined),
                completedMaintenance: isMaintenanceTrip
                    ? completedMaintenancePayload(completedMaintenance, pollutionTracking)
                    : undefined,
                mechanicalCheck: mechanicalCheckDue
                    ? toCheckInMechanicalCheckPayload(mechanicalCheckForm)
                    : undefined,
            };

            // For non-connected vehicles, user must provide km and fuel
            if (!isConnected) {
                body.mileageIn = form.mileageIn;
                body.fuelIn = form.fuelIn;
                if (confirmed) body.confirmMileageAnomaly = true;
            }

            const res = await fetch(`/api/qr/${token}/checkin`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });

            const json = await res.json();
            if (res.ok) {
                onSuccess();
            } else {
                // Divergence d'horloge front/serveur : la modale est peuplée EXCLUSIVEMENT
                // depuis les champs du corps 400, jamais par recalcul local.
                if (json.code === 'MILEAGE_CONFIRM_REQUIRED' && !confirmSentRef.current) {
                    setMileageConfirm({
                        delta: json.delta,
                        maxKm: json.maxKm,
                        durationLabel: json.durationLabel,
                    });
                    return;
                }
                setError(json.error || 'Erreur lors du retour du véhicule');
            }
        } catch {
            setError('Erreur de connexion');
        } finally {
            setSubmitting(false);
        }
    }

    const conditions = ['Bon état', 'Acceptable', 'Dégradé', 'Problème signalé'];
    const cleanlinesses = ['Propre', 'Correct', 'Sale'];

    return (
        <>
        <form onSubmit={handleSubmit} className={styles.form}>
            {error && (
                <div className="alerte danger" role="alert">
                    <TriangleAlert size={18} aria-hidden="true" />
                    <div>{error}</div>
                </div>
            )}

            {!isConnected && (
                <>
                    <div>
                        <label className="form-label">
                            Kilométrage retour *
                        </label>
                        <input
                            className="form-input"
                            type="number"
                            min={0}
                            value={form.mileageIn}
                            onChange={e => {
                                // Nouvelle valeur = nouvelle décision : la confirmation
                                // précédente ne doit pas court-circuiter la modale.
                                confirmSentRef.current = false;
                                setForm(f => ({ ...f, mileageIn: Number(e.target.value) }));
                            }}
                            style={mileageAnomaly === 'negative' ? { borderColor: 'var(--danger-texte)' } : undefined}
                            aria-invalid={mileageAnomaly === 'negative' ? true : undefined}
                            required
                        />
                        {mileageAnomaly === 'negative' && activeTrip && (
                            <div className={styles.fieldError}>
                                {negativeMileageMessage(activeTrip.mileageOut)}
                            </div>
                        )}
                    </div>
                    <div>
                        <label className="form-label">
                            {vehicle.fuelType === 'Électrique' ? 'Batterie (%)' : 'Carburant (%)'} *
                        </label>
                        <input
                            className="form-input"
                            type="number"
                            min={0}
                            max={100}
                            value={form.fuelIn}
                            onChange={e => setForm(f => ({ ...f, fuelIn: Number(e.target.value) }))}
                            required
                        />
                        {vehicle.fuelType !== 'Électrique' && (
                            <div className="form-hint">
                                En dessous de {fuelThresholdLabel(vehicle.minFuelReturnPercent ?? DEFAULT_MIN_FUEL_RETURN_PERCENT)}, le plein doit être fait avant le retour sinon le signaler
                            </div>
                        )}
                    </div>
                </>
            )}

            {isConnected && (
                <div className="alerte succes">
                    <Radio size={18} aria-hidden="true" />
                    <span>Véhicule connecté — kilométrage et carburant récupérés automatiquement.</span>
                </div>
            )}

            <div>
                <label className="form-label">
                    État du véhicule au retour *
                </label>
                <select
                    className="form-select"
                    value={form.conditionIn}
                    onChange={e => setForm(f => ({ ...f, conditionIn: e.target.value }))}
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
                    value={form.cleanlinessIn}
                    onChange={e => setForm(f => ({ ...f, cleanlinessIn: e.target.value }))}
                >
                    {cleanlinesses.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
            </div>

            <ChecklistItems
                vehicleId={vehicle.id}
                qrToken={token}
                type="checkin"
                responses={checklistIn}
                onChange={setChecklistIn}
            />

            {mechanicalCheckAlreadyDone && (
                <div className="alerte succes" role="status">
                    <CircleCheck size={18} aria-hidden="true" />
                    <span>Vérification mécanique mensuelle déjà effectuée pour cette sortie.</span>
                </div>
            )}

            {mechanicalCheckDue && (
                <div className={styles.group}>
                    <h3 className={styles.groupTitle}>
                        <ClipboardCheck size={18} aria-hidden="true" />
                        Vérification mécanique mensuelle *
                    </h3>
                    <MechanicalCheckForm
                        value={mechanicalCheckForm}
                        onChange={next => {
                            setMechanicalCheckForm(next);
                            if (error) setError(null);
                        }}
                        allowSkip
                        disabled={submitting}
                        idPrefix="qr-checkin-mech"
                    />
                </div>
            )}

            {isMaintenanceTrip && (
                <CompletedMaintenanceFields
                    value={completedMaintenance}
                    onChange={setCompletedMaintenance}
                    pollutionTracking={pollutionTracking}
                    idPrefix="qr-checkin-maintenance"
                />
            )}

            {/* Champs Désinfection — VPSP (mission Désinfection) */}
            {isDesinf && (
                <div className={styles.group}>
                    <h3 className={styles.groupTitle}>
                        <DesinfectionIcon size={18} aria-hidden="true" />
                        Informations de désinfection
                    </h3>
                    <div>
                        <label className="form-label">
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
                    <div>
                        <label className="form-label">
                            Numéro de lot de désinf. *
                        </label>
                        <input
                            className="form-input"
                            type="text"
                            placeholder="Ex : LOT-2026-001"
                            value={desinfLotNumber}
                            onChange={e => setDesinfLotNumber(e.target.value)}
                            required
                        />
                    </div>
                </div>
            )}

            {/* Champs Désinfection à chaque retour — option activée sur le véhicule (hors mission Désinfection) */}
            {hasDesinfTracking && (
                <div className={styles.group}>
                    <h3 className={styles.groupTitle}>
                        <DesinfectionIcon size={18} aria-hidden="true" />
                        Suivi de désinfection
                    </h3>
                    <div>
                        <label className="form-label">
                            Type de désinfection *
                        </label>
                        <select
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
                    <div>
                        <label className="form-label">
                            Numéro de lot du produit *
                        </label>
                        <input
                            className="form-input"
                            type="text"
                            placeholder="Ex : LOT-2026-001"
                            value={desinfLotNumber}
                            onChange={e => setDesinfLotNumber(e.target.value)}
                            required
                        />
                    </div>
                    )}
                </div>
            )}

            <div>
                <label className="form-label">
                    Emplacement de stationnement
                </label>
                <input
                    className="form-input"
                    type="text"
                    placeholder="Ex : Place A3"
                    value={form.parkingIn}
                    onChange={e => setForm(f => ({ ...f, parkingIn: e.target.value }))}
                />
            </div>

            <div>
                <label className="form-label">
                    Commentaires / Incident
                </label>
                <textarea
                    className="form-textarea"
                    placeholder="Décrivez tout problème constaté..."
                    value={form.commentsIn}
                    onChange={e => setForm(f => ({ ...f, commentsIn: e.target.value }))}
                />
            </div>

            <button
                type="submit"
                className="btn btn-primary btn-lg"
                disabled={submitting || mileageAnomaly === 'negative'}
            >
                {submitting ? <Hourglass size={18} aria-hidden="true" /> : <CircleCheck size={18} aria-hidden="true" />}
                {submitting ? 'Retour en cours...' : 'Confirmer le retour'}
            </button>
        </form>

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
        </>
    );
}
