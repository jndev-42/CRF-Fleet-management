import styles from './expenses.module.css';

interface ExpensesFiltersProps {
    isManager: boolean;
    viewScope: 'ul' | 'my';
    setViewScope: (scope: 'ul' | 'my') => void;
    includeProcessed: boolean;
    setIncludeProcessed: (value: boolean) => void;
}

export default function ExpensesFilters({
    isManager,
    viewScope,
    setViewScope,
    includeProcessed,
    setIncludeProcessed,
}: ExpensesFiltersProps) {
    return (
        <div className={styles.filters}>
            <div className={`tab-bar ${styles.tabs}`}>
                <button
                    type="button"
                    onClick={() => setViewScope('ul')}
                    className={`tab-btn${viewScope === 'ul' ? ' active' : ''}`}
                    aria-pressed={viewScope === 'ul'}
                >
                    {isManager ? 'Notes à traiter (UL)' : 'Notes en attente de paiement'}
                </button>
                <button
                    type="button"
                    onClick={() => setViewScope('my')}
                    className={`tab-btn${viewScope === 'my' ? ' active' : ''}`}
                    aria-pressed={viewScope === 'my'}
                >
                    Mes notes de frais
                </button>
            </div>

            {isManager && viewScope === 'ul' && (
                <label className={styles.toggle}>
                    <input
                        type="checkbox"
                        checked={includeProcessed}
                        onChange={(e) => setIncludeProcessed(e.target.checked)}
                    />
                    <span>Afficher toutes les notes (y compris déjà traitées)</span>
                </label>
            )}
        </div>
    );
}
