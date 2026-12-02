import { describe, it, expect } from 'vitest';
import {
    stripSheetExtras,
    formulaFallback,
    excelSerialDay,
    applyPlanToState,
    buildSyncPlan,
    cellDay,
    cellText,
    countWrites,
    findDt75,
    formatPlanReport,
    fuelTypeForCreation,
    isElectricModel,
    planCtSeed,
    planPollutionSeed,
    normalizeInsurance,
    normalizePlate,
    parseVehiclesSheet,
    resolveUlCode,
    ulKey,
    SKIP_NAT,
    SKIP_OUT_OF_FLEET,
    SKIP_UL_NOT_IMPORTED,
    type ControlState,
    type DbState,
    type DbVehicle,
    type ExcelVehicle,
    type ParsedSheet,
    type SyncOptions,
} from '@/lib/fleetSync/dt75';

const TODAY = '2026-12-01';

function xv(over: Partial<ExcelVehicle> & { plate: string; name: string }): ExcelVehicle {
    return {
        row: 10,
        entity: 'DT75',
        scope: { kind: 'DT' },
        plateKey: normalizePlate(over.plate),
        rawType: over.type ?? 'VL',
        type: 'VL',
        brand: null,
        model: null,
        firstRegistrationDate: null,
        seats: null,
        comment: null,
        parkingSpot: null,
        insurance: null,
        baus: null,
        vin: null,
        nextCt: null,
        nextPollution: null,
        ...over,
    };
}

function dbv(over: Partial<DbVehicle> & { id: string; name: string; plate: string }): DbVehicle {
    return {
        type: 'VL',
        ulId: 'ul-dt-dt-75',
        assignedUlId: null,
        notes: null,
        parkingSpot: null,
        brand: null,
        model: null,
        seats: null,
        insurance: null,
        bausSerialNumber: null,
        vin: null,
        firstRegistrationDate: null,
        fuelType: null,
        pollutionTracking: false,
        nextCtDateOverride: null,
        nextPollutionDateOverride: null,
        records: [],
        ...over,
    };
}

function state(vehicles: DbVehicle[], over: Partial<DbState> = {}): DbState {
    return {
        vehicles,
        uls: [
            { id: 'ul-dt-dt-75', name: 'DT 75 (DT)', slug: 'dt-dt-75', dtId: 'dt-dt-75', isDtStructure: true },
            { id: 'ul-paris-15', name: 'Paris 15', slug: 'paris-15', dtId: 'dt-dt-75', isDtStructure: false },
            { id: 'ul-paris-7', name: 'Paris 7', slug: 'paris-7', dtId: 'dt-dt-75', isDtStructure: false },
            { id: 'ul-paris-16', name: 'Paris 16', slug: 'paris-16', dtId: 'dt-dt-75', isDtStructure: false },
        ],
        dt75: { id: 'dt-dt-75', name: 'DT 75', backingUlId: 'ul-dt-dt-75' },
        missingColumns: [],
        missingIndex: false,
        ...over,
    };
}

function opts(over: Partial<SyncOptions> = {}): SyncOptions {
    let n = 0;
    return { importUl: null, today: TODAY, newId: () => `new-${++n}`, ...over };
}

const sheet = (vehicles: ExcelVehicle[], skipped: ParsedSheet['skipped'] = []): ParsedSheet => ({ vehicles, skipped, warnings: [] });

/** Applique le plan puis recalcule : doit donner 0 écriture. */
function expectIdempotent(s: ParsedSheet, st: DbState, o: SyncOptions = opts()) {
    const plan = buildSyncPlan(s, st, o);
    const after = buildSyncPlan(s, applyPlanToState(st, plan), o);
    expect(countWrites(after)).toBe(0);
    return plan;
}

