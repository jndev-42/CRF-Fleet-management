import { z } from 'zod';

/** Fonctionnalités optionnelles activables/désactivables par Unité Locale. */
export const UL_OPTIONAL_FEATURES = ['expenses', 'missions', 'inventory', 'uniforms'] as const;

export type UlOptionalFeature = (typeof UL_OPTIONAL_FEATURES)[number];

export type UlFeatures = Record<UlOptionalFeature, boolean>;

export const DEFAULT_UL_FEATURES: UlFeatures = {
    expenses: true,
    missions: true,
    inventory: true,
    uniforms: true,
};

export const UL_FEATURE_LABELS: Record<UlOptionalFeature, string> = {
    expenses: 'Notes de frais',
    missions: 'Missions',
    inventory: 'Inventaire',
    uniforms: 'Uniformes',
};

/**
 * Schéma de mise à jour partielle de `UniteLocale.enabledFeatures`.
 * `.strict()` rejette explicitement `vehicles` et toute clé inconnue (HTTP 400).
 */
export const ulFeaturesPatchSchema = z.object({
    expenses: z.boolean().optional(),
    missions: z.boolean().optional(),
    inventory: z.boolean().optional(),
    uniforms: z.boolean().optional(),
}).strict();

/**
 * Interprète la colonne `UniteLocale.enabledFeatures` (JSON nullable ou objet).
 * `null`, chaîne vide, JSON corrompu ou clé absente → `true` par défaut (rétrocompatibilité).
 */
export function parseUlFeatures(raw: unknown): UlFeatures {
    if (raw == null || raw === '') {
        return { ...DEFAULT_UL_FEATURES };
    }

    let parsed: unknown = raw;
    if (typeof raw === 'string') {
        try {
            parsed = JSON.parse(raw);
        } catch {
            return { ...DEFAULT_UL_FEATURES };
        }
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { ...DEFAULT_UL_FEATURES };
    }

    const record = parsed as Record<string, unknown>;
    return {
        expenses: typeof record.expenses === 'boolean' ? record.expenses : true,
        missions: typeof record.missions === 'boolean' ? record.missions : true,
        inventory: typeof record.inventory === 'boolean' ? record.inventory : true,
        uniforms: typeof record.uniforms === 'boolean' ? record.uniforms : true,
    };
}

export function isUlFeatureEnabled(
    features: Partial<UlFeatures> | null | undefined,
    feature: UlOptionalFeature,
): boolean {
    return features?.[feature] !== false;
}

function matchesPrefix(pathname: string, prefix: string): boolean {
    return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/**
 * Associe un chemin de page à sa fonctionnalité optionnelle d'UL, ou `null`
 * pour les pages toujours ouvertes (Véhicules, Statistiques, Admin, QR publics, etc.).
 */
export function featureForPagePath(pathname: string): UlOptionalFeature | null {
    if (matchesPrefix(pathname, '/expenses')) return 'expenses';
    if (matchesPrefix(pathname, '/missions')) return 'missions';
    if (matchesPrefix(pathname, '/inventory')) return 'inventory';
    if (matchesPrefix(pathname, '/uniforms')) return 'uniforms';
    return null;
}

/**
 * Associe un chemin d'API authentifiée à sa fonctionnalité optionnelle d'UL, ou `null`
 * pour les routes hors périmètre (Véhicules, stats véhicules, QR publics gérés par leur propre garde, UL, auth…).
 */
export function featureForApiPath(pathname: string): UlOptionalFeature | null {
    if (
        matchesPrefix(pathname, '/api/expenses')
        || matchesPrefix(pathname, '/api/expense-budgets')
        || matchesPrefix(pathname, '/api/stats/expenses')
    ) {
        return 'expenses';
    }
    if (matchesPrefix(pathname, '/api/missions')) return 'missions';
    if (matchesPrefix(pathname, '/api/inventory')) return 'inventory';
    if (matchesPrefix(pathname, '/api/uniforms')) return 'uniforms';
    return null;
}

export function disabledFeatureMessage(feature: UlOptionalFeature): string {
    return `La fonctionnalité « ${UL_FEATURE_LABELS[feature]} » est désactivée pour cette Unité Locale.`;
}
