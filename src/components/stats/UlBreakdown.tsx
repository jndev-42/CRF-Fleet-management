import { StatsData } from './types';

interface UlBreakdownProps {
  byUl: NonNullable<StatsData['byUl']>;
}

/** Ventilation des emprunts par unité locale (statistiques de la DT active). */
export default function UlBreakdown({ byUl }: UlBreakdownProps) {
  function getPctBadgeClass(pct: number): string {
    if (pct > 30) return 'pct-badge pct-high';
    if (pct > 15) return 'pct-badge pct-mid';
    return 'pct-badge pct-low';
  }

  return (
    <div className="breakdown-card">
      <div className="breakdown-title">
        Par unité locale
        <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 400 }}>% des emprunts</span>
      </div>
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
                <span className={getPctBadgeClass(ul.percentOfTotal)}>{ul.percentOfTotal}%</span>
              </td>
              <td>{ul.totalKm.toLocaleString('fr-FR')} km</td>
            </tr>
          ))}
          {byUl.length === 0 && (
            <tr>
              <td colSpan={4} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '24px 8px' }}>
                Aucune sortie sur cette période
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
