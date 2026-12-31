import { CircleCheck, Wrench } from 'lucide-react';
import { formatDate } from './utils';
import { canManageVehicles } from '@/lib/roles';
import type { Vehicle } from './types';
import styles from './banners.module.css';

interface MaintenanceBannerProps {
    vehicle: Vehicle;
    userRoles: string[];
    /**
     * Autorise le bouton « Remettre en service ». Requis (non optionnel) : chaque
     * call-site doit trancher explicitement — remettre en service un véhicule
     * physiquement dehors (`Trip` ouvert) autoriserait un second check-out concurrent.
     */
    canEndMaintenance: boolean;
    onEndMaintenance: () => void;
}

export default function MaintenanceBanner({ vehicle, userRoles, canEndMaintenance, onEndMaintenance }: MaintenanceBannerProps) {
    return (
        <div role="status" aria-live="polite" className={`alerte danger ${styles.banner}`}>
            <Wrench size={20} aria-hidden="true" />
            <div className={styles.content}>
                <div className={styles.text}>
                    <div className={styles.title}>Ce véhicule est actuellement en maintenance</div>
                    {/* `&&` et non un ternaire : le seul call-site (`VehicleDetailBanners`) gate
                        déjà sur `vehicle.activeMaintenance`, le repli était inatteignable. */}
                    {vehicle.activeMaintenance && (
                        <div className={styles.meta}>
                            <div>
                                <strong>Début :</strong> {formatDate(vehicle.activeMaintenance.startDate)}
                                {' — '}
                                <strong>Fin :</strong> {vehicle.activeMaintenance.endDate ? formatDate(vehicle.activeMaintenance.endDate) : 'Date de fin inconnue'}
                            </div>
                            <div>
                                <strong>Raison :</strong> {vehicle.activeMaintenance.reason}
                            </div>
                        </div>
                    )}
                </div>
                {canEndMaintenance && canManageVehicles(userRoles) && (
                    <button className="btn btn-success" onClick={onEndMaintenance}>
                        <CircleCheck size={16} aria-hidden="true" />
                        Remettre en service
                    </button>
                )}
            </div>
        </div>
    );
}
