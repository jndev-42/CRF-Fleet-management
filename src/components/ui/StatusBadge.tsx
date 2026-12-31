import type { ComponentPropsWithoutRef, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

/** Tons de la charte : le fond et le texte d'un même ton ne se séparent pas. */
export type StatusTone = 'succes' | 'attente' | 'info' | 'attention' | 'danger' | 'neutre';

interface StatusBadgeProps extends ComponentPropsWithoutRef<'span'> {
    tone: StatusTone;
    icon: LucideIcon;
    children: ReactNode;
}

/** Statut : toujours une icône et un mot, jamais la couleur seule. */
export default function StatusBadge({ tone, icon: Icon, children, className, ...props }: StatusBadgeProps) {
    return (
        <span {...props} className={`status-badge ${tone}${className ? ` ${className}` : ''}`}>
            <Icon size={14} aria-hidden="true" />
            {children}
        </span>
    );
}