describe('normalisation', () => {
    it('plaque, assurance, clé UL, carburant à la création', () => {
        expect(normalizePlate(' fv-107 fa')).toBe('FV107FA');
        expect(normalizeInsurance('Tous Risque')).toBe('Tous risques');
        expect(normalizeInsurance('Tiers')).toBe('Tiers');
        expect(normalizeInsurance('N/A')).toBeNull();
        expect(ulKey('UL 03-10')).toBe('3-10');
        expect(ulKey('Paris 1er et 2e')).toBe('1-2');
        expect(fuelTypeForCreation('VL', 'PEUGEOT', 'E 2008')).toBe('Électrique');
        expect(fuelTypeForCreation('VL', 'RENAULT', '4 E-TECH')).toBe('Électrique');
        expect(fuelTypeForCreation('VL', 'GOUPIL', 'G4')).toBe('Électrique');
        expect(fuelTypeForCreation('Remorque', 'SUN WAY', null)).toBe('Non applicable');
        expect(fuelTypeForCreation('VL', 'DACIA', 'Duster')).toBeNull();
    });

    it('cellules exceljs : texte riche, formule, dates', () => {
        expect(cellText({ richText: [{ text: 'VPSP ' }, { text: '753' }] })).toBe('VPSP 753');
        expect(cellText({ formula: 'A1', result: ' x ' })).toBe('x');
        expect(cellText('  ')).toBeNull();
        expect(cellDay(new Date('2027-10-06T00:00:00Z'))).toBe('2027-10-06');
        expect(cellDay('06/10/2027')).toBe('2027-10-06');
        expect(cellDay('31/02/2027')).toBeNull();
    });

    it('DT 75 et UL par nom ou slug', () => {
        expect(findDt75([{ id: 'dt-dt-75', name: 'DT 75', slug: 'dt-75' }, { id: 'dt-92', name: 'DT 92', slug: 'dt-92' }])?.id).toBe('dt-dt-75');
        expect(findDt75([{ id: 'x', name: 'DT Paris', slug: 'dt-paris' }])?.id).toBe('x');
        expect(findDt75([{ id: 'dt-92', name: 'DT 92', slug: 'dt-92' }])).toBeNull();
        const st = state([]);
        expect(resolveUlCode('UL 07', st.uls, 'dt-dt-75').ul?.id).toBe('ul-paris-7');
        expect(resolveUlCode('UL 99', st.uls, 'dt-dt-75').ul).toBeNull();
    });
});

describe('parseVehiclesSheet', () => {
    const header = [null, 'DT 75 / UL', 'Immat', 'Indicatif', 'Opérationnel Mécanique', 'Raison Indispo', 'Prochain Controle Technique', 'Prochain Controle Pollution', 'Marque', 'Modèle', 'Type', 'Date de MEC', 'Nom Syntéthique', 'Carte Grise', '# de Place', 'Commentaires', 'Lieu de Stationnement', 'Instructions', 'Assurance', 'N° Serie BAUS', 'VIN'];
    const row = (n: number, cells: unknown[]) => ({ rowNumber: n, cells: [null, ...cells] });

    it('repère les en-têtes, exclut NAT et Sorti du parc auto, ignore les colonnes hors périmètre', () => {
        const parsed = parseVehiclesSheet([
            { rowNumber: 2, cells: [null, 'Inventaire des véhicules'] },
            { rowNumber: 4, cells: header },
            row(5, ['NAT', 'GR-319-XF', '', '', '', '', '', '', '', 'VL']),
            row(6, ['DT75', 'DC-466-QV', 'Ancien', 'Sorti du parc auto', '', '', '', '', '', 'VPSP']),
            row(7, ['DT75', 'FV-107-FA', 'VPSP 753', 'Oui', 'Panne', new Date('2027-10-21T00:00:00Z'), null, 'PEUGEOT', 'Boxer', 'VPSP', new Date('2020-11-19T00:00:00Z'), 'Secret', 'CG', 5, 'Affecté au 15eme', 'Garage', 'lien', 'Tous Risque', 'P03124-13', 'VF3YCCNFB12N79181']),
            row(8, ['UL 03-10', 'HM-794-HF', '75 102', '', '', '', '', '', '', 'VPSP']),
            row(9, []),
        ]);
        expect(parsed.skipped.map(s => s.reason)).toEqual([SKIP_NAT, SKIP_OUT_OF_FLEET]);
        expect(parsed.vehicles).toHaveLength(2);
        const v = parsed.vehicles[0];
        expect(v).toMatchObject({ plateKey: 'FV107FA', name: 'VPSP 753', type: 'VPSP', nextCt: '2027-10-21', firstRegistrationDate: '2020-11-19', seats: 5, insurance: 'Tous risques', baus: 'P03124-13', comment: 'Affecté au 15eme', parkingSpot: 'Garage' });
        expect(JSON.stringify(v)).not.toContain('Secret');
        expect(JSON.stringify(v)).not.toContain('Panne');
        expect(parsed.vehicles[1].scope).toEqual({ kind: 'UL', code: 'UL 03-10', key: '3-10' });
    });

    it('en-têtes absents : erreur explicite', () => {
        expect(() => parseVehiclesSheet([{ rowNumber: 1, cells: ['a', 'b'] }])).toThrow(/En-têtes/);
    });
});

