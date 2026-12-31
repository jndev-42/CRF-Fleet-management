import { Fuel, Zap } from 'lucide-react';
import { BoiteAutoIcon, BoiteManuelleIcon, DesinfectionIcon, DsaIcon, VEHICLE_STATUS_ICONS, VehicleTypeIcon } from '@/components/icons';
import { canManageVehicles } from '@/lib/roles';
import { Vehicle } from '@/app/vehicles/[id]/types';
import { statusClass, statusLabels } from '@/app/vehicles/[id]/utils';
import { hasDesinfOnReturnOption } from '@/lib/desinfOnReturn';
import styles from './VehicleBadges.module.css';

interface VehicleBadgesProps {
    vehicle: Vehicle;
    userRoles: string[];
    onToggleDSA: () => Promise<void>;
    /**
     * When true (vehicle detail page only), the DSA badge becomes clickable for admins
     * and a grayed-out badge is shown when DSA is absent.
     * On the dashboard card this should be false/omitted.
     */
    showAdminDsaToggle?: boolean;
}

/**
 * Caractéristiques du véhicule. Sur la fiche, le badge DSA d'un gestionnaire est un bouton :
 * plein si le DSA est à bord, en pointillé sinon (invisible pour les autres rôles).
 */
export default function VehicleBadges({ vehicle, userRoles, onToggleDSA, showAdminDsaToggle = false }: VehicleBadgesProps) {
    const isAdmin = canManageVehicles(userRoles);

    const canToggleDsa = isAdmin && showAdminDsaToggle;
    const StatusIcon = VEHICLE_STATUS_ICONS[vehicle.status];

    /** DSA : simple badge, ou bouton qui l'ajoute et le retire pour un gestionnaire sur la fiche. */
    function renderDSABadge() {
        const content = <><DsaIcon size={14} aria-hidden="true" />DSA</>;
        if (canToggleDsa) {
            return (
                <button
                    type="button"
                    className={`vehicle-type-badge ${styles.toggle}${vehicle.hasDSA ? '' : ` ${styles.absent}`}`}
                    aria-pressed={vehicle.hasDSA}
                    onClick={onToggleDSA}
                    title={vehicle.hasDSA ? 'Cliquer pour retirer le DSA' : 'Cliquer pour ajouter le DSA'}
                >
                    {content}
                </button>
            );
        }
        return vehicle.hasDSA ? <span className="vehicle-type-badge">{content}</span> : null;
    }

    return (
        <div className={styles.badges}>
            <span className={`status-badge ${statusClass[vehicle.status] || 'available'}`}>
                {StatusIcon && <StatusIcon size={14} aria-hidden="true" />}
                {statusLabels[vehicle.status] || vehicle.status}
            </span>

            <span className="vehicle-type-badge">
                <VehicleTypeIcon type={vehicle.type} size={14} aria-hidden="true" />
                {vehicle.type}
            </span>

            {renderDSABadge()}

            {/* Suivi désinfection à chaque retour — non-VPSP (desinfTracking) ou VPSP (desinfOnReturn) */}
            {hasDesinfOnReturnOption(vehicle) && (
                <span className="vehicle-type-badge">
                    <DesinfectionIcon size={14} aria-hidden="true" />
                    Suivi désinf.
                </span>
            )}

            {vehicle.fuelType && (
                <span className="vehicle-type-badge">
                    {vehicle.fuelType === 'Électrique' ? <Zap size={14} aria-hidden="true" /> : <Fuel size={14} aria-hidden="true" />}
                    {vehicle.fuelType}
                </span>
            )}

            {vehicle.transmission && (
                <span className="vehicle-type-badge">
                    {vehicle.transmission === 'Automatique' ? <BoiteAutoIcon size={14} aria-hidden="true" /> : <BoiteManuelleIcon size={14} aria-hidden="true" />}
                    {vehicle.transmission}
                </span>
            )}
        </div>
    );
}
