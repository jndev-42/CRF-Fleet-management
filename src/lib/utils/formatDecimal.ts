/** Nombre à l'écran, à la française : virgule décimale et espace des milliers. Jamais pour un CSV ni un PDF. */
export function formatDecimal(value: number, digits = 1): string {
    return value.toLocaleString('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** Montant en euros, insécable : « 1 234,50 € » ne se coupe pas avant le symbole. */
export function formatEuros(value: number, digits = 2): string {
    return `${formatDecimal(value, digits)}\u00a0€`;
}
