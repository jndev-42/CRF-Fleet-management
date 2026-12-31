'use client';

import { FileText } from 'lucide-react';
import styles from '../MissionWizard.module.css';
import PhotoPicker from '@/components/ui/PhotoPicker';
import { useObjectUrl } from '@/components/ui/useObjectUrl';
import { formatDecimal } from '@/lib/utils/formatDecimal';

export interface SignedReportPhotoPanelProps {
    file: File | null;
    onChange: (file: File | null) => void;
}

/** Mode « photo » : prise de vue ou import du rapport papier signé (comportement historique). */
export default function SignedReportPhotoPanel({ file, onChange }: SignedReportPhotoPanelProps) {
    const isImage = file && file.type.startsWith('image/');
    const previewRef = useObjectUrl(file);

    return (
        <div>
            <p className={styles.stepSubtitle}>
                Photographiez ou importez le rapport de mission papier signé par l&apos;organisateur.{' '}
                <strong>Obligatoire.</strong>
            </p>

            {!file && (
                <PhotoPicker
                    file={file}
                    onFileChange={onChange}
                    maxSizeMB={15}
                    maxTotalSizeMB={150}
                    accept="image/*,application/pdf"
                    scanDocument
                    hint="Formats acceptés : JPEG, PNG, WEBP, PDF · Maximum 15 Mo par fichier"
                />
            )}

            {file && (
                <div className={styles.signedCard}>
                    {isImage ? (
                        /* eslint-disable-next-line @next/next/no-img-element -- aperçu d'un fichier local (URL blob:) */
                        <img ref={previewRef} alt="Aperçu du rapport signé" className={styles.filePreview} />
                    ) : (
                        <div className={styles.fileIcon}>
                            <FileText size={32} aria-hidden="true" />
                        </div>
                    )}

                    <div className={styles.fileMeta}>
                        <p className={styles.fileName}>{file.name}</p>
                        <p className={styles.fieldHint}>{formatDecimal(file.size / 1024 / 1024, 2)} Mo</p>
                    </div>

                    <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => onChange(null)}
                        aria-label="Supprimer le fichier"
                    >
                        Changer
                    </button>
                </div>
            )}
        </div>
    );
}
