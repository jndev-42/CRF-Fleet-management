'use client';

import { useState } from 'react';
import { mediaFileUrl } from '@/lib/imageCompression';
import { X } from 'lucide-react';
import styles from './SignedReportLightbox.module.css';

interface SignedReportLightboxProps {
    driveId: string;
    onClose: () => void;
}

export default function SignedReportLightbox({ driveId, onClose }: SignedReportLightboxProps) {
    const [isPdf, setIsPdf] = useState(false);
    const url = mediaFileUrl(driveId);
    // Référence non R2 (id Drive résiduel) : rien à afficher.
    if (!url) return null;

    return (
        <div className={styles.overlay} onClick={onClose}>
            <button onClick={onClose} aria-label="Fermer" className={`icon-btn ${styles.close}`}>
                <X size={20} aria-hidden="true" />
            </button>

            {!isPdf ? (
                /* eslint-disable-next-line @next/next/no-img-element -- proxy URL */
                <img
                    src={url}
                    alt="Rapport de mission signé"
                    onError={() => setIsPdf(true)}
                    className={styles.image}
                    onClick={(e) => e.stopPropagation()}
                />
            ) : (
                <div className={styles.document} onClick={(e) => e.stopPropagation()}>
                    <iframe src={url} title="Rapport signé (PDF)" className={styles.frame} />
                </div>
            )}
        </div>
    );
}
