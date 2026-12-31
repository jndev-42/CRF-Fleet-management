import { StatsData } from './types';
import styles from './stats.module.css';
import { formatDecimal } from '@/lib/utils/formatDecimal';

interface VehicleBreakdownProps {
  byVehicle: StatsData['byVehicle'];
}

export default function VehicleBreakdown({ byVehicle }: VehicleBreakdownProps) {
  function getFuelDisplay(vehicle: StatsData['byVehicle'][0]): string {
    if (vehicle.avgLPer100km > 0) return `${formatDecimal(vehicle.avgLPer100km)} L`;
    if (vehicle.avgKwhPer100km > 0) return `${formatDecimal(vehicle.avgKwhPer100km)} kWh`;
    if (vehicle.avgFuelDelta > 0) return `−${Math.round(vehicle.avgFuelDelta)}%`;
    return '—';
  }

  return (
    <div className="breakdown-card">
      <h2 className="breakdown-title">
        Par véhicule
        <span className={styles.hint}>% des emprunts</span>
      </h2>
      <table>
        <thead>
          <tr>
            <th scope="col">Véhicule</th>
            <th scope="col">Emprunts</th>
            <th scope="col">% total</th>
            <th scope="col">Km totaux</th>
            <th scope="col">Conso/100km</th>
          </tr>
        </thead>
        <tbody>
          {byVehicle.map((vehicle) => (
            <tr key={vehicle.vehicleId}>
              <td className="driver-name">{vehicle.vehicleName}</td>
              <td>{vehicle.tripCount}</td>
              <td>
                <div>
                  <span className="pct-badge">
                    {vehicle.percentOfTotal}%
                  </span>
                </div>
                <div className="dominance-bar">
                  <div
                    className={`dominance-fill ${styles.bar}`}
                    style={{ width: `${vehicle.percentOfTotal}%` }}
                  />
                </div>
              </td>
              <td>{vehicle.totalKm.toLocaleString('fr-FR')} km</td>
              <td>{getFuelDisplay(vehicle)}</td>
            </tr>
          ))}
          {byVehicle.length === 0 && (
            <tr>
              <td colSpan={5} className={styles.emptyCell}>
                Aucune sortie sur cette période
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
