'use client';

import { useEffect, useState } from 'react';
import { Camera, CircleX, X } from 'lucide-react';
import { mediaFileUrl, mediaListUrl } from '@/lib/imageCompression';
import styles from './PhotoViewer.module.css';

interface PhotoViewerProps {
    driveFolderId: string;
    onClose: () => void;
}

type DrivePhoto = { id: string; name: string };

export default function PhotoViewer({ driveFolderId, onClose }: PhotoViewerProps) {
    const [loading, setLoading] = useState(true);
    const [photos, setPhotos] = useState<{ emprunt: DrivePhoto[]; rendu: DrivePhoto[] }>({ emprunt: [], rendu: [] });
    const [error, setError] = useState<string | null>(null);
    const [activePhoto, setActivePhoto] = useState<string | null>(null);

    useEffect(() => {
        async function fetchPhotos() {
            const listUrl = mediaListUrl(driveFolderId);
            // Référence non R2 (id Drive résiduel) : aucune photo, aucun appel.
            if (!listUrl) {
                setLoading(false);
                return;
            }
            try {
                const res = await fetch(listUrl);
                if (!res.ok) {
                    if (res.status === 401 || res.status === 403) {
                        throw new Error('Permissions expirées. Veuillez vous reconnecter.');
                    }
                    throw new Error('Erreur de téléchargement des photos');
                }
                const data = await res.json();
                setPhotos(data);
            } catch (e: unknown) {
                setError(e instanceof Error ? e.message : 'Erreur inconnue');
            } finally {
                setLoading(false);
            }
        }
        fetchPhotos();
    }, [driveFolderId]);

    function renderPhotoSection(title: string, list: DrivePhoto[]) {
        if (list.length === 0) return null;
        return (
            <div className={styles.section}>
                <h3 className="detail-card-title">{title} ({list.length})</h3>
                <div className={styles.grid}>
                    {list.map(photo => {
                        const url = mediaFileUrl(photo.id);
                        if (!url) return null;
                        return (
                        <div
                            key={photo.id}
                            className={styles.thumbnail}
                            onClick={() => setActivePhoto(url)}
                        >
                            {/* eslint-disable-next-line @next/next/no-img-element -- images are
                                served through a dynamic proxy API route; next/image cannot
                                statically optimize these URLs */}
                            <img
                                src={url}
                                alt={photo.name}
                                loading="lazy"
                            />
                        </div>
                        );
                    })}
                </div>
            </div>
        );
    }

    return (
        <>
            <div className="modal-overlay" onClick={onClose} style={{ zIndex: 9999 }}>
                <div className={`modal ${styles.modal}`} onClick={(e) => e.stopPropagation()}>
                    <div className="modal-header">
                        <h2 className="modal-title"><Camera size={18} aria-hidden="true" />Photos du trajet</h2>
                        <button className="modal-close" onClick={onClose} aria-label="Fermer"><X size={20} aria-hidden="true" /></button>
                    </div>
                    <div className="modal-body">
                        {loading && (
                            <div className="loading-container" style={{ padding: 40 }}>
                                <div className="loading-spinner" />
                                <div className={styles.loadingText}>Chargement des photos...</div>
                            </div>
                        )}
                        {error && (
                            <div className="empty-state">
                                <div className="empty-state-icon"><CircleX size={32} aria-hidden="true" /></div>
                                <div className="empty-state-title" style={{ color: 'var(--error-text)' }}>{error}</div>
                            </div>
                        )}
                        {!loading && !error && photos.emprunt.length === 0 && photos.rendu.length === 0 && (
                            <div className="empty-state">
                                <div className="empty-state-icon"><Camera size={32} aria-hidden="true" /></div>
                                <div className="empty-state-title">Aucune photo trouvée</div>
                            </div>
                        )}
                        {!loading && !error && (
                            <>
                                {renderPhotoSection('Avant départ', photos.emprunt)}
                                {renderPhotoSection('Au retour', photos.rendu)}
                            </>
                        )}
                    </div>
                </div>
            </div>

            {/* Fullscreen Photo Overlay */}
            {activePhoto && (
                <div className={styles.fullscreen} onClick={() => setActivePhoto(null)}>
                    <button
                        className={`icon-btn ${styles.fullscreenClose}`}
                        onClick={() => setActivePhoto(null)}
                        aria-label="Fermer la photo"
                    >
                        <X size={20} aria-hidden="true" />
                    </button>
                    {/* eslint-disable-next-line @next/next/no-img-element -- proxy URL, see above */}
                    <img
                        src={activePhoto}
                        alt="Vue en plein écran"
                        onClick={(e) => e.stopPropagation()} // Prevent closing when clicking the image itself
                    />
                </div>
            )}
        </>
    );
}
