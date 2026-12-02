import type { RenaultVehicleData } from '@/lib/renault';
import { canManageVehicles } from '@/lib/roles';
import FuelBar from '@/components/vehicle/FuelBar';
import DetailCard from '@/components/vehicle/DetailCard';
import MaintenanceCard from '@/components/vehicle/MaintenanceCard';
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
}: VehicleDetailGridProps) {
    // L'édition manuelle est ouverte tant qu'AUCUNE connexion n'existe — miroir client exact du
    // `SELECT 1 FROM VehicleConnection` de `metrics/route.ts`. Surtout pas `!isVehicleConnected()`,
    // qui afficherait le bouton pour un véhicule en `ERROR` que l'API refuse (correction V1).
    return (
        <div className="detail-grid">
            <DetailCard
                title="Kilométrage"
                value={
                    loadingRenault
                        ? '...'
                        : renaultData?.totalMileage !== null && renaultData?.totalMileage !== undefined
                            ? `${renaultData.totalMileage.toLocaleString('fr-FR')} km`
                            : `${vehicle.mileage.toLocaleString('fr-FR')} km`
                }
                onEdit={(vehicle.connection == null && canManageVehicles(userRoles)) ? onEditMetrics : undefined}
            />
            <DetailCard
                title={vehicle.fuelType === 'Électrique' ? 'Batterie' : (vehicle.fuelType === 'Diesel' ? 'Diesel' : 'Essence')}
                value={(() => {
                    if (loadingRenault) return '...';
                    if (vehicle.fuelType === 'Électrique') {
                        return renaultData?.batteryLevel !== null && renaultData?.batteryLevel !== undefined
                            ? `${renaultData.batteryLevel}%`
                            : `${vehicle.fuelLevel}%`;
                    }
                    if (renaultData?.fuelQuantity !== null && renaultData?.fuelQuantity !== undefined) {
                        return `${Math.min(Math.round((renaultData.fuelQuantity / (vehicle.maxFuelCapacity ?? 50)) * 100), 100)}%`;
                    }
                    return `${vehicle.fuelLevel}%`;
                })()}
                onEdit={(vehicle.connection == null && canManageVehicles(userRoles)) ? onEditMetrics : undefined}
            >
                <FuelBar
                    level={(() => {
                        if (vehicle.fuelType === 'Électrique') {
                            return renaultData?.batteryLevel !== null && renaultData?.batteryLevel !== undefined
                                ? renaultData.batteryLevel
                                : vehicle.fuelLevel;
                        }
                        if (renaultData?.fuelQuantity !== null && renaultData?.fuelQuantity !== undefined) {
                            return Math.min(Math.round((renaultData.fuelQuantity / (vehicle.maxFuelCapacity ?? 50)) * 100), 100);
                        }
                        return vehicle.fuelLevel;
                    })()}
                    electric={vehicle.fuelType === 'Électrique'}
                    style={{ marginTop: 8 }}
                />
            </DetailCard>
            <DetailCard
                title="Stationnement"
                value={vehicle.parkingSpot || '—'}
            />
            <DetailCard
                title="Nombre de sorties"
                value={vehicle.trips.length}
            />
            <VehicleIdentityCard vehicle={vehicle} onEdit={canManageVehicles(userRoles) ? onEditIdentity : undefined} />
            {/* Affichée dès qu'une échéance peut exister : MEC, surcharge ou suivi pollution. */}
            {(vehicle.firstRegistrationDate || vehicle.nextCtDateOverride || vehicle.nextPollutionDateOverride || vehicle.pollutionTracking) && (
                <MaintenanceCard
                    vehicle={vehicle}
                    records={maintenanceRecords}
                    onClick={onShowMaintenance}
                    onEdit={canManageVehicles(userRoles) ? onEditRevision : undefined}
                />
            )}
            {vehicle.type.toUpperCase().includes('VPSP') && (() => {
                let desinfValue: React.ReactNode = 'Non planifiée';
                let bgColor: string | undefined;
                let borderColor: string | undefined;
                let valueColor: string | undefined;

                if (vehicle.nextDesinfMaxDate) {
                    const today = new Date();
                    today.setHours(0, 0, 0, 0);
                    const deadline = new Date(vehicle.nextDesinfMaxDate);
                    deadline.setHours(0, 0, 0, 0);
                    const diffDays = Math.round((deadline.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

                    if (diffDays < 0) {
                        desinfValue = `En retard (${Math.abs(diffDays)}j)`;
                        bgColor = 'rgba(239, 68, 68, 0.07)';
                        borderColor = 'rgba(239, 68, 68, 0.4)';
                        valueColor = 'var(--status-maintenance)';
                    } else if (diffDays <= 14) {
                        desinfValue = `dans ${diffDays}j`;
                        bgColor = 'rgba(245, 158, 11, 0.07)';
                        borderColor = 'rgba(245, 158, 11, 0.4)';
                        valueColor = 'var(--status-inuse)';
                    } else {
                        desinfValue = `dans ${diffDays}j`;
                        bgColor = 'rgba(16, 185, 129, 0.07)';
                        borderColor = 'rgba(16, 185, 129, 0.3)';
                        valueColor = 'var(--status-available)';
                    }
                } else {
                    desinfValue = 'Non planifiée';
                }

                return (
                    <DetailCard
                        title="Prochaine désinf."
                        value={desinfValue}
                        subtitle="Voir l'historique"
                        backgroundColor={bgColor}
                        borderColor={borderColor}
                        valueStyle={valueColor ? { color: valueColor } : undefined}
                        onClick={onShowDesinfHistory}
                    />
                );
            })()}
            {vehicle.desinfTracking && !vehicle.type.toUpperCase().includes('VPSP') && (
                <DetailCard
                    title="Désinfections"
                    value="Voir l'historique"
                    subtitle="Suivi activé"
                    backgroundColor="rgba(16, 185, 129, 0.05)"
                    borderColor="rgba(16, 185, 129, 0.3)"
                    valueStyle={{ color: 'var(--status-available)', fontSize: 13 }}
                    onClick={onShowDesinfHistory}
                />
            )}
        </div>
    );
}
