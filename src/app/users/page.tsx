'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { useSession } from 'next-auth/react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { CircleCheck, CircleX } from 'lucide-react';
import UsersTab from '@/components/admin/UsersTab';
import MenusTab from '@/components/admin/MenusTab';
import ULsTab from '@/components/admin/ULsTab';
import DTsTab from '@/components/admin/DTsTab';
import BannersTab from '@/components/admin/BannersTab';
import ReferentielTab from '@/components/admin/ReferentielTab';
import AuditLogTab from '@/components/admin/AuditLogTab';
import ThemesTab from '@/components/admin/ThemesTab';
import McpTokensTab from '@/components/admin/McpTokensTab';
import { isSuperAdmin, isAdminOrAbove, isReadOnlyManager, canAccessAdminPanel } from '@/lib/roles';
import { parisDay } from '@/lib/maintenanceUtils';

interface User {
    id: string;
    email: string;
    name: string | null;
    createdAt: string;
    roles: string[];
    papiers_valides: number;
    last_validation: string | null;
    start_date_invalidation_process: string | null;
    validated_by: string | null;
    homeUlId?: string | null;
    homeUlName?: string | null;
    /** Toutes les UL du compte, rattachement compris. */
    ulIds?: string[];
}

type TabId = 'users' | 'menus' | 'uls' | 'dt' | 'banners' | 'referentiel' | 'audit' | 'themes' | 'mcp';
const TAB_IDS: readonly TabId[] = ['users', 'menus', 'uls', 'dt', 'banners', 'referentiel', 'audit', 'themes', 'mcp'];

function isTabId(value: string | null): value is TabId {
    return TAB_IDS.includes(value as TabId);
}

function canSeeTab(tab: TabId, superAdmin: boolean, admin: boolean): boolean {
    if (tab === 'uls' || tab === 'mcp') return admin;
    if (tab === 'dt' || tab === 'menus' || tab === 'referentiel' || tab === 'audit' || tab === 'themes') return superAdmin;
    return true;
}

// useSearchParams() (onglet actif dans l'URL) exige une frontière Suspense.
export default function AdminPage() {
    return (
        <Suspense fallback={<div className="loading-container"><div className="loading-spinner" /></div>}>
            <AdminPageContent />
        </Suspense>
    );
}

