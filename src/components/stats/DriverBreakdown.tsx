'use client';

import React, { useState } from 'react';
import { ChevronDown, ChevronRight, TriangleAlert } from 'lucide-react';
import { StatsData } from './types';
import styles from './stats.module.css';
import { formatDecimal } from '@/lib/utils/formatDecimal';

interface DriverBreakdownProps {
  byDriver: StatsData['byDriver'];
}

export default function DriverBreakdown({ byDriver }: DriverBreakdownProps) {
  const [expanded, setExpanded] = useState<string | null>(null);

  return (
    <div className="breakdown-card">
      <h2 className="breakdown-title">
        Par chauffeur
        <span className={styles.hint}>détail par conducteur</span>
      </h2>
      <table>
        <thead>
          <tr>
            <th scope="col" aria-label="Détails"></th>
            <th scope="col">Chauffeur</th>
            <th scope="col">Emprunts</th>
            <th scope="col">% total</th>
            <th scope="col">Km</th>
            <th scope="col">Incidents</th>
            <th scope="col">% retour</th>
            <th scope="col">L/100km</th>
            <th scope="col">kWh/100km</th>
          </tr>
        </thead>
        <tbody>
          {byDriver.map((driver) => {
            const isExpanded = expanded === driver.driverEmail;

            return (
              <React.Fragment key={driver.driverEmail}>
                <tr
                  style={{ cursor: driver.byVehicle.length > 0 ? 'pointer' : 'default' }}
                  onClick={() => driver.byVehicle.length > 0 && setExpanded(isExpanded ? null : driver.driverEmail)}
                >
                  <td className={styles.fold}>
                    {driver.byVehicle.length > 0 && (
                      isExpanded
                        ? <ChevronDown size={16} aria-hidden="true" />
                        : <ChevronRight size={16} aria-hidden="true" />
                    )}
                  </td>
                  <td className="driver-name">{driver.driverName}</td>
                  <td>{driver.tripCount}</td>
                  <td>
                    <span className="pct-badge">
                      {driver.percentOfTotal}%
                    </span>
                  </td>
                  <td>{driver.totalKm.toLocaleString('fr-FR')} km</td>
                  <td>
                    {driver.incidents > 0 ? (
                      <span className={styles.incidents}>
                        <TriangleAlert size={14} aria-hidden="true" />
                        {driver.incidents}
                      </span>
                    ) : '0'}
                  </td>
                  <td>
                    {driver.avgFuelAtReturn > 0 ? `${driver.avgFuelAtReturn}%` : '—'}
                  </td>
                  <td>
                    {driver.avgLPer100km > 0 ? formatDecimal(driver.avgLPer100km) : '—'}
                  </td>
                  <td>
                    {driver.avgKwhPer100km > 0 ? formatDecimal(driver.avgKwhPer100km) : '—'}
                  </td>
                </tr>
                {isExpanded && driver.byVehicle.map((veh) => (
                  <tr key={`${driver.driverEmail}-${veh.vehicleId}`} className={styles.foldedRow}>
                    <td></td>
                    <td colSpan={2} className={styles.folded}>
                      ↳ {veh.vehicleName}
                    </td>
                    <td>{veh.tripCount} sorties</td>
                    <td colSpan={5}>
                      <span className="pct-badge">
                        {veh.percentOfVehicleTotal}% du véhicule
                      </span>
                    </td>
                  </tr>
                ))}
              </React.Fragment>
            );
          })}
          {byDriver.length === 0 && (
            <tr>
              <td colSpan={9} className={styles.emptyCell}>
                Aucune sortie sur cette période
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
