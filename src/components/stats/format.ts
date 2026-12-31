import { formatEuros } from '@/lib/utils/formatDecimal';

/** Infobulle d'un graphique en euros : montant au centime et nom de la mesure. */
export function formatAmountTooltip(value: unknown): [string, string] {
    return [typeof value === 'number' ? formatEuros(value) : `${value ?? 0} €`, 'Montant'];
}
