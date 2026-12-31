import type { CSSProperties, ReactNode } from 'react';
import { TriangleAlert } from 'lucide-react';
import styles from './stats.module.css';

export interface Kpi {
  label: string;
  value: string;
  sub: ReactNode;
  /** Le chiffre appelle une vérification : la précision passe au ton « attention ». */
  alert?: boolean;
}

interface KpiGridProps {
  items: Kpi[];
  /** Nombre de colonnes sur grand écran ; deux en dessous de 1000 px. */
  columns: number;
}

const gridStyle = (columns: number) => ({ '--colonnes': columns }) as CSSProperties;

/** Relevé des chiffres clés d'une période. */
export default function KpiGrid({ items, columns }: KpiGridProps) {
  return (
    <dl className={styles.kpis} style={gridStyle(columns)}>
      {items.map((item) => (
        <div key={item.label} className={styles.kpi}>
          <dt className={styles.kpiLabel}>{item.label}</dt>
          <dd className={styles.kpiValue}>{item.value}</dd>
          <dd className={`${styles.kpiSub}${item.alert ? ` ${styles.kpiAlert}` : ''}`}>
            {item.alert && <TriangleAlert className="icone-texte" aria-hidden="true" />}
            {item.sub}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Même gabarit pendant le chargement, pour que la page ne saute pas. */
export function KpiGridSkeleton({ count, columns }: { count: number; columns: number }) {
  return (
    <div className={styles.kpis} style={gridStyle(columns)} aria-hidden="true">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className={styles.kpi}>
          <div className={`skel ${styles.skeletonValue}`} />
          <div className={`skel ${styles.skeletonLabel}`} />
        </div>
      ))}
    </div>
  );
}
