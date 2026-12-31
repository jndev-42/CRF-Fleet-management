'use client';

import { useCallback, useEffect, useState } from 'react';
import type { ThemeStatus } from '@/lib/themes/catalog';
import { CalendarDays, CircleCheck, CircleOff, TriangleAlert, type LucideIcon } from 'lucide-react';
import StatusBadge, { type StatusTone } from '@/components/ui/StatusBadge';
import ThemePreview from './ThemePreview';
import styles from './ThemesTab.module.css';

export interface ThemeConfig {
    key: string;
    label: string;
    description: string;
    enabled: boolean;
    startDate: string | null;
    endDate: string | null;
    status: ThemeStatus;
    /** UL ciblées ; vide = toutes les UL. */
    ulIds: string[];
}

interface ULOption {
    id: string;
    name: string;
}

interface Draft {
    enabled: boolean;
    startDate: string;
    endDate: string;
    allUls: boolean;
    ulIds: string[];
}

const STATUSES: Record<ThemeStatus, { label: string; tone: StatusTone; icon: LucideIcon }> = {
    active: { label: "Actif aujourd'hui", tone: 'succes', icon: CircleCheck },
    scheduled: { label: 'Programmé', tone: 'info', icon: CalendarDays },
    inactive: { label: 'Inactif', tone: 'neutre', icon: CircleOff },
};

function toDraft(theme: ThemeConfig): Draft {
    return { enabled: theme.enabled, startDate: theme.startDate ?? '', endDate: theme.endDate ?? '', allUls: (theme.ulIds ?? []).length === 0, ulIds: theme.ulIds ?? [] };
}

/** Vrai si le brouillon diffère de ce qui est enregistré : son bouton devient l'action principale. */
function isDirty(theme: ThemeConfig, draft: Draft): boolean {
    const saved = toDraft(theme);
    return draft.enabled !== saved.enabled
        || draft.startDate !== saved.startDate
        || draft.endDate !== saved.endDate
        || draft.allUls !== saved.allUls
        || (!draft.allUls && [...draft.ulIds].sort().join() !== [...saved.ulIds].sort().join());
}

/** « Toutes les UL » ou « 2 UL : Paris 18, Paris 17 ». */
function scopeSummary(ulIds: string[], uls: ULOption[]): string {
    if (ulIds.length === 0) return 'Toutes les UL';
    const names = ulIds.map(id => uls.find(u => u.id === id)?.name ?? id).sort((a, b) => a.localeCompare(b, 'fr'));
    return `${ulIds.length} UL : ${names.join(', ')}`;
}

