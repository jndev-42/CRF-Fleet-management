'use client';

import { CircleCheck, Clock, IdCard, KeyRound, Trash2, Undo2, User as UserIcon } from 'lucide-react';
import StatusBadge from '@/components/ui/StatusBadge';
import type { User, ULEntry } from './types';
import { isDriverRole } from '@/lib/roles';
import styles from './UsersTable.module.css';
import { formatIsoDayFr } from '@/lib/utils/date';
import EmailText from '@/components/ui/EmailText';

export const USERS_PAGE_SIZE_OPTIONS = [5, 10, 15, 20, 50] as const;
export type UsersPageSize = (typeof USERS_PAGE_SIZE_OPTIONS)[number];
export const DEFAULT_USERS_PAGE_SIZE: UsersPageSize = 10;

interface UsersTableProps {
    users: User[];
    currentPage: number;
    totalPages: number;
    rangeStart: number;
    rangeEnd: number;
    totalCount: number;
    pageSize: UsersPageSize;
    onPageSizeChange: (pageSize: UsersPageSize) => void;
    onPageChange: (page: number) => void;
    isAdmin: boolean;
    isReadOnly: boolean;
    availableULs: ULEntry[];
    userULs: Record<string, string>;
    onAssignUL: (email: string, ulId: string) => void;
    originalUserEmail?: string;
    onImpersonate?: (email: string) => Promise<void>;
    onValidatePapers: (userId: string, userName: string | null) => Promise<void>;
    canRevokePapers: (user: User) => boolean;
    onRequestRevokePapers: (user: User) => void;
    onManageULs: (user: User) => void;
    onRequestDelete: (email: string, name: string | null) => void;
}

