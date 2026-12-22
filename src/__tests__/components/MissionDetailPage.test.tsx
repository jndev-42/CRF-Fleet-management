/**
 * Tests composants — affichage multi-véhicules / multi-chauffeurs sur la fiche détail
 * (`/missions/[id]`) et affichage conditionnel des étapes Matériel / Oxygène dans `MissionWizard`.
 */
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const push = vi.fn();
vi.mock('next/navigation', () => ({
    useRouter: vi.fn(() => ({ push })),
    useParams: vi.fn(() => ({ id: 'r1' })),
    usePathname: vi.fn(() => '/missions/new'),
}));
vi.mock('next-auth/react', () => ({
    useSession: vi.fn(() => ({
        status: 'authenticated',
        data: { user: { id: 'me', roles: ['ADMIN'], ulId: 'ul-18' } },
    })),
}));

import MissionDetailPage from '@/app/missions/[id]/page';
import MissionWizard from '@/components/missions/MissionWizard';

function baseDetail(overrides: Record<string, unknown> = {}) {
    return {
        id: 'r1',
        submitted_by: 'me',
        submitted_at: '2026-12-21T10:00:00Z',
        submitter_name: 'Moi',
        submitter_email: 'me@test.com',
        mission_type: 'RESEAU',
        mission_name: 'Mission Test',
        mission_date: '2026-12-21',
        location: 'Paris',
        volunteers: 'Jean',
        pegass_ok: true,
        vehicle_id: null,
        vehicle_name: null,
        vehicle_type: null,
        driver_id: null,
        driver_name: null,
        driver_email: null,
        vehicles: [],
        drivers: [],
        victim_count: 0,
        presence_ul: null,
        team_dynamics: null,
        all_found_place: null,
        member_difficulties: null,
        free_comment: null,
        mission_comment: null,
        had_acr: false,
        had_hemorrhage: false,
        had_complex_care: false,
        needs_followup: false,
        volunteer_accident: false,
        volunteer_accident_details: null,
        drive_folder_id: null,
        signed_report_drive_id: null,
        ulName: 'Paris 18',
        dtCode: null,
        supplies: {},
        interventions: { mode: {}, nature: {} },
        can_edit: false,
        edits: [],
        ...overrides,
    };
}

beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
});

describe('MissionDetailPage — affichage Véhicule(s) et Chauffeur(s)', () => {
    it('masque les lignes Véhicule et Chauffeur quand aucun élément n\'est renseigné', async () => {
        vi.spyOn(global, 'fetch').mockResolvedValue(new Response(JSON.stringify(baseDetail()), { status: 200 }));
        render(<MissionDetailPage />);
        await screen.findByText('Informations mission');
        expect(screen.queryByText(/^Véhicule/)).toBeNull();
        expect(screen.queryByText(/^Chauffeur/)).toBeNull();
    });

    it('affiche au singulier pour 1 véhicule et 1 chauffeur', async () => {
        vi.spyOn(global, 'fetch').mockResolvedValue(new Response(JSON.stringify(baseDetail({
            vehicles: [{ id: 'v1', name: 'VPSP 18-01', type: 'VPSP' }],
            drivers: [{ id: 'u1', name: 'Alice', email: 'a@test.com' }],
        })), { status: 200 }));
        render(<MissionDetailPage />);
        await screen.findByText('Informations mission');
        expect(screen.getByText('Véhicule')).toBeTruthy();
        expect(screen.getByText('VPSP 18-01')).toBeTruthy();
        expect(screen.getByText('Chauffeur')).toBeTruthy();
        expect(screen.getByText('Alice')).toBeTruthy();
    });

    it('affiche au pluriel à partir de 2 véhicules et 2 chauffeurs', async () => {
        vi.spyOn(global, 'fetch').mockResolvedValue(new Response(JSON.stringify(baseDetail({
            vehicles: [
                { id: 'v1', name: 'VPSP 18-01', type: 'VPSP' },
                { id: 'EXTERNAL_VL', name: 'VL extérieure', type: 'VL' },
            ],
            drivers: [
                { id: 'u1', name: 'Alice', email: 'a@test.com' },
                { id: 'u2', name: 'Bruno', email: 'b@test.com' },
            ],
        })), { status: 200 }));
        render(<MissionDetailPage />);
        await screen.findByText('Informations mission');
        expect(screen.getByText('Véhicules')).toBeTruthy();
        expect(screen.getByText('VPSP 18-01, VL extérieure')).toBeTruthy();
        expect(screen.getByText('Chauffeurs')).toBeTruthy();
        expect(screen.getByText('Alice, Bruno')).toBeTruthy();
    });
});

describe('MissionWizard — étapes Matériel et Oxygène selon véhicules externes', () => {
    it('masque Matériel et Oxygène uniquement quand tous les véhicules sélectionnés sont externes', async () => {
        vi.spyOn(global, 'fetch').mockImplementation((input: string | URL | Request) => {
            const url = String(input);
            if (url === '/api/vehicles') {
                return Promise.resolve(new Response(JSON.stringify([{ id: 'v1', name: 'VL 18', type: 'VL' }]), { status: 200 }));
            }
            if (url === '/api/missions/drivers') {
                return Promise.resolve(new Response(JSON.stringify({ users: [] }), { status: 200 }));
            }
            return Promise.resolve(new Response(JSON.stringify({ uls: [] }), { status: 200 }));
        });

        render(<MissionWizard lockedUlId="ul-18" lockedUlName="Paris 18" onSuccess={vi.fn()} />);

        // Étape 1 : Général → remplir pour avancer à l'étape Équipage
        fireEvent.change(screen.getByLabelText(/Nom de la mission/i), { target: { value: 'Poste' } });
        fireEvent.change(screen.getByLabelText(/Lieu/i), { target: { value: 'Paris' } });
        fireEvent.click(screen.getByRole('button', { name: 'Suivant' }));

        await waitFor(() => expect(screen.getByLabelText('Véhicules utilisés')).toBeTruthy());
        // 0 véhicule → Matériel et Oxygène présents
        expect(screen.getByText(/Étape 3 : Matériel/)).toBeTruthy();
        expect(screen.getByText(/Étape 4 : Oxygène/)).toBeTruthy();

        // Ajout d'un véhicule externe seul → Matériel et Oxygène masqués
        fireEvent.change(screen.getByLabelText('Véhicules utilisés'), { target: { value: 'EXTERNAL_VL' } });
        expect(screen.queryByText(/Matériel/)).toBeNull();
        expect(screen.queryByText(/Oxygène/)).toBeNull();

        // Ajout d'un 2e véhicule externe → toujours masqués
        fireEvent.change(screen.getByLabelText('Véhicules utilisés'), { target: { value: 'EXTERNAL_VPSP' } });
        expect(screen.queryByText(/Matériel/)).toBeNull();

        // Ajout d'un véhicule interne (mixte) → Matériel et Oxygène réapparaissent
        fireEvent.change(screen.getByLabelText('Véhicules utilisés'), { target: { value: 'v1' } });
        expect(screen.getByText(/Matériel/)).toBeTruthy();
        expect(screen.getByText(/Oxygène/)).toBeTruthy();
    });
});
