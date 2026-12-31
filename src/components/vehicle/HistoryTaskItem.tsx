'use client';

import { CircleCheck, Hourglass, ListTodo, LoaderCircle, type LucideIcon } from 'lucide-react';
import StatusBadge, { type StatusTone } from '@/components/ui/StatusBadge';
import { formatFrDate, TASK_STATUS_LABELS, type FleetTask, type TaskStatus } from '@/lib/fleetTracking/tasks';
import styles from '@/components/fleetTracking/dossiers.module.css';

const STATUS: Record<TaskStatus, { tone: StatusTone; icon: LucideIcon }> = {
    TODO: { tone: 'neutre', icon: ListTodo },
    IN_PROGRESS: { tone: 'info', icon: LoaderCircle },
    WAITING: { tone: 'attente', icon: Hourglass },
    DONE: { tone: 'succes', icon: CircleCheck },
};

interface Props {
    task: FleetTask;
    onOpen: () => void;
}

/** Tâche hors dossier dans l'historique technique d'un véhicule. */
export default function HistoryTaskItem({ task, onOpen }: Props) {
    const done = task.status === 'DONE';
    const contacts = task.links.filter(l => l.type === 'CONTACT' && !l.missing).map(l => l.label);
    const meta = [
        done && task.completedAt ? `Terminée le ${formatFrDate(task.completedAt)}` : `Créée le ${formatFrDate(task.createdAt)}`,
        ...contacts,
        task.attachmentCount > 0 ? `${task.attachmentCount} pièce${task.attachmentCount > 1 ? 's' : ''} jointe${task.attachmentCount > 1 ? 's' : ''}` : null,
    ].filter(Boolean).join(' · ');
    return (
        <li className={styles.row}>
            <StatusBadge {...STATUS[task.status]}>{TASK_STATUS_LABELS[task.status]}</StatusBadge>
            <div className={styles.rowMain}>
                <div className={styles.rowTitle}>{task.title}</div>
                <div className={styles.rowMeta}>{meta}</div>
            </div>
            <button type="button" className="btn btn-secondary" onClick={onOpen} aria-label={`${done ? 'Consulter' : 'Ouvrir'} la tâche ${task.title}`}>
                {done ? 'Consulter' : 'Ouvrir'}
            </button>
        </li>
    );
}
