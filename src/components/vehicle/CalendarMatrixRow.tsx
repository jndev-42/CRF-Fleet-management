'use client';

import React from 'react';
import styles from './VehicleCalendar.module.css';
import type { CalendarEvent, CalendarViewMode } from '@/lib/calendarEvents';
import type { MatrixBarStyle, MatrixVehicleRow, TimelineColumn } from '@/lib/calendarMatrix';

interface CalendarMatrixRowProps {
  row: MatrixVehicleRow;
  view: CalendarViewMode;
  columns: TimelineColumn[];
  columnsStyle: React.CSSProperties;
  nowRatio: number | null;
  onSelectEvent: (event: CalendarEvent) => void;
}

const LANE_HEIGHT = 28;
const LANE_GAP = 4;
const ROW_PAD_Y = 10;

const BAR_STYLE_CLASS: Record<MatrixBarStyle, string> = {
  reservation: styles.eventReservation,
  tripCompleted: styles.eventTripCompleted,
  tripOngoing: styles.eventTripOngoing,
  maintenanceCompleted: styles.eventMaintenanceCompleted,
  maintenanceOngoing: styles.eventMaintenanceOngoing,
};

/** Ligne d'un véhicule dans la matrice : cellule véhicule sticky + piste horizontale des barres. */
export default function CalendarMatrixRow({
  row,
  view,
  columns,
  columnsStyle,
  nowRatio,
  onSelectEvent,
}: CalendarMatrixRowProps) {
  const trackHeight =
    ROW_PAD_Y * 2 +
    row.laneCount * LANE_HEIGHT +
    (row.laneCount - 1) * LANE_GAP;

  return (
    <div
      className={styles.matrixRow}
      data-testid="calendar-vehicle-row"
      data-vehicle-id={row.vehicle.id}
      data-lanes={row.laneCount}
    >
      <div className={styles.vehicleCell}>
        <div className={styles.vehicleNameRow}>
          <span className={styles.vehicleName} title={row.vehicle.name}>
            {row.vehicle.name}
          </span>
          {row.vehicle.type && (
            <span className={styles.vehicleTypeBadge}>{row.vehicle.type}</span>
          )}
        </div>
        {row.vehicle.plate && (
          <span className={styles.vehiclePlate}>{row.vehicle.plate}</span>
        )}
      </div>

      <div className={styles.timelineTrack} style={{ minHeight: `${trackHeight}px` }}>
        <div className={styles.trackGrid} style={columnsStyle} aria-hidden="true">
          {columns.map(col => (
            <div
              key={col.key}
              className={`${styles.trackGridCell} ${col.isWeekend && view !== 'day' ? styles.colWeekend : ''} ${col.isToday && view !== 'day' ? styles.colToday : ''}`}
            />
          ))}
        </div>

        {nowRatio !== null && (
          <div
            className={styles.nowLine}
            style={{ left: `${(nowRatio * 100).toFixed(4)}%` }}
            aria-hidden="true"
            data-testid="calendar-now-line"
          />
        )}

        {row.bars.map(bar => {
          const widthPct = Math.max(0, (bar.endRatio - bar.startRatio) * 100);
          return (
            <button
              key={bar.id}
              type="button"
              className={`${styles.timelineBar} ${BAR_STYLE_CLASS[bar.style]} ${bar.continuesLeft ? styles.barContinuesLeft : ''} ${bar.continuesRight ? styles.barContinuesRight : ''}`}
              style={{
                left: `${(bar.startRatio * 100).toFixed(4)}%`,
                width: `${widthPct.toFixed(4)}%`,
                top: `${ROW_PAD_Y + bar.lane * (LANE_HEIGHT + LANE_GAP)}px`,
                height: `${LANE_HEIGHT}px`,
              }}
              onClick={() => onSelectEvent(bar.event)}
              title={bar.title}
              aria-label={bar.ariaLabel}
              data-lane={bar.lane}
              data-continues-left={bar.continuesLeft ? 'true' : undefined}
              data-continues-right={bar.continuesRight ? 'true' : undefined}
            >
              <span className={styles.barContent}>
                {bar.continuesLeft && (
                  <span className={styles.barArrow} aria-hidden="true">
                    ←
                  </span>
                )}
                <span className={styles.barPrimary}>{bar.primaryLabel}</span>
                {bar.secondaryLabel && (
                  <span className={styles.barSecondary}>{bar.secondaryLabel}</span>
                )}
                {bar.continuesRight && (
                  <span
                    className={`${styles.barArrow} ${styles.barArrowRight}`}
                    aria-hidden="true"
                  >
                    →
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
