import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
const sessionMock = vi.hoisted(() => ({ ulId: undefined as string | undefined }));
vi.mock('next-auth/react', () => ({
    useSession: () => ({ data: sessionMock.ulId ? { user: { ulId: sessionMock.ulId } } : null, status: 'authenticated' }),
}));

import Step2Vehicle from '@/components/missions/steps/Step2Vehicle';
import type { MissionFormData } from '@/components/missions/MissionWizard';

const baseData: MissionFormData = {
    selected_ul_id: 'ul-paris-18', selected_dt_code: null,
    mission_type: 'DPS', mission_name: '', mission_date: '2026-01-01', location: '',
    volunteers: '', pegass_ok: true, vehicle_ids: [], driver_ids: [], victim_count: 0,
    presence_ul: null, team_dynamics: null, all_found_place: null, member_difficulties: null,
    free_comment: null, mission_comment: null, had_acr: false, had_hemorrhage: false, had_complex_care: false, needs_followup: false, volunteer_accident: false, volunteer_accident_details: '',
    intervention_types: {}, intervention_natures: {},
    start_time: '', end_time: '', arrival_time: '', departure_time: '', mission_lead_name: '', mission_lead_phone: '',
    crf_observations: '', organizer_observations: '', organizer_name: '', organizer_function: '', signed_report_mode: 'PHOTO',
};

const vehicles = [
    { id: 'VL001', name: 'VL186', type: 'VL' },
    { id: 'VPSP001', name: 'VPSP-1', type: 'VPSP' },
    { id: 'VPSP002', name: 'VPSP-2', type: 'VPSP' },
];
const drivers = [
    { id: 'u1', name: 'Jean Dupont', email: 'jean@test.com', roles: ['CHVL'] },
    { id: 'u2', name: 'Marie Curie', email: 'marie@test.com', roles: ['CHVPSP'] },
    { id: 'u3', name: 'Paul Martin', email: 'paul@test.com', roles: ['CHVPSP'] },
];

function mockFetch() {
    return vi.spyOn(global, 'fetch').mockImplementation((input: string | URL | Request) => {
        const url = String(input);
        if (url === '/api/vehicles') return Promise.resolve(new Response(JSON.stringify(vehicles), { status: 200 }));
        if (url.endsWith('/vehicles')) return Promise.resolve(new Response(JSON.stringify({ vehicles }), { status: 200 }));
        if (url.endsWith('/drivers')) return Promise.resolve(new Response(JSON.stringify({ users: drivers }), { status: 200 }));
        return Promise.resolve(new Response('{}', { status: 200 }));
    });
}

/** Ouvre la liste déroulante du chauffeur (UserCombobox). */
function openDriverList() {
    fireEvent.click(document.querySelector('[aria-haspopup="listbox"]') as HTMLElement);
}

