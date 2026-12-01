import { describe, it, expect } from 'vitest';
import { driverOnlyRoles } from '@/lib/dt/driverRoles';

describe('driverOnlyRoles', () => {
    it('ne garde que les rôles de chauffeur', () => {
        expect(driverOnlyRoles(['ADMIN', 'CHVL', 'RESP_VEHICULE', 'DT', 'CHVPSP'])).toEqual(['CHVL', 'CHVPSP']);
    });

    it('conserve les marqueurs de blocage pour que INACTIF reste dominant', () => {
        expect(driverOnlyRoles(['ADMIN', 'CHVL', 'INACTIF'])).toEqual(['CHVL', 'INACTIF']);
        expect(driverOnlyRoles(['CHVL', 'GUEST'])).toEqual(['CHVL', 'GUEST']);
    });

    it('un gestionnaire sans rôle de chauffeur n\'a plus aucun droit', () => {
        expect(driverOnlyRoles(['ADMIN', 'CADRE', 'DT'])).toEqual([]);
    });
});
