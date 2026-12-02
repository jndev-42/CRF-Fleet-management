'use client';

import React, { useMemo } from 'react';
import styles from './VehicleCalendar.module.css';
import type { CalendarEvent, CalendarVehicle, CalendarViewMode } from '@/lib/calendarEvents';
import {
  buildMatrixGroups,
  buildTimelineWindow,
  getNowRatio,
} from '@/lib/calendarMatrix';
import { useNowTick } from './useCalendarView';
import CalendarMatrixRow from './CalendarMatrixRow';

interface CalendarMatrixViewProps {
  view: CalendarViewMode;
  date: Date;
  vehicles: CalendarVehicle[];
  events: CalendarEvent[];
  dtView: boolean;
  emptyMessage: string;
  onSelectEvent: (event: CalendarEvent) => void;
  onOpenDay: (date: Date) => void;
}

const VIEW_MODIFIER_CLASS: Record<CalendarViewMode, string> = {
  day: styles.matrixDay,
  week: styles.matrixWeek,
  month: styles.matrixMonth,
};

/**
 * Matrice véhicules × timeline (Jour, Semaine, Mois).
 * Colonne véhicule figée (`sticky`) à gauche + piste horizontale proportionnelle défilable.
 */
export default function CalendarMatrixView({
  view,
  date,
  vehicles,
  events,
  dtView,
  emptyMessage,
  onSelectEvent,
  onOpenDay,
}: CalendarMatrixViewProps) {
  const now = useNowTick();

  const window = useMemo(() => buildTimelineWindow(view, date, now), [view, date, now]);
  const nowRatio = useMemo(() => getNowRatio(window, now), [window, now]);
  const groups = useMemo(
    () => buildMatrixGroups({ vehicles, events, window, dtView, now }),
    [vehicles, events, window, dtView, now],
  );

  const viewTestId = `calendar-${view}-view`;

  if (groups.length === 0) {
    return (
      <div className={styles.gridContainer} data-testid="calendar-matrix">
        <div className={styles.matrixEmpty} data-testid={viewTestId}>
          {emptyMessage}
        </div>
      </div>
    );
  }

  const matrixStyle = {
    '--matrix-days': window.totalDays,
  } as React.CSSProperties;

  const columnsStyle: React.CSSProperties = {
    gridTemplateColumns: `repeat(${window.columns.length}, minmax(0, 1fr))`,
  };

  return (
    <div className={styles.gridContainer} data-testid="calendar-matrix">
      <div
        className={`${styles.matrix} ${VIEW_MODIFIER_CLASS[view]}`}
        data-testid={viewTestId}
        style={matrixStyle}
      >
        {/* En-tête de la matrice */}
        <div className={styles.matrixHeader}>
          <div className={styles.cornerCell}>Véhicule</div>
          <div className={styles.timelineHeaderTrack} style={columnsStyle}>
            {window.columns.map(col =>
              col.clickable ? (
                <button
                  key={col.key}
                  type="button"
                  className={`${styles.timeHeaderCell} ${styles.timeHeaderBtn} ${col.isWeekend ? styles.colWeekendHeader : ''} ${col.isToday ? styles.colTodayHeader : ''}`}
                  onClick={() => onOpenDay(col.date)}
                  aria-label={col.ariaLabel}
                >
                  <span className={styles.colWeekday}>{col.label}</span>
                  <span className={`${styles.colDayNumber} ${col.isToday ? styles.todayBadge : ''}`}>
                    {col.dayNumber}
                  </span>
                </button>
              ) : (
                <div
                  key={col.key}
                  className={`${styles.timeHeaderCell} ${col.isToday ? styles.colTodayHeader : ''}`}
                >
                  <span className={styles.colHourLabel}>{col.label}</span>
                </div>
              ),
            )}
            {nowRatio !== null && (
              <div
                className={styles.nowHeaderDot}
                style={{ left: `${(nowRatio * 100).toFixed(4)}%` }}
                aria-hidden="true"
              />
            )}
          </div>
        </div>

        {/* Lignes véhicules (regroupées par UL en vue DT) */}
        <div className={styles.matrixBody}>
          {groups.map(group => (
            <React.Fragment key={group.key}>
              {group.ulName !== null && (
                <div className={styles.ulGroupHeader} data-testid="calendar-ul-group">
                  <span className={styles.ulGroupLabel}>{group.ulName}</span>
                </div>
              )}

              {group.rows.map(row => (
                <CalendarMatrixRow
                  key={row.vehicle.id}
                  row={row}
                  view={view}
                  columns={window.columns}
                  columnsStyle={columnsStyle}
                  nowRatio={nowRatio}
                  onSelectEvent={onSelectEvent}
                />
              ))}
            </React.Fragment>
          ))}
        </div>
      </div>
    </div>
  );
}
