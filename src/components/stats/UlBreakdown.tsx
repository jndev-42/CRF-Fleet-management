import { StatsData } from './types';
import styles from './stats.module.css';

interface UlBreakdownProps {
  byUl: NonNullable<StatsData['byUl']>;
}

/** Ventilation des emprunts par unité locale (statistiques de la DT active). */
export default function UlBreakdown({ byUl }: UlBreakdownProps) {
  return (
    <div className="breakdown-card">
      <h2 className="breakdown-title">
        Par unité locale
        <span className={styles.hint}>% des emprunts</span>
      </h2>
      <table>
        <thead>
          <tr>
            <th scope="col">Unité locale</th>
            <th scope="col">Emprunts</th>
            <th scope="col">% total</th>
            <th scope="col">Km totaux</th>
          </tr>
        </thead>
        <tbody>
          {byUl.map((ul) => (
            <tr key={ul.ulId}>
              <td className="driver-name">{ul.ulName}</td>
              <td>{ul.tripCount}</td>
              <td>
                <span className="pct-badge">{ul.percentOfTotal}%</span>
              </td>
              <td>{ul.totalKm.toLocaleString('fr-FR')} km</td>
            </tr>
          ))}
          {byUl.length === 0 && (
            <tr>
              <td colSpan={4} className={styles.emptyCell}>
                Aucune sortie sur cette période
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
