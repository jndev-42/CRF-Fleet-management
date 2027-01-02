'use client';

import { useEffect, useState } from 'react';
import { Mail, TriangleAlert } from 'lucide-react';
import type { MailDayCount } from '@/lib/mail/dailyCount';
import TestMailButton from './TestMailButton';
import styles from './MailCounts.module.css';

interface MailCountsData {
    limit: number;
    /** Aujourd'hui en premier. */
    days: MailDayCount[];
}

interface MailCountsProps {
    /** Relance la lecture à chaque changement (bouton « Actualiser » de l'onglet). */
    refreshKey: number;
}

const DAY_FORMAT = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'UTC', weekday: 'short', day: '2-digit', month: '2-digit',
});

function plural(count: number, word: string): string {
    return `${count} ${word}${count > 1 ? 's' : ''}`;
}

/** Mails envoyés et refusés par jour, à côté de la limite de Gmail. Une erreur reste dans ce bloc. */
export default function MailCounts({ refreshKey }: MailCountsProps) {
    const [data, setData] = useState<MailCountsData | null>(null);
    const [failed, setFailed] = useState(false);
    const [testKey, setTestKey] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        (async () => {
            try {
                const res = await fetch('/api/audit-logs/mail-counts', { signal: controller.signal, cache: 'no-store' });
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const body = await res.json() as MailCountsData;
                if (controller.signal.aborted) return;
                setData(body);
                setFailed(false);
            } catch (e: unknown) {
                if (controller.signal.aborted) return;
                console.error('Lecture du compteur de mails impossible :', e);
                setData(null);
                setFailed(true);
            }
        })();
        return () => controller.abort();
    }, [refreshKey, testKey]);

    const today = data?.days[0];

    return (
        <section className={styles.card} aria-labelledby="mail-counts-title">
            <h3 id="mail-counts-title" className="detail-card-title" style={{ marginBottom: 0 }}>
                <Mail size={16} aria-hidden="true" />
                Mails envoyés par l’appli
            </h3>
            {failed && (
                <div role="status" className="alerte attention">
                    <TriangleAlert size={18} aria-hidden="true" />
                    <span>Le compteur de mails n’a pas pu être chargé. Le journal ci-dessous n’est pas concerné.</span>
                </div>
            )}
            {!data && !failed && <p role="status" className={styles.hint}>Chargement du compteur…</p>}
            {data && today && (
                <>
                    <p className={styles.today}>
                        Aujourd’hui : <strong>{plural(today.sent, 'envoyé')}</strong> et <strong>{plural(today.refused, 'refusé')}</strong>,
                        pour une limite d’environ {data.limit} mails par jour.
                    </p>
                    <div className={styles.scroll} role="region" aria-label={`Mails des ${data.days.length} derniers jours`} tabIndex={0}>
                        <table className={styles.table}>
                            <thead>
                                <tr>
                                    <th scope="col">Jour</th>
                                    <th scope="col" className={styles.number}>Envoyés</th>
                                    <th scope="col" className={styles.number}>Refusés</th>
                                </tr>
                            </thead>
                            <tbody>
                                {data.days.map(({ day, sent, refused }) => (
                                    <tr key={day}>
                                        <th scope="row">{DAY_FORMAT.format(new Date(`${day}T00:00:00Z`))}</th>
                                        <td className={styles.number}>{sent} <span className={styles.limit}>/ {data.limit}</span></td>
                                        <td className={`${styles.number} ${refused > 0 ? styles.refused : ''}`}>{refused}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <p className={styles.hint}>
                        Envoyé : Gmail a accepté le mail, ce qui ne garantit pas qu’il soit arrivé. Refusé : Gmail n’a pas accepté le mail ou n’a pas répondu. Quand Gmail bloque les envois ou ne
                        répond plus, les mails encore en attente sont abandonnés et ne sont pas comptés ici.
                    </p>
                </>
            )}
            <TestMailButton onDone={() => setTestKey(k => k + 1)} />
        </section>
    );
}
