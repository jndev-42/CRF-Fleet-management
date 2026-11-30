/** Normalise un nom de DT : espaces superflus retirés (comparaison et stockage). */
export function normalizeDtName(name: string): string {
    return name.trim().replace(/\s+/g, ' ');
}

/** Slug d'une DT dérivé de son nom : minuscules, sans accents, tirets. */
export function dtSlug(name: string): string {
    return normalizeDtName(name)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

/** Identifiant d'une DT : `dt-<slug>`. */
export function dtIdFromSlug(slug: string): string {
    return `dt-${slug}`;
}
