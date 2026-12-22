import { describe, it, expect } from 'vitest';
import {
  hasDesinfOnReturnOption,
  requiresDesinfOnReturn,
  allowedDesinfChoicesAtReturn,
  displayDesinfType,
  DESINF_TYPES,
  DESINF_RETURN_CHOICES,
  NO_DESINF,
} from '@/lib/desinfOnReturn';

describe('hasDesinfOnReturnOption', () => {
  it('VPSP : suit desinfOnReturn et ignore desinfTracking', () => {
    expect(hasDesinfOnReturnOption({ type: 'VPSP', desinfOnReturn: true, desinfTracking: false })).toBe(true);
    expect(hasDesinfOnReturnOption({ type: 'vpsp', desinfOnReturn: 1 })).toBe(true);
    expect(hasDesinfOnReturnOption({ type: 'VPSP', desinfOnReturn: false, desinfTracking: true })).toBe(false);
    expect(hasDesinfOnReturnOption({ type: 'VPSP' })).toBe(false);
  });

  it('non-VPSP : suit desinfTracking et ignore desinfOnReturn', () => {
    expect(hasDesinfOnReturnOption({ type: 'VL', desinfTracking: true })).toBe(true);
    expect(hasDesinfOnReturnOption({ type: 'VL', desinfTracking: 1 })).toBe(true);
    expect(hasDesinfOnReturnOption({ type: 'VL', desinfTracking: 0, desinfOnReturn: true })).toBe(false);
    expect(hasDesinfOnReturnOption({ type: null, desinfTracking: null })).toBe(false);
  });
});

describe('requiresDesinfOnReturn', () => {
  it('jamais au retour d\'une mission Désinfection', () => {
    expect(requiresDesinfOnReturn({ type: 'VPSP', desinfOnReturn: true }, 'Désinfection')).toBe(false);
    expect(requiresDesinfOnReturn({ type: 'VL', desinfTracking: true }, 'Désinfection')).toBe(false);
  });

  it('sinon, selon l\'option du véhicule', () => {
    expect(requiresDesinfOnReturn({ type: 'VPSP', desinfOnReturn: true }, 'DPS')).toBe(true);
    expect(requiresDesinfOnReturn({ type: 'VPSP', desinfOnReturn: false }, 'DPS')).toBe(false);
    expect(requiresDesinfOnReturn({ type: 'VL', desinfTracking: true }, null)).toBe(true);
    expect(requiresDesinfOnReturn({ type: 'VL', desinfTracking: true })).toBe(true);
    expect(requiresDesinfOnReturn({ type: 'VL', desinfTracking: false }, 'Mission')).toBe(false);
  });
});

describe('types de désinfection', () => {
  it('deux types seulement ; « aucune » est un choix au retour, pas un type', () => {
    expect(DESINF_TYPES).toEqual(['simple', 'complète']);
    expect(NO_DESINF).toBe('aucune');
    expect(DESINF_RETURN_CHOICES).toEqual(['simple', 'complète', 'aucune']);
  });
});

describe('allowedDesinfChoicesAtReturn', () => {
  it('VPSP : simple ou pas de désinf (la complète passe par la mission Désinfection)', () => {
    expect(allowedDesinfChoicesAtReturn('VPSP')).toEqual(['simple', 'aucune']);
    expect(allowedDesinfChoicesAtReturn('vpsp')).toEqual(['simple', 'aucune']);
  });

  it('non-VPSP ou type inconnu : les trois choix', () => {
    expect(allowedDesinfChoicesAtReturn('VL')).toEqual(['simple', 'complète', 'aucune']);
    expect(allowedDesinfChoicesAtReturn(null)).toEqual(['simple', 'complète', 'aucune']);
    expect(allowedDesinfChoicesAtReturn(undefined)).toEqual(['simple', 'complète', 'aucune']);
  });
});

describe('displayDesinfType', () => {
  it('mission Désinfection : toujours « complète »', () => {
    expect(displayDesinfType('Désinfection', null)).toBe('complète');
    expect(displayDesinfType('Désinfection', 'simple')).toBe('complète');
  });

  it('sinon : valeur saisie conservée (anciens retours VPSP « complète » inclus)', () => {
    expect(displayDesinfType('DPS', 'simple')).toBe('simple');
    expect(displayDesinfType('DPS', 'complète')).toBe('complète');
    expect(displayDesinfType(null, 'aucune')).toBe('aucune');
    expect(displayDesinfType('DPS', null)).toBeNull();
    expect(displayDesinfType(undefined, undefined)).toBeNull();
  });
});
