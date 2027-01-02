import { CircleCheck, ClipboardCheck, KeyRound, Route, Siren, TriangleAlert, Wrench } from 'lucide-react';
import type { QRVehicle } from './types';
import styles from '../qr.module.css';

export default function QRActions({
    vehicle,
    canCheckIn,
    canPerformMechanicalCheck,
    licenseBlocked = false,
    onCheckOut,
    onCheckIn,
    onMechanicalCheck,
    onDeclareIncident,
}: {
    vehicle: QRVehicle;
    canCheckIn: boolean | null;
    /** Conducteur, second conducteur ou gestionnaire véhicule (peut effectuer la vérification mécanique en cours de sortie). */
    canPerformMechanicalCheck?: boolean;
    /** Papiers bloqués : l'emprunt est refusé (le serveur répond 403 de toute façon). */
    licenseBlocked?: boolean;
    onCheckOut: () => void;
    onCheckIn: () => void;
    onMechanicalCheck?: () => void;
    onDeclareIncident: () => void;
}) {
    const canMechanical = canPerformMechanicalCheck ?? Boolean(canCheckIn);
    const mechanicalCheckDone = vehicle.activeTrip?.mechanicalCheck?.status === 'COMPLETED';
    const mechanicalCheckDue = vehicle.mechanicalCheckStatus?.due === true && !mechanicalCheckDone;
    return (
        <div className={styles.actions}>
            {vehicle.status === 'AVAILABLE' && (
                <button
                    className={`btn btn-primary btn-lg ${licenseBlocked ? 'disabled' : ''}`}
                    onClick={() => { if (!licenseBlocked) onCheckOut(); }}
                    disabled={licenseBlocked}
                    title={licenseBlocked ? "Vos papiers n'ont pas été validés — emprunt bloqué." : ''}
                >
                    <KeyRound size={18} aria-hidden="true" />
                    Emprunter ce véhicule
                </button>
            )}

            {vehicle.status === 'AVAILABLE' && licenseBlocked && (
                <div role="alert" className="alerte danger">
                    <TriangleAlert size={18} aria-hidden="true" />
                    <div>
                        Vos papiers n&apos;ont pas été validés dans les délais — emprunt impossible.
                        Présentez vos papiers à votre DLUS/DLAS.
                    </div>
                </div>
            )}

            {vehicle.status === 'IN_USE' && canMechanical && (
                <>
                    {mechanicalCheckDue && onMechanicalCheck && (
                        <button className="btn btn-secondary btn-lg" onClick={onMechanicalCheck}>
                            <ClipboardCheck size={18} aria-hidden="true" />
                            Vérification mécanique
                        </button>
                    )}
                    {mechanicalCheckDone && (
                        <div className="alerte succes" role="status">
                            <CircleCheck size={18} aria-hidden="true" />
                            <span>Vérification mécanique mensuelle effectuée pour cette sortie.</span>
                        </div>
                    )}
                </>
            )}

            {vehicle.status === 'IN_USE' && canCheckIn && (
                <button className="btn btn-primary btn-lg" onClick={onCheckIn}>
                    <CircleCheck size={18} aria-hidden="true" />
                    Rendre ce véhicule
                </button>
            )}

            {vehicle.status === 'IN_USE' && !canCheckIn && (
                <div className="alerte neutre">
                    <Route size={18} aria-hidden="true" />
                    <div>
                        Ce véhicule est actuellement en mission.<br />
                        Seul l&apos;emprunteur peut le rendre via ce QR Code.
                    </div>
                </div>
            )}

            {vehicle.status === 'MAINTENANCE' && (
                <div className="alerte neutre">
                    <Wrench size={18} aria-hidden="true" />
                    <div>Ce véhicule est en maintenance et n&apos;est pas disponible.</div>
                </div>
            )}

            <button className="btn btn-incident" onClick={onDeclareIncident}>
                <Siren size={16} aria-hidden="true" />
                Déclarer un incident
            </button>
        </div>
    );
}
