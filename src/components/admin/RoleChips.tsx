import { ROLES } from '@/lib/roles';
import styles from './RoleChips.module.css';

interface RoleChipsProps {
    roles: string[];
    selected: string[];
    onToggle: (role: string) => void;
    /** Rôle non modifiable ici, avec la raison éventuelle en info-bulle. */
    isDisabled?: (role: string) => boolean;
    titleFor?: (role: string) => string | undefined;
}

/** Choix des rôles : une case à cocher par rôle, sans couleur propre à chacun. */
export default function RoleChips({ roles, selected, onToggle, isDisabled, titleFor }: RoleChipsProps) {
    return (
        <div className={styles.liste}>
            {roles.map(role => {
                const active = selected.includes(role);
                const disabled = isDisabled?.(role) ?? false;
                const className = [
                    styles.role,
                    active && styles.actif,
                    role === ROLES.INACTIF && styles.inactif,
                    disabled && styles.bloque,
                ].filter(Boolean).join(' ');
                return (
                    <label key={role} title={titleFor?.(role)} className={className}>
                        <input
                            type="checkbox"
                            checked={active}
                            disabled={disabled}
                            onChange={() => { if (!disabled) onToggle(role); }}
                        />
                        {role}
                    </label>
                );
            })}
        </div>
    );
}
