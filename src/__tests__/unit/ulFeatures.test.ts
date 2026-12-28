import { describe, it, expect } from 'vitest';
import {
    DEFAULT_UL_FEATURES,
    disabledFeatureMessage,
    featureForApiPath,
    featureForPagePath,
    isUlFeatureEnabled,
    parseUlFeatures,
    ulFeaturesPatchSchema,
} from '@/lib/ul-features';
import { canSeeFeatureMenu } from '@/lib/menuVisibility';

describe('ul-features', () => {
    describe('parseUlFeatures', () => {
        it('retourne tout activé pour null, undefined ou chaîne vide', () => {
            expect(parseUlFeatures(null)).toEqual(DEFAULT_UL_FEATURES);
            expect(parseUlFeatures(undefined)).toEqual(DEFAULT_UL_FEATURES);
            expect(parseUlFeatures('')).toEqual(DEFAULT_UL_FEATURES);
        });

        it('retombe sur tout activé pour un JSON corrompu ou non-objet', () => {
            expect(parseUlFeatures('{invalid-json')).toEqual(DEFAULT_UL_FEATURES);
            expect(parseUlFeatures('[]')).toEqual(DEFAULT_UL_FEATURES);
            expect(parseUlFeatures('42')).toEqual(DEFAULT_UL_FEATURES);
        });

        it('complète les clés absentes à true sur un JSON partiel', () => {
            expect(parseUlFeatures(JSON.stringify({ expenses: false }))).toEqual({
                expenses: false,
                missions: true,
                inventory: true,
                uniforms: true,
            });
        });

        it('parse un JSON complet ou un objet déjà désérialisé', () => {
            const full = { expenses: false, missions: false, inventory: true, uniforms: false };
            expect(parseUlFeatures(JSON.stringify(full))).toEqual(full);
            expect(parseUlFeatures(full)).toEqual(full);
        });
    });

    describe('isUlFeatureEnabled', () => {
        it('retourne true par défaut si absent ou null', () => {
            expect(isUlFeatureEnabled(null, 'expenses')).toBe(true);
            expect(isUlFeatureEnabled(undefined, 'missions')).toBe(true);
            expect(isUlFeatureEnabled({}, 'uniforms')).toBe(true);
        });

        it('retourne false uniquement si explicitement false', () => {
            expect(isUlFeatureEnabled({ uniforms: false }, 'uniforms')).toBe(false);
            expect(isUlFeatureEnabled({ uniforms: false }, 'inventory')).toBe(true);
        });
    });

    describe('ulFeaturesPatchSchema', () => {
        it('accepte une mise à jour partielle ou complète', () => {
            expect(ulFeaturesPatchSchema.safeParse({ expenses: false }).success).toBe(true);
            expect(ulFeaturesPatchSchema.safeParse({
                expenses: true,
                missions: false,
                inventory: true,
                uniforms: false,
            }).success).toBe(true);
        });

        it('rejette vehicles, toute clé inconnue et les valeurs non booléennes', () => {
            expect(ulFeaturesPatchSchema.safeParse({ vehicles: false }).success).toBe(false);
            expect(ulFeaturesPatchSchema.safeParse({ unknown: true }).success).toBe(false);
            expect(ulFeaturesPatchSchema.safeParse({ expenses: 'false' }).success).toBe(false);
        });
    });

    describe('featureForPagePath & featureForApiPath', () => {
        it.each([
            ['/expenses', 'expenses'],
            ['/expenses/123', 'expenses'],
            ['/missions', 'missions'],
            ['/missions/new', 'missions'],
            ['/missions/123/edit', 'missions'],
            ['/missions/photos', 'missions'],
            ['/inventory', 'inventory'],
            ['/inventory/stocks', 'inventory'],
            ['/uniforms', 'uniforms'],
            ['/uniforms/manage', 'uniforms'],
        ] as const)('page %s → %s', (path, expected) => {
            expect(featureForPagePath(path)).toBe(expected);
        });

        it.each([
            '/vehicles',
            '/vehicles/VL1',
            '/stats',
            '/users',
            '/qr-ul/tok',
            '/qr-stock/tok',
            '/qr-uniforms/tok',
        ])('page hors périmètre %s → null', (path) => {
            expect(featureForPagePath(path)).toBeNull();
        });

        it.each([
            ['/api/expenses', 'expenses'],
            ['/api/expenses/123', 'expenses'],
            ['/api/expense-budgets', 'expenses'],
            ['/api/stats/expenses', 'expenses'],
            ['/api/stats/expenses/csv', 'expenses'],
            ['/api/missions', 'missions'],
            ['/api/missions/abc', 'missions'],
            ['/api/inventory', 'inventory'],
            ['/api/inventory/stocks', 'inventory'],
            ['/api/uniforms/items', 'uniforms'],
            ['/api/uniforms/loans', 'uniforms'],
        ] as const)('API %s → %s', (path, expected) => {
            expect(featureForApiPath(path)).toBe(expected);
        });

        it.each([
            '/api/vehicles',
            '/api/trips',
            '/api/stats',
            '/api/stats/csv',
            '/api/qr/tok/vehicle',
            '/api/qr-ul/tok',
            '/api/qr-stock/tok/stock',
            '/api/qr-uniforms/tok/catalog',
            '/api/ul',
            '/api/ul/ul-1',
            '/api/settings/menus',
        ])('API hors périmètre %s → null', (path) => {
            expect(featureForApiPath(path)).toBeNull();
        });
    });

    describe('canSeeFeatureMenu', () => {
        it('applique les règles globales par rôle et par module', () => {
            expect(canSeeFeatureMenu('expenses', 'available', ['CHVL'])).toBe(true);
            expect(canSeeFeatureMenu('expenses', 'disabled', ['SUPER_ADMIN'])).toBe(false);
            expect(canSeeFeatureMenu('expenses', 'super_admin_only', ['ADMIN'])).toBe(false);
            expect(canSeeFeatureMenu('expenses', 'super_admin_only', ['SUPER_ADMIN'])).toBe(true);
            expect(canSeeFeatureMenu('missions', 'admin_only', ['RESP_MISSION'])).toBe(true);
            expect(canSeeFeatureMenu('inventory', 'admin_only', ['RESP_INVENTAIRE'])).toBe(true);
            expect(canSeeFeatureMenu('uniforms', 'admin_only', ['RESP_UNIFORME'])).toBe(true);
            expect(canSeeFeatureMenu('uniforms', 'admin_only', ['CHVL'])).toBe(false);
        });
    });

    describe('disabledFeatureMessage', () => {
        it('mentionne le libellé français du module', () => {
            expect(disabledFeatureMessage('expenses')).toContain('Notes de frais');
            expect(disabledFeatureMessage('missions')).toContain('Missions');
            expect(disabledFeatureMessage('inventory')).toContain('Inventaire');
            expect(disabledFeatureMessage('uniforms')).toContain('Uniformes');
        });
    });
});
