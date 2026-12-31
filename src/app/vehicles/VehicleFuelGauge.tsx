import { BatteryMedium, Fuel } from 'lucide-react';
import type { RenaultVehicleData } from '@/lib/renault';
import { fuelTone } from '@/components/vehicle/FuelBar';
import type { DashboardVehicle } from './types';

interface Props {
    vehicle: Pick<DashboardVehicle, 'fuelType' | 'fuelLevel'>;
    /** Relevé en direct du constructeur ; sinon le niveau saisi au dernier retour. */
    renaultData: RenaultVehicleData | undefined;
    /** Porte l'ancre `data-tour="fuel-bar"` du tour guidé. */
    tourAnchor: boolean;
}

/** Niveau de carburant ou de batterie d'une carte véhicule. */
export default function VehicleFuelGauge({ vehicle, renaultData: live, tourAnchor }: Props) {
    const electric = live ? live.isElectric : vehicle.fuelType === 'Électrique';
    const quantity = live ? (live.isElectric ? live.batteryLevel : live.fuelQuantity) : vehicle.fuelLevel;
    const value = live && !live.isElectric ? `${quantity} L` : `${quantity}%`;
    // Le constructeur donne des litres : rapportés à un réservoir de 50 L.
    const percent = live && !live.isElectric ? Math.min(((quantity || 0) / 50) * 100, 100) : quantity || 0;
    const tone = fuelTone(percent);
    const Icon = electric ? BatteryMedium : Fuel;

    return (
        <div className="fuel-bar-container" {...(tourAnchor ? { 'data-tour': 'fuel-bar' } : {})}>
            <div className={`fuel-gauge ${tone}`}>
                <Icon size={18} aria-hidden="true" />
                <span className="sr-only">{electric ? 'Batterie' : 'Carburant'}{live ? ' en direct' : ''} : </span>
                <div className="fuel-bar">
                    <div className={`fuel-bar-fill ${tone}`} style={{ width: `${percent}%` }} />
                </div>
                <span>{value}</span>
            </div>
            {live && (
                <div style={{ fontSize: 12, lineHeight: '18px', color: 'var(--gris)', textAlign: 'right' }}>
                    Relevé en direct · autonomie {live.batteryAutonomy || live.fuelAutonomy || '—'} km
                </div>
            )}
        </div>
    );
}
