import type { CSSProperties } from 'react';

/**
 * Palette catégorielle partagée des graphiques de statistiques.
 *
 * Déclarée ici — et non dans un composant — pour être importée par tous les
 * blocs de graphiques sans redéclaration ni dépendance circulaire : une couleur
 * recopiée dans un nouveau bloc ferait diverger les séries d'un graphique à
 * l'autre. Uniquement des jetons de la charte, qui suivent le thème.
 */
export const COLORS = [
    'var(--encre)',
    'var(--marqueur-ciel)',
    'var(--marqueur-violet)',
    'var(--succes-texte)',
    'var(--attention-texte)',
    'var(--info-texte)',
    'var(--attente-texte)',
    'var(--gris)',
    'var(--marqueur-jaune)',
];

/** Habillage commun des axes, de la grille et des infobulles (clair et sombre). */
export const AXIS_TICK = { fill: 'var(--gris)', fontSize: 12 };
export const AXIS_LINE = { stroke: 'var(--trait)' };
export const HOVER_FILL = { fill: 'var(--puce)', opacity: 0.5 };
export const TOOLTIP_STYLE: CSSProperties = {
    background: 'var(--fond)',
    border: '1px solid var(--trait)',
    borderRadius: 'var(--radius-sm)',
    boxShadow: 'var(--ombre)',
    color: 'var(--encre)',
    fontSize: 13,
};
/** Recharts colore chaque ligne de l'infobulle comme sa série : illisible avec les marqueurs. */
export const TOOLTIP_TEXT: CSSProperties = { color: 'var(--encre)' };