describe('buildSyncPlan — véhicules appariés', () => {
    it('renomme, complète les notes et le stationnement, écrit les métadonnées', () => {
        const st = state([dbv({ id: 'v1', name: 'VPSP3', plate: 'fv107fa', type: 'vpsp', notes: 'A', parkingSpot: '' })]);
        const s = sheet([xv({ plate: 'FV-107-FA', name: 'VPSP 753', type: 'VPSP', brand: 'PEUGEOT', comment: 'B', parkingSpot: 'Garage', baus: 'P1', insurance: 'Tous risques' })]);
        const plan = expectIdempotent(s, st);
        const u = plan.updates.find(x => x.vehicleId === 'v1')!;
        expect(u.rename).toEqual({ from: 'VPSP3', to: 'VPSP 753' });
        expect(u.set).toMatchObject({ name: 'VPSP 753', type: 'VPSP', brand: 'PEUGEOT', notes: 'A\n\nB', parkingSpot: 'Garage', bausSerialNumber: 'P1', insurance: 'Tous risques' });
        expect(u.set.plate).toBeUndefined();
    });

    it('stationnement non vide et notes contenant déjà le commentaire : inchangés', () => {
        const st = state([dbv({ id: 'v1', name: 'X', plate: 'AA-111-AA', notes: 'A\n\nB', parkingSpot: 'Rue' })]);
        const plan = buildSyncPlan(sheet([xv({ plate: 'AA-111-AA', name: 'X', comment: 'B', parkingSpot: 'Garage' })]), st, opts());
        expect(countWrites(plan)).toBe(0);
    });

    it('collision de nom (casse ignorée) : WARN, pas de renommage', () => {
        const st = state([dbv({ id: 'v1', name: 'VPSP3', plate: 'FV-107-FA' }), dbv({ id: 'v2', name: 'vpsp 753', plate: 'ZZ-999-ZZ' })]);
        const plan = buildSyncPlan(sheet([xv({ plate: 'FV-107-FA', name: 'VPSP 753' })]), st, opts());
        expect(plan.updates.find(u => u.vehicleId === 'v1')?.rename).toBeUndefined();
        expect(plan.warnings.join('\n')).toContain('renommage en « VPSP 753 » impossible');
    });

    it('alias SIV : appariement sur 791-RND-75, plaque actualisée', () => {
        const st = state([dbv({ id: 'v1', name: '75 158', plate: '791-RND-75', ulId: 'ul-paris-15' })]);
        const plan = expectIdempotent(sheet([xv({ plate: 'HM-954-GS', name: '75 158', entity: 'UL 15', scope: { kind: 'UL', code: 'UL 15', key: '15' } })]), st);
        expect(plan.updates[0].set.plate).toBe('HM-954-GS');
        expect(plan.creates).toHaveLength(0);
    });

    it('type de base hors liste : normalisé à la casse près, sinon WARN', () => {
        const st = state([dbv({ id: 'v1', name: 'A', plate: 'AA-1', type: 'utilitaire' }), dbv({ id: 'v2', name: 'B', plate: 'BB-2', type: 'VPSP (Ambulance)' })]);
        const plan = buildSyncPlan(sheet([]), st, opts());
        expect(plan.updates).toEqual([expect.objectContaining({ vehicleId: 'v1', set: { type: 'Utilitaire' } })]);
        expect(plan.warnings.join('\n')).toContain('« VPSP (Ambulance) » hors liste');
    });
});

