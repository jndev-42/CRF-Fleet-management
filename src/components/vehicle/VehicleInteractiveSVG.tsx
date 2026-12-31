import React from 'react';
import { Check } from 'lucide-react';
import styles from './VehicleInteractiveSVG.module.css';

interface VehicleInteractiveSVGProps {
    selectedZones: string[];
    onZoneClick: (zoneId: string) => void;
    title?: string;
    width?: number | string;
}

/**
 * Interactive SVG for vehicle damage selection.
 * Simplified diagram with clickable zones.
 */
export default function VehicleInteractiveSVG({
    selectedZones,
    onZoneClick,
    title = "Zones de choc",
    width = "100%"
}: VehicleInteractiveSVGProps) {
    // Zones IDs: 'front', 'back', 'left-front', 'left-middle', 'left-back', 'right-front', 'right-middle', 'right-back', 'roof', wheels...
    const zones = [
        { id: 'front', label: 'Avant', d: 'M 40 10 L 60 10 L 70 25 L 30 25 Z' },
        { id: 'back', label: 'Arrière', d: 'M 30 85 L 70 85 L 60 100 L 40 100 Z' },
        { id: 'left-front', label: 'Aile AV Gauche', d: 'M 10 25 L 30 25 L 30 40 L 10 40 Z' },
        { id: 'left-middle', label: 'Portes Gauches', d: 'M 10 40 L 30 40 L 30 70 L 10 70 Z' },
        { id: 'left-back', label: 'Aile AR Gauche', d: 'M 10 70 L 30 70 L 30 85 L 10 85 Z' },
        { id: 'right-front', label: 'Aile AV Droite', d: 'M 70 25 L 90 25 L 90 40 L 70 40 Z' },
        { id: 'right-middle', label: 'Portes Droites', d: 'M 70 40 L 90 40 L 90 70 L 70 70 Z' },
        { id: 'right-back', label: 'Aile AR Droite', d: 'M 70 70 L 90 70 L 90 85 L 70 85 Z' },
        { id: 'roof', label: 'Toit / Pare-brise', d: 'M 30 25 L 70 25 L 70 85 L 30 85 Z' },
        { id: 'wheel-left-front', label: 'Roue AV Gauche', d: 'M 5 28 L 15 28 L 15 43 L 5 43 Z' },
        { id: 'wheel-right-front', label: 'Roue AV Droite', d: 'M 85 28 L 95 28 L 95 43 L 85 43 Z' },
        { id: 'wheel-left-back', label: 'Roue AR Gauche', d: 'M 5 72 L 15 72 L 15 87 L 5 87 Z' },
        { id: 'wheel-right-back', label: 'Roue AR Droite', d: 'M 85 72 L 95 72 L 95 87 L 85 87 Z' },
    ];

    return (
        <div style={{ width }}>
            {title && <div className={styles.title}>{title}</div>}
            <svg viewBox="0 0 100 110" className={styles.diagram}>
                {zones.map(zone => (
                    <path
                        key={zone.id}
                        d={zone.d}
                        className={`${styles.zone} ${zone.id.startsWith('wheel') ? styles.wheel : ''} ${selectedZones.includes(zone.id) ? styles.zoneSelected : ''}`}
                        onClick={() => onZoneClick(zone.id)}
                    >
                        <title>{zone.label}</title>
                    </path>
                ))}
            </svg>
            <div className={styles.labels}>
                {zones.map(zone => {
                    const selected = selectedZones.includes(zone.id);
                    return (
                        <button
                            key={zone.id}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => onZoneClick(zone.id)}
                            className={`${styles.label} ${selected ? styles.labelSelected : ''}`}
                        >
                            {selected && <Check size={14} aria-hidden="true" />}
                            {zone.label}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
