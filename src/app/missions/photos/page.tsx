'use client';

import { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { Camera, CircleX } from 'lucide-react';
import { canViewMissionPhotos } from '@/lib/roles';
import MissionPhotoDownloadModal from '@/components/missions/MissionPhotoDownloadModal';
import PhotoPostsFilters from './PhotoPostsFilters';
import PhotoPostsList, { formatPostDate, formatPostHours } from './PhotoPostsList';
import { useMissionPhotoPosts, type MissionPhotoPost } from './useMissionPhotoPosts';
import styles from './photos.module.css';

/**
 * Missions › Photos : postes de secours (DPS, PAPS) de l'UL active et leurs
 * photos de communication, à consulter et télécharger.
 */
export default function MissionPhotosPage() {
    const { data: session, status } = useSession();
    const router = useRouter();
    const roles = (session?.user?.roles || ['INACTIF']) as string[];
    const canAccess = canViewMissionPhotos(roles);
    const ulId = session?.user?.ulId;
    const activeUlName = session?.user?.availableULs?.find(ul => ul.id === ulId)?.name;

    const { filters, updateFilters, resetFilters, page, setPage, pageCount, posts, total, loading, error } =
        useMissionPhotoPosts(status === 'authenticated' && canAccess, ulId);
    const [opened, setOpened] = useState<MissionPhotoPost | null>(null);

    useEffect(() => {
        if (status === 'unauthenticated') router.push('/login');
        else if (status === 'authenticated' && !canAccess) router.push('/vehicles');
    }, [status, canAccess, router]);

    if (status === 'loading' || (status === 'authenticated' && !canAccess)) {
        return <div className="loading-container">Chargement...</div>;
    }
    if (status === 'unauthenticated') return null;

    const filtered = Boolean(filters.q || filters.from || filters.to);

    return (
        <main id="main-content" className="page-container">
            <div className="page-header">
                <h1 className="page-title">{`Photos des postes de secours${activeUlName ? ` — ${activeUlName}` : ''}`}</h1>
            </div>

            <PhotoPostsFilters filters={filters} onChange={updateFilters} onReset={resetFilters} />

            {error && (
                <div className="alerte danger" role="alert">
                    <CircleX size={18} aria-hidden="true" />
                    <p>{error}</p>
                </div>
            )}
            {!error && loading && <div className="loading-container">Chargement...</div>}
            {!error && !loading && posts.length === 0 && (
                <div className="empty-state">
                    <div className="empty-state-icon">
                        <Camera size={32} aria-hidden="true" />
                    </div>
                    <p className="empty-state-title">
                        {filtered ? 'Aucun poste ne correspond à ces critères.' : 'Aucun poste de secours avec des photos pour cette UL.'}
                    </p>
                </div>
            )}
            {!error && !loading && posts.length > 0 && (
                <>
                    <PhotoPostsList posts={posts} onOpen={setOpened} />
                    {pageCount > 1 && (
                        <nav className={styles.pagination} aria-label="Pagination des postes">
                            <button type="button" className="btn btn-secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Précédent</button>
                            <span>Page {page} / {pageCount} · {total} postes</span>
                            <button type="button" className="btn btn-secondary" disabled={page >= pageCount} onClick={() => setPage(page + 1)}>Suivant</button>
                        </nav>
                    )}
                </>
            )}

            {opened && (
                <MissionPhotoDownloadModal
                    folderId={opened.folder_id}
                    missionName={opened.mission_name}
                    missionDate={opened.mission_date}
                    subtitle={`${formatPostDate(opened.mission_date)} · ${formatPostHours(opened.start_time, opened.end_time)}`}
                    onClose={() => setOpened(null)}
                />
            )}
        </main>
    );
}
