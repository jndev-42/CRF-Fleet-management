'use client';

import { useEffect, useState } from 'react';
import { mediaFileUrl, mediaListUrl } from '@/lib/imageCompression';
import { X, Camera } from 'lucide-react';
import { useEscapeKey } from '@/lib/hooks/useEscapeKey';
import styles from './MissionPhotosModal.module.css';

interface PhotoEntry {
    id: string;
    name: string;
}

interface MissionPhotosModalProps {
    folderId: string;
    onClose: () => void;
}

export default function MissionPhotosModal({ folderId, onClose }: MissionPhotosModalProps) {
    useEscapeKey(onClose);
    const [photos, setPhotos] = useState<PhotoEntry[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        async function fetchPhotos() {
            const listUrl = mediaListUrl(folderId, { flat: true });
            // Référence non R2 (id Drive résiduel) : aucune photo, aucun appel.
            if (!listUrl) {
                setLoading(false);
                return;
            }
            try {
                const res = await fetch(listUrl);
                if (res.ok) {
                    const data = await res.json();
                    setPhotos(data.photos ?? []);
                }
            } catch (e) {
                console.error('Erreur chargement photos mission', e);
            } finally {
                setLoading(false);
            }
        }
        fetchPhotos();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- folderId is stable
    }, []);

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div
                className="modal"
                style={{ maxWidth: 800 }}
                onClick={e => e.stopPropagation()}
            >
                <div className="modal-header">
                    <h2 className="modal-title">
                        <Camera size={18} aria-hidden="true" />
                        Photos de communication
                    </h2>
                    <button className="modal-close" onClick={onClose} aria-label="Fermer">
                        <X size={20} aria-hidden="true" />
                    </button>
                </div>

                <div className="modal-body">
                    {loading && (
                        <div className={styles.grid}>
                            {[1, 2, 3, 4].map(i => (
                                <div key={i} className={styles.placeholder} />
                            ))}
                        </div>
                    )}

                    {!loading && photos.length === 0 && (
                        <div className="empty-state">
                            <div className="empty-state-icon">
                                <Camera size={32} aria-hidden="true" />
                            </div>
                            <p className="empty-state-title">Aucune photo disponible.</p>
                        </div>
                    )}

                    {!loading && photos.length > 0 && (
                        <div className={styles.grid}>
                            {photos.map(photo => {
                                const url = mediaFileUrl(photo.id);
                                if (!url) return null;
                                return (
                                <a
                                    key={photo.id}
                                    href={url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title={photo.name}
                                >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img src={url} alt={photo.name} className={styles.photo} />
                                </a>
                                );
                            })}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
