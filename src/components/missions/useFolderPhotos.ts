'use client';

import { useCallback, useEffect, useState } from 'react';
import { mediaListUrl } from '@/lib/imageCompression';
import { buildPhotosZip, saveBlob, zipFileName, type DownloadablePhoto } from '@/lib/missions/downloadPhotosZip';

/**
 * Photos d'un dossier de communication et téléchargement groupé en ZIP.
 * Seules les images sont gardées (`/api/media/photos?flat=true` renvoie aussi les PDF).
 */
export function useFolderPhotos(folderId: string, archiveName: { missionName: string; missionDate: string }) {
    const [photos, setPhotos] = useState<DownloadablePhoto[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [zipProgress, setZipProgress] = useState<{ done: number; total: number } | null>(null);

    useEffect(() => {
        const url = mediaListUrl(folderId, { flat: true });
        if (!url) { setLoading(false); return; }
        const controller = new AbortController();
        fetch(url, { signal: controller.signal })
            .then(async res => {
                if (!res.ok) throw new Error(res.status === 403 ? 'Accès refusé à ces photos' : 'Erreur de chargement des photos');
                const data = await res.json();
                const list = (data.photos ?? []) as { id: string; name: string; mimeType: string }[];
                setPhotos(list.filter(p => p.mimeType.startsWith('image/')).map(({ id, name }) => ({ id, name })));
            })
            .catch((e: unknown) => {
                if (controller.signal.aborted) return;
                console.error('Erreur chargement photos du poste', e);
                setError(e instanceof Error ? e.message : String(e));
            })
            .finally(() => { if (!controller.signal.aborted) setLoading(false); });
        return () => controller.abort();
    }, [folderId]);

    const downloadAll = useCallback(async () => {
        if (photos.length === 0 || zipProgress) return;
        setError(null);
        setZipProgress({ done: 0, total: photos.length });
        try {
            const blob = await buildPhotosZip(photos, (done, total) => setZipProgress({ done, total }));
            saveBlob(blob, zipFileName(archiveName.missionName, archiveName.missionDate));
        } catch (e: unknown) {
            console.error('Erreur création de l\'archive', e);
            setError('Le téléchargement de l\'archive a échoué. Réessayez.');
        } finally {
            setZipProgress(null);
        }
    }, [photos, zipProgress, archiveName.missionName, archiveName.missionDate]);

    return { photos, loading, error, zipProgress, downloadAll };
}
