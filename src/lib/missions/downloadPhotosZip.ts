import { buildStoreZip, type ZipEntry } from '@/lib/zip/storeZip';
import { mediaFileUrl } from '@/lib/imageCompression';

export interface DownloadablePhoto {
    /** Clé R2, lue par `/api/media/file?key=`. */
    id: string;
    name: string;
}

/** Nom d'archive lisible : « <nom du poste> - <AAAA-MM-JJ>.zip », sans caractère interdit. */
export function zipFileName(missionName: string, missionDate: string): string {
    const safe = [...missionName]
        .map(c => (c.charCodeAt(0) < 32 || '\\/:*?"<>|'.includes(c) ? ' ' : c))
        .join('')
        .replace(/\s+/g, ' ')
        .trim() || 'poste';
    return `${safe} - ${missionDate}.zip`;
}

/** Déclenche l'enregistrement d'un Blob dans le navigateur. */
export function saveBlob(blob: Blob, fileName: string): void {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    // Laisse au navigateur le temps de lancer l'enregistrement avant de libérer l'URL.
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Télécharge toutes les photos puis les range dans une archive ZIP construite
 * dans le navigateur. Une photo illisible fait échouer l'ensemble : une archive
 * incomplète passerait inaperçue.
 */
export async function buildPhotosZip(
    photos: DownloadablePhoto[],
    onProgress?: (done: number, total: number) => void,
): Promise<Blob> {
    const entries: ZipEntry[] = [];
    let done = 0;
    for (const photo of photos) {
        const url = mediaFileUrl(photo.id);
        if (!url) continue;
        const res = await fetch(url);
        if (!res.ok) throw new Error(`Photo « ${photo.name} » illisible (${res.status})`);
        entries.push({ name: photo.name, data: new Uint8Array(await res.arrayBuffer()) });
        done++;
        onProgress?.(done, photos.length);
    }
    const bytes = buildStoreZip(entries);
    return new Blob([bytes.buffer as ArrayBuffer], { type: 'application/zip' });
}
