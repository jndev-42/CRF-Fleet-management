/**
 * Tests RTL — `/vehicles` : vue « Points d'attention » (accès, URL, compteur, états, filtre par UL
 * de la DT, contenu des lignes).
 */
import { useSyncExternalStore } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { AttentionResponse, AttentionVehicle } from '@/lib/fleetTracking/attention';

const state = vi.hoisted(() => ({
    roles: ['RESP_VEHICULE'] as string[],
    activeUL: { id: 'ul-a', name: 'Paris 18', dtId: null } as Record<string, unknown>,
    activeDT: null as Record<string, unknown> | null,
}));
// URL vivante : `replace` met à jour les paramètres et relance le rendu, comme Next.
const nav = vi.hoisted(() => {
    const listeners = new Set<() => void>();
    const store = { params: new URLSearchParams() };
    return {
        store,
        subscribe: (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; },
        go: (url: string) => { store.params = new URLSearchParams(url.split('?')[1] ?? ''); listeners.forEach(l => l()); },
    };
});
const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));

vi.mock('next/navigation', () => ({
    useRouter: () => router,
    usePathname: () => '/vehicles',
    useSearchParams: () => useSyncExternalStore(nav.subscribe, () => nav.store.params),
}));
vi.mock('next-auth/react', () => ({
    useSession: () => ({ data: { user: { email: 'u@test.com', roles: state.roles, ulId: 'ul-a' } }, status: 'authenticated' }),
}));
vi.mock('@/lib/contexts/ULContext', () => ({ useUL: () => ({ activeUL: state.activeUL, activeDT: state.activeDT }) }));
vi.mock('@/app/vehicles/useFleetVehicles', () => ({
    useFleetVehicles: () => ({ vehicles: [], loading: false, error: null, renaultData: {}, hasDtData: true, refetch: vi.fn() }),
}));
vi.mock('@/app/vehicles/useFleetViewPreference', () => ({
    useFleetViewPreference: () => ({ preference: { mode: 'cards', columns: [] }, loaded: true, setMode: vi.fn(), setColumns: vi.fn() }),
}));
vi.mock('@/components/vehicle/VehicleCalendar', () => ({ default: () => <div data-testid="fleet" /> }));
vi.mock('@/components/vehicle/modals/AddVehicleModal', () => ({ default: () => null }));
vi.mock('@/components/fleetTracking/FleetTrackingPanel', () => ({ default: () => <div data-testid="tracking" /> }));
vi.mock('@/app/vehicles/QuickBorrowSection', () => ({ default: () => null }));
vi.mock('@/app/vehicles/QuickReturnSection', () => ({ default: () => null }));
vi.mock('@/app/vehicles/QuickReservationSection', () => ({ default: () => null }));

import VehiclesPage from '@/app/vehicles/page';

const vehicle = (name: string, points: AttentionVehicle['points'], owner: AttentionVehicle['owner'] = null): AttentionVehicle =>
    ({ id: name, name, plate: `P-${name}`, type: 'VL', owner, points });
const unknownCt: AttentionVehicle['points'] = [{ kind: 'UNKNOWN', level: 4, controlType: 'CT', appointmentDate: null }];

const UL_DATA: AttentionResponse = {
    today: '2026-12-23', scope: 'ul', uls: [],
    vehicles: [
        vehicle('75-188', [
            { kind: 'CONTROL', level: 1, controlType: 'REVISION', dueDate: '2026-12-19', daysUntilDue: -4, remainingKm: -40, appointmentDate: '2026-12-28' },
            { kind: 'INCIDENT', level: 2, id: 'i1', type: 'ACCIDENT', at: '2026-12-12T08:00:00.000Z', day: '2026-12-12', dayIsDeclaration: false, location: 'Rue Ordener', dossierStatus: 'OPEN' },
            { kind: 'INCIDENT', level: 2, id: 'i2', type: null, at: '2026-12-11T08:00:00.000Z', day: '2026-12-11', dayIsDeclaration: true, location: null, dossierStatus: 'NEW' },
        ]),
        vehicle('VL 18', unknownCt),
    ],
};
const DT_DATA: AttentionResponse = {
    today: '2026-12-23', scope: 'dt', uls: [{ id: 'ul-b', name: 'Paris 7' }, { id: 'ul-a', name: 'Paris 18' }, { id: 'ul-c', name: 'Paris 20' }],
    vehicles: [
        vehicle('own', unknownCt, { ulId: null, assignedUlId: null }),
        vehicle('assigned', unknownCt, { ulId: null, assignedUlId: 'ul-b' }),
        vehicle('b', unknownCt, { ulId: 'ul-b', assignedUlId: null }),
    ],
};

let respond: () => Promise<Response>;
const json = (body: unknown, status = 200) => async () => new Response(JSON.stringify(body), { status });
const fetchMock = vi.fn(() => respond());

