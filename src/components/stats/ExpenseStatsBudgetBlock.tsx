'use client';

import React from 'react';
import type { ExpenseStatsDataResult } from '@/lib/stats-expenses';
import DonutChart from './DonutChart';
import { COLORS } from './colors';
import { formatAmountTooltip } from './format';
import styles from './stats.module.css';
import { formatEuros } from '@/lib/utils/formatDecimal';

interface ExpenseStatsBudgetBlockProps {
  byBudget: ExpenseStatsDataResult['byBudget'];
}

/**
 * Restitution des dépenses par budget analytique : camembert de répartition et
 * tableau détaillé, qui lui sert de légende.
 *
 * Composant d'affichage pur — aucun fetch, toute la donnée arrive en props.
 * Toutes les couleurs viennent soit de la palette partagée `COLORS`, soit des
 * variables CSS du thème : aucune couleur littérale ici, sans quoi le mode
 * sombre casserait.
 */
export default function ExpenseStatsBudgetBlock({ byBudget }: ExpenseStatsBudgetBlockProps) {
  return (
    <section className="breakdown-card">
      <h2 className="breakdown-title">Répartition par budget</h2>

      {byBudget.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-title">Aucune ligne de dépense sur cette période</div>
        </div>
      ) : (
        <div className={styles.budget}>
          <DonutChart
            data={byBudget.map((budget) => ({ name: budget.name, value: budget.amount }))}
            tooltip={formatAmountTooltip}
          />

          <div className={styles.scroll}>
            <table>
              <thead>
                <tr>
                  <th scope="col">Budget</th>
                  {/* « Lignes » et non « Notes » : byBudget.count compte des lignes de
                      dépense, là où le tableau par imputation compte des notes. */}
                  <th scope="col" className={styles.number}>Lignes</th>
                  <th scope="col" className={styles.number}>Montant</th>
                  <th scope="col" className={styles.number}>Part %</th>
                </tr>
              </thead>
              <tbody>
                {byBudget.map((budget, index) => (
                  <tr key={budget.budgetId ?? `na-${index}`}>
                    <td className={styles.strong}>
                      <span className={styles.withSwatch}>
                        <span className={styles.swatch} style={{ background: COLORS[index % COLORS.length] }} />
                        <span>{budget.name}</span>
                      </span>
                    </td>
                    <td className={styles.number}>{budget.count}</td>
                    <td className={`${styles.number} ${styles.strong}`}>{formatEuros(budget.amount)}</td>
                    <td className={styles.number}>{budget.percentOfTotal} %</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
