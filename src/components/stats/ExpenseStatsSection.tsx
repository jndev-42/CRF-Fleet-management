'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { ReceiptEuro, TriangleAlert } from 'lucide-react';
import { ExpenseStatsDataResult } from '@/lib/stats-expenses';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import ExpenseStatsBudgetBlock from './ExpenseStatsBudgetBlock';
import DonutChart from './DonutChart';
import KpiGrid, { KpiGridSkeleton } from './KpiGrid';
import { SERIES_COLOR, AXIS_LINE, AXIS_TICK, HOVER_FILL, TOOLTIP_STYLE, TOOLTIP_TEXT } from './colors';
import { formatAmountTooltip } from './format';
import styles from './stats.module.css';
import { formatEuros } from '@/lib/utils/formatDecimal';
import EmailText from '@/components/ui/EmailText';

interface ExpenseStatsSectionProps {
  dateFrom: string;
  dateTo: string;
  onDateFromChange: (val: string) => void;
  onDateToChange: (val: string) => void;
}

export default function ExpenseStatsSection({
  dateFrom,
  dateTo,
  onDateFromChange,
  onDateToChange,
}: ExpenseStatsSectionProps) {
  const [data, setData] = useState<ExpenseStatsDataResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [imputationFilter, setImputationFilter] = useState('');

  const fetchStats = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        dateFrom,
        dateTo,
      });
      if (imputationFilter) {
        params.set('imputation', imputationFilter);
      }

      const res = await fetch(`/api/stats/expenses?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? 'Erreur lors du chargement des statistiques des notes de frais');
        setData(null);
      } else {
        setData(json.data);
      }
    } catch (err) {
      console.error(err);
      setError('Erreur réseau');
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo, imputationFilter]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  return (
    <>
      {/* Filters bar */}
      <div className={`stats-filters-bar ${styles.filters}`}>
        <span className="etiquette">Période</span>
        <div className={styles.dates}>
          <input
            type="date"
            className="form-input"
            value={dateFrom}
            onChange={(e) => onDateFromChange(e.target.value)}
            aria-label="Du"
          />
          <span>→</span>
          <input
            type="date"
            className="form-input"
            value={dateTo}
            onChange={(e) => onDateToChange(e.target.value)}
            aria-label="Au"
          />
        </div>

        <select
          className="form-select"
          value={imputationFilter}
          onChange={(e) => setImputationFilter(e.target.value)}
          aria-label="Filtrer par imputation"
        >
          <option value="">Toutes les imputations</option>
          <option value="DLUS">DLUS</option>
          <option value="DLAS">DLAS</option>
          <option value="UL">UL</option>
          <option value="Autre">Autre</option>
        </select>
      </div>

      {/* Loading state */}
      {loading && <KpiGridSkeleton count={4} columns={4} />}

      {/* Error state */}
      {error && !loading && (
        <div className="alerte danger" role="alert">
          <TriangleAlert size={18} aria-hidden="true" />
          <div>{error}</div>
        </div>
      )}

      {/* Data display */}
      {data && !loading && (
        <>
          <KpiGrid
            columns={4}
            items={[
              {
                label: 'Total des dépenses',
                value: formatEuros(data.global.totalExpensesAmount),
                sub: <>Moyenne par note : <strong>{formatEuros(data.global.avgReportAmount)}</strong></>,
              },
              {
                label: 'Remboursé / Payé',
                value: formatEuros(data.global.totalRefundedAmount),
                sub: 'Notes traitées et comptabilisées',
              },
              {
                label: 'En attente de paiement',
                value: formatEuros(data.global.totalPendingAmount),
                sub: 'Soumis ou à régler',
              },
              {
                label: 'Nombre de notes',
                value: `${data.global.reportsCount}`,
                sub: 'Total des demandes saisies',
              },
            ]}
          />

          {data.global.reportsCount === 0 ? (
            <div className="empty-state">
              <div className="empty-state-icon"><ReceiptEuro size={32} aria-hidden="true" /></div>
              <div className="empty-state-title">Aucune note de frais sur cette période</div>
              <p>Modifiez la plage de dates pour consulter les statistiques.</p>
            </div>
          ) : (
            <>
              {/* Charts Grid */}
              <div className="charts-grid">
                {/* Monthly evolution */}
                <div className="chart-card">
                  <h2 className="chart-title">Évolution mensuelle des dépenses (€)</h2>
                  <ResponsiveContainer width="100%" height={240}>
                    <BarChart data={data.byMonth} margin={{ top: 16, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid vertical={false} stroke="var(--trait)" />
                      <XAxis dataKey="label" tick={AXIS_TICK} axisLine={AXIS_LINE} tickLine={false} />
                      <YAxis width={64} tick={AXIS_TICK} axisLine={false} tickLine={false} tickFormatter={(value: number) => formatEuros(value, 0)} />
                      <Tooltip
                        formatter={formatAmountTooltip}
                        contentStyle={TOOLTIP_STYLE}
                        itemStyle={TOOLTIP_TEXT}
                        cursor={HOVER_FILL}
                      />
                      <Bar dataKey="amount" fill={SERIES_COLOR} radius={[4, 4, 0, 0]} maxBarSize={64} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                {/* Imputation Distribution */}
                <div className="chart-card">
                  <h2 className="chart-title">Répartition par imputation</h2>
                  <DonutChart
                    height={240}
                    data={data.byImputation.map((entry) => ({ name: entry.imputation, value: entry.amount }))}
                    tooltip={formatAmountTooltip}
                    legendValue={(value) => formatEuros(value, 0)}
                  />
                </div>
              </div>

              {/* Budget Breakdown — bloc dédié (règle de taille de stats/CLAUDE.md) */}
              <ExpenseStatsBudgetBlock byBudget={data.byBudget} />

              {/* Volunteers Expense Breakdown Table */}
              <section className="breakdown-card" style={{ marginTop: 16 }}>
                <h2 className="breakdown-title">Dépenses par bénévole / demandeur</h2>

                <div className={styles.scroll}>
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">Demandeur</th>
                        <th scope="col" className={styles.number}>Nombre de notes</th>
                        <th scope="col" className={styles.number}>Total demandé</th>
                        <th scope="col" className={styles.number}>Total payé</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.byUser.map((user) => (
                        <tr key={user.userId}>
                          <td>
                            <div className={styles.strong}>{user.userName}</div>
                            <div className={styles.email}><EmailText email={user.userEmail} /></div>
                          </td>
                          <td className={styles.number}>{user.reportCount}</td>
                          <td className={`${styles.number} ${styles.strong}`}>{formatEuros(user.totalAmount)}</td>
                          <td className={`${styles.number} ${styles.strong}`}>{formatEuros(user.paidAmount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
        </>
      )}
    </>
  );
}