export default function ThemesTab() {
    const [uls, setUls] = useState<ULOption[]>([]);
    const [themes, setThemes] = useState<ThemeConfig[]>([]);
    const [drafts, setDrafts] = useState<Record<string, Draft>>({});
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState('');
    const [saving, setSaving] = useState<string | null>(null);
    const [messages, setMessages] = useState<Record<string, { type: 'success' | 'error'; text: string }>>({});

    const load = useCallback(async () => {
        try {
            const res = await fetch('/api/settings/themes');
            const data = await res.json();
            if (!res.ok) {
                setLoadError(data.error ?? 'Erreur lors du chargement des thèmes');
                return;
            }
            const list: ThemeConfig[] = data.themes ?? [];
            setThemes(list);
            setDrafts(Object.fromEntries(list.map(t => [t.key, toDraft(t)])));
            setLoadError('');
        } catch {
            setLoadError('Erreur lors du chargement des thèmes');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    useEffect(() => {
        fetch('/api/ul')
            .then(res => (res.ok ? res.json() : { uls: [] }))
            .then(data => setUls(data.uls ?? []))
            .catch(() => setUls([]));
    }, []);

    function toggleUl(key: string, ulId: string, checked: boolean) {
        setDrafts(prev => {
            const current = prev[key].ulIds;
            const ulIds = checked ? [...current, ulId] : current.filter(id => id !== ulId);
            return { ...prev, [key]: { ...prev[key], ulIds } };
        });
    }

    function updateDraft(key: string, patch: Partial<Draft>) {
        setDrafts(prev => ({ ...prev, [key]: { ...prev[key], ...patch } }));
    }

    async function save(key: string) {
        const draft = drafts[key];
        if (!draft.allUls && draft.ulIds.length === 0) return;
        setSaving(key);
        setMessages(prev => { const next = { ...prev }; delete next[key]; return next; });
        try {
            const res = await fetch(`/api/settings/themes/${encodeURIComponent(key)}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    enabled: draft.enabled,
                    startDate: draft.startDate || null,
                    endDate: draft.endDate || null,
                    ulIds: draft.allUls ? [] : draft.ulIds,
                }),
            });
            if (res.ok) {
                setMessages(prev => ({ ...prev, [key]: { type: 'success', text: 'Thème enregistré' } }));
                await load();
            } else {
                const data = await res.json().catch(() => ({}));
                setMessages(prev => ({ ...prev, [key]: { type: 'error', text: data.error ?? "Échec de l'enregistrement" } }));
            }
        } catch {
            setMessages(prev => ({ ...prev, [key]: { type: 'error', text: "Échec de l'enregistrement" } }));
        } finally {
            setSaving(null);
        }
    }

    if (loading) return <p className={styles.help}>Chargement…</p>;
    if (loadError) return (
        <div className="alerte danger" role="alert">
            <TriangleAlert size={18} aria-hidden="true" />
            <span>{loadError}</span>
        </div>
    );

    return (
        <div className={styles.container}>
            <p className={styles.help}>
                Activez un thème décoratif sur une plage de dates (bornes incluses, heure de Paris). Il s&apos;affiche pour tous les utilisateurs connectés (ou seulement pour les UL choisies, selon l&apos;UL active de chacun), qui peuvent le masquer depuis la barre de navigation.
            </p>

            {themes.map(theme => {
                const draft = drafts[theme.key] ?? toDraft(theme);
                const message = messages[theme.key];
                const status = STATUSES[theme.status];
                return (
                    <div key={theme.key} className={`detail-card ${styles.card}`}>
                        <div className={styles.reglages}>
                            <div className={styles.header}>
                                <div>
                                    <h3 className={styles.title}>{theme.label}</h3>
                                    <p className={styles.description}>{theme.description}</p>
                                </div>
                                <StatusBadge tone={status.tone} icon={status.icon}>{status.label}</StatusBadge>
                            </div>

                            <label className={styles.option}>
                                <input
                                    type="checkbox"
                                    checked={draft.enabled}
                                    onChange={e => updateDraft(theme.key, { enabled: e.target.checked })}
                                />
                                <span>Thème activé</span>
                            </label>

                            <div className={styles.dates}>
                                <div>
                                    <label className="form-label" htmlFor={`${theme.key}-start`}>Début</label>
                                    <input
                                        id={`${theme.key}-start`}
                                        type="date"
                                        className="form-input"
                                        value={draft.startDate}
                                        onChange={e => updateDraft(theme.key, { startDate: e.target.value })}
                                    />
                                </div>
                                <div>
                                    <label className="form-label" htmlFor={`${theme.key}-end`}>Fin</label>
                                    <input
                                        id={`${theme.key}-end`}
                                        type="date"
                                        className="form-input"
                                        value={draft.endDate}
                                        min={draft.startDate || undefined}
                                        onChange={e => updateDraft(theme.key, { endDate: e.target.value })}
                                    />
                                </div>
                            </div>

                            <fieldset className={styles.scope}>
                                <legend className={styles.scopeLegend}>Unités locales</legend>
                                <label className={styles.option}>
                                    <input
                                        type="radio"
                                        name={`${theme.key}-scope`}
                                        checked={draft.allUls}
                                        onChange={() => updateDraft(theme.key, { allUls: true })}
                                    />
                                    <span>Toutes les UL</span>
                                </label>
                                <label className={styles.option}>
                                    <input
                                        type="radio"
                                        name={`${theme.key}-scope`}
                                        checked={!draft.allUls}
                                        onChange={() => updateDraft(theme.key, { allUls: false })}
                                    />
                                    <span>Certaines UL seulement</span>
                                </label>
                                {!draft.allUls && (
                                    <div className={styles.ulList}>
                                        {uls.map(ul => (
                                            <label key={ul.id} className={styles.option}>
                                                <input
                                                    type="checkbox"
                                                    checked={draft.ulIds.includes(ul.id)}
                                                    onChange={e => toggleUl(theme.key, ul.id, e.target.checked)}
                                                />
                                                <span>{ul.name}</span>
                                            </label>
                                        ))}
                                    </div>
                                )}
                                <p className={styles.scopeSummary}>{scopeSummary(draft.allUls ? [] : draft.ulIds, uls)}</p>
                            </fieldset>

                            {!draft.allUls && draft.ulIds.length === 0 && (
                                <p role="alert" className={styles.messageError}><TriangleAlert size={16} aria-hidden="true" />Choisissez au moins une UL</p>
                            )}

                            <div className={styles.actions}>
                                <button
                                    type="button"
                                    className={`btn ${isDirty(theme, draft) ? 'btn-primary' : 'btn-secondary'}`}
                                    disabled={saving === theme.key || (!draft.allUls && draft.ulIds.length === 0)}
                                    onClick={() => save(theme.key)}
                                >
                                    {saving === theme.key ? 'Enregistrement…' : 'Enregistrer'}
                                </button>
                                {message && (
                                    <span
                                        role={message.type === 'error' ? 'alert' : 'status'}
                                        className={message.type === 'error' ? styles.messageError : styles.messageSuccess}
                                    >
                                        {message.type === 'error' ? <TriangleAlert size={16} aria-hidden="true" /> : <CircleCheck size={16} aria-hidden="true" />}
                                        {message.text}
                                    </span>
                                )}
                            </div>
                        </div>

                        <ThemePreview themeKey={theme.key} />
                    </div>
                );
            })}
        </div>
    );
}
