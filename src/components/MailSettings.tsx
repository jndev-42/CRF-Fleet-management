'use client';

import { useEffect, useRef, useState } from 'react';
import type { MailCategory } from '@/lib/mail/categories';
import type { MailSettingsView } from '@/lib/mail/preference';
import styles from './MailSettings.module.css';

const ENDPOINT = '/api/me/mail-preferences';

type SettingKey = 'enabled' | MailCategory;

function withSetting(settings: MailSettingsView, key: SettingKey, enabled: boolean): MailSettingsView {
    if (key === 'enabled') return { ...settings, enabled };
    return { ...settings, categories: settings.categories.map(c => (c.id === key ? { ...c, enabled } : c)) };
}

/** Réglages des mails du compte : interrupteur général et catégories, enregistrés à chaque bascule. */
export default function MailSettings() {
    const [settings, setSettings] = useState<MailSettingsView | null>(null);
    const [error, setError] = useState<string | null>(null);
    /** Réglages en cours d'enregistrement : un second appui est ignoré, l'ordre des écritures reste sûr. */
    const saving = useRef(new Set<SettingKey>());

    useEffect(() => {
        const controller = new AbortController();
        (async () => {
            try {
                const res = await fetch(ENDPOINT, { signal: controller.signal, cache: 'no-store' });
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                setSettings(await res.json() as MailSettingsView);
            } catch (e: unknown) {
                if (controller.signal.aborted) return;
                console.error('Lecture des réglages des mails impossible :', e);
                setError('Vos réglages n’ont pas pu être chargés. Réessayez dans un moment.');
            }
        })();
        return () => controller.abort();
    }, []);

    const save = async (key: SettingKey, enabled: boolean) => {
        if (saving.current.has(key)) return;
        saving.current.add(key);
        setError(null);
        setSettings(current => current && withSetting(current, key, enabled));
        try {
            const res = await fetch(ENDPOINT, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(key === 'enabled' ? { enabled } : { categories: { [key]: enabled } }),
            });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
        } catch (e: unknown) {
            console.error('Enregistrement du réglage des mails impossible :', e);
            // Seul ce réglage revient en arrière : un autre a pu être enregistré entre-temps.
            setSettings(current => current && withSetting(current, key, !enabled));
            setError('Le réglage n’a pas été enregistré. Réessayez.');
        } finally {
            saving.current.delete(key);
        }
    };

    const renderSwitch = (key: SettingKey, label: string, enabled: boolean, disabled = false) => (
        <label className={`${styles.row} ${key === 'enabled' ? styles.master : ''} ${disabled ? styles.rowDisabled : ''}`}>
            <span>{label}</span>
            <input
                type="checkbox"
                role="switch"
                className={styles.input}
                checked={enabled}
                disabled={disabled}
                onChange={event => save(key, event.target.checked)}
            />
            <span className={styles.track} aria-hidden="true" />
        </label>
    );

    return (
        <div className={styles.settings}>
            {error && <p role="alert" className={styles.error}>{error}</p>}
            {!settings && !error && <p role="status" className={styles.hint}>Chargement…</p>}
            {settings && (
                <>
                    {renderSwitch('enabled', 'Recevoir les mails', settings.enabled)}
                    <p className={styles.hint}>
                        {settings.enabled
                            ? 'Choisissez les sujets pour lesquels vous voulez un mail.'
                            : 'Vous ne recevez aucun mail. Vos choix ci-dessous sont gardés.'}
                    </p>
                    <ul className={styles.list}>
                        {settings.categories.map(({ id, label, enabled }) => (
                            <li key={id}>{renderSwitch(id, label, enabled, !settings.enabled)}</li>
                        ))}
                    </ul>
                    <p className={styles.hint}>Ces réglages ne changent ni les notifications de l’appli, ni les notifications push.</p>
                </>
            )}
        </div>
    );
}
