import { describe, it, expect } from 'vitest';
import { VEHICLE_TYPES, INSURANCE_OPTIONS, VEHICLE_TYPE_LABELS, canonicalVehicleType } from '@/lib/vehicleTypes';
import { vehicleTypeSchema, vehicleMetadataFields, optionalIsoDateSchema } from '@/lib/vehicleMetadata';
import { normalizeVehicleType, compareVehicleTypes, NO_VEHICLE_TYPE } from '@/lib/dtAvailability';
import { getBorrowEligibility } from '@/lib/vehicleBorrowEligibility';
import { z } from 'zod';

describe('VEHICLE_TYPES', () => {
    it('liste les 8 types dans l\'ordre canonique', () => {
        expect(VEHICLE_TYPES).toEqual(['VPSP', 'VL', 'Utilitaire', 'Moto', 'Minibus', 'Remorque', 'PCM', 'Quad']);
    });

    it('a un libellé pour chaque type', () => {
        for (const t of VEHICLE_TYPES) expect(VEHICLE_TYPE_LABELS[t]).toBeTruthy();
    });

    it('propose deux assurances', () => {
        expect(INSURANCE_OPTIONS).toEqual(['Tous risques', 'Tiers']);
    });
});

describe('canonicalVehicleType', () => {
    it('rend la graphie canonique sans tenir compte de la casse ni des espaces', () => {
        expect(canonicalVehicleType('minibus')).toBe('Minibus');
        expect(canonicalVehicleType('  pcm ')).toBe('PCM');
        expect(canonicalVehicleType('QUAD')).toBe('Quad');
    });

    it('rend null pour un type inconnu ou vide', () => {
        expect(canonicalVehicleType('Tracteur')).toBeNull();
        expect(canonicalVehicleType('')).toBeNull();
        expect(canonicalVehicleType(null)).toBeNull();
    });
});

describe('vehicleTypeSchema', () => {
    it('accepte un type connu et le rend canonique', () => {
        expect(vehicleTypeSchema.parse('remorque')).toBe('Remorque');
    });

    it('refuse un type inconnu avec un message français', () => {
        const result = vehicleTypeSchema.safeParse('Tracteur');
        expect(result.success).toBe(false);
        expect(result.error?.issues[0].message).toContain('Type de véhicule inconnu');
    });
});

describe('vehicleMetadataFields', () => {
    const schema = z.object(vehicleMetadataFields);

    it('accepte des métadonnées valides et vide les chaînes vides', () => {
        expect(schema.parse({ brand: ' Renault ', model: '', seats: 0, insurance: 'Tiers', bausSerialNumber: '' }))
            .toEqual({ brand: 'Renault', model: null, seats: 0, insurance: 'Tiers', bausSerialNumber: null });
    });

    it.each([
        [{ seats: 120 }],
        [{ seats: -1 }],
        [{ seats: 2.5 }],
        [{ insurance: 'Collision' }],
        [{ brand: 'x'.repeat(81) }],
        [{ model: 'x'.repeat(121) }],
        [{ bausSerialNumber: 'x'.repeat(65) }],
    ])('refuse %j', (input) => {
        expect(schema.safeParse(input).success).toBe(false);
    });
});

describe('optionalIsoDateSchema', () => {
    it('accepte AAAA-MM-JJ, null et vide (→ null)', () => {
        expect(optionalIsoDateSchema.parse('2020-03-15')).toBe('2020-03-15');
        expect(optionalIsoDateSchema.parse(null)).toBeNull();
        expect(optionalIsoDateSchema.parse('')).toBeNull();
        expect(optionalIsoDateSchema.parse(undefined)).toBeUndefined();
    });

    it('refuse un autre format', () => {
        expect(optionalIsoDateSchema.safeParse('15/03/2020').success).toBe(false);
    });
});

describe('dtAvailability — normalisation des nouveaux types', () => {
    it('garde la graphie canonique des 8 types', () => {
        expect(normalizeVehicleType('MINIBUS')).toBe('Minibus');
        expect(normalizeVehicleType('remorque')).toBe('Remorque');
        expect(normalizeVehicleType('pcm')).toBe('PCM');
        expect(normalizeVehicleType('quad')).toBe('Quad');
        expect(normalizeVehicleType('Tracteur')).toBe('TRACTEUR');
        expect(normalizeVehicleType('')).toBe(NO_VEHICLE_TYPE);
    });

    it('ordonne les puces selon VEHICLE_TYPES, puis les inconnus, puis « Sans type »', () => {
        const sorted = [NO_VEHICLE_TYPE, 'TRACTEUR', 'Quad', 'Minibus', 'VL', 'VPSP'].sort(compareVehicleTypes);
        expect(sorted).toEqual(['VPSP', 'VL', 'Minibus', 'Quad', 'TRACTEUR', NO_VEHICLE_TYPE]);
    });
});

describe('règle de conduite sur les 8 types (inchangée)', () => {
    const canBorrow = (roles: string[], vehicleType: string) => getBorrowEligibility({
        vehicleStatus: 'AVAILABLE', vehicleType, userRoles: roles, isReservedByOther: false, licenseBlocked: false,
    }).canBorrow;

    it('seul un VPSP exige CHVPSP', () => {
        for (const t of VEHICLE_TYPES) {
            expect(canBorrow(['CHVL'], t)).toBe(t !== 'VPSP');
            expect(canBorrow(['CHVPSP'], t)).toBe(t === 'VPSP');
        }
    });

    it('CHVL peut conduire un Quad et un PCM, pas un VPSP', () => {
        expect(canBorrow(['CHVL'], 'Quad')).toBe(true);
        expect(canBorrow(['CHVL'], 'PCM')).toBe(true);
        expect(canBorrow(['CHVL'], 'VPSP')).toBe(false);
    });
});