describe('buildSyncPlan — créations, exclusions, attributions', () => {
    it('crée les véhicules DT75 manquants avec les défauts', () => {
        const s = sheet([
            xv({ plate: 'GP-413-FC', name: 'VL 753', brand: 'PEUGEOT', model: 'E 2008' }),
            xv({ plate: 'CP-434-XA', name: 'Remorque-1', type: 'Remorque', seats: 0 }),
            xv({ plate: 'GX-236-BL', name: 'VPSP 754', type: 'VPSP', baus: 'P2' }),
            xv({ plate: 'FS-871-LG', name: 'VL pollu', nextPollution: '2027-09-06' }),
            xv({ plate: 'AB-123-CD', name: 'VL simple', baus: 'IGNORE' }),
        ]);
        const plan = expectIdempotent(s, state([]));
        const by = (n: string) => plan.creates.find(c => c.name === n)!;
        expect(by('VL 753')).toMatchObject({ fuelType: 'Électrique', pollutionTracking: false, ulId: 'ul-dt-dt-75' });
        expect(by('Remorque-1')).toMatchObject({ fuelType: 'Non applicable', pollutionTracking: false, seats: 0 });
        expect(by('VPSP 754')).toMatchObject({ fuelType: null, pollutionTracking: true, bausSerialNumber: 'P2' });
        expect(by('VL pollu').pollutionTracking).toBe(true);
        expect(by('VL simple')).toMatchObject({ pollutionTracking: false, bausSerialNumber: null });
    });

    it('UL non DT75 manquant : ignoré sans --import-ul, créé avec, UL inconnue → WARN', () => {
        const ul16 = xv({ plate: 'FS-871-LG', name: '75 16 VTA', entity: 'UL 16', scope: { kind: 'UL', code: 'UL 16', key: '16' } });
        const ul99 = xv({ plate: 'ZZ-000-ZZ', name: '75 999', entity: 'UL 99', scope: { kind: 'UL', code: 'UL 99', key: '99' } });
        const none = buildSyncPlan(sheet([ul16, ul99]), state([]), opts());
        expect(none.creates).toHaveLength(0);
        expect(none.skipped.filter(s => s.reason === SKIP_UL_NOT_IMPORTED)).toHaveLength(2);
        const some = buildSyncPlan(sheet([ul16, ul99]), state([]), opts({ importUl: ['UL 16'] }));
        expect(some.creates.map(c => [c.name, c.ulId])).toEqual([['75 16 VTA', 'ul-paris-16']]);
        const all = buildSyncPlan(sheet([ul16, ul99]), state([]), opts({ importUl: 'all' }));
        expect(all.warnings.join('\n')).toContain('UL 99 : UL introuvable');
    });

    it('exclusions : lignes ignorées, comptées, véhicule en base intouché', () => {
        const skipped = [{ row: 5, entity: 'NAT', plate: 'GR-319-XF', name: '', reason: SKIP_NAT }];
        const st = state([dbv({ id: 'v1', name: 'nat', plate: 'GR319XF', type: 'vl' })]);
        const plan = buildSyncPlan(sheet([], skipped), st, opts());
        expect(plan.skipped).toHaveLength(1);
        expect(countWrites(plan)).toBe(0);
    });

    it('pré-attributions VPSP 753 → Paris 15, VPSP 754 → Paris 7 ; attribution existante conservée', () => {
        const s = sheet([xv({ plate: 'FV-107-FA', name: 'VPSP 753', type: 'VPSP' }), xv({ plate: 'GX-236-BL', name: 'VPSP 754', type: 'VPSP' })]);
        const plan = expectIdempotent(s, state([dbv({ id: 'v1', name: 'VPSP 753', plate: 'FV-107-FA', type: 'VPSP' })]));
        expect(plan.assignments.map(a => [a.name, a.ulId])).toEqual([['VPSP 753', 'ul-paris-15'], ['VPSP 754', 'ul-paris-7']]);

        const kept = buildSyncPlan(s, state([dbv({ id: 'v1', name: 'VPSP 753', plate: 'FV-107-FA', type: 'VPSP', assignedUlId: 'ul-paris-16' })]), opts());
        expect(kept.assignments.map(a => a.name)).toEqual(['VPSP 754']);
        expect(kept.notices.join('\n')).toContain('déjà attribué à Paris 16');

        const noTarget = buildSyncPlan(s, state([], { uls: state([]).uls.filter(u => u.id !== 'ul-paris-7') }), opts());
        expect(noTarget.warnings.join('\n')).toContain('UL cible UL 07 introuvable');
    });

    it('anomalies : BAUS en double et VIN atypique signalés', () => {
        const plan = buildSyncPlan(sheet([
            xv({ plate: 'HM-794-HF', name: '75 102', type: 'VPSP', baus: 'P04371-06' }),
            xv({ plate: 'HM-780-HF', name: '75 044', type: 'VPSP', baus: 'P04371-06', vin: 'VR3UKZKXZPJ6S9944' }),
        ]), state([]), opts());
        expect(plan.warnings.join('\n')).toContain('P04371-06 porté par 2 VPSP');
        expect(plan.warnings.join('\n')).toContain('VR3UKZKXZPJ6S9944');
        expect(plan.creates).toHaveLength(2);
    });
});