function AdminPageContent() {
    const [users, setUsers] = useState<User[]>([]);
    const [availableRoles, setAvailableRoles] = useState<string[]>([]);
    const [loading, setLoading] = useState(true);
    const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
    const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const { data: session, status, update } = useSession();
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    // Changer d'onglet repart d'une URL propre : la page et le filtre du journal ne le suivent pas.
    const setActiveTab = (tab: TabId) => {
        router.replace(tab === 'users' ? pathname : `${pathname}?onglet=${tab}`, { scroll: false });
    };

    const sessionRoles = (session?.user?.roles || []) as string[];
    const isSuperAdminUser = isSuperAdmin(sessionRoles);
    const isAdminUser = isAdminOrAbove(sessionRoles);
    // isReadOnly is only true if the user is a read-only manager AND NOT an admin/super-admin
    const isReadOnly = isReadOnlyManager(sessionRoles) && !isAdminUser;
    const canAccess = canAccessAdminPanel(sessionRoles);

    // Onglet porté par l'URL (`?onglet=audit`) : un rechargement ou un lien rouvre le même onglet.
    // Un onglet inconnu ou hors de portée du rôle retombe sur « Utilisateurs ».
    const requestedTab = searchParams.get('onglet');
    const activeTab: TabId = isTabId(requestedTab) && canSeeTab(requestedTab, isSuperAdminUser, isAdminUser) ? requestedTab : 'users';

    useEffect(() => {
        if (status === 'unauthenticated' || (status === 'authenticated' && !canAccess)) {
            router.push('/');
        }
    }, [status, canAccess, router]);

    useEffect(() => {
        if (status === 'authenticated' && canAccess) {
            fetchUsers();
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fetchUsers is defined outside the effect; including it would require useCallback for no practical benefit on this simple admin page
    }, [status, session]);

    async function fetchUsers() {
        try {
            const res = await fetch('/api/users');
            if (res.status === 403) {
                router.push('/');
                return;
            }
            const data = await res.json();
            setUsers(data.users ?? []);
            setAvailableRoles(data.availableRoles ?? []);
        } catch (error) {
            console.error('Erreur:', error);
        } finally {
            setLoading(false);
        }
    }

    function showToast(message: string, type: 'success' | 'error' = 'success') {
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        setToast({ message, type });
        toastTimerRef.current = setTimeout(() => setToast(null), 4000);
    }

    async function impersonateUser(targetEmail: string) {
        try {
            await update({ impersonateEmail: targetEmail });
            showToast(`Impersonnalisation active : ${targetEmail}`);
            router.push('/');
            router.refresh();
        } catch {
            showToast("Erreur lors de l'impersonnalisation", 'error');
        }
    }



    async function validatePapers(userId: string, userName: string | null) {
        try {
            const res = await fetch(`/api/users/${encodeURIComponent(userId)}/validate-papers`, {
                method: 'PATCH',
            });

            if (res.ok) {
                const body = await res.json();
                const today = body.last_validation ?? new Date().toISOString().slice(0, 10);
                const validatedBy = body.validated_by ?? null;
                setUsers(prev => prev.map(u =>
                    u.id === userId
                        ? { ...u, papiers_valides: 1, last_validation: today, start_date_invalidation_process: null, validated_by: validatedBy }
                        : u
                ));
                window.dispatchEvent(new CustomEvent('license-validated'));
                showToast(`Papiers validés pour ${userName || userId}`);
            } else {
                const data = await res.json();
                showToast(data.error || 'Erreur lors de la validation', 'error');
            }
        } catch {
            showToast('Erreur lors de la validation des papiers', 'error');
        }
    }

    async function revokePapers(userId: string, userName: string | null) {
        try {
            const res = await fetch(`/api/users/${encodeURIComponent(userId)}/validate-papers`, {
                method: 'DELETE',
            });
            const body = await res.json();
            if (!res.ok) {
                showToast(body.error || "Erreur lors de l'annulation", 'error');
                return;
            }
            setUsers(prev => prev.map(u =>
                u.id === userId
                    ? { ...u, papiers_valides: 0, last_validation: null, start_date_invalidation_process: body.start_date_invalidation_process, validated_by: null }
                    : u
            ));
            showToast(`Vérification des papiers annulée pour ${userName || userId}`);
        } catch {
            showToast("Erreur lors de l'annulation de la vérification des papiers", 'error');
        }
    }

    async function createUser(email: string, name: string, roles: string[], ulId?: string | null) {
        const res = await fetch('/api/users', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, name, roles, ulId }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Erreur');
        const effectiveUlId = ulId || session?.user?.ulId || null;
        const today = parisDay();
        const newUser: User = {
            id: data.id,
            email,
            name,
            createdAt: new Date().toISOString(),
            roles,
            papiers_valides: 0,
            last_validation: null,
            // Comme le serveur : le délai de grâce ne démarre qu'avec un rôle chauffeur.
            start_date_invalidation_process: roles.some(r => r === 'CHVL' || r === 'CHVPSP') ? today : null,
            validated_by: null,
            homeUlId: effectiveUlId,
            homeUlName: data.ulName || null
        };
        setUsers(prev => [...prev, newUser].sort((a, b) => (a.email || '').localeCompare(b.email || '')));
    }

    async function deleteUser(email: string) {
        const res = await fetch(`/api/users/${encodeURIComponent(email)}`, {
            method: 'DELETE',
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Erreur lors de la suppression');
        setUsers(prev => prev.filter(u => u.email !== email));
    }

    if (loading || status === 'loading') {
        return (
            <div className="loading-container">
                <div className="loading-spinner" />
            </div>
        );
    }

    if (status === 'unauthenticated' || !canAccess) return null;

    return (
        <div className="page-container charte-dt">
            {toast && (
                <div className="toast-container">
                    <div className={`toast ${toast.type}`}>
                        {toast.type === 'success' ? <CircleCheck size={18} aria-hidden="true" /> : <CircleX size={18} aria-hidden="true" />}
                        <span>{toast.message}</span>
                    </div>
                </div>
            )}

            <div className="page-header">
                <h1 className="page-title">Administration</h1>
                <p className="page-description">
                    {isAdminUser
                        ? 'Gérez les utilisateurs, leurs rôles et les paramètres de l\'application.'
                        : 'Consultez les membres de votre unité locale.'}
                </p>
            </div>

            <div className="tab-bar" role="tablist">
                <button
                    role="tab"
                    aria-selected={activeTab === 'users'}
                    className={`tab-btn${activeTab === 'users' ? ' active' : ''}`}
                    onClick={() => setActiveTab('users')}
                >
                    Utilisateurs
                </button>
                {isSuperAdminUser && (
                    <button
                        role="tab"
                        aria-selected={activeTab === 'menus'}
                        className={`tab-btn${activeTab === 'menus' ? ' active' : ''}`}
                        onClick={() => setActiveTab('menus')}
                    >
                        Menus
                    </button>
                )}
                {isAdminUser && (
                    <button
                        role="tab"
                        aria-selected={activeTab === 'uls'}
                        className={`tab-btn${activeTab === 'uls' ? ' active' : ''}`}
                        onClick={() => setActiveTab('uls')}
                    >
                        Unités Locales
                    </button>
                )}
                {isSuperAdminUser && (
                    <button
                        role="tab"
                        aria-selected={activeTab === 'dt'}
                        className={`tab-btn${activeTab === 'dt' ? ' active' : ''}`}
                        onClick={() => setActiveTab('dt')}
                    >
                        DT
                    </button>
                )}
                <button
                    role="tab"
                    aria-selected={activeTab === 'banners'}
                    className={`tab-btn${activeTab === 'banners' ? ' active' : ''}`}
                    onClick={() => setActiveTab('banners')}
                >
                    Bandeaux
                </button>
                {isSuperAdminUser && (
                    <button
                        role="tab"
                        aria-selected={activeTab === 'referentiel'}
                        className={`tab-btn${activeTab === 'referentiel' ? ' active' : ''}`}
                        onClick={() => setActiveTab('referentiel')}
                    >
                        Référentiel
                    </button>
                )}
                {isSuperAdminUser && (
                    <button
                        role="tab"
                        aria-selected={activeTab === 'audit'}
                        className={`tab-btn${activeTab === 'audit' ? ' active' : ''}`}
                        onClick={() => setActiveTab('audit')}
                    >
                        Journal d&apos;audit
                    </button>
                )}
                {isSuperAdminUser && (
                    <button
                        role="tab"
                        aria-selected={activeTab === 'themes'}
                        className={`tab-btn${activeTab === 'themes' ? ' active' : ''}`}
                        onClick={() => setActiveTab('themes')}
                    >
                        Thèmes
                    </button>
                )}
                {isAdminUser && (
                    <button
                        role="tab"
                        aria-selected={activeTab === 'mcp'}
                        className={`tab-btn${activeTab === 'mcp' ? ' active' : ''}`}
                        onClick={() => setActiveTab('mcp')}
                    >
                        Accès IA (MCP)
                    </button>
                )}
            </div>

            {activeTab === 'users' && (
                <UsersTab
                    users={users}
                    availableRoles={availableRoles}
                    isAdmin={isAdminUser}
                    isReadOnly={isReadOnly}
                    onValidatePapers={validatePapers}
                    onRevokePapers={revokePapers}
                    currentUserId={session?.user?.id}
                    isSuperAdmin={isSuperAdminUser}
                    activeUlId={session?.user?.ulId}
                    onCreateUser={createUser}
                    onDeleteUser={deleteUser}
                    showToast={showToast}
                    originalUserEmail={session?.user?.originalEmail}
                    onImpersonate={impersonateUser}
                    onRefreshUsers={fetchUsers}
                />
            )}

            {activeTab === 'menus' && isSuperAdminUser && <MenusTab />}

            {activeTab === 'uls' && isAdminUser && (
                <ULsTab
                    isSuperAdmin={isSuperAdminUser}
                    userUlId={session?.user?.ulId}
                />
            )}

            {activeTab === 'dt' && isSuperAdminUser && <DTsTab showToast={showToast} />}

            {activeTab === 'referentiel' && isSuperAdminUser && <ReferentielTab showToast={showToast} />}

            {activeTab === 'audit' && isSuperAdminUser && <AuditLogTab users={users} />}

            {activeTab === 'themes' && isSuperAdminUser && <ThemesTab />}

            {activeTab === 'mcp' && isAdminUser && <McpTokensTab isSuperAdmin={isSuperAdminUser} showToast={showToast} />}

            {activeTab === 'banners' && (
                <BannersTab
                    isSuperAdmin={isSuperAdminUser}
                    userUlId={session?.user?.ulId}
                    showToast={showToast}
                />
            )}
        </div>
    );
}