const attentionButton = () => screen.queryByRole('button', { name: /Points d'attention/ });
const titles = () => screen.getAllByRole('heading', { level: 3 }).map(h => h.textContent);
const url = () => nav.store.params.toString();

beforeEach(() => {
    state.roles = ['RESP_VEHICULE'];
    state.activeUL = { id: 'ul-a', name: 'Paris 18', dtId: null };
    state.activeDT = null;
    nav.store.params = new URLSearchParams();
    router.replace.mockReset().mockImplementation((next: string) => nav.go(next));
    respond = json(UL_DATA);
    fetchMock.mockClear();
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('accès', () => {
    it('responsable non chauffeur d\'une UL sans DT : Vue UL et Points d\'attention, sans Vue globale', async () => {
        render(<VehiclesPage />);
        const button = await screen.findByRole('button', { name: "Points d'attention 2 véhicules" });
        expect(button.getAttribute('aria-pressed')).toBe('false');
        expect(screen.getByRole('button', { name: /Vue UL/ }).getAttribute('aria-pressed')).toBe('true');
        expect(screen.queryByRole('button', { name: /Vue globale/ })).toBeNull();
        expect(screen.getByTestId('fleet')).toBeTruthy();
    });

    it.each([['CHVL'], ['CADRE'], ['PRESIDENT']])('%s : page actuelle même avec ?vue=attention, sans appel', role => {
        state.roles = [role];
        nav.store.params = new URLSearchParams('vue=attention&ul=ul-b');
        render(<VehiclesPage />);
        expect(attentionButton()).toBeNull();
        expect(screen.getByTestId('fleet')).toBeTruthy();
        expect(fetchMock).not.toHaveBeenCalled();
    });
});

describe('vue et compteur', () => {
    it('ouvre la vue par l\'URL ; le compteur égale le nombre de véhicules listés', async () => {
        render(<VehiclesPage />);
        fireEvent.click(await screen.findByRole('button', { name: /2 véhicules/ }));
        expect(url()).toBe('vue=attention');
        expect(await screen.findByRole('heading', { level: 2, name: '2 véhicules' })).toBeTruthy();
        expect(titles()).toEqual(['75-188', 'VL 18']);
        expect(screen.queryByTestId('fleet')).toBeNull();
        expect(attentionButton()?.getAttribute('aria-pressed')).toBe('true');
    });

    it('conservée au rechargement ; « Flotte » déjà active ne la quitte pas, « Vue UL » si', async () => {
        nav.store.params = new URLSearchParams('vue=attention');
        render(<VehiclesPage />);
        expect(await screen.findByRole('heading', { level: 3, name: '75-188' })).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: /Flotte/ }));
        expect(url()).toBe('vue=attention');
        fireEvent.click(screen.getByRole('button', { name: /Vue UL/ }));
        expect(url()).toBe('');
        expect(screen.getByTestId('fleet')).toBeTruthy();
    });

    it('suivi technique : groupe de vues masqué, ul retiré, points relus au retour', async () => {
        nav.store.params = new URLSearchParams('vue=attention&ul=ul-b');
        render(<VehiclesPage />);
        await screen.findByRole('heading', { level: 3, name: '75-188' });
        fireEvent.click(screen.getByRole('button', { name: /Suivi technique/ }));
        expect(nav.store.params.has('ul')).toBe(false);
        expect(screen.getByTestId('tracking')).toBeTruthy();
        expect(attentionButton()).toBeNull();
        const before = fetchMock.mock.calls.length;
        fireEvent.click(screen.getByRole('button', { name: /Flotte/ }));
        await waitFor(() => expect(fetchMock.mock.calls.length).toBe(before + 1));
    });

    it('chargement : squelettes, bouton sans nombre', async () => {
        respond = () => new Promise(() => undefined);
        nav.store.params = new URLSearchParams('vue=attention');
        render(<VehiclesPage />);
        expect(screen.getByRole('status', { name: /Chargement des points/ })).toBeTruthy();
        expect(attentionButton()?.textContent).not.toMatch(/\d/);
    });

    it('aucun point : message et compteur 0', async () => {
        respond = json({ ...UL_DATA, vehicles: [] });
        nav.store.params = new URLSearchParams('vue=attention');
        render(<VehiclesPage />);
        expect(await screen.findByText("Aucun point d'attention.")).toBeTruthy();
        expect(screen.getByRole('button', { name: /0 véhicule$/ })).toBeTruthy();
    });

    it.each([
        ['500', () => json({ error: 'Erreur serveur' }, 500)()],
        ['réseau', () => Promise.reject(new Error('offline'))],
    ])('compteur en erreur (%s) : bouton sans nombre, page intacte, aucun message', async (_label, failure) => {
        respond = failure;
        render(<VehiclesPage />);
        await act(async () => { await Promise.resolve(); });
        expect(attentionButton()?.textContent).not.toMatch(/\d/);
        expect(screen.getByTestId('fleet')).toBeTruthy();
        expect(screen.queryByRole('alert')).toBeNull();
    });

    it('vue en erreur : « Réessayer » recharge', async () => {
        respond = json({ error: 'Erreur serveur' }, 500);
        nav.store.params = new URLSearchParams('vue=attention');
        render(<VehiclesPage />);
        const retry = await screen.findByRole('button', { name: 'Réessayer' });
        respond = json(UL_DATA);
        fireEvent.click(retry);
        expect(await screen.findByRole('heading', { level: 3, name: '75-188' })).toBeTruthy();
    });

    it('changement d\'UL active : relit, sans montrer les véhicules de l\'ancienne', async () => {
        nav.store.params = new URLSearchParams('vue=attention');
        const { rerender } = render(<VehiclesPage />);
        await screen.findByRole('heading', { level: 3, name: '75-188' });
        respond = json({ ...UL_DATA, vehicles: [vehicle('75-300', unknownCt)] });
        state.activeUL = { id: 'ul-b', name: 'Paris 7', dtId: null };
        rerender(<VehiclesPage />);
        expect(screen.queryByText('75-188')).toBeNull();
        expect(await screen.findByRole('heading', { level: 3, name: '75-300' })).toBeTruthy();
    });
});

it('contenu des lignes, fiche et rapport PDF', async () => {
    nav.store.params = new URLSearchParams('vue=attention');
    render(<VehiclesPage />);
    await screen.findByRole('heading', { level: 3, name: '75-188' });
    const [late, accident, declared, unknown] = screen.getAllByRole('listitem').map(li => li.textContent);
    expect(late).toMatch(/^DépasséRévision19\/12\/2026 · dépassée de 4 j · 40 km de tropRDV le 28\/12\/2026$/);
    expect(accident).toBe('IncidentAccident12/12/2026 · Rue Ordener · dossier En coursRapport PDF');
    expect(declared).toBe("IncidentNon définidéclaré le 11/12/2026, date de l'incident non renseignée · dossier NouveauRapport PDF");
    expect(unknown).toBe('Date inconnueContrôle techniqueaucune date enregistrée');

    const pdf = screen.getByRole('link', { name: /Rapport PDF : Accident du 12\/12\/2026, 75-188/ });
    expect(pdf.getAttribute('href')).toBe('/api/incidents/i1/pdf');
    expect(pdf.getAttribute('target')).toBe('_blank');
    expect(screen.getByRole('link', { name: 'VL 18' }).getAttribute('href')).toBe('/vehicles/VL%2018');
    expect(screen.queryByLabelText('Unité locale')).toBeNull();
});

describe('DT active', () => {
    beforeEach(() => {
        state.roles = ['DT'];
        state.activeDT = { id: 'dt-75', name: 'DT de Paris' };
        state.activeUL = { id: 'ul-dt', name: 'DT de Paris', dtId: 'dt-75' };
        respond = json(DT_DATA);
        nav.store.params = new URLSearchParams('vue=attention');
    });

    it('trois vues ; chaque véhicule avec son UL ; fiche sans dtView', async () => {
        render(<VehiclesPage />);
        await screen.findByRole('heading', { level: 3, name: 'own' });
        const group = within(screen.getByRole('group', { name: 'Véhicules affichés' }));
        expect(group.getAllByRole('button').map(b => b.textContent)).toEqual([
            '🏢 Véhicules de la DT (DT de Paris)', '🌐 Vue globale', "⚠️ Points d'attention 33 véhicules",
        ]);
        expect(screen.getByText(/attribué à Paris 7/).textContent).toBe('Véhicules de la DT · attribué à Paris 7');
        expect(screen.getByRole('link', { name: 'b' }).getAttribute('href')).toBe('/vehicles/b');
    });

    it('filtre : le nombre en tête suit, pas le compteur du bouton ; porté par l\'URL', async () => {
        render(<VehiclesPage />);
        const select = await screen.findByLabelText('Unité locale') as HTMLSelectElement;
        expect([...select.options].map(o => o.text)).toEqual(['toutes', 'Véhicules de la DT', 'Paris 7', 'Paris 18', 'Paris 20']);
        fireEvent.change(select, { target: { value: 'ul-b' } });
        expect(url()).toBe('vue=attention&ul=ul-b');
        expect(titles()).toEqual(['assigned', 'b']);
        expect(screen.getByRole('status').textContent).toBe('2 véhicules');
        expect(screen.getByRole('button', { name: /3 véhicules/ })).toBeTruthy();
        fireEvent.change(select, { target: { value: 'dt' } });
        expect(titles()).toEqual(['own', 'assigned']);
        fireEvent.change(select, { target: { value: '' } });
        expect(url()).toBe('vue=attention');
    });

    it('UL sans point : message et retour à toutes les UL', async () => {
        nav.store.params = new URLSearchParams('vue=attention&ul=ul-c');
        render(<VehiclesPage />);
        expect(await screen.findByText("Aucun point d'attention pour cette unité locale.")).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Voir toutes les UL' }));
        expect(titles()).toHaveLength(3);
    });

    it('UL inconnue dans l\'URL : filtre ignoré ; Vue globale retire ul', async () => {
        nav.store.params = new URLSearchParams('vue=attention&ul=ul-zzz');
        render(<VehiclesPage />);
        await screen.findByRole('heading', { level: 3, name: 'own' });
        expect(titles()).toHaveLength(3);
        fireEvent.click(screen.getByRole('button', { name: /Vue globale/ }));
        expect(url()).toBe('vue=dt');
    });
});