describe('buildSyncPlan — amorçage CT', () => {
    const run = (v: DbVehicle, x: ExcelVehicle) => expectIdempotent(sheet([x]), state([v]));

    it('véhicule ayant un CT : passage rétrocalculé inséré une seule fois', () => {
        const plan = run(dbv({ id: 'v1', name: 'VL 751', plate: 'FH-660-FA' }), xv({ plate: 'FH-660-FA', name: 'VL 751', firstRegistrationDate: '2019-06-24', nextCt: '2027-10-06' }));
        expect(plan.seeds).toEqual([expect.objectContaining({ kind: 'CT_RECORD', date: '2025-10-06' })]);
    });

    it('passage identique déjà présent : rien', () => {
        const plan = buildSyncPlan(sheet([xv({ plate: 'A-1', name: 'A', firstRegistrationDate: '2019-06-24', nextCt: '2027-10-06' })]),
            state([dbv({ id: 'v1', name: 'A', plate: 'A-1', firstRegistrationDate: '2019-06-24', records: [{ date: '2025-10-06', type: 'CT' }] })]), opts());
        expect(countWrites(plan)).toBe(0);
    });

    it('véhicule neuf : aucun passage, surcharge si la date diffère du calcul depuis la MEC', () => {
        const plan = run(dbv({ id: 'v1', name: '75 168', plate: 'HK-151-YX' }), xv({ plate: 'HK-151-YX', name: '75 168', firstRegistrationDate: '2026-05-28', nextCt: '2030-07-26' }));
        expect(plan.seeds).toEqual([expect.objectContaining({ kind: 'CT_OVERRIDE', date: '2030-07-26' })]);
        const same = run(dbv({ id: 'v1', name: 'N', plate: 'N-1' }), xv({ plate: 'N-1', name: 'N', firstRegistrationDate: '2026-05-28', nextCt: '2030-05-28' }));
        expect(same.seeds).toHaveLength(0);
    });

    it('CT aberrant : WARN + surcharge, aucun passage futur', () => {
        const plan = run(dbv({ id: 'v1', name: '75 088', plate: 'EG-488-GF' }), xv({ plate: 'EG-488-GF', name: '75 088', firstRegistrationDate: '2016-10-25', nextCt: '2030-01-16' }));
        expect(plan.seeds).toEqual([expect.objectContaining({ kind: 'CT_OVERRIDE', date: '2030-01-16' })]);
        expect(plan.warnings.join('\n')).toContain('aberrant');
    });

    it('CT Martine plus récent : rien écrit, écart listé', () => {
        const plan = run(dbv({ id: 'v1', name: 'VL 751', plate: 'A-1', records: [{ date: '2026-06-01', type: 'CT' }] }), xv({ plate: 'A-1', name: 'VL 751', firstRegistrationDate: '2019-06-24', nextCt: '2027-10-06' }));
        expect(plan.seeds).toHaveLength(0);
        expect(plan.preserved).toEqual([{ name: 'VL 751', plate: 'A-1', control: 'CT', martineDate: '2028-06-01', excelDate: '2027-10-06' }]);
        expect(formatPlanReport(plan).join('\n')).toContain('Martine 2028-06-01 conservée, Excel 2027-10-06 ignorée');
    });

    it('surcharge Martine postérieure : conservée', () => {
        const plan = run(dbv({ id: 'v1', name: 'A', plate: 'A-1', nextCtDateOverride: '2028-01-01' }), xv({ plate: 'A-1', name: 'A', firstRegistrationDate: '2019-06-24', nextCt: '2027-10-06' }));
        expect(plan.seeds).toHaveLength(0);
        expect(plan.preserved[0]).toMatchObject({ control: 'CT', martineDate: '2028-01-01' });
    });

    it('remorque : jamais de CT', () => {
        const plan = run(dbv({ id: 'v1', name: 'R', plate: 'R-1', type: 'Remorque' }), xv({ plate: 'R-1', name: 'R', type: 'Remorque', nextCt: '2027-01-01' }));
        expect(plan.seeds).toHaveLength(0);
    });
});

