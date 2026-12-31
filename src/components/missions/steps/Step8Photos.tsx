'use client';

import { CircleX } from 'lucide-react';
import styles from '../MissionWizard.module.css';
import PhotoPicker from '@/components/ui/PhotoPicker';

export interface Step8PhotosProps {
    photos: File[];
    onPhotosChange: (files: File[]) => void;
    uploadError: string | null;
}

export default function Step8Photos({ photos, onPhotosChange, uploadError }: Step8PhotosProps) {
    return (
        <div className={styles.stepContent}>
            <h2 className={styles.stepTitle}>Photos de communication</h2>
            <p className={styles.stepSubtitle}>
                Optionnel — Ajoutez des photos du poste, de l&apos;équipe ou du terrain pour la communication.
            </p>

            {uploadError && (
                <div className={`alerte danger ${styles.banner}`} role="alert">
                    <CircleX size={18} aria-hidden="true" />
                    <span>{uploadError}</span>
                </div>
            )}

            <div className="form-group">
                <PhotoPicker
                    label={`Ajouter des photos (${photos.length})`}
                    hint="15 Mo max par photo · 150 Mo max au total"
                    photos={photos}
                    onPhotosChange={onPhotosChange}
                    maxSizeMB={15}
                    maxTotalSizeMB={150}
                />
            </div>

            {photos.length === 0 && (
                <p className={styles.noIncidentNote}>
                    Aucune photo ajoutée pour l&apos;instant.
                </p>
            )}
        </div>
    );
}
