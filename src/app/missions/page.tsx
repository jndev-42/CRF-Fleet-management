'use client';

import { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ClipboardList, Plus, QrCode } from 'lucide-react';
import { MISSION_TYPE_LABELS } from '@/lib/mission-supplies';
import { canManageMissionReports, isAdminOrAbove, isReadOnlyManager } from '@/lib/roles';
import styles from './missions.module.css';
import MissionsTable, { type MissionReport } from './MissionsTable';
import ULQRCodeModal from '@/components/missions/ULQRCodeModal';

type Scope = 'mine' | 'all';

export default function MissionsPage() {
    const { data: session, status } = useSession();
    const router = useRouter();

    const [reports, setReports] = useState<MissionReport[]>([]);
    const [total, setTotal] = useState(0);
    const [loading, setLoading] = useState(true);
    const [typeFilter, setTypeFilter] = useState('');
    // `null` tant que l'utilisateur n'a pas choisi : le périmètre par défaut dépend
    // des rôles, connus seulement une fois la session chargée.
    const [scopeChoice, setScope] = useState<Scope | null>(null);
    const [showQrCode, setShowQrCode] = useState(false);

    const roles = (session?.user?.roles || ['GUEST']) as string[];
    const canAccess = canManageMissionReports(roles) || isReadOnlyManager(roles) || roles.includes('CI/RPAPS');
    const canCreate = isAdminOrAbove(roles) || roles.includes('CI/RPAPS');
    // « Tous les rapports » suit l'UL active du sélecteur de la Navbar ; l'API
    // refuse le scope à quiconque n'est pas cadre/président/admin/responsable mission.
    const canSeeAll = canManageMissionReports(roles) || isReadOnlyManager(roles);
    // Le responsable mission ne rédige pas : il arrive directement sur les rapports de son UL.
    const scope: Scope = scopeChoice ?? (canSeeAll && !canCreate ? 'all' : 'mine');
    // Le QR Code d'UL reste réservé aux gestionnaires de l'UL (inchangé).
    const canShowQr = isAdminOrAbove(roles) || isReadOnlyManager(roles);

    const activeUlName = session?.user?.availableULs?.find(ul => ul.id === session?.user?.ulId)?.name;
    // Le bouton QR Code cible l'UL active du gestionnaire — comme le sélecteur
    // « Tous les rapports », il n'a pas de sens sans UL active réelle.
    const activeUlId = session?.user?.ulId;
    const hasActiveUl = Boolean(activeUlId && activeUlId !== 'default');

    useEffect(() => {
        if (status === 'unauthenticated' || (status === 'authenticated' && !canAccess)) {
            router.push('/vehicles');
        }
    }, [status, canAccess, router]);

    useEffect(() => {
        if (status === 'authenticated' && canAccess) {
            fetchReports();
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fetchReports depends on typeFilter/scope and is recreated each render
    }, [status, typeFilter, scope]);

    async function fetchReports() {
        setLoading(true);
        try {
            const params = new URLSearchParams({ limit: '50', scope });
            if (typeFilter) params.set('type', typeFilter);
            const res = await fetch(`/api/missions?${params.toString()}`);
            if (res.ok) {
                const data = await res.json();
                setReports(data.reports ?? []);
                setTotal(data.total ?? 0);
            }
        } catch (e) {
            console.error('Erreur chargement missions', e);
        } finally {
            setLoading(false);
        }
    }

    if (status === 'loading') return <div className="loading-container">Chargement...</div>;

    return (
        <main id="main-content" className="page-container">
            <div className={`page-header ${styles.header}`}>
                <h1 className="page-title">Comptes rendus de mission</h1>
                <div className={styles.headerActions}>
                    {canShowQr && hasActiveUl && (
                        <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={() => setShowQrCode(true)}
                        >
                            <QrCode size={16} aria-hidden="true" />
                            {activeUlName ? `QR Code — ${activeUlName}` : 'QR Code'}
                        </button>
                    )}
                    {canCreate && (
                        <Link href="/missions/new" className="btn btn-primary">
                            <Plus size={16} aria-hidden="true" />
                            Nouveau compte rendu
                        </Link>
                    )}
                </div>
            </div>

            {canSeeAll && (
                <div className="tab-bar" role="tablist" aria-label="Périmètre des comptes rendus">
                    <button
                        role="tab"
                        aria-selected={scope === 'mine'}
                        className={`tab-btn${scope === 'mine' ? ' active' : ''}`}
                        onClick={() => setScope('mine')}
                    >
                        Mes rapports
                    </button>
                    <button
                        role="tab"
                        aria-selected={scope === 'all'}
                        className={`tab-btn${scope === 'all' ? ' active' : ''}`}
                        onClick={() => setScope('all')}
                    >
                        {activeUlName ? `Tous les rapports — ${activeUlName}` : 'Tous les rapports'}
                    </button>
                </div>
            )}

            <div className="filters-bar">
                <button
                    className={`filter-btn${typeFilter === '' ? ' active' : ''}`}
                    onClick={() => setTypeFilter('')}
                >
                    Tous ({total})
                </button>
                {(['RESEAU', 'DPS', 'PAPS'] as const).map(type => (
                    <button
                        key={type}
                        className={`filter-btn${typeFilter === type ? ' active' : ''}`}
                        onClick={() => setTypeFilter(type)}
                    >
                        {MISSION_TYPE_LABELS[type]}
                    </button>
                ))}
            </div>

            {loading ? (
                <div className="loading-container">Chargement...</div>
            ) : reports.length === 0 ? (
                <div className="empty-state">
                    <div className="empty-state-icon">
                        <ClipboardList size={32} aria-hidden="true" />
                    </div>
                    <p className="empty-state-title">
                        {scope === 'all'
                            ? 'Aucun compte rendu pour l\'UL sélectionnée.'
                            : 'Aucun compte rendu trouvé.'}
                    </p>
                    {canCreate && scope === 'mine' && (
                        <Link href="/missions/new" className="btn btn-secondary">
                            <Plus size={16} aria-hidden="true" />
                            Créer le premier compte rendu
                        </Link>
                    )}
                </div>
            ) : (
                <MissionsTable reports={reports} />
            )}

            {showQrCode && activeUlId && (
                <ULQRCodeModal
                    ulId={activeUlId}
                    ulName={activeUlName ? `Unité Locale ${activeUlName}` : 'votre UL'}
                    canRegenerate={canShowQr}
                    onClose={() => setShowQrCode(false)}
                />
            )}
        </main>
    );
}
