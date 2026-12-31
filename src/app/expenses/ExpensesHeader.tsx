'use client';

import { Plus, Wallet } from 'lucide-react';
import { canManageExpenseBudgets } from '@/lib/roles';
import styles from './expenses.module.css';

interface ExpensesHeaderProps {
    userRoles: string[];
    isManager: boolean;
    isTresorier: boolean;
    showCreateButton: boolean;
    onCreate: () => void;
    onManageBudgets: () => void;
}

/** En-tête de l'écran des notes de frais : titre, sous-titre contextuel et actions. */
export default function ExpensesHeader({
    userRoles,
    isManager,
    isTresorier,
    showCreateButton,
    onCreate,
    onManageBudgets,
}: ExpensesHeaderProps) {
    return (
        <div className={styles.header}>
            <div>
                <h1 className="page-title">Notes de frais</h1>
                <p className="page-description">
                    {isManager
                        ? 'Gérer, valider et refuser les notes de frais de l\'Unité Locale.'
                        : isTresorier
                        ? 'Consulter les notes en attente de paiement et effectuer les règlements.'
                        : 'Suivez et soumettez vos notes de frais.'}
                </p>
            </div>
            <div className={styles.headerActions}>
                {canManageExpenseBudgets(userRoles) && (
                    <button
                        onClick={onManageBudgets}
                        className="btn btn-secondary"
                    >
                        <Wallet size={16} aria-hidden="true" />
                        Gérer les budgets
                    </button>
                )}
                {showCreateButton && (
                    <button
                        onClick={onCreate}
                        className="btn btn-primary"
                    >
                        <Plus size={16} aria-hidden="true" />
                        Nouvelle note de frais
                    </button>
                )}
            </div>
        </div>
    );
}
