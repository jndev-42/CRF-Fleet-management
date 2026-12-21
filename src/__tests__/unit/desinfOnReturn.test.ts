import { describe, it, expect } from 'vitest';
import { hasDesinfOnReturnOption, requiresDesinfOnReturn } from '@/lib/desinfOnReturn';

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
