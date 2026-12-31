import { NO_DESINF, QUARTERLY_DESINF } from '@/lib/desinfOnReturn';

/** Couleurs du badge d'un type de désinfection (fiche véhicule et historique des désinfections). */
export function desinfBadgeColors(type: string): { color: string; background: string } {
    if (type === NO_DESINF) return { color: 'var(--text-secondary)', background: 'var(--bg-secondary)' };
    if (type === QUARTERLY_DESINF) return { color: '#8B5CF6', background: 'rgba(139, 92, 246, 0.12)' };
    if (type === 'complète') return { color: 'var(--status-available)', background: 'rgba(16, 185, 129, 0.12)' };
    return { color: '#3B82F6', background: 'rgba(59, 130, 246, 0.1)' };
}
