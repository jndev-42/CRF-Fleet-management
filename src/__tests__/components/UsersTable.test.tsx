import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import UsersTable, { DEFAULT_USERS_PAGE_SIZE, USERS_PAGE_SIZE_OPTIONS } from '@/components/admin/UsersTable';
import type { User, ULEntry } from '@/components/admin/types';

const baseUser: User = {
    id: 'user-1',
    email: 'chauffeur@test.com',
    name: 'Jean Dupont',
    createdAt: '2026-01-01',
    roles: ['CHVL'],
    papiers_valides: 0,
    last_validation: null,
    start_date_invalidation_process: null,
    validated_by: null,
};

const uls: ULEntry[] = [{ id: 'ul-paris-18', name: 'Paris 18', slug: 'paris-18' }];

function baseProps(overrides: Partial<Parameters<typeof UsersTable>[0]> = {}) {
    return {
        users: [baseUser],
        currentPage: 1,
        totalPages: 1,
        rangeStart: 1,
        rangeEnd: 1,
        totalCount: 1,
        pageSize: DEFAULT_USERS_PAGE_SIZE,
        onPageSizeChange: vi.fn(),
        onPageChange: vi.fn(),
        isAdmin: true,
        isReadOnly: false,
        availableULs: uls,
        userULs: {},
        onAssignUL: vi.fn(),
        onValidatePapers: vi.fn(),
        canRevokePapers: () => true,
        onRequestRevokePapers: vi.fn(),
        onManageULs: vi.fn(),
        onRequestDelete: vi.fn(),
        ...overrides,
    };
}

