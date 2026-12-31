'use client';

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Area,
  AreaChart,
} from 'recharts';
import { StatsData } from './types';
import DonutChart from './DonutChart';
import { SERIES_COLOR, AXIS_LINE, AXIS_TICK, HOVER_FILL, TOOLTIP_STYLE, TOOLTIP_TEXT } from './colors';

interface ChartsSectionProps {
  byDriver: StatsData['byDriver'];
  kmOverTime: StatsData['kmOverTime'];
  byMissionType: StatsData['byMissionType'];
}

function getFirstName(fullName: string): string {
  const parts = fullName.trim().split(' ');
  if (parts.length === 1) return parts[0];
  // Return initials style: "M. Dupont"
  return `${parts[0].charAt(0)}. ${parts.slice(1).join(' ')}`;
}

export default function ChartsSection({ byDriver, kmOverTime, byMissionType }: ChartsSectionProps) {
  const barData = byDriver.map((d) => ({
    name: getFirstName(d.driverName),
    Emprunts: d.tripCount,
  }));

  const pieData = byMissionType.map((m) => ({
    name: m.missionType,
    value: m.count,
  }));

  const lineData = kmOverTime.map((w) => ({
    week: w.week.replace(/^\d{4}-/, '').replace(/^W/, 'S.'),
    Km: w.km,
  }));

  return (
    <div className="charts-grid">
      {/* Bar Chart: emprunts par chauffeur */}
      <div className="chart-card">
        <h2 className="chart-title">Emprunts par chauffeur</h2>
        <div className="chart-sub">Nombre de sorties sur la période</div>
        {barData.length === 0 ? (
          <div className="chart-empty">Aucune donnée</div>
        ) : (
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={barData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--trait)" />
              <XAxis
                dataKey="name"
                tick={AXIS_TICK}
                axisLine={AXIS_LINE}
                tickLine={false}
              />
              <YAxis
                width={44}
                tick={AXIS_TICK}
                axisLine={false}
                tickLine={false}
                allowDecimals={false}
              />
              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                itemStyle={TOOLTIP_TEXT}
                cursor={HOVER_FILL}
              />
              <Bar dataKey="Emprunts" fill={SERIES_COLOR} radius={[4, 4, 0, 0]} maxBarSize={48} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Pie Chart: répartition par type de mission */}
      <div className="chart-card">
        <h2 className="chart-title">Répartition par type de mission</h2>
        <div className="chart-sub">Toutes sorties confondues</div>
        {pieData.length === 0 ? (
          <div className="chart-empty">Aucune donnée</div>
        ) : (
          <DonutChart data={pieData} legendValue={(value) => value.toLocaleString('fr-FR')} />
        )}
      </div>

      {/* Line Chart: km par semaine — full width */}
      <div className="chart-card chart-card-full">
        <h2 className="chart-title">Kilomètres parcourus par semaine</h2>
        <div className="chart-sub">Évolution sur la période sélectionnée</div>
        {lineData.length === 0 ? (
          <div className="chart-empty">Aucune donnée</div>
        ) : (
          <ResponsiveContainer width="100%" height={180}>
            <AreaChart data={lineData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--trait)" />
              <XAxis
                dataKey="week"
                tick={AXIS_TICK}
                axisLine={AXIS_LINE}
                tickLine={false}
              />
              <YAxis
                width={44}
                tick={AXIS_TICK}
                axisLine={false}
                tickLine={false}
                allowDecimals={false}
              />
              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                itemStyle={TOOLTIP_TEXT}
                cursor={{ stroke: 'var(--trait-fort)' }}
              />
              <Area
                type="monotone"
                dataKey="Km"
                stroke={SERIES_COLOR}
                strokeWidth={2}
                fill={SERIES_COLOR}
                fillOpacity={0.2}
                dot={false}
                activeDot={{ r: 4, fill: SERIES_COLOR, stroke: 'var(--fond)' }}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
