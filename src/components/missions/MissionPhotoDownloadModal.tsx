'use client';

import { Camera, CircleX, Download, X } from 'lucide-react';
import { mediaFileUrl } from '@/lib/imageCompression';
import { useEscapeKey } from '@/lib/hooks/useEscapeKey';
import { useFolderPhotos } from './useFolderPhotos';
import styles from './MissionPhotoDownloadModal.module.css';

interface MissionPhotoDownloadModalProps {
    folderId: string;
    missionName: string;
    missionDate: string;
    /** Ligne « date · horaires » affichée sous le titre. */
    subtitle: string;
    onClose: () => void;
}

/**
 * Photos de communication d'un poste : vignettes (ouverture en grand dans un
 * nouvel onglet), téléchargement unitaire et téléchargement de toutes en ZIP.
 */
export default function MissionPhotoDownloadModal({ folderId, missionName, missionDate, subtitle, onClose }: MissionPhotoDownloadModalProps) {
    useEscapeKey(onClose);
    const { photos, loading, error, zipProgress, downloadAll } = useFolderPhotos(folderId, { missionName, missionDate });

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal" role="dialog" aria-modal="true" aria-labelledby="photo-download-title" style={{ maxWidth: 860 }} onClick={e => e.stopPropagation()}>
                <div className="modal-header">
                    <div>
                        <h2 id="photo-download-title" className="modal-title">
                            <Camera size={18} aria-hidden="true" />
                            <span>{missionName || 'Poste sans nom'}</span>
                        </h2>
                        <p className={styles.subtitle}>{subtitle}</p>
                    </div>
                    <button className="modal-close" onClick={onClose} aria-label="Fermer la modale">
                        <X size={20} aria-hidden="true" />
                    </button>
                </div>

                <div className="modal-body">
                    {error && (
                        <div className={`alerte danger ${styles.error}`} role="alert">
                            <CircleX size={18} aria-hidden="true" />
                            <p>{error}</p>
                        </div>
                    )}
                    {loading && <p className={styles.muted}>Chargement des photos…</p>}
                    {!loading && photos.length === 0 && !error && <p className={styles.muted}>Aucune photo disponible.</p>}
                    {photos.length > 0 && (
                        <ul className={styles.grid}>
                            {photos.map(photo => {
                                const url = mediaFileUrl(photo.id);
                                if (!url) return null;
                                return (
                                    <li key={photo.id}>
                                        <a href={url} target="_blank" rel="noopener noreferrer" title={`Voir ${photo.name} en grand`}>
                                            {/* eslint-disable-next-line @next/next/no-img-element -- photo servie par le proxy média authentifié */}
                                            <img src={url} alt={photo.name} loading="lazy" className={styles.thumb} />
                                        </a>
                                        <a href={url} download={photo.name} className={styles.downloadOne} aria-label={`Télécharger ${photo.name}`}>
                                            <Download size={16} aria-hidden="true" />
                                            Télécharger
                                        </a>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </div>

                <div className="modal-footer">
                    <button className="btn btn-secondary" onClick={onClose}>Fermer</button>
                    <button className="btn btn-primary" onClick={downloadAll} disabled={photos.length === 0 || zipProgress !== null}>
                        <Download size={16} aria-hidden="true" />
                        {zipProgress
                            ? `Préparation… ${zipProgress.done}/${zipProgress.total}`
                            : `Tout télécharger (${photos.length})`}
                    </button>
                </div>
            </div>
        </div>
    );
}
