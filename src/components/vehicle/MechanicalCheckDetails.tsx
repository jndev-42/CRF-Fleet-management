'use client';

import React from 'react';
import { CircleCheck, CircleX, TriangleAlert, type LucideIcon } from 'lucide-react';
import StatusBadge from '@/components/ui/StatusBadge';
import {
    MECHANICAL_CHECK_STAGE_LABELS,
    MECHANICAL_CHECK_STATUS_LABELS,
    type MechanicalCheckRecord,
    type MechanicalCheckSummary,
} from '@/lib/mechanicalCheck';
import styles from './MechanicalCheckDetails.module.css';

export function mechanicalCheckBadgeProps(summary: MechanicalCheckSummary): {
    tone: 'succes' | 'attention' | 'danger';
    icon: LucideIcon;
    label: string;
} {
    if (summary.status === 'SKIPPED') {
        return { tone: 'danger', icon: CircleX, label: 'Vérif. non effectuée' };
    }
    if (summary.hasUnresolvedIssues) {
        return { tone: 'danger', icon: TriangleAlert, label: 'Vérif. : problème non corrigé' };
    }
    if (summary.hasIssues) {
        return { tone: 'attention', icon: TriangleAlert, label: 'Vérif. : problème corrigé' };
    }
    return { tone: 'succes', icon: CircleCheck, label: 'Vérif. mécanique OK' };
}

function formatCheckDate(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('fr-FR', {
        timeZone: 'Europe/Paris',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
}

interface MechanicalCheckDetailsProps {
    check: MechanicalCheckRecord;
    showHeader?: boolean;
}

export default function MechanicalCheckDetails({ check, showHeader = true }: MechanicalCheckDetailsProps) {
    const badge = mechanicalCheckBadgeProps(check);

    return (
        <div className={styles.wrapper}>
            {showHeader && (
                <div className={styles.meta}>
                    <StatusBadge tone={badge.tone} icon={badge.icon}>{badge.label}</StatusBadge>
                    <span>{formatCheckDate(check.performedAt)}</span>
                    <span>· {MECHANICAL_CHECK_STAGE_LABELS[check.stage]}</span>
                    {check.performedByName && (
                        <span>
                            · par <span className={styles.author}>{check.performedByName}</span>
                        </span>
                    )}
                </div>
            )}

            {check.status === 'SKIPPED' ? (
                <div className={styles.skipReason}>
                    <strong>Vérification non effectuée :</strong> {check.skipReason || 'Aucun motif renseigné'}
                </div>
            ) : (
                <ul className={styles.list}>
                    {check.items.map(item => {
                        const statusClass = item.status === 'OK'
                            ? styles.rowStatusOk
                            : item.status === 'FIXED'
                                ? styles.rowStatusFixed
                                : styles.rowStatusUnresolved;
                        return (
                            <li key={item.key} className={styles.row}>
                                <span className={styles.rowLabel}>{item.label}</span>
                                <span className={statusClass}>{MECHANICAL_CHECK_STATUS_LABELS[item.status]}</span>
                                {item.comment && (
                                    <div className={styles.rowComment}>{item.comment}</div>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}
        </div>
    );
}
