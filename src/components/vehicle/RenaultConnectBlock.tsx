import React from 'react';
import { BatteryMedium, Fuel, Gauge, Plug, Route, Unplug } from 'lucide-react';
import type { RenaultVehicleData } from '@/lib/renault';
import { formatDate } from '@/app/vehicles/[id]/utils';
import DetailCard from './DetailCard';
import FuelBar from './FuelBar';

interface RenaultConnectBlockProps {
    renaultData: RenaultVehicleData | null;
    loadingRenault: boolean;
}

/**
 * Renders telemetry and vehicle statuses directly from the Renault Connect API.
 */
export default function RenaultConnectBlock({ renaultData, loadingRenault }: RenaultConnectBlockProps) {
    if (!renaultData && !loadingRenault) return null;

    return (
        <div style={{ marginBottom: 24 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 12px', marginBottom: 16 }}>
                <h2 className="section-title">Renault Connect</h2>
                {loadingRenault && <div className="loading-spinner" style={{ width: 16, height: 16, borderWidth: 2 }} />}
                {!loadingRenault && renaultData && (
                    <span style={{ fontSize: 13, color: 'var(--gris)' }}>
                        Actualisé le {formatDate(renaultData.batteryTimestamp || renaultData.cockpitTimestamp || new Date().toISOString())}
                    </span>
                )}
            </div>

            {!loadingRenault && renaultData && (
                <div className="detail-grid">
                    {(renaultData.totalMileage !== null) && (
                        <DetailCard
                            title="Kilométrage (réel)"
                            icon={Gauge}
                            value={`${renaultData.totalMileage.toLocaleString('fr-FR')} km`}
                            subtitle="Remonte par la télématique"
                        />
                    )}

                    {renaultData.isElectric ? (
                        <>
                            <DetailCard title="Batterie (réelle)" icon={BatteryMedium} value={`${renaultData.batteryLevel}%`}>
                                <FuelBar level={renaultData.batteryLevel || 0} electric style={{ marginTop: 12 }} />
                            </DetailCard>
                            <DetailCard
                                title="Autonomie estimée"
                                icon={Route}
                                value={`${renaultData.batteryAutonomy} km`}
                                subtitle="Liée à la charge actuelle"
                            />
                            <DetailCard
                                title="État de charge"
                                icon={renaultData.plugStatus === 1 ? Plug : Unplug}
                                value={`${renaultData.plugStatus === 1 ? 'Branché' : 'Non branché'}${renaultData.chargingStatus === 1 ? ' (En charge)' : ''}`}
                                valueStyle={{ fontSize: 22, lineHeight: '28px' }}
                            />
                        </>
                    ) : (
                        <>
                            <DetailCard title="Carburant estimé" icon={Fuel} value={`${renaultData.fuelQuantity} L`} />
                            <DetailCard title="Autonomie estimée" icon={Route} value={`${renaultData.fuelAutonomy} km`} />
                        </>
                    )}
                </div>
            )}
        </div>
    );
}
