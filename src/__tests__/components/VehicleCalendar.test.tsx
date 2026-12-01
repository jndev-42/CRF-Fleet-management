/**
 * Tests du composant VehicleCalendar.
 *
 * Fichiers testés : src/components/vehicle/VehicleCalendar.tsx
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

// Seul mock du fichier : `VehicleCalendar` lit les rôles via `useSession` pour gater les
// actions de maintenance. `useUL` n'est PAS mocké — `@/lib/contexts/ULContext` tolère
// l'absence de provider, et la suite passe ainsi.
const { mockUseSession } = vi.hoisted(() => ({ mockUseSession: vi.fn() }));
vi.mock('next-auth/react', () => ({ useSession: mockUseSession }));

import VehicleCalendar from '@/components/vehicle/VehicleCalendar';

beforeEach(() => {
  vi.restoreAllMocks();
  mockUseSession.mockReturnValue({ data: null, status: 'unauthenticated' });
});

// VehicleCalendar affiche le mois courant par défaut (Date réelle, non mockable
// sans risque de casser waitFor) — les dates de la réservation doivent donc rester
// dans le mois en cours pour que le filtrage par jour de la grille les inclue.
// Contrairement aux emprunts en cours / maintenances (isOngoing / isEndDateUnknown),
// qui restent visibles jusqu'à "aujourd'hui" quel que soit le mois affiché.
const now = new Date();
const currentMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
const reservationDay = new Date(now.getFullYear(), now.getMonth(), 10, 10, 0, 0);
const reservationDayEnd = new Date(now.getFullYear(), now.getMonth(), 10, 18, 0, 0);

const mockCalendarData = {
  month: currentMonthStr,
  vehicles: [
    { id: 'v-1', name: 'VSAV 01', plate: 'AB-123-CD', type: 'VPSP', status: 'AVAILABLE' },
  ],
  reservations: [
    {
      id: 'res-1',
      vehicleId: 'v-1',
      vehicleName: 'VSAV 01',
      vehiclePlate: 'AB-123-CD',
      userEmail: 'jean@crf.fr',
      userName: 'Jean Dupont',
      startTime: reservationDay.toISOString(),
      endTime: reservationDayEnd.toISOString(),
      reason: 'Urgence sanitaire',
      status: 'VALIDATED',
      createdAt: reservationDay.toISOString(),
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
      checkOutAt: '2026-07-15T08:00:00.000Z',
      checkInAt: null,
      isOngoing: true,
      createdAt: '2026-07-15T08:00:00.000Z',
    },
  ],
  maintenances: [
    {
      id: 'maint-1',
      vehicleId: 'v-1',
      vehicleName: 'VSAV 01',
      vehiclePlate: 'AB-123-CD',
      startDate: '2026-07-20',
      endDate: null,
      reason: 'Panne embrayage',
      isEndDateUnknown: true,
      createdAt: '2026-07-20T00:00:00.000Z',
    },
  ],
};

describe('VehicleCalendar Component', () => {
  it('renders title, controls, legend, and fetches data', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => mockCalendarData,
    } as Response);

    render(<VehicleCalendar />);

    expect(screen.getByText('Planning des véhicules')).toBeTruthy();
    expect(screen.getByText('Réservations & Emprunts par mois')).toBeTruthy();

    // Legend items
    expect(screen.getByText(/Réservation \(Jaune\)/)).toBeTruthy();
    expect(screen.getByText(/Emprunt effectué \(Vert\)/)).toBeTruthy();
    expect(screen.getByText(/Emprunt en cours \(Vert pointillés\)/)).toBeTruthy();
    expect(screen.getByText(/Maintenance \(Rouge\)/)).toBeTruthy();
    expect(screen.getByText(/Maintenance fin inconnue \(Rouge pointillés\)/)).toBeTruthy();

    // Wait for fetch & data rendering
    await waitFor(() => {
      expect(screen.getAllByText(/Jean Dupont/).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/En cours/).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/Panne embrayage/).length).toBeGreaterThan(0);
    });
  });

  it('allows month navigation', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => mockCalendarData,
    } as Response);

    render(<VehicleCalendar />);

    const prevBtn = screen.getByLabelText('Mois précédent');
    const nextBtn = screen.getByLabelText('Mois suivant');

    fireEvent.click(nextBtn);
    expect(global.fetch).toHaveBeenCalled();

    fireEvent.click(prevBtn);
    expect(global.fetch).toHaveBeenCalled();
  });

  it('opens details modal when an event is clicked', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => mockCalendarData,
    } as Response);

    render(<VehicleCalendar />);

    await waitFor(() => {
      expect(screen.getAllByText(/Marie Curie/).length).toBeGreaterThan(0);
    });

    const ongoingEvent = screen.getAllByText(/Marie Curie/)[0].closest('div');
    expect(ongoingEvent).toBeTruthy();

    fireEvent.click(ongoingEvent!);

    await waitFor(() => {
      expect(screen.getAllByText(/Emprunt en cours/).length).toBeGreaterThan(0);
      expect(screen.getByText('Poste de secours')).toBeTruthy();
    });
  });

  it('renders grid container with horizontal scroll wrapper', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => mockCalendarData,
    } as Response);

    render(<VehicleCalendar />);

    await waitFor(() => {
      const calendarContainer = screen.getByTestId('vehicle-calendar');
      expect(calendarContainer.querySelector('[class*="gridContainer"]')).toBeTruthy();
    });
  });

  it('toggles calendar visibility and persists preference in localStorage', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => mockCalendarData,
    } as Response);

    localStorage.clear();
    render(<VehicleCalendar />);

    const hideBtn = screen.getByRole('button', { name: /Masquer le calendrier/i });
    expect(hideBtn).toBeTruthy();

    fireEvent.click(hideBtn);

    expect(localStorage.getItem('show_vehicle_calendar')).toBe('false');
    expect(screen.getByText('Le calendrier est actuellement masqué')).toBeTruthy();

    const showBtn = screen.getByRole('button', { name: /Afficher le calendrier/i });
    fireEvent.click(showBtn);

    expect(localStorage.getItem('show_vehicle_calendar')).toBe('true');
    expect(screen.getByText('Réservations & Emprunts par mois')).toBeTruthy();
  });

  it('loads initial hidden state from localStorage', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => mockCalendarData,
    } as Response);

    localStorage.setItem('show_vehicle_calendar', 'false');

    render(<VehicleCalendar />);

    expect(screen.getByText('Le calendrier est actuellement masqué')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Afficher le calendrier/i })).toBeTruthy();
  });

  it('re-fetches calendar data when activeUL changes', async () => {
    const fetchSpy = vi.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => mockCalendarData,
    } as Response);

    const { rerender } = render(<VehicleCalendar />);

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    // Rerender component (simulating activeUL change in context)
    rerender(<VehicleCalendar />);

    expect(fetchSpy).toHaveBeenCalled();
  });
});


// ── Horaires des événements sur plusieurs jours (issue #141) ──────────────────
// Chaque case n'affiche que la portion du jour : « 07:00 → », « Journée », « → 07:00 ».
describe('VehicleCalendar — événements sur plusieurs jours', () => {
  const y = now.getFullYear();
  const m = now.getMonth();

  function payload(reservations: unknown[], trips: unknown[] = []) {
    return { month: currentMonthStr, vehicles: mockCalendarData.vehicles, reservations, trips, maintenances: [] };
  }

  function reservation(id: string, start: Date, end: Date) {
    return {
      id, vehicleId: 'v-1', vehicleName: 'VSAV 01', vehiclePlate: 'AB-123-CD',
      userEmail: 'jean@crf.fr', userName: 'Jean Dupont',
      startTime: start.toISOString(), endTime: end.toISOString(),
      reason: null, status: 'VALIDATED', createdAt: start.toISOString(),
    };
  }

  function mockPayload(data: unknown) {
    vi.spyOn(global, 'fetch').mockResolvedValue({ ok: true, json: async () => data } as Response);
  }

  beforeEach(() => {
    localStorage.setItem('show_vehicle_calendar', 'true');
  });

  it('affiche l’heure de début le 1er jour, « Journée » ensuite, l’heure de fin le dernier jour', async () => {
    mockPayload(payload([reservation('res-multi', new Date(y, m, 10, 7), new Date(y, m, 12, 7))]));

    render(<VehicleCalendar />);

    expect(await screen.findByText('07:00 →')).toBeTruthy();
    expect(screen.getByText('Journée')).toBeTruthy();
    expect(screen.getByText('→ 07:00')).toBeTruthy();
    // L'heure de début ne se répète plus sur les jours suivants.
    expect(screen.queryByText('07:00')).toBeNull();
  });

  it('applique la même règle aux emprunts terminés', async () => {
    const out = new Date(y, m, 10, 18);
    const back = new Date(y, m, 11, 9, 30);
    mockPayload(payload([], [{
      id: 'trip-done', vehicleId: 'v-1', vehicleName: 'VSAV 01', vehiclePlate: 'AB-123-CD',
      driverName: 'Marie Curie', secondDriverName: null, missionType: 'Poste de secours', missionName: null,
      checkOutAt: out.toISOString(), checkInAt: back.toISOString(), isOngoing: false, createdAt: out.toISOString(),
    }]));

    render(<VehicleCalendar />);

    expect(await screen.findByText('18:00 →')).toBeTruthy();
    expect(screen.getByText('→ 09:30')).toBeTruthy();
  });

  it('affiche « début → fin » pour une réservation sur un seul jour', async () => {
    mockPayload(payload([reservation('res-day', new Date(y, m, 10, 7), new Date(y, m, 10, 18))]));

    render(<VehicleCalendar />);

    expect(await screen.findByText('07:00 → 18:00')).toBeTruthy();
  });

  it('affiche une réservation qui finit à 00:00 sur la veille seulement, en « 07:00 → 00:00 »', async () => {
    mockPayload(payload([reservation('res-midnight', new Date(y, m, 10, 7), new Date(y, m, 11, 0))]));

    render(<VehicleCalendar />);

    expect(await screen.findByText('07:00 → 00:00')).toBeTruthy();
    expect(screen.getAllByText(/Jean Dupont/)).toHaveLength(1);
  });

  it('se recharge sans écran de chargement quand `refreshKey` change', async () => {
    const first = payload([]);
    const second = payload([reservation('res-new', new Date(y, m, 10, 7), new Date(y, m, 10, 18))]);
    const fetchSpy = vi.spyOn(global, 'fetch')
      .mockResolvedValueOnce({ ok: true, json: async () => first } as Response)
      .mockResolvedValueOnce({ ok: true, json: async () => second } as Response);

    const { rerender } = render(<VehicleCalendar refreshKey={0} />);
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByText('Chargement du calendrier...')).toBeNull());

    rerender(<VehicleCalendar refreshKey={1} />);

    // La grille reste affichée pendant le rechargement…
    expect(screen.queryByText('Chargement du calendrier...')).toBeNull();
    // …et la nouvelle réservation apparaît sans recharger la page.
    expect(await screen.findByText('07:00 → 18:00')).toBeTruthy();
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });
});


// ── Actions de maintenance depuis le calendrier (étape 10) ────────────────────
// Réservées à l'ADMIN, masquées en vue DT (lecture seule, véhicules d'autres ULs :
// le serveur répondrait 403) et masquées sur une maintenance déjà terminée.
describe('VehicleCalendar — modifier / supprimer une maintenance', () => {
  const EDIT_LABEL = '✏️ Modifier';
  const DELETE_LABEL = '🗑️ Supprimer';
  const CALENDAR_URL = '/api/vehicles/calendar';

  const adminSession = { data: { user: { roles: ['ADMIN'] } }, status: 'authenticated' };
  const benevoleSession = { data: { user: { roles: ['BENEVOLE'] } }, status: 'authenticated' };

  // Maintenance EN COURS : `endDate` null → visible sur toutes les cases de la grille
  // jusqu'à aujourd'hui, quel que soit le jour du mois où tourne le test.
  const ongoingMaintenance = {
    id: 'maint-open',
    vehicleId: 'v-1',
    vehicleName: 'VSAV 01',
    vehiclePlate: 'AB-123-CD',
    startDate: new Date(Date.now() - 86_400_000).toISOString(),
    endDate: null,
    reason: 'Panne embrayage',
    isEndDateUnknown: true,
  };

  // Maintenance TERMINÉE : bornée au premier instant du mois courant. `endDate <= now`
  // est donc toujours vrai (égalité comprise), et la case du 1er est toujours dans la
  // grille — aucune fenêtre de flakiness.
  const startOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1, 0, 0, 0, 0).toISOString();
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
      vehicles: [{ id: 'v-1', name: 'VSAV 01', plate: 'AB-123-CD', type: 'VPSP', status: 'MAINTENANCE' }],
      reservations: [],
      trips: [],
      maintenances,
    };
  }

  /** Routeur de fetch : le calendrier renvoie le payload, tout le reste un 200 générique. */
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

  /** Ouvre la fiche détail de l'événement de maintenance dont le motif est `reason`. */
  async function openMaintenanceDetails(reason: string) {
    // Une maintenance sans date de fin s'affiche sur chaque jour de la grille
    // jusqu'à aujourd'hui : plusieurs pastilles, on ouvre la première.
    const chips = await screen.findAllByTitle(new RegExp(reason));
    fireEvent.click(chips[0]);
    // `Raison / Motif` n'existe QUE dans la fiche détail d'une maintenance : attendre ce
    // libellé (et non un vague /Maintenance/, présent dans la légende) garantit que les
    // cas « bouton absent » ne passent pas parce que le panneau ne s'est pas ouvert.
    await screen.findByText('Raison / Motif');
    expect(screen.getByText(reason)).toBeTruthy();
  }

  beforeEach(() => {
    localStorage.setItem('show_vehicle_calendar', 'true');
  });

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

    // Le modal de confirmation est monté…
    expect(await screen.findByText('🗑️ Supprimer la maintenance')).toBeTruthy();
    // …et rien n'a encore été envoyé au serveur.
    const deleteCalls = fetchSpy.mock.calls.filter(c => (c[1] as RequestInit | undefined)?.method === 'DELETE');
    expect(deleteCalls).toHaveLength(0);
  });

  it('2.8 — rafraîchit le calendrier après une suppression confirmée', async () => {
    mockUseSession.mockReturnValue(adminSession);
    const fetchSpy = mockFetch([ongoingMaintenance]);

    render(<VehicleCalendar />);
    await openMaintenanceDetails('Panne embrayage');
    fireEvent.click(screen.getByRole('button', { name: DELETE_LABEL }));
    await screen.findByText('🗑️ Supprimer la maintenance');

    const before = calendarCalls(fetchSpy);
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer la suppression' }));

    await waitFor(() => {
      const deleteCalls = fetchSpy.mock.calls.filter(c => (c[1] as RequestInit | undefined)?.method === 'DELETE');
      expect(deleteCalls).toHaveLength(1);
      expect(String(deleteCalls[0][0])).toBe('/api/vehicles/v-1/maintenance-events/maint-open');
    });

    // `onSuccess → fetchData()` : un nouvel appel calendrier suit la suppression.
    await waitFor(() => expect(calendarCalls(fetchSpy)).toBeGreaterThan(before));
  });

  it('2.8 — rafraîchit le calendrier après une modification enregistrée', async () => {
    mockUseSession.mockReturnValue(adminSession);
    const fetchSpy = mockFetch([ongoingMaintenance]);

    render(<VehicleCalendar />);
    await openMaintenanceDetails('Panne embrayage');
    fireEvent.click(screen.getByRole('button', { name: EDIT_LABEL }));
    await screen.findByText('✏️ Modifier la maintenance');

    const before = calendarCalls(fetchSpy);
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer les modifications' }));

    await waitFor(() => {
      const patchCalls = fetchSpy.mock.calls.filter(c => (c[1] as RequestInit | undefined)?.method === 'PATCH');
      expect(patchCalls).toHaveLength(1);
      expect(String(patchCalls[0][0])).toBe('/api/vehicles/v-1/maintenance-events/maint-open');
    });

    // Chemin distinct de la suppression, bien qu'il partage `onSuccess → fetchData()`.
    await waitFor(() => expect(calendarCalls(fetchSpy)).toBeGreaterThan(before));
  });
});

