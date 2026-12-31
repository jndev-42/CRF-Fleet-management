'use client';

import React, { useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { Camera, FileText, Image as ImageIcon, ImageOff, TriangleAlert, X } from 'lucide-react';
import { compressImage, compressImages } from '@/lib/imageCompression';
import { useObjectUrl } from './useObjectUrl';
import styles from './PhotoPicker.module.css';
import { formatDecimal } from '@/lib/utils/formatDecimal';

// Le scanner (et son moteur OpenCV) n'est téléchargé qu'à son ouverture
const DocumentScanner = dynamic(() => import('./DocumentScanner'), { ssr: false });

interface PhotoPickerProps {
    /** Multiple mode: for vehicle checkout/checkin and mission photos */
    photos?: File[];
    onPhotosChange?: (photos: File[]) => void;
    /** Single mode: for Step7SignedReport */
    file?: File | null;
    onFileChange?: (file: File | null) => void;
    
    maxFiles?: number;
    maxSizeMB?: number;
    maxTotalSizeMB?: number;
    accept?: string;
    label?: string;
    hint?: string;
    className?: string;
    onError?: (error: string | null) => void;
    /** Le bouton « Appareil photo » ouvre le scanner de document (PDF redressé) au lieu de l'appareil photo natif */
    scanDocument?: boolean;
    /** Garde la transparence d'un PNG / WebP à la compression (WebP au lieu de JPEG) */
    keepTransparency?: boolean;
}

const isPdfFile = (f: File) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf');

/** Aperçu d'une image sélectionnée ; un fichier d'un autre type n'est jamais affiché. */
function ImagePreview({ file }: { file: File }) {
    const imgRef = useObjectUrl(file);
    if (!file.type.startsWith('image/')) {
        return (
            <div className={styles.fichier}>
                <ImageOff size={24} aria-hidden="true" />
                <span>{file.name}</span>
            </div>
        );
    }
    /* eslint-disable-next-line @next/next/no-img-element -- aperçu d'un fichier local (URL blob:) */
    return <img ref={imgRef} alt="Aperçu" />;
}

/** Vignette d'un fichier choisi, avec son bouton de retrait. */
function FilePreview({ file, onRemove }: { file: File; onRemove: () => void }) {
    return (
        <div className={styles.apercu}>
            {isPdfFile(file) ? (
                <div className={styles.fichier}>
                    <FileText size={24} aria-hidden="true" />
                    <span>{file.name}</span>
                </div>
            ) : (
                <ImagePreview file={file} />
            )}
            <button type="button" className={styles.retirer} onClick={onRemove} aria-label={`Retirer ${file.name}`}>
                <X size={16} aria-hidden="true" />
            </button>
        </div>
    );
}

export default function PhotoPicker({
    photos,
    onPhotosChange,
    file,
    onFileChange,
    maxFiles = Infinity,
    maxSizeMB = 15,
    maxTotalSizeMB = 150,
    accept = "image/*",
    label,
    hint,
    className,
    onError,
    scanDocument = false,
    keepTransparency = false,
}: PhotoPickerProps) {
    const cameraInputRef = useRef<HTMLInputElement>(null);
    const galleryInputRef = useRef<HTMLInputElement>(null);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [scannerOpen, setScannerOpen] = useState(false);

    const isMultiple = !!onPhotosChange;
    const currentPhotos = photos || [];
    const canAddMore = !isMultiple || currentPhotos.length < maxFiles;
    const maxSize = maxSizeMB * 1024 * 1024;
    const maxTotalSize = maxTotalSizeMB * 1024 * 1024;

    const setErr = (msg: string | null) => {
        setErrorMessage(msg);
        onError?.(msg);
    };

    const handleFiles = async (newFiles: FileList | File[] | null) => {
        if (!newFiles || newFiles.length === 0) return;
        setErr(null);
        const incoming = Array.from(newFiles);

        // Pre-compress images in background so submit is instant
        const compressedIncoming = await compressImages(incoming, { keepTransparency });

        if (isMultiple) {
            let currentTotal = currentPhotos.reduce((acc, f) => acc + f.size, 0);
            const validFiles: File[] = [];
            const errs: string[] = [];

            for (const f of compressedIncoming) {
                if (f.size > maxSize) {
                    errs.push(`"${f.name}" (${formatDecimal(f.size / (1024 * 1024))} Mo) dépasse ${maxSizeMB} Mo.`);
                    continue;
                }
                if (currentTotal + f.size > maxTotalSize) {
                    errs.push(`Ajout de "${f.name}" (${formatDecimal(f.size / (1024 * 1024))} Mo) dépasse la limite totale de ${maxTotalSizeMB} Mo.`);
                    continue;
                }
                if (maxFiles !== Infinity && currentPhotos.length + validFiles.length >= maxFiles) {
                    errs.push(`Limite de ${maxFiles} fichiers atteinte.`);
                    break;
                }
                currentTotal += f.size;
                validFiles.push(f);
            }

            if (errs.length > 0) {
                setErr(errs.join(' '));
            }

            if (validFiles.length > 0) {
                const combined = [...currentPhotos, ...validFiles];
                onPhotosChange?.(combined);
            }
        } else {
            const rawSelected = compressedIncoming[0];
            if (rawSelected) {
                const selected = await compressImage(rawSelected, undefined, undefined, { keepTransparency });
                if (selected.size > maxSize) {
                    setErr(`Le fichier "${selected.name}" (${formatDecimal(selected.size / (1024 * 1024))} Mo) dépasse la limite de ${maxSizeMB} Mo par fichier.`);
                    return;
                }
                if (selected.size > maxTotalSize) {
                    setErr(`Le fichier "${selected.name}" (${formatDecimal(selected.size / (1024 * 1024))} Mo) dépasse la limite totale de ${maxTotalSizeMB} Mo.`);
                    return;
                }
                onFileChange?.(selected);
            }
        }

        // Reset inputs to allow selecting same file again
        if (cameraInputRef.current) cameraInputRef.current.value = '';
        if (galleryInputRef.current) galleryInputRef.current.value = '';
    };

    const handleScanComplete = (scanned: File) => {
        setScannerOpen(false);
        void handleFiles([scanned]);
    };

    const handleScanFallback = () => {
        setScannerOpen(false);
        cameraInputRef.current?.click();
    };

    const removePhoto = (index: number) => {
        setErr(null);
        if (isMultiple) {
            const updated = currentPhotos.filter((_, i) => i !== index);
            onPhotosChange?.(updated);
        } else {
            onFileChange?.(null);
        }
    };

    const totalBytes = isMultiple
        ? currentPhotos.reduce((acc, p) => acc + p.size, 0)
        : (file ? file.size : 0);
    const totalMB = formatDecimal(totalBytes / (1024 * 1024));

    return (
        <div className={`${styles.selecteur} ${className ?? ''}`}>
            {label && (
                <div className={styles.entete}>
                    <label className="form-label">{label}</label>
                    {totalBytes > 0 && (
                        <span className={`${styles.taille} ${totalBytes > maxTotalSize ? styles.tailleDepassee : ''}`}>
                            Taille totale : {totalMB} Mo / {maxTotalSizeMB} Mo
                        </span>
                    )}
                </div>
            )}
            
            {canAddMore && (
                <div className={styles.choix}>
                    <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => (scanDocument ? setScannerOpen(true) : cameraInputRef.current?.click())}
                    >
                        <Camera size={16} aria-hidden="true" />
                        Appareil photo
                    </button>
                    <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => galleryInputRef.current?.click()}
                    >
                        <ImageIcon size={16} aria-hidden="true" />
                        Fichiers / Galerie
                    </button>
                </div>
            )}

            <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => handleFiles(e.target.files)}
                style={{ display: 'none' }}
            />
            <input
                ref={galleryInputRef}
                type="file"
                accept={accept}
                multiple={isMultiple}
                onChange={(e) => handleFiles(e.target.files)}
                style={{ display: 'none' }}
            />

            {scannerOpen && (
                <DocumentScanner
                    onComplete={handleScanComplete}
                    onClose={() => setScannerOpen(false)}
                    onFallback={handleScanFallback}
                />
            )}

            {hint && <span className={styles.aide}>{hint}</span>}

            {errorMessage && (
                <div role="alert" className={`alerte danger ${styles.erreur}`}>
                    <TriangleAlert size={18} aria-hidden="true" />
                    <span>{errorMessage}</span>
                    <button type="button" className={`icon-btn ${styles.fermer}`} onClick={() => setErr(null)} aria-label="Fermer l'erreur">
                        <X size={20} aria-hidden="true" />
                    </button>
                </div>
            )}

            {isMultiple && currentPhotos.length > 0 && (
                <div className={styles.apercus}>
                    {currentPhotos.map((p, i) => <FilePreview key={i} file={p} onRemove={() => removePhoto(i)} />)}
                </div>
            )}

            {!isMultiple && file && <FilePreview file={file} onRemove={() => removePhoto(0)} />}
        </div>
    );
}
