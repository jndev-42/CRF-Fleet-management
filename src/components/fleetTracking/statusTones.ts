import { CalendarCheck, CalendarClock, CalendarX2, Circle, CircleAlert, CircleCheck, CircleDot, Hourglass, type LucideIcon } from 'lucide-react';
import type { StatusTone } from '@/components/ui/StatusBadge';
import type { ControlState } from '@/lib/fleetTracking/controls';
import type { DossierStatus } from '@/lib/fleetTracking/dossiers';
import type { TaskStatus } from '@/lib/fleetTracking/tasks';

interface StatusLook {
    tone: StatusTone;
    icon: LucideIcon;
}

/** Ton et icône de chaque état du suivi technique : le même état a partout le même aspect. */
export const TASK_STATUS_LOOK: Record<TaskStatus, StatusLook> = {
    TODO: { tone: 'neutre', icon: Circle },
    IN_PROGRESS: { tone: 'info', icon: CircleDot },
    WAITING: { tone: 'attente', icon: Hourglass },
    DONE: { tone: 'succes', icon: CircleCheck },
};

export const DOSSIER_STATUS_LOOK: Record<DossierStatus, StatusLook> = {
    NEW: { tone: 'attention', icon: CircleAlert },
    OPEN: { tone: 'info', icon: CircleDot },
    WAITING: { tone: 'attente', icon: Hourglass },
    CLOSED: { tone: 'neutre', icon: CircleCheck },
};

export const CONTROL_STATE_LOOK: Record<ControlState, StatusLook> = {
    SCHEDULED: { tone: 'info', icon: CalendarCheck },
    OVERDUE: { tone: 'danger', icon: CalendarX2 },
    TO_SCHEDULE: { tone: 'attention', icon: CalendarClock },
};
