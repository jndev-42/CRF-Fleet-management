import { CircleCheck, MapPin, Route, Wrench } from 'lucide-react';
import { VehicleTypeIcon } from '@/components/icons';
import StatusBadge from '@/components/ui/StatusBadge';
import FuelBar from '@/components/vehicle/FuelBar';
import VehiclePhoto from '@/components/vehicle/VehiclePhoto';
import type { QRVehicle } from './types';
import { formatDate } from './types';
import styles from '../qr.module.css';

function VehicleStatus({ status }: { status: QRVehicle['status'] }) {
    if (status === 'AVAILABLE') return <StatusBadge tone="succes" icon={CircleCheck}>Disponible</StatusBadge>;
    if (status === 'IN_USE') return <StatusBadge tone="attente" icon={Route}>En mission</StatusBadge>;
    return <StatusBadge tone="danger" icon={Wrench}>Indisponible</StatusBadge>;
}

export default function VehicleInfoCard({ vehicle, photoSrc }: { vehicle: QRVehicle; photoSrc?: string | null }) {
    const activeTrip = vehicle.activeTrip;

    return (
        <>
            {/* Vehicle info card */}
            <div className={`detail-card ${styles.vehicle}`}>
                <div className={styles.vehicleHead}>
                    {photoSrc && <VehiclePhoto src={photoSrc} vehicleName={vehicle.name} />}
                    <h1 className="page-title">{vehicle.name}</h1>
                </div>
                <div className={styles.chips}>
                    <span className="vehicle-detail-plate">{vehicle.plate}</span>
                    <span className="vehicle-type-badge">
                        <VehicleTypeIcon type={vehicle.type} size={14} aria-hidden="true" />
                        {vehicle.type}
                    </span>
                    <VehicleStatus status={vehicle.status} />
                </div>

                <div className={styles.figures}>
                    <div>
                        <div className="meta-label">Kilométrage</div>
                        <div className={styles.figure}>{vehicle.mileage.toLocaleString('fr-FR')} km</div>
                    </div>
                    <div>
                        <div className="meta-label">{vehicle.fuelType === 'Électrique' ? 'Batterie' : 'Carburant'}</div>
                        <div className={styles.figure}>{vehicle.fuelLevel}%</div>
                        <FuelBar level={vehicle.fuelLevel} electric={vehicle.fuelType === 'Électrique'} style={{ marginTop: 4 }} />
                    </div>
                </div>

                {vehicle.parkingSpot && (
                    <div className={styles.parking}>
                        <MapPin className="icone-texte" aria-hidden="true" />
                        Stationnement : <strong>{vehicle.parkingSpot}</strong>
                    </div>
                )}
            </div>

            {/* Active trip info */}
            {activeTrip && (
                <div className={`alerte attente ${styles.trip}`}>
                    <Route size={18} aria-hidden="true" />
                    <div>
                        <div className={styles.tripTitle}>
                            En mission avec {activeTrip.driverName || activeTrip.driverEmail}
                            {(activeTrip.secondDriverName || activeTrip.secondDriverEmail) && ` et ${activeTrip.secondDriverName || activeTrip.secondDriverEmail}`}
                        </div>
                        <div>
                            Depuis le {formatDate(activeTrip.checkOutAt)} · {activeTrip.missionType}
                            {activeTrip.missionName && ` : ${activeTrip.missionName}`}
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