describe('UsersTable', () => {
    it('affiche un message quand la liste est vide', () => {
        render(<UsersTable {...baseProps({ users: [], rangeStart: 0, rangeEnd: 0, totalCount: 0 })} />);
        expect(screen.getByText('Aucun utilisateur trouvé.')).toBeTruthy();
    });

    it('affiche le statut "Non validés" pour un chauffeur sans papiers validés', () => {
        render(<UsersTable {...baseProps()} />);
        expect(screen.getByText(/Non validés/)).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Valider les papiers' })).toBeTruthy();
    });

    it('affiche le statut "Valides" avec la date pour un chauffeur validé', () => {
        const validatedUser = { ...baseUser, papiers_valides: 1, last_validation: '2026-01-15', validated_by: 'admin@test.com' };
        render(<UsersTable {...baseProps({ users: [validatedUser] })} />);
        expect(screen.getByText(/Valides \(15\/01\/2026\)/)).toBeTruthy();
        expect(screen.getByText('par admin@test.com')).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Valider les papiers' })).toBeNull();
    });

    it.each([['ADMIN'], ['RESP_VEHICULE']])('affiche les papiers et la validation pour un %s qui porte aussi CHVL', (role) => {
        const manager = { ...baseUser, roles: [role, 'CHVL'] };
        render(<UsersTable {...baseProps({ users: [manager] })} />);
        expect(screen.getByText(/Non validés/)).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Valider les papiers' })).toBeTruthy();
    });

    it.each([['ADMIN'], ['SUPER_ADMIN'], ['RESP_VEHICULE']])('n\'affiche ni papiers ni bouton pour un %s sans rôle chauffeur', (role) => {
        const manager = { ...baseUser, roles: [role] };
        render(<UsersTable {...baseProps({ users: [manager] })} />);
        expect(screen.queryByText(/Non validés/)).toBeNull();
        expect(screen.queryByRole('button', { name: 'Valider les papiers' })).toBeNull();
    });

    it('n\'affiche pas de statut papiers pour un compte qui n\'emprunte jamais', () => {
        const tresorier = { ...baseUser, roles: ['TRESORIER'] };
        render(<UsersTable {...baseProps({ users: [tresorier] })} />);
        expect(screen.queryByText(/Non validés/)).toBeNull();
        expect(screen.queryByRole('button', { name: 'Valider les papiers' })).toBeNull();
    });

    it('appelle onValidatePapers au clic', () => {
        const onValidatePapers = vi.fn();
        render(<UsersTable {...baseProps({ onValidatePapers })} />);
        fireEvent.click(screen.getByRole('button', { name: 'Valider les papiers' }));
        expect(onValidatePapers).toHaveBeenCalledWith('user-1', 'Jean Dupont');
    });

    describe('annulation de la vérification', () => {
        const name = /Annuler la vérification/;
        const valid = { ...baseUser, papiers_valides: 1 };

        it('demande l\'annulation pour un chauffeur validé, même en lecture seule', () => {
            const onRequestRevokePapers = vi.fn();
            render(<UsersTable {...baseProps({ users: [valid], isAdmin: false, isReadOnly: true, onRequestRevokePapers })} />);
            fireEvent.click(screen.getByRole('button', { name }));
            expect(onRequestRevokePapers).toHaveBeenCalledWith(valid);
        });

        it.each([
            ['papiers non validés', { users: [baseUser] }],
            ['non-chauffeur', { users: [{ ...valid, roles: ['ADMIN'] }] }],
            ['hors de portée', { users: [valid], canRevokePapers: () => false }],
        ])('pas de bouton : %s', (_label, overrides) => {
            render(<UsersTable {...baseProps(overrides)} />);
            expect(screen.queryByRole('button', { name })).toBeNull();
        });
    });

    it('appelle onAssignUL au changement de sélection UL (admin uniquement)', () => {
        const onAssignUL = vi.fn();
        render(<UsersTable {...baseProps({ onAssignUL })} />);
        fireEvent.change(screen.getByLabelText('UL de chauffeur@test.com'), { target: { value: 'ul-paris-18' } });
        expect(onAssignUL).toHaveBeenCalledWith('chauffeur@test.com', 'ul-paris-18');
    });

    it('masque la colonne UL et les actions admin pour un non-admin', () => {
        render(<UsersTable {...baseProps({ isAdmin: false })} />);
        expect(screen.queryByLabelText('UL de chauffeur@test.com')).toBeNull();
        expect(screen.queryByRole('button', { name: /^Supprimer / })).toBeNull();
    });

    it('masque les actions de gestion en lecture seule', () => {
        render(<UsersTable {...baseProps({ isReadOnly: true })} />);
        expect(screen.queryByRole('button', { name: 'Droits UL' })).toBeNull();
        expect(screen.queryByRole('button', { name: /^Supprimer / })).toBeNull();
    });

    it('appelle onRequestDelete au clic sur supprimer', () => {
        const onRequestDelete = vi.fn();
        render(<UsersTable {...baseProps({ onRequestDelete })} />);
        fireEvent.click(screen.getByRole('button', { name: /^Supprimer / }));
        expect(onRequestDelete).toHaveBeenCalledWith('chauffeur@test.com', 'Jean Dupont');
    });

    it('navigue entre les pages via onPageChange', () => {
        const onPageChange = vi.fn();
        render(<UsersTable {...baseProps({ currentPage: 2, totalPages: 3, onPageChange })} />);
        fireEvent.click(screen.getByRole('button', { name: 'Suivant' }));
        expect(onPageChange).toHaveBeenCalledWith(3);
        fireEvent.click(screen.getByRole('button', { name: 'Précédent' }));
        expect(onPageChange).toHaveBeenCalledWith(1);
    });

    it('affiche le bouton incarner uniquement pour le super-compte sur un autre utilisateur', () => {
        const onImpersonate = vi.fn();
        render(<UsersTable {...baseProps({ originalUserEmail: 'jeannoel.durand@croix-rouge.fr', onImpersonate })} />);
        expect(screen.getByTitle('Incarner Jean Dupont')).toBeTruthy();
    });

    describe('sélecteur de taille de page', () => {
        it('propose exactement les options 5, 10, 15, 20 et 50 avec la valeur courante sélectionnée', () => {
            render(<UsersTable {...baseProps({ pageSize: 15 })} />);
            const select = screen.getByLabelText('Lignes par page') as HTMLSelectElement;
            const options = Array.from(select.options).map(option => Number(option.value));
            expect(options).toEqual([...USERS_PAGE_SIZE_OPTIONS]);
            expect(select.value).toBe('15');
        });

        it('appelle onPageSizeChange avec la valeur numérique sélectionnée', () => {
            const onPageSizeChange = vi.fn();
            render(<UsersTable {...baseProps({ pageSize: 10, onPageSizeChange })} />);
            fireEvent.change(screen.getByLabelText('Lignes par page'), { target: { value: '20' } });
            expect(onPageSizeChange).toHaveBeenCalledWith(20);
        });

        it('reste présent et actif en lecture seule et lorsque la liste est vide', () => {
            const onPageSizeChange = vi.fn();
            render(
                <UsersTable
                    {...baseProps({
                        users: [],
                        rangeStart: 0,
                        rangeEnd: 0,
                        totalCount: 0,
                        pageSize: 20,
                        isAdmin: false,
                        isReadOnly: true,
                        onPageSizeChange,
                    })}
                />
            );
            const select = screen.getByLabelText('Lignes par page') as HTMLSelectElement;
            expect(select.disabled).toBe(false);
            expect(select.value).toBe('20');
            fireEvent.change(select, { target: { value: '50' } });
            expect(onPageSizeChange).toHaveBeenCalledWith(50);
        });
    });
});