beforeEach(() => {
    vi.restoreAllMocks();
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe('Step2Vehicle', () => {
    it('charge et affiche les véhicules et chauffeurs disponibles', async () => {
        mockFetch();
        render(<Step2Vehicle data={baseData} onChange={vi.fn()} />);
        await waitFor(() => expect(screen.getByText('VL186 (VL)')).toBeTruthy());
        openDriverList();
        expect(screen.getByText('Jean Dupont')).toBeTruthy();
    });

    it('lit les chauffeurs via /api/missions/drivers par défaut, jamais via GET /api/users (réservé aux gestionnaires)', async () => {
        const fetchSpy = mockFetch();
        render(<Step2Vehicle data={baseData} onChange={vi.fn()} />);
        await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(2));
        const urls = fetchSpy.mock.calls.map(([input]) => String(input));
        expect(urls).toEqual(expect.arrayContaining(['/api/vehicles', '/api/missions/drivers']));
        expect(urls.some(u => u.startsWith('/api/users'))).toBe(false);
    });

    it("utilise les routes fournies (variante QR d'UL : véhicules de l'UL du QR)", async () => {
        const fetchSpy = mockFetch();
        render(<Step2Vehicle data={baseData} onChange={vi.fn()} endpoints={{ vehicles: '/api/qr-ul/tok/vehicles', drivers: '/api/qr-ul/tok/drivers' }} />);
        await waitFor(() => expect(screen.getByText('VL186 (VL)')).toBeTruthy());
        openDriverList();
        expect(screen.getByText('Jean Dupont')).toBeTruthy();
        const urls = fetchSpy.mock.calls.map(([input]) => String(input));
        expect(urls).toEqual(['/api/qr-ul/tok/vehicles', '/api/qr-ul/tok/drivers']);
    });

    it('ajoute plusieurs véhicules et chauffeurs, interdit les doublons et permet le retrait individuel', async () => {
        mockFetch();
        const onChange = vi.fn();
        const { rerender } = render(<Step2Vehicle data={baseData} onChange={onChange} />);
        await waitFor(() => screen.getByText('VL186 (VL)'));

        fireEvent.change(screen.getByLabelText('Véhicules utilisés'), { target: { value: 'VL001' } });
        expect(onChange).toHaveBeenCalledWith({ vehicle_ids: ['VL001'] });

        const withTwoVehicles = { ...baseData, vehicle_ids: ['VL001', 'EXTERNAL_VL'], driver_ids: ['u1', 'u2'] };
        rerender(<Step2Vehicle data={withTwoVehicles} onChange={onChange} />);

        // Déjà sélectionnés : absents des options pour empêcher tout doublon (y compris externe).
        expect(screen.queryByRole('option', { name: 'VL186 (VL)' })).toBeNull();
        expect(screen.queryByRole('option', { name: 'VL extérieure' })).toBeNull();
        openDriverList();
        expect(screen.queryByRole('option', { name: 'Jean Dupont' })).toBeNull();
        expect(screen.queryByRole('option', { name: 'Marie Curie' })).toBeNull();
        expect(screen.getByRole('option', { name: 'Paul Martin' })).toBeTruthy();

        // Retrait individuel d'un véhicule sans effacer l'autre
        fireEvent.click(screen.getByRole('button', { name: 'Retirer VL186 (VL)' }));
        expect(onChange).toHaveBeenCalledWith({ vehicle_ids: ['EXTERNAL_VL'] });

        // Retrait individuel d'un chauffeur sans effacer l'autre
        fireEvent.click(screen.getByRole('button', { name: 'Retirer Jean Dupont' }));
        expect(onChange).toHaveBeenCalledWith({ driver_ids: ['u2'] });
    });

    it('règle VPSP : tous VPSP filtre sur CHVPSP et retire les chauffeurs non-CHVPSP connus', async () => {
        mockFetch();
        const onChange = vi.fn();
        render(
            <Step2Vehicle
                data={{ ...baseData, vehicle_ids: [], driver_ids: ['u1', 'u2'] }}
                onChange={onChange}
            />,
        );
        await waitFor(() => expect(screen.getByText('VPSP-1 (VPSP)')).toBeTruthy());

        // Sélection d'un VPSP alors que u1 (CHVL) et u2 (CHVPSP) sont sélectionnés → u1 retiré, u2 conservé.
        fireEvent.change(screen.getByLabelText('Véhicules utilisés'), { target: { value: 'VPSP001' } });
        expect(onChange).toHaveBeenCalledWith({ vehicle_ids: ['VPSP001'], driver_ids: ['u2'] });
    });

    it('règle VPSP : tous VPSP filtre la liste, puis l\'ajout d\'une VL ou le retrait de tous les véhicules rouvre tous les chauffeurs', async () => {
        mockFetch();
        const { rerender } = render(
            <Step2Vehicle data={{ ...baseData, vehicle_ids: ['VPSP001', 'EXTERNAL_VPSP'] }} onChange={vi.fn()} />,
        );
        await waitFor(() => expect(screen.getByText('VL186 (VL)')).toBeTruthy());
        openDriverList();
        expect(screen.getByText('Marie Curie')).toBeTruthy();
        expect(screen.queryByText('Jean Dupont')).toBeNull();

        // Mixte VPSP + VL → tous les chauffeurs proposables
        rerender(<Step2Vehicle data={{ ...baseData, vehicle_ids: ['VPSP001', 'VL001'] }} onChange={vi.fn()} />);
        expect(screen.getByText('Jean Dupont')).toBeTruthy();

        // Aucun véhicule → tous les chauffeurs proposables
        rerender(<Step2Vehicle data={{ ...baseData, vehicle_ids: [] }} onChange={vi.fn()} />);
        expect(screen.getByText('Jean Dupont')).toBeTruthy();
    });

    it('bascule Pegass à jour', () => {
        mockFetch();
        const onChange = vi.fn();
        render(<Step2Vehicle data={baseData} onChange={onChange} />);
        fireEvent.click(screen.getByRole('button', { name: 'Non' }));
        expect(onChange).toHaveBeenCalledWith({ pegass_ok: false });
    });

    it('indique que les bénévoles sont requis si Pegass n\'est pas à jour', () => {
        mockFetch();
        render(<Step2Vehicle data={{ ...baseData, pegass_ok: false }} onChange={vi.fn()} />);
        expect(screen.getByText('Requis car inscriptions Pegass non à jour.')).toBeTruthy();
    });

    it('affiche l\'option "Moi" pour l\'utilisateur courant si non-VPSP et la masque si tous VPSP sans CHVPSP', async () => {
        mockFetch();
        const { rerender } = render(
            <Step2Vehicle data={baseData} onChange={vi.fn()} currentUserId="u1" currentUserName="Jean Dupont" />,
        );
        await waitFor(() => expect(fetch).toHaveBeenCalled());
        openDriverList();
        await waitFor(() => expect(screen.getByText('Moi (Jean Dupont)')).toBeTruthy());

        rerender(
            <Step2Vehicle data={{ ...baseData, vehicle_ids: ['VPSP001'] }} onChange={vi.fn()} currentUserId="u1" currentUserName="Jean Dupont" />,
        );
        expect(screen.queryByText('Moi (Jean Dupont)')).toBeNull();
    });

    it('en édition tous VPSP, ne réinjecte pas un chauffeur stored présent dans drivers ou currentUserId sans CHVPSP mais conserve un chauffeur hors liste', async () => {
        mockFetch();
        render(
            <Step2Vehicle
                data={{ ...baseData, vehicle_ids: ['VPSP001'], driver_ids: [] }}
                onChange={vi.fn()}
                currentUserId="u-self-non-vpsp"
                currentUserName="Moi Non VPSP"
                stored={{
                    drivers: [
                        { id: 'u1', name: 'Jean Dupont' },
                        { id: 'u-self-non-vpsp', name: 'Moi Non VPSP' },
                        { id: 'u-hors-ul', name: 'Ancien Chauffeur' },
                    ],
                }}
            />,
        );
        await waitFor(() => expect(screen.getByText('VL186 (VL)')).toBeTruthy());
        openDriverList();
        expect(screen.queryByRole('option', { name: 'Jean Dupont' })).toBeNull();
        expect(screen.queryByRole('option', { name: /Moi Non VPSP/ })).toBeNull();
        expect(screen.getByRole('option', { name: 'Marie Curie' })).toBeTruthy();
        expect(screen.getByRole('option', { name: 'Ancien Chauffeur' })).toBeTruthy();
    });

    it('« Moi » reste proposé sous « Mon UL » pour un utilisateur courant absent des chauffeurs', async () => {
        sessionMock.ulId = 'ul-a';
        try {
            mockFetch();
            render(<Step2Vehicle data={baseData} onChange={vi.fn()} currentUserId="u-admin" currentUserName="Admin" />);
            await waitFor(() => expect(fetch).toHaveBeenCalled());
            openDriverList();
            fireEvent.click(screen.getByRole('button', { name: 'Mon UL' }));
            expect(screen.getByRole('option', { name: 'Moi (Admin)' })).toBeTruthy();
        } finally {
            sessionMock.ulId = undefined;
        }
    });
});
