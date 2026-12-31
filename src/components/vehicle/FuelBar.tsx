'use client';

import React from 'react';
import styles from './FuelBar.module.css';

interface FuelBarProps {
    level: number;
    electric: boolean;
    style?: React.CSSProperties;
}

const LABELS = ['E', '1/4', '1/2', '3/4', 'F'];
const TICK_POSITIONS = [25, 50, 75];

/** Sous un quart, la jauge passe au rouge. */
export function isFuelLow(level: number): boolean {
    return level < 25;
}

export default function FuelBar({ level, electric, style }: FuelBarProps) {
    const fill = <div className={`fuel-bar-fill ${isFuelLow(level) ? 'low' : ''}`} style={{ width: `${level}%` }} />;

    if (electric) return <div className="fuel-bar" style={style}>{fill}</div>;

    return (
        <div style={style}>
            <div className={`fuel-bar ${styles.track}`}>
                {fill}
                {TICK_POSITIONS.map(pct => (
                    <div key={pct} className={styles.tick} style={{ left: `${pct}%` }} />
                ))}
            </div>
            <div className={styles.labels}>
                {LABELS.map(label => <span key={label}>{label}</span>)}
            </div>
        </div>
    );
}
