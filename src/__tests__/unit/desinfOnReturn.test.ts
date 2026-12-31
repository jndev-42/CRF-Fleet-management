import { describe, it, expect } from 'vitest';
import {
  hasDesinfOnReturnOption,
  requiresDesinfOnReturn,
  displayDesinfType,
  desinfTypeLabel,
  DESINF_TYPES,
  DESINF_RETURN_CHOICES,
  NO_DESINF,
  QUARTERLY_DESINF,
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
  it('deux niveaux au retour, jamais la trimestrielle ; « aucune » est un choix, pas un niveau', () => {
    expect(DESINF_TYPES).toEqual(['simple', 'complète']);
    expect(NO_DESINF).toBe('aucune');
    expect(DESINF_RETURN_CHOICES).toEqual(['simple', 'complète', 'aucune']);
  });
});

describe('desinfTypeLabel', () => {
  it('un libellé par niveau, avec ou sans icône', () => {
    expect([...DESINF_RETURN_CHOICES, QUARTERLY_DESINF].map(t => desinfTypeLabel(t))).toEqual([
      'Simple', 'Complète (quotidienne)', 'Pas de désinf', 'Trimestrielle',
    ]);
    expect(desinfTypeLabel('complète', { icon: true })).toBe('✨ Complète (quotidienne)');
    expect(desinfTypeLabel(QUARTERLY_DESINF, { icon: true })).toBe('📅 Trimestrielle');
  });

  it('valeur inconnue rendue telle quelle', () => {
    expect(desinfTypeLabel('ancienne', { icon: true })).toBe('ancienne');
    expect(desinfTypeLabel('toString')).toBe('toString');
  });
});

describe('displayDesinfType', () => {
  it('mission Désinfection : toujours « trimestrielle »', () => {
    expect(displayDesinfType('Désinfection', null)).toBe('trimestrielle');
    expect(displayDesinfType('Désinfection', 'simple')).toBe('trimestrielle');
  });

  it('sinon : valeur saisie conservée (anciens retours VPSP « complète » inclus)', () => {
    expect(displayDesinfType('DPS', 'simple')).toBe('simple');
    expect(displayDesinfType('DPS', 'complète')).toBe('complète');
    expect(displayDesinfType(null, 'aucune')).toBe('aucune');
    expect(displayDesinfType('DPS', null)).toBeNull();
    expect(displayDesinfType(undefined, undefined)).toBeNull();
  });
});
