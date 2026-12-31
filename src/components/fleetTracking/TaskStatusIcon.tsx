import type { TaskStatus } from '@/lib/fleetTracking/tasks';
import { TASK_STATUS_LOOK } from './statusTones';
import styles from './tasks.module.css';

/** Icône d'un état de tâche, dans sa couleur ; toujours accompagnée du libellé. */
export default function TaskStatusIcon({ status }: { status: TaskStatus }) {
    const Icon = TASK_STATUS_LOOK[status].icon;
    return <Icon size={16} aria-hidden="true" className={`${styles.stateIcon} ${styles[`state_${status}`]}`} />;
}
