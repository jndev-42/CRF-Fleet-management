import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('next-auth/react', () => ({
    useSession: vi.fn(() => ({ data: { user: { id: 'admin-1', email: 'admin@test.com', roles: ['SUPER_ADMIN'], ulId: 'ul-paris-18' } }, status: 'authenticated', update: vi.fn() })),
}));

import UsersTab from '@/components/admin/UsersTab';
import type { User } from '@/components/admin/types';

const users: User[] = [
    { id: 'user-1', email: 'jean@test.com', name: 'Jean Dupont', createdAt: '2026-01-01', roles: ['CHVL'], papiers_valides: 0, last_validation: null, start_date_invalidation_process: null, validated_by: null },
    { id: 'user-2', email: 'marie@test.com', name: 'Marie Martin', createdAt: '2026-01-01', roles: ['ADMIN'], papiers_valides: 1, last_validation: null, start_date_invalidation_process: null, validated_by: null },
];

function mockFetch(handler: (input: string | URL | Request, init?: RequestInit) => Promise<Response> = async () => new Response(JSON.stringify({ uls: [] }), { status: 200 })) {
    const mock = vi.fn().mockImplementation(handler);
    vi.spyOn(global, 'fetch').mockImplementation(mock as typeof fetch);
    return mock;
}

function baseProps(overrides: Partial<Parameters<typeof UsersTab>[0]> = {}) {
    return {
        users,
        availableRoles: ['CHVL', 'ADMIN'],
        isAdmin: true,
        onValidatePapers: vi.fn().mockResolvedValue(undefined),
        onRevokePapers: vi.fn().mockResolvedValue(undefined),
        onCreateUser: vi.fn().mockResolvedValue(undefined),
        onDeleteUser: vi.fn().mockResolvedValue(undefined),
        showToast: vi.fn(),
        ...overrides,
    };
}

beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe('UsersTab', () => {
    it('affiche tous les utilisateurs de la page courante', () => {
        mockFetch();
        render(<UsersTab {...baseProps()} />);
        expect(screen.getByText('jean@test.com')).toBeTruthy();
        expect(screen.getByText('marie@test.com')).toBeTruthy();
    });

    it('filtre les utilisateurs par recherche', () => {
        mockFetch();
        render(<UsersTab {...baseProps()} />);
        fireEvent.change(screen.getByPlaceholderText('Rechercher par nom ou email...'), { target: { value: 'marie' } });
        expect(screen.queryByText('jean@test.com')).toBeNull();
        expect(screen.getByText('marie@test.com')).toBeTruthy();
    });

    it('ouvre AddUserModal via le bouton "Ajouter un utilisateur"', () => {
        mockFetch();
        render(<UsersTab {...baseProps()} />);
        fireEvent.click(screen.getByRole('button', { name: /Ajouter un utilisateur/ }));
        expect(screen.getByRole('heading', { name: 'Ajouter un utilisateur' })).toBeTruthy();
    });

    it('masque le bouton d\'ajout pour un non-admin', () => {
        mockFetch();
        render(<UsersTab {...baseProps({ isAdmin: false })} />);
        expect(screen.queryByRole('button', { name: /Ajouter un utilisateur/ })).toBeNull();
    });

    it('crée un utilisateur via la modale et affiche un toast de succès', async () => {
        mockFetch();
        const onCreateUser = vi.fn().mockResolvedValue(undefined);
        const showToast = vi.fn();
        render(<UsersTab {...baseProps({ onCreateUser, showToast })} />);

        fireEvent.click(screen.getByRole('button', { name: /Ajouter un utilisateur/ }));
        fireEvent.change(screen.getByPlaceholderText('prenom.nom@croix-rouge.fr'), { target: { value: 'nouveau@croix-rouge.fr' } });
        fireEvent.change(screen.getByPlaceholderText('Prénom NOM'), { target: { value: 'Nouveau User' } });
        fireEvent.click(screen.getByRole('button', { name: /Créer l'utilisateur/ }));

        await waitFor(() => {
            expect(onCreateUser).toHaveBeenCalledWith('nouveau@croix-rouge.fr', 'Nouveau User', [], null);
            expect(showToast).toHaveBeenCalledWith('Utilisateur nouveau@croix-rouge.fr ajouté avec succès !');
        });
        expect(screen.queryByRole('heading', { name: 'Ajouter un utilisateur' })).toBeNull();
    });

    it('supprime un utilisateur via DeleteUserModal après confirmation', async () => {
        mockFetch();
        const onDeleteUser = vi.fn().mockResolvedValue(undefined);
        const showToast = vi.fn();
        render(<UsersTab {...baseProps({ onDeleteUser, showToast })} />);

        const deleteButtons = screen.getAllByRole('button', { name: /^Supprimer / });
        fireEvent.click(deleteButtons[0]);

        const confirmButton = await screen.findByRole('button', { name: 'Supprimer définitivement' });
        fireEvent.click(confirmButton);

        await waitFor(() => {
            expect(onDeleteUser).toHaveBeenCalledWith('jean@test.com');
            expect(showToast).toHaveBeenCalledWith('Utilisateur jean@test.com supprimé');
        });
    });

    it('affiche un toast d\'erreur si la création échoue', async () => {
        mockFetch();
        const onCreateUser = vi.fn().mockRejectedValue(new Error('Email déjà utilisé'));
        const showToast = vi.fn();
        render(<UsersTab {...baseProps({ onCreateUser, showToast })} />);

        fireEvent.click(screen.getByRole('button', { name: /Ajouter un utilisateur/ }));
        fireEvent.change(screen.getByPlaceholderText('prenom.nom@croix-rouge.fr'), { target: { value: 'dup@croix-rouge.fr' } });
        fireEvent.change(screen.getByPlaceholderText('Prénom NOM'), { target: { value: 'Dup User' } });
        fireEvent.click(screen.getByRole('button', { name: /Créer l'utilisateur/ }));

        await waitFor(() => {
            expect(showToast).toHaveBeenCalledWith('Email déjà utilisé', 'error');
        });
    });
});

describe('UsersTab — filtre par UL', () => {
    const account = (id: string, homeUlId: string | null, ulIds: string[]): User =>
        ({ ...users[0], id, email: `${id}@test.com`, name: id, papiers_valides: 1, homeUlId, ulIds });
    const mine = account('mienne', 'ul-1', ['ul-1']);
    const secondary = account('secondaire', 'ul-2', ['ul-2', 'ul-1']);
    const orphan = account('orphelin', null, []);
    const secondaryOnly = account('sans-rattachement', null, ['ul-2']);
    const all = [mine, secondary, orphan, secondaryOnly];
    const shown = () => all.filter(u => screen.queryByText(u.email)).map(u => u.id);
    const pick = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

    it('tous par défaut, puis mon UL (rattachement), puis sans UL', () => {
        mockFetch();
        render(<UsersTab {...baseProps({ users: all, activeUlId: 'ul-1' })} />);
        expect(shown()).toHaveLength(4);
        expect(screen.getByRole('button', { name: 'Tous les utilisateurs' }).getAttribute('aria-pressed')).toBe('true');
        pick('Seulement mon UL');
        expect(shown()).toEqual(['mienne']);
        pick('Utilisateurs sans UL');
        expect(shown()).toEqual(['orphelin']);
        pick('Tous les utilisateurs');
        expect(shown()).toHaveLength(4);
    });

    it.each([undefined, 'default'])('UL active « %s » : « Seulement mon UL » n\'est pas proposé', ulId => {
        mockFetch();
        render(<UsersTab {...baseProps({ users: all, activeUlId: ulId })} />);
        expect(screen.queryByRole('button', { name: 'Seulement mon UL' })).toBeNull();
        expect(screen.getByRole('button', { name: 'Utilisateurs sans UL' })).toBeTruthy();
    });

    it('se combine avec la recherche et ramène à la page 1', () => {
        mockFetch();
        const many = Array.from({ length: 8 }, (_, i) => account(`m${i}`, 'ul-1', ['ul-1']));
        render(<UsersTab {...baseProps({ users: [...many, orphan], activeUlId: 'ul-1' })} />);
        fireEvent.click(screen.getByRole('button', { name: 'Suivant' }));
        expect(screen.getByText('Page 2 sur 2')).toBeTruthy();
        pick('Seulement mon UL');
        expect(screen.getByText('Page 1 sur 2')).toBeTruthy();
        fireEvent.change(screen.getByPlaceholderText('Rechercher par nom ou email...'), { target: { value: 'orphelin' } });
        expect(screen.getByText('Aucun utilisateur trouvé.')).toBeTruthy();
    });

    it('rattacher le seul compte de la dernière page le retire de « sans UL » et revient à une page existante', async () => {
        mockFetch(async () => new Response(JSON.stringify({ uls: [{ id: 'ul-1', name: 'Paris 1', slug: 'paris-1' }] }), { status: 200 }));
        const onRefreshUsers = vi.fn();
        const orphans = Array.from({ length: 7 }, (_, i) => account(`o${i}`, null, []));
        render(<UsersTab {...baseProps({ users: orphans, activeUlId: 'ul-1', onRefreshUsers })} />);
        await screen.findAllByRole('option', { name: 'Paris 1' });
        pick('Utilisateurs sans UL');
        fireEvent.click(screen.getByRole('button', { name: 'Suivant' }));
        fireEvent.change(screen.getByLabelText('UL de o6@test.com'), { target: { value: 'ul-1' } });
        await waitFor(() => expect(screen.getByText('Page 1 sur 1')).toBeTruthy());
        expect(screen.queryByText('o6@test.com')).toBeNull();
        expect(onRefreshUsers).toHaveBeenCalled();
    });

    it('annulation : proposée aux membres de l\'UL active, sauf soi-même, et confirmée dans une fenêtre', async () => {
        mockFetch();
        const onRevokePapers = vi.fn().mockResolvedValue(undefined);
        const self = account('moi', 'ul-1', ['ul-1']);
        render(<UsersTab {...baseProps({ users: [...all, self], activeUlId: 'ul-1', currentUserId: 'moi', onRevokePapers })} />);
        const buttons = screen.getAllByRole('button', { name: /Annuler la vérification/ });
        expect(buttons.map(b => b.closest('tr')?.cells[0].textContent)).toEqual(['mienne@test.com', 'secondaire@test.com']);

        fireEvent.click(buttons[0]);
        fireEvent.click(screen.getByRole('button', { name: 'Retour' }));
        expect(onRevokePapers).not.toHaveBeenCalled();

        fireEvent.click(buttons[0]);
        const dialog = screen.getByRole('dialog');
        expect(dialog.textContent).toContain('14 jours');
        fireEvent.click(within(dialog).getByRole('button', { name: 'Annuler la vérification' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(onRevokePapers).toHaveBeenCalledExactlyOnceWith('mienne', 'mienne');
    });

    it('un super admin peut annuler partout, sauf pour lui-même', () => {
        mockFetch();
        render(<UsersTab {...baseProps({ users: all, isSuperAdmin: true, currentUserId: 'mienne' })} />);
        expect(screen.getAllByRole('button', { name: /Annuler la vérification/ })).toHaveLength(3);
    });
});
