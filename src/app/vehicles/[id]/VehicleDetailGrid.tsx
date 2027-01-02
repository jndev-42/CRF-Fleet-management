import type { RenaultVehicleData } from '@/lib/renault';
import { BatteryMedium, CircleParking, Fuel, Gauge, Route } from 'lucide-react';
import { DesinfectionIcon } from '@/components/icons';
import { canManageVehicles } from '@/lib/roles';
import FuelBar, { isFuelLow } from '@/components/vehicle/FuelBar';
import DetailCard, { deadlineTone, type DeadlineTone } from '@/components/vehicle/DetailCard';
import MaintenanceCard from '@/components/vehicle/MaintenanceCard';
import MechanicalCheckCard from '@/components/vehicle/MechanicalCheckCard';
import VehicleIdentityCard from '@/components/vehicle/VehicleIdentityCard';
import type { MaintenanceRecord, Vehicle } from './types';

interface VehicleDetailGridProps {
    vehicle: Vehicle;
    renaultData: RenaultVehicleData | null;
    loadingRenault: boolean;
    userRoles: string[];
    maintenanceRecords: MaintenanceRecord[];
    onEditMetrics: () => void;
    onEditIdentity: () => void;
    onShowMaintenance: () => void;
    onEditRevision: () => void;
    onShowDesinfHistory: () => void;
    onShowMechanicalCheckHistory?: () => void;
}

export default function VehicleDetailGrid({
    vehicle,
    renaultData,
    loadingRenault,
    userRoles,
    maintenanceRecords,
    onEditMetrics,
    onEditIdentity,
    onShowMaintenance,
    onEditRevision,
    onShowDesinfHistory,
    onShowMechanicalCheckHistory,
}: VehicleDetailGridProps) {
    // L'édition manuelle est ouverte tant qu'AUCUNE connexion n'existe — miroir client exact du
    // `SELECT 1 FROM VehicleConnection` de `metrics/route.ts`. Surtout pas `!isVehicleConnected()`,
    // qui afficherait le bouton pour un véhicule en `ERROR` que l'API refuse (correction V1).
    const canManage = canManageVehicles(userRoles);
    const editMetrics = vehicle.connection == null && canManage ? onEditMetrics : undefined;
    const electric = vehicle.fuelType === 'Électrique';
    const isVpsp = vehicle.type.toUpperCase().includes('VPSP');
    const level = energyLevel(vehicle, renaultData);
    const mileage = renaultData?.totalMileage ?? vehicle.mileage;

    return (
        <div className="detail-grid">
            <DetailCard
                title="Kilométrage"
                icon={Gauge}
                value={loadingRenault ? '...' : `${mileage.toLocaleString('fr-FR')} km`}
                onEdit={editMetrics}
            />
            <DetailCard
                title={electric ? 'Batterie' : (vehicle.fuelType === 'Diesel' ? 'Diesel' : 'Essence')}
                icon={electric ? BatteryMedium : Fuel}
                value={loadingRenault ? '...' : `${level}%`}
                valueStyle={!loadingRenault && isFuelLow(level) ? { color: 'var(--rouge-texte)' } : undefined}
                onEdit={editMetrics}
            >
                <FuelBar level={level} electric={electric} style={{ marginTop: 12 }} />
            </DetailCard>
            <DetailCard
                title="Stationnement"
                icon={CircleParking}
                value={vehicle.parkingSpot || '—'}
            />
            <DetailCard
                title="Nombre de sorties"
                icon={Route}
                value={vehicle.trips.length}
            />
            <VehicleIdentityCard vehicle={vehicle} onEdit={canManage ? onEditIdentity : undefined} />
            {/* Affichée dès qu'une échéance peut exister : MEC, surcharge ou suivi pollution. */}
            {(vehicle.firstRegistrationDate || vehicle.nextCtDateOverride || vehicle.nextPollutionDateOverride || vehicle.pollutionTracking) && (
                <MaintenanceCard
                    vehicle={vehicle}
                    records={maintenanceRecords}
                    onClick={onShowMaintenance}
                    onEdit={canManage ? onEditRevision : undefined}
                />
            )}
            {isVpsp && (
                <DetailCard
                    title="Prochaine désinf."
                    icon={DesinfectionIcon}
                    {...desinfDeadline(vehicle.nextDesinfMaxDate)}
                    subtitle="Voir l'historique"
                    onClick={onShowDesinfHistory}
                />
            )}
            {vehicle.desinfTracking && !isVpsp && (
                <DetailCard
                    title="Désinfections"
                    icon={DesinfectionIcon}
                    value="Suivi activé"
                    tone="succes"
                    subtitle="Voir l'historique"
                    onClick={onShowDesinfHistory}
                />
            )}
            {vehicle.mechanicalCheckStatus
                && (vehicle.mechanicalCheckEnabled || vehicle.mechanicalCheckStatus.totalCount > 0)
                && onShowMechanicalCheckHistory && (
                <MechanicalCheckCard
                    status={vehicle.mechanicalCheckStatus}
                    onClick={onShowMechanicalCheckHistory}
                />
            )}
        </div>
    );
}

/** Niveau de carburant ou de batterie en % : télémétrie si elle répond, sinon dernier relevé saisi. */
function energyLevel(vehicle: Vehicle, renaultData: RenaultVehicleData | null): number {
    if (vehicle.fuelType === 'Électrique') return renaultData?.batteryLevel ?? vehicle.fuelLevel;
    if (renaultData?.fuelQuantity !== null && renaultData?.fuelQuantity !== undefined) {
        return Math.min(Math.round((renaultData.fuelQuantity / (vehicle.maxFuelCapacity ?? 50)) * 100), 100);
    }
    return vehicle.fuelLevel;
}

/** Échéance de désinfection d'un VPSP : valeur et ton de la carte. */
function desinfDeadline(nextDesinfMaxDate: string | null | undefined): { value: string; tone?: DeadlineTone } {
    if (!nextDesinfMaxDate) return { value: 'Non planifiée' };
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const deadline = new Date(nextDesinfMaxDate);
    deadline.setHours(0, 0, 0, 0);
    const days = Math.round((deadline.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    return {
        value: days < 0 ? `En retard (${Math.abs(days)}j)` : `dans ${days}j`,
        tone: deadlineTone(days, 14),
    };
}