describe('buildSyncPlan — amorçage pollution', () => {
    it('pollution égale au calcul : suivi activé, aucune surcharge', () => {
        const plan = expectIdempotent(
            sheet([xv({ plate: 'CX-313-AR', name: 'LOG 751', type: 'Utilitaire', firstRegistrationDate: '2013-07-18', nextCt: '2027-11-24', nextPollution: '2026-11-24' })]),
            state([dbv({ id: 'v1', name: 'LOG 751', plate: 'CX-313-AR', type: 'Utilitaire' })]),
        );
        expect(plan.seeds.map(s => s.kind)).toEqual(['CT_RECORD', 'POLLUTION_TRACKING']);
    });

    it('date Excel postérieure au calcul : surcharge + notice', () => {
        const plan = expectIdempotent(
            sheet([xv({ plate: 'A-1', name: 'A', type: 'Utilitaire', firstRegistrationDate: '2013-07-18', nextCt: '2027-11-24', nextPollution: '2027-02-01' })]),
            state([dbv({ id: 'v1', name: 'A', plate: 'A-1', type: 'Utilitaire', pollutionTracking: true })]),
        );
        expect(plan.seeds).toContainEqual(expect.objectContaining({ kind: 'POLLUTION_OVERRIDE', date: '2027-02-01' }));
        expect(plan.notices.join('\n')).toContain('surcharge manuelle');
    });

    it('pollution Martine plus récente : conservée et listée', () => {
        const plan = expectIdempotent(
            sheet([xv({ plate: 'A-1', name: 'A', type: 'Utilitaire', nextPollution: '2026-05-26' })]),
            state([dbv({ id: 'v1', name: 'A', plate: 'A-1', type: 'Utilitaire', pollutionTracking: true, nextPollutionDateOverride: '2027-05-26' })]),
        );
        expect(plan.seeds).toHaveLength(0);
        expect(plan.preserved[0]).toMatchObject({ control: 'POLLUTION', martineDate: '2027-05-26', excelDate: '2026-05-26' });
    });
});

describe('schéma et rapport', () => {
    it('colonnes manquantes comptées comme écritures et listées', () => {
        const plan = buildSyncPlan(sheet([]), state([], { missingColumns: ['brand', 'assignedUlId'], missingIndex: true }), opts());
        expect(countWrites(plan)).toBe(3);
        const report = formatPlanReport(plan).join('\n');
        expect(report).toContain('Colonnes Vehicle à ajouter : 2');
        expect(report).toContain('Écritures prévues : 3');
    });
});

describe('UL limitées à la DT 75', () => {
    const otherDt = [...state([]).uls.filter(u => u.id !== 'ul-paris-7'), { id: 'ul-92-7', name: 'Nanterre 7', slug: 'nanterre-7', dtId: 'dt-92', isDtStructure: false }];

    it('resolveUlCode ignore les UL d\'une autre DT', () => {
        expect(resolveUlCode('UL 07', otherDt, 'dt-dt-75')).toEqual({ ul: null, ambiguous: false });
    });

    it('pré-attribution vers une UL absente de la DT : WARN « introuvable », pas d\'attribution', () => {
        const plan = buildSyncPlan(sheet([xv({ plate: 'GX-236-BL', name: 'VPSP 754', type: 'VPSP' })]), state([], { uls: otherDt }), opts());
        expect(plan.assignments).toHaveLength(0);
        expect(plan.warnings.join('\n')).toContain('UL cible UL 07 introuvable');
    });

    it('--import-ul vers une UL absente de la DT : WARN « introuvable », pas d\'import', () => {
        const row = xv({ plate: 'GZ-437-TA', name: '75 378', entity: 'UL 07', scope: { kind: 'UL', code: 'UL 07', key: '7' } });
        const plan = buildSyncPlan(sheet([row]), state([], { uls: otherDt }), opts({ importUl: ['UL 07'] }));
        expect(plan.creates).toHaveLength(0);
        expect(plan.warnings.join('\n')).toContain('UL 07 : UL introuvable');
    });
});

describe('VIN d\'un véhicule apparié', () => {
    it('renseigné seulement s\'il est vide', () => {
        const plan = expectIdempotent(sheet([xv({ plate: 'A-1', name: 'A', vin: 'VF1HJD40X63351943' })]), state([dbv({ id: 'v1', name: 'A', plate: 'A-1', vin: '' })]));
        expect(plan.updates[0].set.vin).toBe('VF1HJD40X63351943');
    });

    it('jamais écrasé : WARN si différent', () => {
        const plan = buildSyncPlan(sheet([xv({ plate: 'A-1', name: 'A', vin: 'VF1HJD40X63351943' })]), state([dbv({ id: 'v1', name: 'A', plate: 'A-1', vin: 'VF1AAAAAAAAAAAAAA' })]), opts());
        expect(countWrites(plan)).toBe(0);
        expect(plan.warnings.join('\n')).toContain('VIN en base VF1AAAAAAAAAAAAAA différent du VIN Excel VF1HJD40X63351943');
    });
});

