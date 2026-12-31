import React from 'react';
import { CircleCheck, CircleX, Clock, Pencil, type LucideIcon } from 'lucide-react';
import styles from './DetailCard.module.css';

export type DeadlineTone = 'succes' | 'attention' | 'danger';

const TONE_ICONS: Record<DeadlineTone, LucideIcon> = { succes: CircleCheck, attention: Clock, danger: CircleX };

/** Fond de la carte entière, dans le ton de l'échéance. */
const TINTS: Record<DeadlineTone, string> = { succes: styles.fondSucces, attention: styles.fondAttention, danger: styles.fondDanger };

/** Ton d'une échéance : dépassée, proche (dans `soonDays` jours ou moins) ou lointaine. */
export function deadlineTone(days: number, soonDays: number): DeadlineTone {
    if (days < 0) return 'danger';
    return days <= soonDays ? 'attention' : 'succes';
}

export interface DetailCardProps {
    title: string;
    icon?: LucideIcon;
    value: React.ReactNode;
    /** La valeur est une échéance ou un état : icône et couleur du ton. */
    tone?: DeadlineTone;
    subtitle?: React.ReactNode;
    valueStyle?: React.CSSProperties;
    onEdit?: () => void;
    /** Called when the card itself is clicked (makes the card interactive) */
    onClick?: () => void;
    children?: React.ReactNode; // For additional elements like fuel bars
}

/**
 * A reusable small UI card element to display a metric and its value.
 */
export default function DetailCard({
    title,
    icon: Icon,
    value,
    tone,
    subtitle,
    valueStyle,
    onEdit,
    onClick,
    children
}: DetailCardProps) {
    const ToneIcon = tone && TONE_ICONS[tone];
    return (
        <div
            className={`detail-card ${onClick ? styles.clickable : ''} ${tone ? TINTS[tone] : ''}`}
            onClick={onClick}
            role={onClick ? 'button' : undefined}
            tabIndex={onClick ? 0 : undefined}
            onKeyDown={onClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') onClick(); } : undefined}
        >
            <div className={styles.head}>
                <h3 className="detail-card-title">
                    {Icon && <Icon size={16} aria-hidden="true" />}
                    {title}
                </h3>
                {onEdit && (
                    <button
                        className={`icon-btn ${styles.edit}`}
                        onClick={(e) => { e.stopPropagation(); onEdit(); }}
                        title="Modifier manuellement"
                        aria-label="Modifier manuellement"
                    >
                        <Pencil size={16} aria-hidden="true" />
                    </button>
                )}
            </div>
            <div className={`detail-card-value ${styles.value} ${tone ? `${styles.deadline} ${styles[tone]}` : ''}`} style={valueStyle}>
                {ToneIcon && <ToneIcon size={20} aria-hidden="true" />}
                {ToneIcon ? <span>{value}</span> : value}
            </div>
            {subtitle && <div className={`detail-card-sub ${styles.subtitle}`}>{subtitle}</div>}
            {children}
        </div>
    );
}
