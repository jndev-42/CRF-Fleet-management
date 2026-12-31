/**
 * Tests du composant VehicleCalendar (matrice véhicules × timeline).
 *
 * Fichiers testés :
 * - src/components/vehicle/VehicleCalendar.tsx
 * - src/components/vehicle/CalendarMatrixView.tsx
 * - src/components/vehicle/useCalendarView.ts
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';

const { mockUseSession, mockUseUL } = vi.hoisted(() => ({
  mockUseSession: vi.fn(),
  mockUseUL: vi.fn(),
}));

vi.mock('next-auth/react', () => ({ useSession: mockUseSession }));
vi.mock('@/lib/contexts/ULContext', () => ({ useUL: mockUseUL }));

import VehicleCalendar from '@/components/vehicle/VehicleCalendar';

beforeEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  mockUseSession.mockReturnValue({ data: null, status: 'unauthenticated' });
  mockUseUL.mockReturnValue({
    activeUL: { id: 'ul-1', name: 'UL Paris', slug: 'ul-paris', isHome: true },
  });
});

afterEach(() => {
  vi.useRealTimers();
});

const now = new Date();
const currentMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 9, 0, 0);
const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 17, 0, 0);
const yesterdayIso = new Date(Date.now() - 86_400_000).toISOString();

const mockCalendarData = {
  month: currentMonthStr,
  vehicles: [
    { id: 'v-1', name: 'VSAV 01', plate: 'AB-123-CD', type: 'VPSP', status: 'AVAILABLE', ulName: 'UL Paris' },
    { id: 'v-2', name: 'VL 01', plate: 'EF-456-GH', type: 'VL', status: 'AVAILABLE', ulName: 'UL Paris' },
  ],
  reservations: [
    {
      id: 'res-1',
      vehicleId: 'v-1',
      vehicleName: 'VSAV 01',
      vehiclePlate: 'AB-123-CD',
      userEmail: 'jean@crf.fr',
      userName: 'Jean Dupont',
      startTime: todayStart.toISOString(),
      endTime: todayEnd.toISOString(),
      reason: 'Urgence sanitaire',
      status: 'VALIDATED',
      createdAt: todayStart.toISOString(),
    },
  ],
  trips: [
    {
      id: 'trip-ongoing-1',
      vehicleId: 'v-1',
      vehicleName: 'VSAV 01',
      vehiclePlate: 'AB-123-CD',
      driverName: 'Marie Curie',
      secondDriverName: null,
      missionType: 'Poste de secours',
      missionName: 'Festival',
      checkOutAt: yesterdayIso,
      checkInAt: null,
      isOngoing: true,
      createdAt: yesterdayIso,
    },
  ],
  maintenances: [
    {
      id: 'maint-1',
      vehicleId: 'v-1',
      vehicleName: 'VSAV 01',
      vehiclePlate: 'AB-123-CD',
      startDate: yesterdayIso,
      endDate: null,
      reason: 'Panne embrayage',
      isEndDateUnknown: true,
      createdAt: yesterdayIso,
    },
  ],
};

function mockFetchPayload(payload: unknown) {
  return vi.spyOn(global, 'fetch').mockResolvedValue({
    ok: true,
    json: async () => payload,
  } as Response);
}

describe('VehicleCalendar — vue matrice par défaut, légende et persistance', () => {
  it('s’ouvre par défaut sur la vue Semaine, affiche la légende, les véhicules (dont les libres) et les barres', async () => {
    mockFetchPayload(mockCalendarData);

    render(<VehicleCalendar />);

    expect(screen.getByText('Planning des véhicules')).toBeTruthy();
    expect(screen.getByText('Réservations & Emprunts par semaine')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Semaine' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Mois' }).getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByRole('button', { name: 'Jour' }).getAttribute('aria-pressed')).toBe('false');

    // Légende des 6 états
    expect(screen.getByText('Réservation')).toBeTruthy();
    expect(screen.getByText('Réservation en attente')).toBeTruthy();
    expect(screen.getByText('Emprunt effectué')).toBeTruthy();
    expect(screen.getByText('Emprunt en cours')).toBeTruthy();
    expect(screen.getByText('Maintenance')).toBeTruthy();
    expect(screen.getByText('Maintenance fin inconnue')).toBeTruthy();

    // Matrice + conteneur défilable + véhicules (y compris VL 01 libre)
    const matrix = await screen.findByTestId('calendar-matrix');
    expect(matrix.className).toContain('gridContainer');
    expect(screen.getByTestId('calendar-week-view')).toBeTruthy();

    const rows = screen.getAllByTestId('calendar-vehicle-row');
    expect(rows).toHaveLength(2);
    const freeRow = rows.find(r => r.getAttribute('data-vehicle-id') === 'v-2')!;
    expect(freeRow.textContent).toContain('VL 01');
    expect(freeRow.textContent).toContain('EF-456-GH');
    expect(freeRow.getAttribute('data-lanes')).toBe('1');
    expect(within(freeRow).queryAllByRole('button')).toHaveLength(0);

    // Barres sur VSAV 01 (réservation, emprunt en cours, maintenance fin inconnue)
    expect(screen.getAllByText(/Jean Dupont/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/En cours/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Panne embrayage/).length).toBeGreaterThan(0);
  });

  it('respecte la vue mémorisée dans localStorage (ex: month)', async () => {
    localStorage.setItem('vehicle_calendar_view', 'month');
    mockFetchPayload(mockCalendarData);

    render(<VehicleCalendar />);

    expect(await screen.findByTestId('calendar-month-view')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Mois' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('Réservations & Emprunts par mois')).toBeTruthy();
  });

  it('masque/affiche le calendrier et persiste le choix dans localStorage', async () => {
    mockFetchPayload(mockCalendarData);

    render(<VehicleCalendar />);
    await screen.findByTestId('calendar-matrix');

    const hideBtn = screen.getByRole('button', { name: /Masquer le calendrier/i });
    fireEvent.click(hideBtn);

    expect(localStorage.getItem('show_vehicle_calendar')).toBe('false');
    expect(screen.getByText('Le calendrier est actuellement masqué')).toBeTruthy();

    const showBtn = screen.getByRole('button', { name: /Afficher le calendrier/i });
    fireEvent.click(showBtn);

    expect(localStorage.getItem('show_vehicle_calendar')).toBe('true');
    expect(screen.getByText('Réservations & Emprunts par semaine')).toBeTruthy();
    await screen.findByTestId('calendar-matrix');
  });

  it('charge l’état masqué initial depuis localStorage', async () => {
    mockFetchPayload(mockCalendarData);
    localStorage.setItem('show_vehicle_calendar', 'false');

    render(<VehicleCalendar />);

    await waitFor(() => {
      expect(screen.getByText('Le calendrier est actuellement masqué')).toBeTruthy();
    });
    expect(screen.getByRole('button', { name: /Afficher le calendrier/i })).toBeTruthy();
  });
});

describe('VehicleCalendar — échelles Jour / Semaine / Mois, lanes et accessibilité', () => {
  it('bascule entre Semaine, Mois et Jour et ouvre la vue Jour au clic sur un en-tête de jour', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 9, 28, 12, 0, 0)); // Mercredi 28 oct 2026

    const fetchSpy = mockFetchPayload({
      month: '2026-10',
      vehicles: [
        { id: 'v-1', name: 'VSAV 01', plate: 'AB-123-CD', type: 'VPSP', status: 'AVAILABLE' },
      ],
      reservations: [
        {
          id: 'res-multi',
          vehicleId: 'v-1',
          vehicleName: 'VSAV 01',
          vehiclePlate: 'AB-123-CD',
          userEmail: 'jean@crf.fr',
          userName: 'Jean Dupont',
          startTime: new Date(2026, 9, 30, 7, 0).toISOString(),
          endTime: new Date(2026, 9, 31, 7, 0).toISOString(),
          reason: 'DPS 24h',
          status: 'VALIDATED',
        },
      ],
      trips: [],
      maintenances: [],
    });

    render(<VehicleCalendar />);

    // Semaine : 7 boutons d'en-tête de jour cliquables + 1 seule barre continue multi-jours
    const week = await screen.findByTestId('calendar-week-view');
    expect(week.querySelectorAll('button[aria-label^="Voir la journée"]')).toHaveLength(7);
    const barWeek = screen.getByRole('button', { name: /VSAV 01, Réservation, Jean Dupont/ });
    expect(barWeek.getAttribute('title')).toContain('30/10 07:00 → 31/10 07:00');
    expect(barWeek.getAttribute('data-continues-left')).toBeNull();
    expect(barWeek.getAttribute('data-continues-right')).toBeNull();

    // Navigation semaine
    fireEvent.click(screen.getByLabelText('Semaine suivante'));
    expect(fetchSpy).toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText('Semaine précédente'));

    // Bascule en Mois : 31 colonnes cliquables
    fireEvent.click(screen.getByRole('button', { name: 'Mois' }));
    const month = await screen.findByTestId('calendar-month-view');
    expect(localStorage.getItem('vehicle_calendar_view')).toBe('month');
    expect(month.querySelectorAll('button[aria-label^="Voir la journée"]')).toHaveLength(31);

    // Clic sur le 30 octobre → vue Jour sur cette date (24 tranches horaires, flèche → car continue le 31)
    fireEvent.click(screen.getByRole('button', { name: /^Voir la journée du 30 octobre/ }));
    const dayView = await screen.findByTestId('calendar-day-view');
    expect(localStorage.getItem('vehicle_calendar_view')).toBe('day');
    expect(dayView.textContent).toContain('00h');
    expect(dayView.textContent).toContain('23h');
    expect(dayView.querySelectorAll('button[aria-label^="Voir la journée"]')).toHaveLength(0);

    const barDay = screen.getByRole('button', { name: /VSAV 01, Réservation, Jean Dupont/ });
    expect(barDay.getAttribute('data-continues-right')).toBe('true');
    expect(barDay.textContent).toContain('→');
  });

  it('empile deux événements qui se chevauchent sur deux sous-pistes distinctes et ouvre la modale au clic', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 9, 30, 12, 0, 0));
    localStorage.setItem('vehicle_calendar_view', 'day');

    mockFetchPayload({
      month: '2026-10',
      vehicles: [
        { id: 'v-1', name: 'VSAV 01', plate: 'AB-123-CD', type: 'VPSP', status: 'AVAILABLE' },
      ],
      reservations: [
        {
          id: 'res-a',
          vehicleId: 'v-1',
          vehicleName: 'VSAV 01',
          vehiclePlate: 'AB-123-CD',
          userEmail: 'jean@crf.fr',
          userName: 'Jean Dupont',
          startTime: new Date(2026, 9, 30, 8, 0).toISOString(),
          endTime: new Date(2026, 9, 30, 12, 0).toISOString(),
          reason: 'Formation',
          status: 'VALIDATED',
        },
      ],
      trips: [
        {
          id: 'trip-b',
          vehicleId: 'v-1',
          vehicleName: 'VSAV 01',
          vehiclePlate: 'AB-123-CD',
          driverName: 'Marie Curie',
          secondDriverName: 'Pierre Curie',
          missionType: 'Poste de secours',
          missionName: 'Course',
          checkOutAt: new Date(2026, 9, 30, 10, 0).toISOString(),
          checkInAt: new Date(2026, 9, 30, 14, 0).toISOString(),
          isOngoing: false,
        },
      ],
      maintenances: [],
    });

    render(<VehicleCalendar />);

    const row = await screen.findByTestId('calendar-vehicle-row');
    expect(row.getAttribute('data-lanes')).toBe('2');

    const resBtn = screen.getByRole('button', { name: /VSAV 01, Réservation, Jean Dupont/ });
    const tripBtn = screen.getByRole('button', { name: /VSAV 01, Emprunt terminé, Marie Curie & Pierre Curie/ });
    expect(resBtn.getAttribute('data-lane')).toBe('0');
    expect(tripBtn.getAttribute('data-lane')).toBe('1');

    // Cliquer sur la piste vide ne déclenche aucune modale
    const track = row.querySelector('[class*="timelineTrack"]') as HTMLElement;
    fireEvent.click(track);
    expect(screen.queryByText('Conducteur principal')).toBeNull();

    // Cliquer sur la barre ouvre la modale de détail
    fireEvent.click(tripBtn);
    expect(await screen.findByText('Conducteur principal')).toBeTruthy();
    expect(screen.getByText('Poste de secours')).toBeTruthy();
  });

  it('se recharge en silence quand refreshKey change sans réafficher le loader', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 9, 14, 12, 0, 0));

    const first = {
      month: '2026-10',
      vehicles: [{ id: 'v-1', name: 'VSAV 01', plate: 'AB-123-CD', type: 'VPSP', status: 'AVAILABLE' }],
      reservations: [],
      trips: [],
      maintenances: [],
    };
    const second = {
      ...first,
      reservations: [
        {
          id: 'res-new',
          vehicleId: 'v-1',
          vehicleName: 'VSAV 01',
          vehiclePlate: 'AB-123-CD',
          userEmail: 'jean@crf.fr',
          userName: 'Jean Dupont',
          startTime: new Date(2026, 9, 14, 7, 0).toISOString(),
          endTime: new Date(2026, 9, 14, 18, 0).toISOString(),
          reason: null,
          status: 'VALIDATED',
        },
      ],
    };

    const fetchSpy = vi.spyOn(global, 'fetch')
      .mockResolvedValueOnce({ ok: true, json: async () => first } as Response)
      .mockResolvedValueOnce({ ok: true, json: async () => second } as Response);

    const { rerender } = render(<VehicleCalendar refreshKey={0} />);
    await screen.findByTestId('calendar-matrix');
    expect(screen.queryByText('Chargement du calendrier...')).toBeNull();

    rerender(<VehicleCalendar refreshKey={1} />);

    // La matrice reste visible pendant le rechargement
    expect(screen.queryByText('Chargement du calendrier...')).toBeNull();
    expect(screen.getByTestId('calendar-matrix')).toBeTruthy();
    expect(await screen.findByRole('button', { name: /Jean Dupont/ })).toBeTruthy();
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });
});

describe('VehicleCalendar — filtres combinés Type + Véhicule (100 % client) et reset UL', () => {
  const fleetPayload = {
    month: currentMonthStr,
    vehicles: [
      { id: 'v-vpsp-1', name: 'VPSP 01', plate: 'AA-111-AA', type: 'VPSP', status: 'AVAILABLE', ulName: 'UL Paris' },
      { id: 'v-vpsp-2', name: 'VPSP 02', plate: 'BB-222-BB', type: 'VPSP', status: 'AVAILABLE', ulName: 'UL Paris' },
      { id: 'v-vl-1', name: 'VL 01', plate: 'CC-333-CC', type: 'VL', status: 'AVAILABLE', ulName: 'UL Paris' },
    ],
    reservations: [],
    trips: [],
    maintenances: [],
  };

  it('filtre côté client sans rappeler l’API, couple Type et Véhicule, et réinitialise au changement de type ou d’UL', async () => {
    const fetchSpy = mockFetchPayload(fleetPayload);

    const { rerender } = render(<VehicleCalendar />);
    await screen.findByTestId('calendar-matrix');

    const initialCalls = fetchSpy.mock.calls.length;
    // Aucun appel API ne doit contenir &vehicleId=
    expect(fetchSpy.mock.calls.every(c => !String(c[0]).includes('vehicleId='))).toBe(true);

    const typeSelect = screen.getByLabelText('Filtrer par type de véhicule') as HTMLSelectElement;
    const vehicleSelect = screen.getByLabelText('Filtrer par véhicule') as HTMLSelectElement;

    // Le sélecteur de type ne liste que les types présents dans la flotte
    expect(Array.from(typeSelect.options).map(o => o.value)).toEqual(['ALL', 'VL', 'VPSP']);
    expect(screen.getAllByTestId('calendar-vehicle-row')).toHaveLength(3);

    // Sélection du type VPSP → 2 lignes, sélecteur véhicule restreint aux VPSP
    fireEvent.change(typeSelect, { target: { value: 'VPSP' } });
    expect(screen.getAllByTestId('calendar-vehicle-row')).toHaveLength(2);
    expect(Array.from(vehicleSelect.options).map(o => o.value)).toEqual(['ALL', 'v-vpsp-1', 'v-vpsp-2']);

    // Sélection d'un véhicule précis → 1 ligne, mais les autres VPSP restent dans le sélecteur
    fireEvent.change(vehicleSelect, { target: { value: 'v-vpsp-1' } });
    expect(screen.getAllByTestId('calendar-vehicle-row')).toHaveLength(1);
    expect(Array.from(vehicleSelect.options).map(o => o.value)).toEqual(['ALL', 'v-vpsp-1', 'v-vpsp-2']);

    // Aucun nouvel appel réseau déclenché par les filtres
    expect(fetchSpy.mock.calls.length).toBe(initialCalls);

    // Bascule sur le type VL → le véhicule VPSP incompatible est réinitialisé à ALL
    fireEvent.change(typeSelect, { target: { value: 'VL' } });
    expect(vehicleSelect.value).toBe('ALL');
    expect(Array.from(vehicleSelect.options).map(o => o.value)).toEqual(['ALL', 'v-vl-1']);
    expect(screen.getAllByTestId('calendar-vehicle-row')).toHaveLength(1);
    expect(screen.getByTestId('calendar-vehicle-row').getAttribute('data-vehicle-id')).toBe('v-vl-1');

    // Changement d'UL active → réinitialise type et véhicule à ALL
    mockUseUL.mockReturnValue({
      activeUL: { id: 'ul-2', name: 'UL Lyon', slug: 'ul-lyon', isHome: false },
    });
    rerender(<VehicleCalendar />);

    await waitFor(() => {
      expect(typeSelect.value).toBe('ALL');
      expect(vehicleSelect.value).toBe('ALL');
    });
  });

  it('réinitialise les filtres au basculement dtView et borne un filtre devenu absent après rafraîchissement', async () => {
    const dtPayload = {
      month: currentMonthStr,
      vehicles: [
        { id: 'v-dt-1', name: 'VL DT 01', plate: 'DD-444-DD', type: 'VL', status: 'AVAILABLE', ulName: 'UL Lyon' },
      ],
      reservations: [],
      trips: [],
      maintenances: [],
    };
    const refreshedPayload = {
      month: currentMonthStr,
      vehicles: [
        { id: 'v-dt-2', name: 'VL DT 02', plate: 'EE-555-EE', type: 'VL', status: 'AVAILABLE', ulName: 'UL Lyon' },
      ],
      reservations: [],
      trips: [],
      maintenances: [],
    };

    let refreshPhase = 0;
    vi.spyOn(global, 'fetch').mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('view=dt')) {
        const payload = refreshPhase === 0 ? dtPayload : refreshedPayload;
        return { ok: true, json: async () => payload } as Response;
      }
      return { ok: true, json: async () => fleetPayload } as Response;
    });

    const { rerender } = render(<VehicleCalendar dtView={false} refreshKey={0} />);
    await screen.findByTestId('calendar-matrix');

    const typeSelect = screen.getByLabelText('Filtrer par type de véhicule') as HTMLSelectElement;
    const vehicleSelect = screen.getByLabelText('Filtrer par véhicule') as HTMLSelectElement;

    // Filtre actif en vue UL (VPSP + v-vpsp-1)
    fireEvent.change(typeSelect, { target: { value: 'VPSP' } });
    fireEvent.change(vehicleSelect, { target: { value: 'v-vpsp-1' } });
    expect(screen.getAllByTestId('calendar-vehicle-row')).toHaveLength(1);

    // Bascule vers dtView sur la même instance montée : les filtres se réinitialisent, la flotte DT s'affiche
    rerender(<VehicleCalendar dtView={true} refreshKey={0} />);
    await waitFor(() => {
      expect(typeSelect.value).toBe('ALL');
      expect(vehicleSelect.value).toBe('ALL');
      expect(screen.getByTestId('calendar-vehicle-row').getAttribute('data-vehicle-id')).toBe('v-dt-1');
    });

    // Sélectionne v-dt-1 puis rafraîchit avec une flotte où v-dt-1 a disparu : le filtre se borne à ALL
    fireEvent.change(vehicleSelect, { target: { value: 'v-dt-1' } });
    expect(vehicleSelect.value).toBe('v-dt-1');

    refreshPhase = 1;
    rerender(<VehicleCalendar dtView={true} refreshKey={1} />);
    await waitFor(() => {
      expect(vehicleSelect.value).toBe('ALL');
      expect(screen.getByTestId('calendar-vehicle-row').getAttribute('data-vehicle-id')).toBe('v-dt-2');
    });
  });
});

describe('VehicleCalendar — vue DT groupée par UL', () => {
  it('regroupe les véhicules par ulName alphabétique avec « Autre » en fin et masque les groupes vides', async () => {
    mockFetchPayload({
      month: currentMonthStr,
      vehicles: [
        { id: 'v-1', name: 'VPSP Paris', plate: 'AA-111-AA', type: 'VPSP', status: 'AVAILABLE', ulName: 'UL Paris' },
        { id: 'v-2', name: 'VL Lyon', plate: 'BB-222-BB', type: 'VL', status: 'AVAILABLE', ulName: 'UL Lyon' },
        { id: 'v-3', name: 'VL Sans UL', plate: 'CC-333-CC', type: 'VL', status: 'AVAILABLE', ulName: null },
      ],
      reservations: [],
      trips: [],
      maintenances: [],
    });

    render(<VehicleCalendar dtView />);

    const groupHeaders = await screen.findAllByTestId('calendar-ul-group');
    expect(groupHeaders.map(g => g.textContent)).toEqual(['UL Lyon', 'UL Paris', 'Autre']);

    // Filtrer par VPSP masque les groupes UL Lyon et Autre devenus vides
    fireEvent.change(screen.getByLabelText('Filtrer par type de véhicule'), { target: { value: 'VPSP' } });
    const filteredGroups = screen.getAllByTestId('calendar-ul-group');
    expect(filteredGroups.map(g => g.textContent)).toEqual(['UL Paris']);
  });
});

describe('VehicleCalendar — modifier / supprimer une maintenance', () => {
  const EDIT_LABEL = 'Modifier';
  const DELETE_LABEL = 'Supprimer';
  const CALENDAR_URL = '/api/vehicles/calendar';

  const adminSession = { data: { user: { roles: ['ADMIN'] } }, status: 'authenticated' };
  const benevoleSession = { data: { user: { roles: ['BENEVOLE'] } }, status: 'authenticated' };

  const ongoingMaintenance = {
    id: 'maint-open',
    vehicleId: 'v-1',
    vehicleName: 'VSAV 01',
    vehiclePlate: 'AB-123-CD',
    startDate: yesterdayIso,
    endDate: null,
    reason: 'Panne embrayage',
    isEndDateUnknown: true,
  };

  // Maintenance terminée le 1er du mois : toujours visible en vue Mois et toujours endDate <= now.
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0).toISOString();
  const closedMaintenance = {
    id: 'maint-closed',
    vehicleId: 'v-1',
    vehicleName: 'VSAV 01',
    vehiclePlate: 'AB-123-CD',
    startDate: startOfMonth,
    endDate: startOfMonth,
    reason: 'Révision terminée',
    isEndDateUnknown: false,
  };

  function calendarPayload(maintenances: unknown[]) {
    return {
      month: currentMonthStr,
      vehicles: [{ id: 'v-1', name: 'VSAV 01', plate: 'AB-123-CD', type: 'VPSP', status: 'MAINTENANCE', ulName: 'UL Paris' }],
      reservations: [],
      trips: [],
      maintenances,
    };
  }

  function mockFetch(maintenances: unknown[]) {
    return vi.spyOn(global, 'fetch').mockImplementation(async (url: RequestInfo | URL) => {
      if (String(url).includes(CALENDAR_URL)) {
        return { ok: true, json: async () => calendarPayload(maintenances) } as Response;
      }
      return { ok: true, json: async () => ({ success: true }) } as Response;
    });
  }

  function calendarCalls(spy: ReturnType<typeof mockFetch>): number {
    return spy.mock.calls.filter(c => String(c[0]).includes(CALENDAR_URL)).length;
  }

  async function openMaintenanceDetails(reason: string) {
    const bars = await screen.findAllByTitle(new RegExp(reason));
    fireEvent.click(bars[0]);
    await screen.findByText('Raison / Motif');
    // La barre porte aussi le motif : on le vérifie dans la fenêtre de détail.
    expect(within(screen.getByRole('dialog')).getByText(reason)).toBeTruthy();
  }

  it('affiche « Modifier » et « Supprimer » pour un ADMIN sur une maintenance en cours', async () => {
    mockUseSession.mockReturnValue(adminSession);
    mockFetch([ongoingMaintenance]);

    render(<VehicleCalendar />);
    await openMaintenanceDetails('Panne embrayage');

    expect(screen.getByRole('button', { name: EDIT_LABEL })).toBeTruthy();
    expect(screen.getByRole('button', { name: DELETE_LABEL })).toBeTruthy();
  });

  it('vue globale : un porteur DT (DT active) garde « Modifier » et « Supprimer »', async () => {
    mockUseSession.mockReturnValue({ data: { user: { roles: ['DT'], dtId: 'dt-dt-75' } }, status: 'authenticated' });
    mockFetch([ongoingMaintenance]);

    render(<VehicleCalendar dtView />);
    await openMaintenanceDetails('Panne embrayage');

    expect(screen.getByRole('button', { name: EDIT_LABEL })).toBeTruthy();
    expect(screen.getByRole('button', { name: DELETE_LABEL })).toBeTruthy();
  });

  it('Vue DT en lecture seule (DT non active) : actions masquées même pour un ADMIN', async () => {
    mockUseSession.mockReturnValue({ data: { user: { roles: ['ADMIN', 'DT'], dtId: null } }, status: 'authenticated' });
    mockFetch([ongoingMaintenance]);

    render(<VehicleCalendar dtView />);
    await openMaintenanceDetails('Panne embrayage');

    expect(screen.queryByText(EDIT_LABEL)).toBeNull();
    expect(screen.queryByText(DELETE_LABEL)).toBeNull();
  });

  it('masque les actions pour un non-ADMIN', async () => {
    mockUseSession.mockReturnValue(benevoleSession);
    mockFetch([ongoingMaintenance]);

    render(<VehicleCalendar />);
    await openMaintenanceDetails('Panne embrayage');

    expect(screen.queryByText(EDIT_LABEL)).toBeNull();
    expect(screen.queryByText(DELETE_LABEL)).toBeNull();
  });

  it('masque les actions sur une maintenance terminée, même pour un ADMIN', async () => {
    localStorage.setItem('vehicle_calendar_view', 'month');
    mockUseSession.mockReturnValue(adminSession);
    mockFetch([closedMaintenance]);

    render(<VehicleCalendar />);
    await openMaintenanceDetails('Révision terminée');

    expect(screen.queryByText(EDIT_LABEL)).toBeNull();
    expect(screen.queryByText(DELETE_LABEL)).toBeNull();
  });

  it('masque les actions en vue DT, même pour un ADMIN', async () => {
    mockUseSession.mockReturnValue(adminSession);
    mockFetch([ongoingMaintenance]);

    render(<VehicleCalendar dtView />);
    await openMaintenanceDetails('Panne embrayage');

    expect(screen.queryByText(EDIT_LABEL)).toBeNull();
    expect(screen.queryByText(DELETE_LABEL)).toBeNull();
  });

  it('demande confirmation avant de supprimer — aucun DELETE avant validation', async () => {
    mockUseSession.mockReturnValue(adminSession);
    const fetchSpy = mockFetch([ongoingMaintenance]);

    render(<VehicleCalendar />);
    await openMaintenanceDetails('Panne embrayage');

    fireEvent.click(screen.getByRole('button', { name: DELETE_LABEL }));

    expect(await screen.findByText('Supprimer la maintenance')).toBeTruthy();
    const deleteCalls = fetchSpy.mock.calls.filter(c => (c[1] as RequestInit | undefined)?.method === 'DELETE');
    expect(deleteCalls).toHaveLength(0);
  });

  it('rafraîchit le calendrier après une suppression confirmée', async () => {
    mockUseSession.mockReturnValue(adminSession);
    const fetchSpy = mockFetch([ongoingMaintenance]);

    render(<VehicleCalendar />);
    await openMaintenanceDetails('Panne embrayage');
    fireEvent.click(screen.getByRole('button', { name: DELETE_LABEL }));
    await screen.findByText('Supprimer la maintenance');

    const before = calendarCalls(fetchSpy);
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer la suppression' }));

    await waitFor(() => {
      const deleteCalls = fetchSpy.mock.calls.filter(c => (c[1] as RequestInit | undefined)?.method === 'DELETE');
      expect(deleteCalls).toHaveLength(1);
      expect(String(deleteCalls[0][0])).toBe('/api/vehicles/v-1/maintenance-events/maint-open');
    });

    await waitFor(() => expect(calendarCalls(fetchSpy)).toBeGreaterThan(before));
  });

  it('rafraîchit le calendrier après une modification enregistrée', async () => {
    mockUseSession.mockReturnValue(adminSession);
    const fetchSpy = mockFetch([ongoingMaintenance]);

    render(<VehicleCalendar />);
    await openMaintenanceDetails('Panne embrayage');
    fireEvent.click(screen.getByRole('button', { name: EDIT_LABEL }));
    await screen.findByText('Modifier la maintenance');

    const before = calendarCalls(fetchSpy);
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer les modifications' }));

    await waitFor(() => {
      const patchCalls = fetchSpy.mock.calls.filter(c => (c[1] as RequestInit | undefined)?.method === 'PATCH');
      expect(patchCalls).toHaveLength(1);
      expect(String(patchCalls[0][0])).toBe('/api/vehicles/v-1/maintenance-events/maint-open');
    });

    await waitFor(() => expect(calendarCalls(fetchSpy)).toBeGreaterThan(before));
  });
});

describe('VehicleCalendar — semaine à cheval sur deux mois', () => {
  const mkRes = (id: string, name: string, d: Date) => ({
    id,
    vehicleId: 'v-1',
    vehicleName: 'VSAV 01',
    vehiclePlate: 'AB-123-CD',
    userEmail: 'x@crf.fr',
    userName: name,
    startTime: d.toISOString(),
    endTime: new Date(d.getTime() + 3600_000).toISOString(),
    reason: null,
    status: 'VALIDATED',
  });

  it('charge octobre ET novembre, affiche les deux réservations (même via ligne de secours orpheline), le libellé change à la semaine suivante', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 9, 28, 12, 0, 0));

    const fetchSpy = vi.spyOn(global, 'fetch').mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      const octo = mkRes('res-oct', 'Chauffeur Octobre', new Date(2026, 9, 28, 9, 0));
      const nov = mkRes('res-nov', 'Chauffeur Novembre', new Date(2026, 10, 1, 9, 0));
      const reservations = url.includes('month=2026-10') ? [octo] : url.includes('month=2026-11') ? [nov] : [];
      return { ok: true, json: async () => ({ vehicles: [], reservations, trips: [], maintenances: [] }) } as Response;
    });

    render(<VehicleCalendar />);
    const week = await screen.findByTestId('calendar-week-view');
    await waitFor(() => {
      expect(week.textContent).toContain('Chauffeur Octobre');
      expect(week.textContent).toContain('Chauffeur Novembre');
    });
    const urls = fetchSpy.mock.calls.map(c => String(c[0]));
    expect(urls.some(u => u.includes('month=2026-10'))).toBe(true);
    expect(urls.some(u => u.includes('month=2026-11'))).toBe(true);

    const label = screen.getByText(/oct\.? – .*nov/);
    const before = label.textContent;
    fireEvent.click(screen.getByLabelText('Semaine suivante'));
    await waitFor(() => expect(screen.getByLabelText('Semaine précédente')).toBeTruthy());
    const after = screen.getByTestId('vehicle-calendar').querySelector('[class*="currentMonthLabel"]')?.textContent;
    expect(after).toBeTruthy();
    expect(after).not.toBe(before);
  });
});

describe('VehicleCalendar — filtre par UL (vue globale DT) et flotte > 10 lignes', () => {
  it('masque le filtre UL en vue UL et permet de filtrer par UL en vue globale DT (cascade type & véhicule)', async () => {
    const dtFleet = [
      { id: 'v-1', name: 'VPSP Paris', plate: 'AA-111-AA', type: 'VPSP', status: 'AVAILABLE', ulName: 'UL Paris' },
      { id: 'v-2', name: 'VL Lyon', plate: 'BB-222-BB', type: 'VL', status: 'AVAILABLE', ulName: 'UL Lyon' },
      { id: 'v-3', name: 'VPSP Lyon', plate: 'CC-333-CC', type: 'VPSP', status: 'AVAILABLE', ulName: 'UL Lyon' },
      { id: 'v-4', name: 'VL Sans UL', plate: 'DD-444-DD', type: 'VL', status: 'AVAILABLE', ulName: null },
    ];

    vi.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ vehicles: dtFleet, reservations: [], trips: [], maintenances: [] }),
    } as Response);

    const { rerender } = render(<VehicleCalendar dtView={false} />);
    await screen.findByTestId('calendar-matrix');
    expect(screen.queryByLabelText('Filtrer par UL')).toBeNull();

    rerender(<VehicleCalendar dtView />);
    const ulSelect = (await screen.findByLabelText('Filtrer par UL')) as HTMLSelectElement;
    const ulOptions = Array.from(ulSelect.options).map(o => o.textContent);
    expect(ulOptions).toEqual(['Toutes les ULs', 'UL Lyon', 'UL Paris', 'Autre']);

    // Filtrer sur UL Paris : seul VPSP Paris reste visible, et le sélecteur type se restreint à VPSP
    fireEvent.change(ulSelect, { target: { value: 'UL Paris' } });
    await waitFor(() => {
      const rows = screen.getAllByTestId('calendar-vehicle-row');
      expect(rows).toHaveLength(1);
      expect(rows[0].getAttribute('data-vehicle-id')).toBe('v-1');
    });
    const groups = screen.getAllByTestId('calendar-ul-group');
    expect(groups.map(g => g.textContent)).toEqual(['UL Paris']);

    const typeSelect = screen.getByLabelText('Filtrer par type de véhicule') as HTMLSelectElement;
    expect(Array.from(typeSelect.options).map(o => o.value)).toEqual(['ALL', 'VPSP']);

    // Filtrer sur UL Lyon + type VL, puis basculer vers UL Paris (sans VL) → type & véhicule réinitialisés
    fireEvent.change(ulSelect, { target: { value: 'UL Lyon' } });
    fireEvent.change(typeSelect, { target: { value: 'VL' } });
    const vehicleSelect = screen.getByLabelText('Filtrer par véhicule') as HTMLSelectElement;
    fireEvent.change(vehicleSelect, { target: { value: 'v-2' } });
    expect(screen.getAllByTestId('calendar-vehicle-row')).toHaveLength(1);

    fireEvent.change(ulSelect, { target: { value: 'UL Paris' } });
    await waitFor(() => {
      expect(typeSelect.value).toBe('ALL');
      expect(vehicleSelect.value).toBe('ALL');
      expect(screen.getAllByTestId('calendar-vehicle-row')).toHaveLength(1);
      expect(screen.getAllByTestId('calendar-vehicle-row')[0].getAttribute('data-vehicle-id')).toBe('v-1');
    });
  });

  it('rend toutes les lignes dans le conteneur scrollable quand la flotte dépasse 10 véhicules', async () => {
    const bigFleet = Array.from({ length: 14 }, (_, i) => ({
      id: `v-${i + 1}`,
      name: `VL ${String(i + 1).padStart(2, '0')}`,
      plate: `AA-${String(i + 1).padStart(3, '0')}-AA`,
      type: 'VL',
      status: 'AVAILABLE',
      ulName: 'UL Paris',
    }));

    vi.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ vehicles: bigFleet, reservations: [], trips: [], maintenances: [] }),
    } as Response);

    render(<VehicleCalendar dtView />);
    const matrix = await screen.findByTestId('calendar-matrix');
    expect(matrix.className).toContain('gridContainer');
    expect(screen.getAllByTestId('calendar-vehicle-row')).toHaveLength(14);
  });
});
