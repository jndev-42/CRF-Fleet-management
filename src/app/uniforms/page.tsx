'use client';

import { useEffect, useState } from 'react';
import { Shirt, TriangleAlert } from 'lucide-react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { canAccessAdminPanel, canManageUniforms, isInactive } from '@/lib/roles';
import { canSeeUniformsMenu } from '@/lib/menuVisibility';
import { useMenuSettings } from '@/lib/contexts/MenuSettingsContext';
import UniformTabs, { type UniformTab } from '@/components/uniforms/UniformTabs';
import UniformCatalog from '@/components/uniforms/UniformCatalog';
import UniformMyLoansCard from '@/components/uniforms/UniformMyLoansCard';
import LaundryList from '@/components/uniforms/LaundryList';
import UniformLoansTable from '@/components/uniforms/UniformLoansTable';
import UniformHistory from '@/components/uniforms/UniformHistory';
import UniformManagement from '@/components/uniforms/UniformManagement';
import { useUniformCatalog } from '@/components/uniforms/useUniformCatalog';

const laundryMarkUrl = (loanId: string) => `/api/uniforms/laundry/${encodeURIComponent(loanId)}`;

/**
 * Uniformes — emprunt et rendu des pièces d'uniforme de l'UL active.
 * « Emprunter » et « À laver » : tout compte actif ; « Emprunts » :
 * `canAccessAdminPanel` ou `canManageUniforms` ; « Gestion » et « Historique » :
 * `canManageUniforms` (admin ou responsable uniforme). Le rendu se fait
 * depuis la card « Mes pièces empruntées », au-dessus des onglets.
 */
export default function UniformsPage() {
    const { data: session, status } = useSession();
    const router = useRouter();
    const { getVisibility, isFeatureEnabled } = useMenuSettings();
    const [tab, setTab] = useState<UniformTab>('borrow');

    const roles = (session?.user?.roles || []) as string[];
    const canAccess = !isInactive(roles) && (isFeatureEnabled ? isFeatureEnabled('uniforms') : true) && canSeeUniformsMenu(getVisibility('uniforms'), roles);

    const ulId = session?.user?.ulId;
    const hasActiveUl = Boolean(ulId && ulId !== 'default');
    const ulName = session?.user?.availableULs?.find(ul => ul.id === ulId)?.name ?? '';

    const tabs: UniformTab[] = ['borrow', 'laundry'];
    if (canAccessAdminPanel(roles) || canManageUniforms(roles)) tabs.push('loans');
    if (canManageUniforms(roles)) tabs.push('manage', 'history');
    // Après un changement d'UL où le rôle est moindre, l'onglet choisi peut ne
    // plus être autorisé : on retombe sur « Emprunter » sans toucher à l'état.
    const activeTab: UniformTab = tabs.includes(tab) ? tab : 'borrow';

    useEffect(() => {
        if (status === 'unauthenticated' || (status === 'authenticated' && !canAccess)) {
            router.push('/vehicles');
        }
    }, [status, canAccess, router]);

    // L'API lit l'UL de session et ignore `ul` : le paramètre ne sert qu'à
    // changer l'URL, donc à relancer la lecture, quand l'utilisateur change
    // d'UL dans la Navbar (la session est mise à jour sans rechargement).
    const catalog = useUniformCatalog(
        status === 'authenticated' && canAccess && hasActiveUl ? `/api/uniforms/items?ul=${encodeURIComponent(ulId ?? '')}` : null,
    );

    if (status !== 'authenticated' || !canAccess) return <div className="loading-container" role="status">Chargement...</div>;

    return (
        <div>
            <div className="page-header">
                <h1 className="page-title">{`Uniformes${ulName ? ` — UL ${ulName}` : ''}`}</h1>
            </div>

            <UniformMyLoansCard />

            {!hasActiveUl ? (
                <div className="alerte neutre">
                    <Shirt size={18} aria-hidden="true" />
                    <div>Sélectionnez une unité locale pour accéder à ses uniformes.</div>
                </div>
            ) : (
                <>
                    <UniformTabs tabs={tabs} active={activeTab} onSelect={setTab} />

                    {(activeTab === 'borrow' || activeTab === 'manage') && (catalog.loading || catalog.error) ? (
                        catalog.loading ? <div className="loading-container" role="status">Chargement...</div> : (
                            <div className="alerte danger" role="alert">
                                <TriangleAlert size={18} aria-hidden="true" />
                                <div>{catalog.error}</div>
                            </div>
                        )
                    ) : (
                        <>
                            {activeTab === 'borrow' && (
                                <UniformCatalog key={ulId} items={catalog.data?.items ?? []} submitUrl="/api/uniforms/loans" onSubmitted={catalog.refresh} />
                            )}
                            {activeTab === 'manage' && ulId && (
                                <UniformManagement
                                    items={catalog.data?.items ?? []}
                                    ulId={ulId}
                                    ulName={ulName}
                                    canRegenerateQr={canAccessAdminPanel(roles) || canManageUniforms(roles)}
                                    onChanged={catalog.refresh}
                                />
                            )}
                        </>
                    )}
                    {activeTab === 'laundry' && <LaundryList key={ulId} listUrl="/api/uniforms/laundry" markUrl={laundryMarkUrl} />}
                    {activeTab === 'loans' && <UniformLoansTable key={ulId} />}
                    {activeTab === 'history' && <UniformHistory key={ulId} />}
                </>
            )}
        </div>
    );
}
