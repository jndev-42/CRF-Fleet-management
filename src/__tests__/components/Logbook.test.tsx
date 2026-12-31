/** Page « Carnet de bord » : registre, volet, URL, clavier et téléphone. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { LogbookIncident, LogbookResponse, LogbookTripDetail, LogbookTripRow } from '@/lib/logbook/types';

const nav = vi.hoisted(() => ({ search: '', listeners: new Set<() => void>(), calls: [] as string[] }));
vi.mock('next/navigation', async () => {
  const { useSyncExternalStore, useMemo } = await import('react');
  const go = (mode: string) => (url: string) => {
    nav.calls.push(`${mode} ${url}`);
    nav.search = url.split('?')[1] ?? '';
    nav.listeners.forEach(l => l());
  };
  const router = { push: go('push'), replace: go('replace') };
  return {
    useRouter: () => router,
    usePathname: () => '/vehicles/VL001/carnet',
    useParams: () => ({ id: 'VL001' }),
    useSearchParams: () => {
      const search = useSyncExternalStore(l => { nav.listeners.add(l); return () => nav.listeners.delete(l); }, () => nav.search);
      return useMemo(() => new URLSearchParams(search), [search]);
    },
  };
});
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'authenticated', data: { user: {} } }) }));
vi.mock('@/components/PhotoViewer', () => ({ default: () => <div>visionneuse</div> }));

import LogbookPage from '@/app/vehicles/[id]/carnet/page';

const row = (over: Partial<LogbookTripRow>): LogbookTripRow => ({
  kind: 'trip', id: 't1', checkOutAt: '2026-12-12T06:45:00.000Z', checkInAt: '2026-12-12T18:20:00.000Z',
  driverName: 'Thomas B.', secondDriverName: null, missionType: 'DPS', missionName: null, distanceKm: 42,
  checklist: { checked: 6, total: 7 }, desinfType: 'simple', ...over,
});
const side = { at: null, mileage: null, fuel: null, condition: null, cleanliness: null, parking: null, comments: null, withoutPhoto: false, checklist: null };
const tripDetail = (id: string, over: Partial<LogbookTripDetail> = {}): LogbookTripDetail => ({
  id, driverName: 'Thomas B.', secondDriverName: null, missionType: 'DPS', missionName: `Mission ${id}`, missionLeadName: null,
  fuelLabel: 'Carburant', out: { ...side, at: '2026-12-12T06:45:00.000Z' }, in: { ...side, at: '2026-12-12T18:20:00.000Z' },
  distanceKm: 42, pendingValidation: false, dsaChecked: null, desinfection: null, incidents: [], incidentText: null, photosRef: null, parkingPhoto: null, ...over,
});

const incident = (over: Partial<LogbookIncident>): LogbookIncident => ({
  kind: 'incident', id: 'i1', type: 'ACCIDENT', status: 'SUBMITTED', at: '2026-12-12T15:30:00.000Z', atIsDeclaration: false,
  location: 'Vincennes', authorName: 'Thomas B.', linked: true, gap: { tripId: 't1', relation: 'during', minutes: 0, tripAt: '2026-12-12T06:45:00.000Z' }, ...over,
});

let listBody: LogbookResponse;
let details: Record<string, LogbookTripDetail | number>;
let listStatus: number;
let narrow: boolean;
const requested: string[] = [];

beforeEach(() => {
  nav.search = '';
  nav.calls.length = 0;
  requested.length = 0;
  narrow = false;
  listStatus = 200;
  listBody = {
    vehicle: { id: 'VL001', name: '75-188', plate: 'GA-123-BC', type: 'VPSP', ulName: 'UL Paris 18' },
    entries: [row({ id: 't2', checkOutAt: '2026-12-19T07:10:00.000Z', checkInAt: null, driverName: null, distanceKm: null, checklist: null, desinfType: null }), row({})],
    page: 1, totalPages: 2, empty: false, totals: { trips: 22, incidents: 0, upkeep: 0 },
  };
  details = { t1: tripDetail('t1'), t2: tripDetail('t2') };
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: narrow, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  vi.stubGlobal('scrollTo', vi.fn());
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    requested.push(url);
    const tripId = /\/logbook\/([^?]+)/.exec(url)?.[1];
    const answer = tripId ? details[tripId] : listStatus === 200 ? listBody : listStatus;
    return typeof answer === 'number'
      ? new Response(JSON.stringify({ error: 'Oups' }), { status: answer })
      : new Response(JSON.stringify(answer), { status: 200 });
  }));
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const rows = () => within(screen.getByRole('grid')).getAllByRole('row').slice(1);

describe('Carnet de bord', () => {
  it('affiche le registre et choisit d\'office la ligne la plus récente', async () => {
    render(<LogbookPage />);
    await screen.findByRole('heading', { name: 'Carnet de bord · 75-188' });
    expect(rows()).toHaveLength(2);
    expect(rows()[0].textContent).toContain('En cours');
    expect(rows()[0].textContent).toContain('Conducteur inconnu');
    expect(rows()[1].textContent).toContain('07:45 → 19:20');
    expect(rows()[1].textContent).toContain('6/7');
    expect(rows()[0].getAttribute('aria-selected')).toBe('true');
    expect(await screen.findByText(/Mission t2/)).toBeTruthy();
    expect(screen.getByText('22 sorties')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Retour à la fiche/ }).getAttribute('href')).toBe('/vehicles/75-188');
  });

  it('un clic ouvre le détail et l\'écrit dans l\'URL ; les flèches passent à la ligne voisine', async () => {
    render(<LogbookPage />);
    await screen.findByRole('grid');
    fireEvent.click(rows()[1]);
    expect(await screen.findByText(/Mission t1/)).toBeTruthy();
    expect(nav.search).toBe('ligne=trip%3At1');
    fireEvent.keyDown(rows()[1], { key: 'ArrowUp' });
    expect(document.activeElement).toBe(rows()[0]);
    expect(rows()[0].getAttribute('aria-selected')).toBe('true');
  });

  it('page et ligne sont relues depuis l\'URL ; changer de page oublie la ligne', async () => {
    nav.search = 'page=2&ligne=trip:t1';
    listBody = { ...listBody, page: 2 };
    render(<LogbookPage />);
    expect(await screen.findByText(/Mission t1/)).toBeTruthy();
    expect(requested).toContain('/api/vehicles/VL001/logbook?page=2&filter=all&period=3m');
    fireEvent.click(screen.getByRole('button', { name: 'Page précédente' }));
    expect(nav.search).toBe('');
  });

  it('checklist : points non cochés d\'abord, avec leur nom ; jamais « 0 » sans checklist', async () => {
    details.t2 = tripDetail('t2', { out: { ...side, checklist: [{ id: 'a', label: 'Oxygène', checked: true }, { id: 'b', label: 'Gilets', checked: false }] } });
    render(<LogbookPage />);
    expect(await screen.findByText('Checklist · 1 point non coché')).toBeTruthy();
    expect(screen.getAllByRole('listitem').map(li => li.textContent)).toEqual([
      'Départ : Gilets (non coché)', 'Départ : Oxygène (coché)',
    ]);
    fireEvent.click(rows()[1]);
    expect(await screen.findByText('Pas de checklist enregistrée')).toBeTruthy();
  });

  it('sections vides masquées ; données présentes affichées', async () => {
    details.t1 = tripDetail('t1', {
      out: { ...side, comments: 'RAS', withoutPhoto: true }, desinfection: { type: 'simple', lot: '24-118', responsable: 'Thomas B.' },
      incidentText: 'Pare-chocs', photosRef: 'trip-photos/x', dsaChecked: true, pendingValidation: true,
    });
    render(<LogbookPage />);
    await screen.findByText(/Mission t2/);
    for (const title of ['Désinfection', 'Commentaires', 'Photos', 'Incidents']) expect(screen.queryByRole('heading', { name: title })).toBeNull();
    fireEvent.click(rows()[1]);
    expect(await screen.findByText('Simple · lot 24-118 · par Thomas B.')).toBeTruthy();
    expect(screen.getByText('Départ : RAS')).toBeTruthy();
    expect(screen.getByText('Départ sans photo')).toBeTruthy();
    expect(screen.getByText(/Pare-chocs/)).toBeTruthy();
    expect(screen.getByText('DSA vérifié')).toBeTruthy();
    expect(screen.getAllByText('Vérification…')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Voir les photos' }));
    expect(screen.getByText('visionneuse')).toBeTruthy();
  });

  it('erreur du volet : le registre reste, « Réessayer » recharge', async () => {
    details.t2 = 500;
    render(<LogbookPage />);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Oups');
    expect(rows()).toHaveLength(2);
    details.t2 = tripDetail('t2');
    fireEvent.click(within(alert).getByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByText(/Mission t2/)).toBeTruthy();
  });

  it('véhicule inaccessible et véhicule sans sortie', async () => {
    listStatus = 404;
    const { unmount } = render(<LogbookPage />);
    expect(await screen.findByText('Véhicule non trouvé')).toBeTruthy();
    unmount();
    listStatus = 200;
    listBody = { ...listBody, entries: [], empty: true, totalPages: 1, totals: { trips: 0, incidents: 0, upkeep: 0 } };
    render(<LogbookPage />);
    expect(await screen.findByText('Aucune sortie enregistrée pour ce véhicule.')).toBeTruthy();
    expect(screen.queryByLabelText('Détail de la ligne choisie')).toBeNull();
  });

  it('téléphone : le détail remplace la liste, Échap y revient et rend le focus à la ligne', async () => {
    narrow = true;
    render(<LogbookPage />);
    await screen.findByRole('grid');
    expect(screen.queryByLabelText('Détail de la ligne choisie')).toBeNull();
    fireEvent.click(rows()[1]);
    const pane = await screen.findByLabelText('Détail de la ligne choisie');
    expect(document.activeElement).toBe(pane);
    expect(screen.queryByRole('grid')).toBeNull();
    act(() => { fireEvent.keyDown(window, { key: 'Escape' }); });
    await waitFor(() => expect(document.activeElement).toBe(rows()[1]));
    expect(nav.search).toBe('');
  });

  it('incident lié : sous sa sortie, ouvre le détail de la sortie avec son PDF ; brouillon signalé, sans PDF', async () => {
    const draft = incident({ id: 'i2', type: null, status: 'DRAFT', authorName: null });
    listBody = { ...listBody, entries: [...listBody.entries, incident({}), draft], totals: { trips: 22, incidents: 2, upkeep: 0 } };
    details.t1 = tripDetail('t1', { incidents: [incident({}), draft] });
    render(<LogbookPage />);
    await screen.findByText(/Mission t2/);
    expect(screen.getByText('22 sorties · 2 incidents')).toBeTruthy();
    expect(rows()[2].textContent).toContain('Accident · 12 déc. 2026 à 16:30 · pendant cette sortie');
    expect(rows()[2].querySelector('.lucide-corner-down-right')).toBeTruthy();
    expect(rows()[3].textContent).toContain('Brouillon');
    fireEvent.click(rows()[2]);
    await screen.findByText(/Mission t1/);
    expect(nav.search).toBe('ligne=trip%3At1');
    const pane = within(screen.getByLabelText('Détail de la ligne choisie'));
    expect(pane.getAllByRole('link', { name: 'Rapport PDF' }).map(l => l.getAttribute('href'))).toEqual(['/api/incidents/i1/pdf']);
    expect(pane.getByText('Incident non défini')).toBeTruthy();
    expect(pane.getByText(/une personne inconnue/)).toBeTruthy();
  });

  it('incident non lié : mention écrite, détail propre et sortie la plus proche cliquable', async () => {
    const flash = incident({ id: 'i3', type: 'FLASH', at: '2026-12-14T09:00:00.000Z', atIsDeclaration: true, linked: false, gap: { tripId: 't1', relation: 'after', minutes: 38.7 * 60, tripAt: '2026-12-12T18:20:00.000Z' } });
    listBody = { ...listBody, entries: [listBody.entries[0], flash, listBody.entries[1]] };
    render(<LogbookPage />);
    await screen.findByText(/Mission t2/);
    expect(rows()[1].textContent).toContain('Flash radar · 14 déc. 2026 à 10:00 (date de déclaration) · Non lié · 39 h après le retour du 12 déc.');
    fireEvent.click(rows()[1]);
    const pane = within(screen.getByLabelText('Détail de la ligne choisie'));
    expect(pane.getByRole('heading', { name: 'Flash radar' })).toBeTruthy();
    expect(pane.getByRole('link', { name: 'Rapport PDF' })).toBeTruthy();
    fireEvent.click(pane.getByRole('button', { name: 'Voir cette sortie' }));
    expect(await screen.findByText(/Mission t1/)).toBeTruthy();
  });

  it('entretien et immobilisation : ligne et détail', async () => {
    listBody = {
      ...listBody, totals: { trips: 22, incidents: 0, upkeep: 2 },
      entries: [...listBody.entries,
        { kind: 'immobilisation', id: 'm1', reason: 'Pare-chocs', day: '2026-12-10', endDay: null },
        { kind: 'maintenance', id: 'r1', type: 'CT_REVISION', day: '2026-11-30', mileage: 48160 }],
    };
    render(<LogbookPage />);
    await screen.findByText(/Mission t2/);
    expect(screen.getByText('22 sorties · 2 entretiens')).toBeTruthy();
    expect(rows()[2].textContent).toContain('Immobilisation · depuis le 10 déc. 2026 · en cours · Pare-chocs');
    expect(rows()[3].textContent).toMatch(/Contrôle technique et révision · 30 nov\. 2026 · 48\s160 km/);
    fireEvent.click(rows()[2]);
    const pane = within(screen.getByLabelText('Détail de la ligne choisie'));
    expect(pane.getByRole('heading', { name: 'Immobilisation' })).toBeTruthy();
    expect(pane.getByText('En cours')).toBeTruthy();
    fireEvent.click(rows()[3]);
    expect(within(screen.getByLabelText('Détail de la ligne choisie')).getByText('30 nov. 2026')).toBeTruthy();
  });

  it('période et filtre : dans l\'URL, retour à la page 1, relus au rechargement', async () => {
    nav.search = 'page=2&ligne=trip:t1';
    const { unmount } = render(<LogbookPage />);
    await screen.findByRole('grid');
    expect(screen.getByRole('button', { name: '3 mois' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Avec incident' }));
    expect(nav.search).toBe('afficher=incident');
    fireEvent.click(screen.getByRole('button', { name: '12 mois' }));
    expect(nav.search).toBe('afficher=incident&periode=12m');
    await waitFor(() => expect(requested).toContain('/api/vehicles/VL001/logbook?page=1&filter=incident&period=12m'));
    unmount();
    render(<LogbookPage />);
    await screen.findByRole('grid');
    expect(screen.getByRole('button', { name: '12 mois' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Avec incident' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('dates : désactivent le raccourci ; début après la fin : message, liste conservée, rien demandé', async () => {
    nav.search = 'periode=all';
    render(<LogbookPage />);
    await screen.findByRole('grid');
    fireEvent.change(screen.getByLabelText('au'), { target: { value: '2026-12-15' } });
    expect(nav.search).toBe('au=2026-12-15');
    expect(screen.getByRole('button', { name: 'Tout', pressed: false })).toBeTruthy();
    await waitFor(() => expect(requested).toContain('/api/vehicles/VL001/logbook?page=1&filter=all&to=2026-12-15'));
    const before = requested.filter(u => u.includes('logbook?')).length;
    // Année en cours de frappe : rien ne part.
    fireEvent.change(screen.getByLabelText('du'), { target: { value: '0202-12-20' } });
    expect(nav.search).toBe('au=2026-12-15');
    fireEvent.change(screen.getByLabelText('du'), { target: { value: '2026-12-20' } });
    expect(screen.getByText('La date de début est après la date de fin.')).toBeTruthy();
    expect(rows()).toHaveLength(2);
    expect(requested.filter(u => u.includes('logbook?'))).toHaveLength(before);
  });

  it('rien sur la période : « Tout afficher » lève la période et le filtre', async () => {
    nav.search = 'afficher=check&du=2026-12-01';
    listBody = { ...listBody, entries: [], totalPages: 1, totals: { trips: 0, incidents: 0, upkeep: 0 } };
    render(<LogbookPage />);
    expect(await screen.findByText('Rien sur cette période.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Tout afficher' }));
    expect(nav.search).toBe('periode=all');
  });

  it('erreur du registre au changement de filtre : liste et filtres conservés, « Réessayer »', async () => {
    render(<LogbookPage />);
    await screen.findByText(/Mission t2/);
    listStatus = 500;
    fireEvent.click(screen.getByRole('button', { name: 'Entretien' }));
    const alert = await screen.findByRole('alert');
    expect(rows()).toHaveLength(2);
    listStatus = 200;
    fireEvent.click(within(alert).getByRole('button', { name: 'Réessayer' }));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  });
});