export default function UsersTable({
    users,
    currentPage,
    totalPages,
    rangeStart,
    rangeEnd,
    totalCount,
    pageSize,
    onPageSizeChange,
    onPageChange,
    isAdmin,
    isReadOnly,
    availableULs,
    userULs,
    onAssignUL,
    originalUserEmail,
    onImpersonate,
    onValidatePapers,
    canRevokePapers,
    onRequestRevokePapers,
    onManageULs,
    onRequestDelete,
}: UsersTableProps) {
    return (
        <div className={styles.cadre}>
            <div className={styles.defile}>
                <table className={styles.table}>
                    <thead>
                        <tr>
                            <th scope="col">Email</th>
                            <th scope="col">Nom</th>
                            {isAdmin && <th scope="col">UL</th>}
                            <th scope="col">Papiers</th>
                            <th scope="col">Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {users.length === 0 ? (
                            <tr>
                                <td colSpan={isAdmin ? 5 : 4} className={styles.vide}>
                                    Aucun utilisateur trouvé.
                                </td>
                            </tr>
                        ) : (
                            users.map(user => {
                                const isDriver = isDriverRole(user.roles);
                                const papersValid = user.papiers_valides === 1;

                                return (
                                    <tr key={user.id}>
                                        <td className={styles.email}><EmailText email={user.email} /></td>
                                        <td className={styles.nom}>{user.name || '—'}</td>
                                        {isAdmin && (
                                            <td>
                                                <select
                                                    value={userULs[user.email] ?? ''}
                                                    onChange={e => onAssignUL(user.email, e.target.value)}
                                                    className={`form-select ${styles.ul}`}
                                                    aria-label={`UL de ${user.email}`}
                                                >
                                                    <option value="">— default —</option>
                                                    {availableULs.map(ul => (
                                                        <option key={ul.id} value={ul.id}>{ul.name}</option>
                                                    ))}
                                                </select>
                                            </td>
                                        )}

                                        <td>
                                            {!isDriver ? (
                                                <span className={styles.sansObjet}>—</span>
                                            ) : papersValid ? (
                                                <div className={styles.papiers}>
                                                    <StatusBadge tone="succes" icon={CircleCheck}>
                                                        {`Valides${user.last_validation ? ` (${formatIsoDayFr(user.last_validation)})` : ''}`}
                                                    </StatusBadge>
                                                    {user.validated_by && (
                                                        <span className={styles.par}>par {user.validated_by}</span>
                                                    )}
                                                </div>
                                            ) : (
                                                <StatusBadge tone="attention" icon={Clock}>
                                                    {`Non validés${user.start_date_invalidation_process ? ` — depuis ${formatIsoDayFr(user.start_date_invalidation_process)}` : ''}`}
                                                </StatusBadge>
                                            )}
                                        </td>
                                        <td>
                                            <div className={styles.actions}>
                                                {originalUserEmail === 'jeannoel.durand@croix-rouge.fr' && user.email !== originalUserEmail && onImpersonate && (
                                                    <button
                                                        className="icon-btn"
                                                        onClick={() => onImpersonate(user.email)}
                                                        title={`Incarner ${user.name || user.email}`}
                                                        aria-label={`Incarner ${user.name || user.email}`}
                                                    >
                                                        <UserIcon size={20} aria-hidden="true" />
                                                    </button>
                                                )}
                                                {isDriver && !papersValid && (
                                                    <button
                                                        className="btn btn-secondary btn-sm"
                                                        onClick={() => onValidatePapers(user.id, user.name)}
                                                        title="Marquer les papiers comme validés"
                                                    >
                                                        <IdCard size={16} aria-hidden="true" />
                                                        Valider les papiers
                                                    </button>
                                                )}
                                                {isDriver && papersValid && canRevokePapers(user) && (
                                                    <button
                                                        className="btn btn-secondary btn-sm"
                                                        onClick={() => onRequestRevokePapers(user)}
                                                        title="Annuler la vérification des papiers"
                                                    >
                                                        <Undo2 size={16} aria-hidden="true" />
                                                        Annuler la vérification
                                                    </button>
                                                )}
                                                {isAdmin && !isReadOnly && (
                                                    <button
                                                        className="btn btn-secondary btn-sm"
                                                        onClick={() => onManageULs(user)}
                                                        title="Gérer les droits sur les autres UL"
                                                    >
                                                        <KeyRound size={16} aria-hidden="true" />
                                                        Droits UL
                                                    </button>
                                                )}
                                                {isAdmin && !isReadOnly && (
                                                    <button
                                                        className={`icon-btn ${styles.supprimer}`}
                                                        onClick={() => onRequestDelete(user.email, user.name)}
                                                        title="Supprimer l'utilisateur"
                                                        aria-label={`Supprimer ${user.name || user.email}`}
                                                    >
                                                        <Trash2 size={20} aria-hidden="true" />
                                                    </button>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })
                        )}
                    </tbody>
                </table>
            </div>

            <div className={styles.pied}>
                <div className={styles.piedInfos}>
                    <div>
                        Affichage de <strong>{rangeStart}</strong> à <strong>{rangeEnd}</strong> sur <strong>{totalCount}</strong> utilisateur(s)
                    </div>
                    <label className={styles.taillePage}>
                        <span>Lignes par page</span>
                        <select
                            className={`form-select ${styles.taillePageSelect}`}
                            value={pageSize}
                            onChange={(e) => {
                                const next = Number(e.target.value) as UsersPageSize;
                                if (USERS_PAGE_SIZE_OPTIONS.includes(next)) {
                                    onPageSizeChange(next);
                                }
                            }}
                        >
                            {USERS_PAGE_SIZE_OPTIONS.map((option) => (
                                <option key={option} value={option}>
                                    {option}
                                </option>
                            ))}
                        </select>
                    </label>
                </div>
                <div className={styles.pages}>
                    <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => onPageChange(Math.max(1, currentPage - 1))}
                        disabled={currentPage === 1}
                    >
                        Précédent
                    </button>
                    <span>Page {currentPage} sur {totalPages}</span>
                    <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
                        disabled={currentPage === totalPages}
                    >
                        Suivant
                    </button>
                </div>
            </div>
        </div>
    );
}