describe('isElectricModel', () => {
    it('reconnaît E 2008, 4 E-TECH et Goupil, pas les thermiques', () => {
        expect(isElectricModel('PEUGEOT', 'E 2008')).toBe(true);
        expect(isElectricModel('PEUGEOT', 'e-2008')).toBe(true);
        expect(isElectricModel('RENAULT', '4 E-TECH')).toBe(true);
        expect(isElectricModel('GOUPIL', 'G4')).toBe(true);
        expect(isElectricModel('PEUGEOT', '2008')).toBe(false);
        expect(isElectricModel('PEUGEOT', 'Boxer')).toBe(false);
        expect(isElectricModel(null, null)).toBe(false);
    });
});

function cs(over: Partial<ControlState> = {}): ControlState {
    return {
        vehicleId: 'v1', name: 'V', plate: 'P-1', type: 'VL', firstRegistrationDate: null, records: [],
        ctOverride: null, pollOverride: null, pollutionTracking: false, isNew: false, ...over,
    };
}

describe('planCtSeed', () => {
    it('sans date Excel ou sur remorque : rien', () => {
        expect(planCtSeed(cs(), null, TODAY).seeds).toEqual([]);
        expect(planCtSeed(cs({ type: 'Remorque' }), '2027-01-01', TODAY).seeds).toEqual([]);
    });

    it('passage rétrocalculé selon le type (VPSP 1 an, Quad 3 ans, VL 2 ans) et état muté', () => {
        const vpsp = cs({ type: 'VPSP', firstRegistrationDate: '2020-11-19' });
        expect(planCtSeed(vpsp, '2027-10-21', TODAY).seeds).toEqual([expect.objectContaining({ kind: 'CT_RECORD', date: '2026-10-21' })]);
        expect(vpsp.records).toEqual([{ date: '2026-10-21', type: 'CT' }]);
        expect(planCtSeed(cs({ type: 'Quad', firstRegistrationDate: '2014-05-06' }), '2029-04-23', TODAY).seeds)
            .toEqual([expect.objectContaining({ kind: 'CT_RECORD', date: '2026-04-23' })]);
        expect(planCtSeed(cs({ firstRegistrationDate: '2019-06-24' }), '2027-10-06', TODAY).seeds)
            .toEqual([expect.objectContaining({ kind: 'CT_RECORD', date: '2025-10-06' })]);
    });

    it('passage amorcé : la surcharge CT antérieure est effacée', () => {
        const state0 = cs({ firstRegistrationDate: '2019-06-24', ctOverride: '2027-01-01' });
        const out = planCtSeed(state0, '2027-10-06', TODAY);
        expect(out.seeds.map(s => [s.kind, s.date])).toEqual([['CT_RECORD', '2025-10-06'], ['CT_OVERRIDE', null]]);
        expect(state0.ctOverride).toBeNull();
    });

    it('véhicule neuf : surcharge seulement si différente du calcul depuis la MEC', () => {
        expect(planCtSeed(cs({ firstRegistrationDate: '2026-05-28' }), '2030-07-26', TODAY).seeds)
            .toEqual([expect.objectContaining({ kind: 'CT_OVERRIDE', date: '2030-07-26' })]);
        expect(planCtSeed(cs({ firstRegistrationDate: '2026-05-28' }), '2030-05-28', TODAY).seeds).toEqual([]);
    });

    it('passage futur : WARN + surcharge ; donnée Martine plus récente : conservée', () => {
        const future = planCtSeed(cs({ firstRegistrationDate: '2016-10-25' }), '2030-01-16', TODAY);
        expect(future.seeds).toEqual([expect.objectContaining({ kind: 'CT_OVERRIDE', date: '2030-01-16' })]);
        expect(future.warnings).toHaveLength(1);
        const kept = planCtSeed(cs({ records: [{ date: '2026-06-01', type: 'CT' }] }), '2027-10-06', TODAY);
        expect(kept.seeds).toEqual([]);
        expect(kept.preserved).toEqual([expect.objectContaining({ control: 'CT', martineDate: '2028-06-01', excelDate: '2027-10-06' })]);
    });

    it('véhicule créé : aucune protection Martine', () => {
        const out = planCtSeed(cs({ isNew: true, type: 'VPSP', firstRegistrationDate: '2026-08-10' }), '2027-08-09', TODAY);
        expect(out.preserved).toEqual([]);
        expect(out.seeds).toEqual([expect.objectContaining({ kind: 'CT_OVERRIDE', date: '2027-08-09' })]);
    });
});

