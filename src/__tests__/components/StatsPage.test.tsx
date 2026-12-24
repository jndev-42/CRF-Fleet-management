import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

type MockUser = { roles: string[]; ulId: string; dtId: string | null; dtUlIds: string[] };
let mockUser: MockUser;
let mockExpensesFeatureEnabled = true;

vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { user: mockUser }, status: 'authenticated' }),
}));
vi.mock('@/lib/contexts/MenuSettingsContext', () => ({
  useMenuSettings: () => ({
    getVisibility: () => 'available',
    isFeatureEnabled: (feature: string) => (feature === 'expenses' ? mockExpensesFeatureEnabled : true),
  }),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('next/dynamic', () => ({ default: () => () => null }));
vi.mock('@/components/stats/ExpenseStatsSection', () => ({ default: () => <div>expenses-section</div> }));
vi.mock('@/components/stats/ExportModal', () => ({
  default: ({ type, onConfirm }: { type: string; onConfirm: (f: string, t: string) => void }) => (
    <button onClick={() => onConfirm('2026-01-01', '2026-01-31')}>confirm-{type}</button>
  ),
}));
vi.mock('@/components/stats/ExportReadyModal', () => ({ default: () => null }));

import StatsPage from '@/app/stats/page';

const statsData = {
  period: { from: '', to: '' },
  global: { totalTrips: 1, completedTrips: 1, totalKm: 10, avgKmPerTrip: 10, totalIncidents: 0, avgFuelConsumption: 0, avgLPer100km: 0, totalFuelLiters: 0, avgFuelAtReturn: 0, fleetUtilizationRate: 0, incidentRate: 0, avgKwhPer100km: 0, totalKwhConsumed: 0 },
  byDriver: [], byVehicle: [], byMissionType: [], kmOverTime: [],
  byUl: [{ ulId: 'ul-a', ulName: 'UL A', tripCount: 1, totalKm: 10, percentOfTotal: 100 }],
};

let fetchMock: ReturnType<typeof vi.fn>;
const urls = () => fetchMock.mock.calls.map((c) => String(c[0]));

beforeEach(() => {
  mockExpensesFeatureEnabled = true;
  mockUser = { roles: ['DT'], ulId: 'ul-dt-1', dtId: 'dt-1', dtUlIds: ['ul-a', 'ul-dt-1'] };
  fetchMock = vi.fn(async (url: string) => {
    const u = String(url);
    let body: unknown = {};
    if (u.startsWith('/api/stats?')) body = { success: true, data: statsData };
    else if (u.startsWith('/api/vehicles')) body = [{ id: 'v1', name: 'VSAV A', ulId: 'ul-a' }, { id: 'v2', name: 'VL DT', ulId: 'ul-dt-1' }];
    else if (u.startsWith('/api/ul')) body = { uls: [{ id: 'ul-a', name: 'UL A' }, { id: 'ul-x', name: 'UL X' }] };
    return { ok: true, json: async () => body, blob: async () => new Blob(['x']), headers: new Headers() } as unknown as Response;
  });
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined }));
});

describe('StatsPage — DT active', () => {
  it('propose « Véhicules de la DT » et les seules UL de la DT', async () => {
    render(<StatsPage />);
    await waitFor(() => expect(screen.getByRole('option', { name: 'Véhicules de la DT' })).toBeTruthy());
    expect(screen.getByRole('option', { name: 'UL A' })).toBeTruthy();
    expect(screen.queryByRole('option', { name: 'UL X' })).toBeNull();
  });

  it('choisir une UL ajoute ulId à /api/stats et filtre les véhicules', async () => {
    render(<StatsPage />);
    await waitFor(() => expect(screen.getByRole('option', { name: 'UL A' })).toBeTruthy());
    fireEvent.change(screen.getByLabelText('Filtrer par unité locale'), { target: { value: 'ul-a' } });
    await waitFor(() => expect(urls().some((u) => u.startsWith('/api/stats?') && u.includes('ulId=ul-a'))).toBe(true));
    expect(screen.getByRole('option', { name: 'VSAV A' })).toBeTruthy();
    expect(screen.queryByRole('option', { name: 'VL DT' })).toBeNull();
  });

  it('les exports transportent ulId', async () => {
    render(<StatsPage />);
    await waitFor(() => expect(screen.getByRole('option', { name: 'UL A' })).toBeTruthy());
    fireEvent.change(screen.getByLabelText('Filtrer par unité locale'), { target: { value: 'ul-a' } });
    fireEvent.click(screen.getByText('Export CSV'));
    fireEvent.click(screen.getByText('confirm-csv'));
    await waitFor(() => expect(fetchMock.mock.calls.some((c) => c[0] === '/api/stats/csv')).toBe(true));
    const call = fetchMock.mock.calls.find((c) => c[0] === '/api/stats/csv')!;
    expect(JSON.parse((call[1] as { body: string }).body)).toMatchObject({ ulId: 'ul-a' });
  });

  it.each([['SUPER_ADMIN'], ['PRESIDENT']])('l\'onglet Frais est absent pour %s', async (role) => {
    mockUser = { ...mockUser, roles: ['DT', role] };
    render(<StatsPage />);
    await waitFor(() => expect(screen.getByText(/Véhicules/)).toBeTruthy());
    expect(screen.queryByText(/Frais/)).toBeNull();
  });

  it('un changement de DT réinitialise le filtre UL', async () => {
    const { rerender } = render(<StatsPage />);
    await waitFor(() => expect(screen.getByRole('option', { name: 'UL A' })).toBeTruthy());
    fireEvent.change(screen.getByLabelText('Filtrer par unité locale'), { target: { value: 'ul-a' } });
    mockUser = { roles: ['DT'], ulId: 'ul-dt-2', dtId: 'dt-2', dtUlIds: ['ul-b', 'ul-dt-2'] };
    rerender(<StatsPage />);
    await waitFor(() => expect((screen.getByLabelText('Filtrer par unité locale') as HTMLSelectElement).value).toBe(''));
    const last = urls().filter((u) => u.startsWith('/api/stats?')).at(-1)!;
    expect(last).not.toContain('ulId=');
  });

  it('masque l\'onglet Frais quand Notes de frais est désactivé sur l\'UL active', async () => {
    mockUser = { roles: ['PRESIDENT'], ulId: 'ul-a', dtId: null, dtUlIds: [] };
    mockExpensesFeatureEnabled = false;
    render(<StatsPage />);
    await waitFor(() => expect(screen.getByText(/Véhicules/)).toBeTruthy());
    expect(screen.queryByRole('button', { name: /Frais/ })).toBeNull();
  });
});
