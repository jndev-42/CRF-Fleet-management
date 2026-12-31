'use client';

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { COLORS, TOOLTIP_STYLE, TOOLTIP_TEXT } from './colors';
import styles from './stats.module.css';

interface DonutChartProps {
  data: Array<{ name: string; value: number }>;
  /** Infobulle : valeur exacte et nom de la mesure. */
  tooltip?: (value: unknown) => [string, string];
  /** Valeur affichée dans la légende. Absente : pas de légende (un tableau voisin en tient lieu). */
  legendValue?: (value: number) => string;
  height?: number;
}

/**
 * Répartition en anneau. Les libellés vont dans une légende à côté, jamais autour
 * de l'anneau : ils y étaient coupés sur téléphone.
 */
export default function DonutChart({ data, tooltip, legendValue, height = 220 }: DonutChartProps) {
  const chart = (
    <ResponsiveContainer width="100%" height={height}>
      <PieChart>
        <Pie
          data={data}
          dataKey="value"
          nameKey="name"
          cx="50%"
          cy="50%"
          innerRadius="55%"
          outerRadius="90%"
          stroke="var(--fond)"
          strokeWidth={2}
        >
          {data.map((entry, index) => (
            <Cell key={`${entry.name}-${index}`} fill={COLORS[index % COLORS.length]} />
          ))}
        </Pie>
        <Tooltip formatter={tooltip} contentStyle={TOOLTIP_STYLE} itemStyle={TOOLTIP_TEXT} />
      </PieChart>
    </ResponsiveContainer>
  );

  if (!legendValue) return chart;

  return (
    <div className={styles.donut}>
      {chart}
      <ul className={styles.legend}>
        {data.map((entry, index) => (
          <li key={`${entry.name}-${index}`} className={styles.legendItem}>
            <span className={styles.swatch} style={{ background: COLORS[index % COLORS.length] }} />
            <span className={styles.legendName}>{entry.name}</span>
            <span className={styles.legendValue}>{legendValue(entry.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
