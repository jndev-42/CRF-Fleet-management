import { describe, it, expect, vi } from 'vitest';
import {
    completedMaintenanceSchema,
    insertCompletedMaintenance,
    recordsFromCompletedMaintenance,
    type SqlExecutor,
} from '@/lib/maintenanceRecords';

describe('recordsFromCompletedMaintenance', () => {
    const cases: [ct: boolean, revision: boolean, pollution: boolean, tracking: boolean, expected: string[]][] = [];
    for (const ct of [false, true]) for (const revision of [false, true]) for (const pollution of [false, true]) for (const tracking of [false, true]) {
        const expected: string[] = [];
        if (ct && revision) expected.push('CT_REVISION');
        else if (ct) expected.push('CT');
        else if (revision) expected.push('REVISION');
        if (pollution && tracking) expected.push('POLLUTION');
        cases.push([ct, revision, pollution, tracking, expected]);
    }

    it.each(cases)('ct=%s revision=%s pollution=%s suivi=%s → %j', (ct, revision, pollution, tracking, expected) => {
        expect(recordsFromCompletedMaintenance({ ct, revision, pollution }, tracking)).toEqual(expected);
    });

    it.each([undefined, null, {}])('rien déclaré (%s) → aucun passage', (value) => {
        expect(recordsFromCompletedMaintenance(value, true)).toEqual([]);
    });
});

describe('completedMaintenanceSchema', () => {
    it('accepte un objet vide ou des booléens', () => {
        expect(completedMaintenanceSchema.safeParse({}).success).toBe(true);
        expect(completedMaintenanceSchema.safeParse({ ct: true, revision: false, pollution: true }).success).toBe(true);
    });

    it('refuse une valeur non booléenne', () => {
        expect(completedMaintenanceSchema.safeParse({ ct: 'oui' }).success).toBe(false);
    });
});

describe('insertCompletedMaintenance', () => {
    it('insère un passage par type au jour et km donnés', async () => {
        const execute = vi.fn().mockResolvedValue({ rows: [] });
        const exec = { execute } as unknown as SqlExecutor;
        const types = await insertCompletedMaintenance(exec, {
            vehicleId: 'V1', vehicleType: 'VL', pollutionTracking: true,
            completed: { ct: true, pollution: true }, date: '2026-12-01', mileage: 45200,
        });
        expect(types).toEqual(['CT', 'POLLUTION']);
        const inserts = execute.mock.calls.map(c => c[0]).filter(s => String(s.sql).includes('INSERT'));
        expect(inserts.map(s => s.args.slice(1))).toEqual([
            ['V1', '2026-12-01', 'CT', 45200],
            ['V1', '2026-12-01', 'POLLUTION', 45200],
        ]);
    });

    it("n'écrit rien quand rien n'est coché", async () => {
        const execute = vi.fn();
        const types = await insertCompletedMaintenance({ execute } as unknown as SqlExecutor, {
            vehicleId: 'V1', vehicleType: 'VL', pollutionTracking: false,
            completed: {}, date: '2026-12-01', mileage: 1,
        });
        expect(types).toEqual([]);
        expect(execute).not.toHaveBeenCalled();
    });
});
