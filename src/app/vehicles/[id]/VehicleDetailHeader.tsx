import { CircleCheck, ClipboardList, KeyRound, ListChecks, Pencil, QrCode, Siren, Trash2, Wrench } from 'lucide-react';
import MenuActions from '@/components/ui/MenuActions';
import VehicleBadges from '@/components/vehicle/VehicleBadges';
import VehiclePhoto from '@/components/vehicle/VehiclePhoto';
import { vehiclePhotoUrl } from '@/lib/vehiclePhoto';
import { canManageVehicles } from '@/lib/roles';
import { getBorrowEligibility, getBorrowDenialTitle } from '@/lib/vehicleBorrowEligibility';
import type { Trip, Vehicle } from './types';

interface VehicleDetailHeaderProps {
    vehicle: Vehicle;
    userRoles: string[];
    isDtView: boolean;
    isReservedByOther: boolean;
    licenseBlocked: boolean;
    activeTrip: Trip | undefined;
    canCheckIn: boolean;
    onShowQR: () => void;
    onToggleDSA: () => void;
    /** Absent : pas de suppression (ex. UL attributaire d'un véhicule de DT). */
    onDelete?: () => void;
    onCheckOut: () => void;
    onCheckIn: () => void;
    onDeclareIncident: () => void;
    onShowIncidentHistory: () => void;
    onToggleMaintenance: () => void;
    onEditVehicle: () => void;
    onManageChecklist: () => void;
}

export default function VehicleDetailHeader({
    vehicle,
    userRoles,
    isDtView,
    isReservedByOther,
    licenseBlocked,
    activeTrip,
    canCheckIn,
    onShowQR,
    onToggleDSA,
    onDelete,
    onCheckOut,
    onCheckIn,
    onDeclareIncident,
    onShowIncidentHistory,
    onToggleMaintenance,
    onEditVehicle,
    onManageChecklist,
}: VehicleDetailHeaderProps) {
    const canManage = canManageVehicles(userRoles);
    const photoSrc = vehiclePhotoUrl(`/api/vehicles/${encodeURIComponent(vehicle.name)}/photo`, vehicle.photoUpdatedAt);

    return (
        <div className="vehicle-detail-header">
            <div className="vehicle-detail-info">
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    {photoSrc && <VehiclePhoto src={photoSrc} vehicleName={vehicle.name} />}
                    <h1 className="page-title">{vehicle.name}</h1>
                    <button
                        type="button"
                        className="icon-btn"
                        onClick={onShowQR}
                        title="Générer un QR Code pour cette page"
                        aria-label="Afficher le QR code du véhicule"
                    >
                        <QrCode size={20} aria-hidden="true" />
                    </button>
                </div>
                <div><span className="vehicle-detail-plate">{vehicle.plate}</span></div>
                <VehicleBadges
                    vehicle={vehicle}
                    userRoles={userRoles}
                    showAdminDsaToggle={!isDtView}
                    onToggleDSA={async () => {
                        if (isDtView) return;
                        onToggleDSA();
                    }}
                />
            </div>
            <div className="vehicle-detail-actions">
                {!isDtView && vehicle.status === 'AVAILABLE' && (() => {
                    const eligibilityInput = {
                        vehicleStatus: vehicle.status,
                        vehicleType: vehicle.type,
                        userRoles,
                        isReservedByOther,
                        licenseBlocked,
                        isDtView,
                        hasActiveMaintenance: Boolean(vehicle.activeMaintenance),
                    };
                    const { canBorrow } = getBorrowEligibility(eligibilityInput);
                    const titleAttr = getBorrowDenialTitle(eligibilityInput);

                    return (
                        <button
                            className={`btn btn-primary btn-lg ${!canBorrow ? 'disabled' : ''}`}
                            onClick={() => { if (canBorrow) onCheckOut(); }}
                            disabled={!canBorrow}
                            title={titleAttr}
                            aria-label={`Prendre le véhicule ${vehicle.name}`}
                        >
                            <KeyRound size={18} aria-hidden="true" />
                            Prendre le véhicule
                        </button>
                    );
                })()}
                {!isDtView && vehicle.status === 'IN_USE' && activeTrip && (
                    <button
                        className={`btn btn-primary btn-lg ${!canCheckIn ? 'disabled' : ''}`}
                        onClick={() => { if (canCheckIn) onCheckIn(); }}
                        disabled={!canCheckIn}
                        title={!canCheckIn ? "Seul l'emprunteur ou un admin peut rendre ce véhicule" : ""}
                    >
                        <CircleCheck size={18} aria-hidden="true" />
                        Rendre le véhicule
                    </button>
                )}
                {!isDtView && (
                    <button
                        className="btn btn-secondary"
                        onClick={onDeclareIncident}
                    >
                        <Siren size={18} aria-hidden="true" />
                        Déclarer un incident
                    </button>
                )}
                {isDtView ? (
                    <button type="button" className="btn btn-secondary" onClick={onShowIncidentHistory}>
                        <ClipboardList size={18} aria-hidden="true" />
                        Historique des incidents
                    </button>
                ) : (
                    <MenuActions>
                        <button type="button" onClick={onShowIncidentHistory}>
                            <ClipboardList size={18} aria-hidden="true" />
                            Historique des incidents
                        </button>
                        {/*
                          * Mettre en maintenance reste possible sur un véhicule EMPRUNTÉ : c'est même
                          * le cas nominal — quelqu'un prend le véhicule justement pour l'amener à
                          * l'atelier, et la maintenance doit pouvoir être déclarée avant son retour.
                          * L'ancienne garde `status !== 'IN_USE'` rendait ce geste impossible.
                          *
                          * « Remettre en service » ne peut pas apparaître ici sur un véhicule
                          * emprunté : ce libellé exige `status === 'MAINTENANCE'`, et la maintenance
                          * n'écrase jamais IN_USE (clauses `AND status != 'IN_USE'` de
                          * `maintenance-events/route.ts`, et `computeEffectiveStatus` qui ne dérive
                          * jamais MAINTENANCE depuis IN_USE). Le seul chemin de remise en service vit
                          * dans `MaintenanceBanner`, où il est fermé tant qu'un trajet est ouvert.
                          *
                          * Bouton masqué quand le véhicule est emprunté ET déjà en maintenance : le
                          * bandeau porte alors l'information, et rouvrir la modale ne ferait qu'empiler
                          * une seconde ligne de maintenance sur la même période.
                          */}
                        {canManage && !(vehicle.status === 'IN_USE' && vehicle.activeMaintenance) && (
                            <button type="button" onClick={onToggleMaintenance}>
                                {vehicle.status === 'MAINTENANCE' ? <CircleCheck size={18} aria-hidden="true" /> : <Wrench size={18} aria-hidden="true" />}
                                {vehicle.status === 'MAINTENANCE' ? 'Remettre en service' : 'Maintenance'}
                            </button>
                        )}
                        {canManage && (
                            <>
                                <button type="button" onClick={onEditVehicle}>
                                    <Pencil size={18} aria-hidden="true" />
                                    Éditer le véhicule
                                </button>
                                <button type="button" onClick={onManageChecklist}>
                                    <ListChecks size={18} aria-hidden="true" />
                                    Gérer la checklist
                                </button>
                                {onDelete && (
                                    <button type="button" className="danger" onClick={onDelete}>
                                        <Trash2 size={18} aria-hidden="true" />
                                        Supprimer le véhicule
                                    </button>
                                )}
                            </>
                        )}
                    </MenuActions>
                )}
            </div>
        </div>
    );
}
