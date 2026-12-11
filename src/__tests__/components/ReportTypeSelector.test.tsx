/**
 * Tests du composant ReportTypeSelector (choix Bug / Demande d'évolution du bouton flottant).
 *
 * Fichiers testés : src/components/ReportTypeSelector.tsx
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ReportTypeSelector from '@/components/ReportTypeSelector';

describe('ReportTypeSelector', () => {
  it('coche l\'option correspondant à la valeur', () => {
    render(<ReportTypeSelector value="feature" onChange={vi.fn()} />);
    expect((screen.getByRole('radio', { name: /Demande d'évolution/i }) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole('radio', { name: /^Bug$/i }) as HTMLInputElement).checked).toBe(false);
  });

  it('appelle onChange avec le type choisi', () => {
    const onChange = vi.fn();
    render(<ReportTypeSelector value="bug" onChange={onChange} />);
    fireEvent.click(screen.getByRole('radio', { name: /Demande d'évolution/i }));
    expect(onChange).toHaveBeenCalledWith('feature');
  });

  it('désactive les options quand disabled', () => {
    render(<ReportTypeSelector value="bug" onChange={vi.fn()} disabled />);
    expect(screen.getByRole('radio', { name: /^Bug$/i }).matches(':disabled')).toBe(true);
  });
});