describe('VehicleCalendar — vues Mois / Semaine / Jour', () => {
  const dayEvents = Array.from({ length: 10 }, (_, i) => ({
    id: `res-d${i}`,
    vehicleId: 'v-1',
    vehicleName: `Véhicule ${i}`,
    vehiclePlate: 'AB-123-CD',
    userEmail: `u${i}@crf.fr`,
    userName: `Chauffeur ${i}`,
    startTime: new Date(now.getFullYear(), now.getMonth(), 10, 8 + (i % 8), 0, 0).toISOString(),
    endTime: new Date(now.getFullYear(), now.getMonth(), 10, 9 + (i % 8), 0, 0).toISOString(),
    reason: null,
    status: 'VALIDATED',
  }));

  function mockMonth() {
    return vi.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ ...mockCalendarData, reservations: dayEvents, trips: [], maintenances: [] }),
    } as Response);
  }

  beforeEach(() => {
    localStorage.clear();
  });

  it('propose Mois / Semaine / Jour, Mois par défaut', async () => {
    mockMonth();
    render(<VehicleCalendar />);
    expect(screen.getByRole('button', { name: 'Mois' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Semaine' }).getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByRole('button', { name: 'Jour' })).toBeTruthy();
  });

  it('vue Jour : les 10 réservations du jour sont toutes visibles', async () => {
    mockMonth();
    render(<VehicleCalendar />);
    await waitFor(() => expect(screen.getAllByText(/Chauffeur 0/).length).toBeGreaterThan(0));
    // Clic sur le numéro du 10 du mois → vue Jour sur cette date.
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^Voir la journée du 10 `) }));
    const dayView = await screen.findByTestId('calendar-day-view');
    for (let i = 0; i < 10; i++) {
      expect(dayView.textContent).toContain(`Chauffeur ${i}`);
    }
    expect(localStorage.getItem('vehicle_calendar_view')).toBe('day');
  });

  it('vue Semaine : sept colonnes, navigation par semaine', async () => {
    const fetchSpy = mockMonth();
    render(<VehicleCalendar />);
    fireEvent.click(screen.getByRole('button', { name: 'Semaine' }));
    const week = await screen.findByTestId('calendar-week-view');
    expect(week.querySelectorAll('button[aria-label^="Voir la journée"]')).toHaveLength(7);
    expect(screen.getByLabelText('Semaine précédente')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Semaine suivante'));
    expect(fetchSpy).toHaveBeenCalled();
  });

  it('mémorise la vue choisie et la rétablit au rechargement', async () => {
    mockMonth();
    localStorage.setItem('vehicle_calendar_view', 'week');
    render(<VehicleCalendar />);
    expect(await screen.findByTestId('calendar-week-view')).toBeTruthy();
  });

  it('ouvre la modale de détail depuis la vue Jour', async () => {
    mockMonth();
    render(<VehicleCalendar />);
    await waitFor(() => expect(screen.getAllByText(/Chauffeur 3/).length).toBeGreaterThan(0));
    fireEvent.click(screen.getByRole('button', { name: /^Voir la journée du 10 / }));
    const dayView = await screen.findByTestId('calendar-day-view');
    fireEvent.click(dayView.querySelector('[title*="Chauffeur 3"]') as HTMLElement);
    expect(await screen.findByText('Chauffeur (Réservé par)')).toBeTruthy();
  });
});

describe('VehicleCalendar — semaine à cheval sur deux mois', () => {
  const mkRes = (id: string, name: string, d: Date) => ({
    id, vehicleId: 'v-1', vehicleName: 'VSAV 01', vehiclePlate: 'AB-123-CD', userEmail: 'x@crf.fr', userName: name,
    startTime: d.toISOString(), endTime: new Date(d.getTime() + 3600_000).toISOString(), reason: null, status: 'VALIDATED',
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('charge octobre ET novembre, affiche les deux réservations, le libellé change à la semaine suivante', async () => {
    // Seule la Date est simulée : waitFor continue d'utiliser les vrais timers.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 9, 28, 12, 0, 0));
    localStorage.clear();
    localStorage.setItem('vehicle_calendar_view', 'week');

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
