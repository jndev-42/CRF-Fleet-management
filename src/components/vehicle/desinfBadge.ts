import { Ban, CalendarCheck, Sparkles, type LucideIcon } from 'lucide-react';
import { DesinfectionIcon } from '@/components/icons';
import type { StatusTone } from '@/components/ui/StatusBadge';
import { NO_DESINF, QUARTERLY_DESINF } from '@/lib/desinfOnReturn';

/** Ton et icône d'un type de désinfection (fiche véhicule, historique et aide au choix du niveau). */
export function desinfBadge(type: string): { tone: StatusTone; icon: LucideIcon } {
    if (type === NO_DESINF) return { tone: 'neutre', icon: Ban };
    if (type === QUARTERLY_DESINF) return { tone: 'succes', icon: CalendarCheck };
    if (type === 'complète') return { tone: 'succes', icon: Sparkles };
    return { tone: 'info', icon: DesinfectionIcon };
}