describe('planPollutionSeed', () => {
    const none = { records: [], pollOverride: null };

    it('sans date Excel ou sur remorque : rien', () => {
        expect(planPollutionSeed(cs({ type: 'Utilitaire' }), null, none).seeds).toEqual([]);
        expect(planPollutionSeed(cs({ type: 'Remorque' }), '2027-01-01', none).seeds).toEqual([]);
    });

    it('date égale au calcul : seul le suivi est activé', () => {
        const st = cs({ type: 'Utilitaire', records: [{ date: '2025-11-24', type: 'CT' }] });
        const out = planPollutionSeed(st, '2026-11-24', none);
        expect(out.seeds).toEqual([expect.objectContaining({ kind: 'POLLUTION_TRACKING', enabled: true })]);
        expect(st.pollutionTracking).toBe(true);
    });

    it('date différente du calcul : surcharge + notice', () => {
        const out = planPollutionSeed(cs({ type: 'Utilitaire', pollutionTracking: true, records: [{ date: '2025-11-24', type: 'CT' }] }), '2027-02-01', none);
        expect(out.seeds).toEqual([expect.objectContaining({ kind: 'POLLUTION_OVERRIDE', date: '2027-02-01' })]);
        expect(out.notices).toHaveLength(1);
    });

    it('donnée Martine plus récente (passage pollution) : conservée et signalée', () => {
        const records = [{ date: '2025-11-24', type: 'CT' }, { date: '2026-03-01', type: 'POLLUTION' }];
        const out = planPollutionSeed(cs({ type: 'Utilitaire', pollutionTracking: true, records }), '2026-11-24', { records, pollOverride: null });
        expect(out.seeds).toEqual([]);
        expect(out.preserved).toEqual([expect.objectContaining({ control: 'POLLUTION', martineDate: '2028-11-24', excelDate: '2026-11-24' })]);
    });
});

describe('stripSheetExtras', () => {
    const head = '<worksheet><sheetData><row r="1"/></sheetData>';
    it('retire un tableau avec ses enfants sans laisser de balise orpheline', () => {
        const xml = `${head}<hyperlinks><hyperlink r:id="rId1" ref="A1"/></hyperlinks><drawing r:id="rId2"/><legacyDrawing r:id="rId3"/><tableParts count="1"><tablePart r:id="rId4"/></tableParts></worksheet>`;
        expect(stripSheetExtras(xml)).toBe(`${head}</worksheet>`);
    });
    it('retire les formes vides', () => {
        expect(stripSheetExtras(`${head}<hyperlinks/><tableParts count="0"/></worksheet>`)).toBe(`${head}</worksheet>`);
    });
    it('laisse intacte une feuille sans extras', () => {
        expect(stripSheetExtras(`${head}</worksheet>`)).toBe(`${head}</worksheet>`);
    });
});

describe('formules d\'export Google Sheets', () => {
    const f = (fallback: string) => `IFERROR(__xludf.DUMMYFUNCTION("""COMPUTED_VALUE"""),${fallback})`;
    it('formulaFallback extrait un texte, un nombre, des guillemets doublés', () => {
        expect(formulaFallback(f('"VL"'))).toBe('VL');
        expect(formulaFallback(f('45678'))).toBe(45678);
        expect(formulaFallback(f('"A ""B"""'))).toBe('A "B"');
        expect(formulaFallback('SUM(A1:A2)')).toBeNull();
        expect(formulaFallback(undefined)).toBeNull();
    });
    it('excelSerialDay convertit un numéro de série', () => {
        expect(excelSerialDay(45658)).toBe('2025-01-01');
        expect(excelSerialDay(0)).toBeNull();
    });
    it('cellText et cellDay reprennent la valeur de la formule quand exceljs perd le résultat', () => {
        expect(cellText({ formula: f('"VL"'), result: null })).toBe('VL');
        expect(cellText({ formula: f('"DACIA"'), result: 'DACIA' })).toBe('DACIA');
        expect(cellDay({ formula: f('45658'), result: null })).toBe('2025-01-01');
        expect(cellDay({ formula: f('"2027-10-06"'), result: null })).toBe('2027-10-06');
    });
});
