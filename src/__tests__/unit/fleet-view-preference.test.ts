import { describe, it, expect } from 'vitest';
import {
    DEFAULT_FLEET_TABLE_COLUMNS,
    DEFAULT_FLEET_VIEW_PREFERENCE,
    FLEET_TABLE_COLUMNS,
    isFleetTableColumn,
    mergeFleetViewPreference,
    normalizeFleetTableColumns,
    parseFleetViewPreference,
    serializeFleetViewPreference,
} from '@/lib/fleetView/preference';

describe('préférence d\'affichage de la flotte', () => {
    it('jeu par défaut : cartes, sans Assurance, N° BAUS ni VIN', () => {
        expect(DEFAULT_FLEET_VIEW_PREFERENCE.mode).toBe('cards');
        expect(DEFAULT_FLEET_TABLE_COLUMNS).not.toContain('insurance');
        expect(DEFAULT_FLEET_TABLE_COLUMNS).not.toContain('bausSerialNumber');
        expect(DEFAULT_FLEET_TABLE_COLUMNS).not.toContain('vin');
        expect(DEFAULT_FLEET_TABLE_COLUMNS).toContain('name');
        expect(DEFAULT_FLEET_TABLE_COLUMNS).toHaveLength(FLEET_TABLE_COLUMNS.length - 3);
    });

    it('isFleetTableColumn', () => {
        expect(isFleetTableColumn('vin')).toBe(true);
        expect(isFleetTableColumn('password')).toBe(false);
        expect(isFleetTableColumn(3)).toBe(false);
    });

    describe('normalizeFleetTableColumns', () => {
        it('non-tableau : jeu par défaut', () => {
            expect(normalizeFleetTableColumns(undefined)).toEqual([...DEFAULT_FLEET_TABLE_COLUMNS]);
            expect(normalizeFleetTableColumns('vin')).toEqual([...DEFAULT_FLEET_TABLE_COLUMNS]);
        });

        it('ordre canonique, sans doublon ni inconnu, Indicatif toujours présent', () => {
            expect(normalizeFleetTableColumns(['vin', 'plate', 'inconnu', 'plate'])).toEqual(['name', 'plate', 'vin']);
        });

        it('liste vide : Indicatif seul', () => {
            expect(normalizeFleetTableColumns([])).toEqual(['name']);
        });
    });

    describe('parseFleetViewPreference', () => {
        it.each([null, undefined, '', '   ', 'pas du json', '[]', '"table"', '42'])('%j : valeur par défaut', raw => {
            expect(parseFleetViewPreference(raw)).toEqual(DEFAULT_FLEET_VIEW_PREFERENCE);
        });

        it('valeur valide', () => {
            expect(parseFleetViewPreference('{"mode":"table","columns":["plate","name"]}'))
                .toEqual({ mode: 'table', columns: ['name', 'plate'] });
        });

        it('mode invalide : cartes, colonnes conservées', () => {
            expect(parseFleetViewPreference('{"mode":"liste","columns":["vin"]}'))
                .toEqual({ mode: 'cards', columns: ['name', 'vin'] });
        });

        it('colonnes absentes : jeu par défaut', () => {
            expect(parseFleetViewPreference('{"mode":"table"}'))
                .toEqual({ mode: 'table', columns: [...DEFAULT_FLEET_TABLE_COLUMNS] });
        });

        it('ne partage pas le tableau par défaut', () => {
            parseFleetViewPreference(null).columns.push('vin');
            expect(DEFAULT_FLEET_VIEW_PREFERENCE.columns).not.toContain('vin');
        });
    });

    describe('mergeFleetViewPreference', () => {
        const current = { mode: 'table' as const, columns: ['name' as const, 'plate' as const] };

        it('mode seul : colonnes conservées', () => {
            expect(mergeFleetViewPreference(current, { mode: 'cards' })).toEqual({ mode: 'cards', columns: ['name', 'plate'] });
        });

        it('colonnes seules : mode conservé, normalisées', () => {
            expect(mergeFleetViewPreference(current, { columns: ['vin'] })).toEqual({ mode: 'table', columns: ['name', 'vin'] });
        });
    });

    it('serialize puis parse : aller-retour stable', () => {
        const pref = { mode: 'table' as const, columns: ['vin' as const, 'name' as const] };
        expect(parseFleetViewPreference(serializeFleetViewPreference(pref))).toEqual({ mode: 'table', columns: ['name', 'vin'] });
    });
});
