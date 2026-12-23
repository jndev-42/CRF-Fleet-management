import { useState } from 'react';
import { dayOf } from '@/lib/logbook/time';
import { isDay, periodRange, type Filter, type Period } from '@/lib/logbook/view';
import type { LogbookView } from './useLogbookUrl';
import styles from './carnet.module.css';

const PERIOD_LABELS: [Period, string][] = [['30d', '30 jours'], ['3m', '3 mois'], ['12m', '12 mois'], ['all', 'Tout']];
const FILTER_LABELS: [Filter, string][] = [
    ['all', 'Tout'], ['incident', 'Avec incident'], ['check', 'À vérifier'], ['desinf', 'Désinfections'], ['upkeep', 'Entretien'],
];

interface Props {
    view: LogbookView;
    refine: (changes: Record<string, string | null>, mode?: 'push' | 'replace') => void;
}

/** Période (raccourci ou dates) et filtre du registre. */
export default function LogbookFilters({ view, refine }: Props) {
    const invalid = view.from !== null && view.to !== null && view.from > view.to;
    return (
        <div className={styles.filters}>
            <div role="group" aria-label="Période" className={styles.filterRow}>
                <span className={styles.filterLabel}>Période</span>
                {PERIOD_LABELS.map(([value, label]) => (
                    <button
                        key={value}
                        type="button"
                        aria-pressed={view.period === value}
                        className={`filter-btn ${styles.chip} ${view.period === value ? 'active' : ''}`}
                        onClick={() => refine({ periode: value, du: null, au: null })}
                    >
                        {label}
                    </button>
                ))}
                <DateRange view={view} refine={refine} />
            </div>
            {invalid && <p id="carnet-dates-erreur" role="alert" className={styles.problem}>La date de début est après la date de fin.</p>}
            <div role="group" aria-label="Afficher" className={styles.filterRow}>
                <span className={styles.filterLabel}>Afficher</span>
                {FILTER_LABELS.map(([value, label]) => (
                    <button
                        key={value}
                        type="button"
                        aria-pressed={view.filter === value}
                        className={`filter-btn ${styles.chip} ${view.filter === value ? 'active' : ''}`}
                        onClick={() => refine({ afficher: value === 'all' ? null : value })}
                    >
                        {label}
                    </button>
                ))}
            </div>
        </div>
    );
}

function DateRange({ view, refine }: Props) {
    const [today] = useState(() => dayOf(Date.now()));
    const shown = view.period ? periodRange(view.period, today) : { from: view.from, to: view.to };
    const applied = `${shown.from ?? ''}|${shown.to ?? ''}`;
    // Brouillon local : une date à moitié tapée ne quitte pas le champ.
    const [draft, setDraft] = useState({ applied, from: shown.from ?? '', to: shown.to ?? '' });
    if (draft.applied !== applied) setDraft({ applied, from: shown.from ?? '', to: shown.to ?? '' });

    const change = (side: 'from' | 'to', value: string) => {
        const next = { ...draft, [side]: value };
        setDraft(next);
        if (value !== '' && !isDay(value)) return;
        const from = isDay(next.from) ? next.from : null;
        const to = isDay(next.to) ? next.to : null;
        // Les deux bornes vides : tout l'historique.
        // Sans entrée d'historique : la frappe passe par des dates intermédiaires.
        refine({ periode: from || to ? null : 'all', du: from, au: to }, 'replace');
    };

    return (
        <>
            <label className={styles.filterLabel}>
                du <input type="date" className={`form-input ${styles.date}`} value={draft.from} onChange={e => change('from', e.target.value)} />
            </label>
            <label className={styles.filterLabel}>
                au <input type="date" className={`form-input ${styles.date}`} value={draft.to} onChange={e => change('to', e.target.value)} />
            </label>
        </>
    );
}
