'use client';

import { useState } from 'react';
import { useMenuSettings, MenuVisibility } from '@/lib/contexts/MenuSettingsContext';
import styles from './MenusTab.module.css';

interface MenuConfig {
    key: string;
    label: string;
    description: string;
}

const MENU_CONFIGS: MenuConfig[] = [
    {
        key: 'expenses',
        label: 'Frais',
        description: 'Accès à la page des notes de frais.',
    },
    {
        key: 'stats',
        label: 'Statistiques',
        description: 'Accès à la page de statistiques et à l\'export PDF/CSV.',
    },
    {
        key: 'inventory',
        label: 'Inventaire',
        description: 'Accès à la page d\'inventaire. En « Admin uniquement », les responsables inventaire y gardent accès.',
    },
    {
        key: 'missions',
        label: 'Missions',
        description: 'Accès à la page des comptes rendus de mission.',
    },
    {
        key: 'uniforms',
        label: 'Uniformes',
        description: 'Accès à la page d\'emprunt et de rendu des pièces d\'uniforme.',
    },
];

const VISIBILITY_OPTIONS: { value: MenuVisibility; label: string }[] = [
    { value: 'available', label: 'Activé' },
    { value: 'admin_only', label: 'Admin uniquement' },
    { value: 'super_admin_only', label: 'Super admin uniquement' },
    { value: 'disabled', label: 'Désactivé' },
];

export default function MenusTab() {
    const { settings, refresh } = useMenuSettings();
    const [updating, setUpdating] = useState<string | null>(null);
    const [localSettings, setLocalSettings] = useState<Record<string, MenuVisibility>>({});

    function getVisibilityForKey(key: string): MenuVisibility {
        if (key in localSettings) return localSettings[key];
        const found = settings.find(s => s.menu_key === key);
        return found?.visibility ?? 'available';
    }

    async function handleVisibilityChange(key: string, value: MenuVisibility) {
        // Optimistic update
        setLocalSettings(prev => ({ ...prev, [key]: value }));
        setUpdating(key);

        try {
            const res = await fetch(`/api/settings/menus/${encodeURIComponent(key)}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ visibility: value }),
            });

            if (!res.ok) {
                // Revert on failure
                setLocalSettings(prev => {
                    const next = { ...prev };
                    delete next[key];
                    return next;
                });
            } else {
                refresh();
                // Clear local override now that context is refreshed
                setLocalSettings(prev => {
                    const next = { ...prev };
                    delete next[key];
                    return next;
                });
            }
        } catch {
            // Revert on error
            setLocalSettings(prev => {
                const next = { ...prev };
                delete next[key];
                return next;
            });
        } finally {
            setUpdating(null);
        }
    }

    return (
        <div className={styles.liste}>
            <p className={styles.intro}>
                Contrôlez la visibilité de chaque section de la navigation. Les modifications s&apos;appliquent immédiatement pour tous les utilisateurs.
            </p>

            {MENU_CONFIGS.map(menu => {
                const currentValue = getVisibilityForKey(menu.key);
                const isUpdating = updating === menu.key;

                return (
                    <div key={menu.key} className={`detail-card ${styles.menu}`} aria-busy={isUpdating}>
                        <div className={styles.texte}>
                            <h3 className={styles.nom}>{menu.label}</h3>
                            <p className={styles.description}>{menu.description}</p>
                        </div>

                        <div className={styles.choix} role="group" aria-label={`Visibilité du menu ${menu.label}`}>
                            {VISIBILITY_OPTIONS.map(opt => (
                                <button
                                    key={opt.value}
                                    type="button"
                                    className={`filter-btn${currentValue === opt.value ? ' active' : ''}`}
                                    aria-pressed={currentValue === opt.value}
                                    disabled={isUpdating}
                                    onClick={() => handleVisibilityChange(menu.key, opt.value)}
                                >
                                    {opt.label}
                                </button>
                            ))}
                        </div>
                    </div>
                );
            })}
        </div>
    );
}
