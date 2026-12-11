/**
 * Archive ZIP sans compression (méthode « stored »), construite dans le navigateur.
 *
 * Les photos (JPEG, PNG, WebP) sont déjà compressées : les recompresser ne gagne
 * rien et coûte du temps. Construire l'archive côté client évite aussi la limite
 * de 4,5 Mo des réponses de fonction Vercel. Pas de ZIP64 : chaque fichier et
 * l'archive doivent rester sous 4 Go — largement au-dessus d'un lot de photos.
 * Noms encodés en UTF-8 (bit 11 des drapeaux généraux).
 */

export interface ZipEntry {
    name: string;
    data: Uint8Array;
    /** Date de modification inscrite dans l'archive (défaut : maintenant). */
    date?: Date;
}

let crcTable: Uint32Array | null = null;

function getCrcTable(): Uint32Array {
    if (crcTable) return crcTable;
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        table[n] = c >>> 0;
    }
    crcTable = table;
    return table;
}

/** CRC-32 (polynôme IEEE 802.3), celui qu'exige le format ZIP. */
export function crc32(data: Uint8Array): number {
    const table = getCrcTable();
    let crc = 0xffffffff;
    for (let i = 0; i < data.length; i++) crc = table[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
}

function dosDateTime(date: Date): { time: number; date: number } {
    const year = Math.max(1980, date.getFullYear());
    return {
        time: (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2),
        date: ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
    };
}

/**
 * Noms uniques dans l'archive : un doublon reçoit un suffixe « (2) », « (3) »…
 * avant son extension, sans quoi un extracteur écraserait l'un par l'autre.
 */
export function uniqueNames(names: string[]): string[] {
    const used = new Set<string>();
    return names.map(original => {
        let candidate = original;
        let i = 2;
        while (used.has(candidate.toLowerCase())) {
            const dot = original.lastIndexOf('.');
            candidate = dot > 0
                ? `${original.slice(0, dot)} (${i})${original.slice(dot)}`
                : `${original} (${i})`;
            i++;
        }
        used.add(candidate.toLowerCase());
        return candidate;
    });
}

/** Construit l'archive. Renvoie ses octets (à envelopper dans un Blob `application/zip`). */
export function buildStoreZip(entries: ZipEntry[]): Uint8Array {
    const encoder = new TextEncoder();
    const names = uniqueNames(entries.map(e => e.name));
    const locals: Uint8Array[] = [];
    const centrals: Uint8Array[] = [];
    let offset = 0;

    entries.forEach((entry, index) => {
        const nameBytes = encoder.encode(names[index]);
        const crc = crc32(entry.data);
        const size = entry.data.length;
        const { time, date } = dosDateTime(entry.date ?? new Date());

        const local = new Uint8Array(30 + nameBytes.length);
        const lv = new DataView(local.buffer);
        lv.setUint32(0, 0x04034b50, true);
        lv.setUint16(4, 20, true);          // version nécessaire
        lv.setUint16(6, 0x0800, true);      // noms UTF-8
        lv.setUint16(8, 0, true);           // méthode : stored
        lv.setUint16(10, time, true);
        lv.setUint16(12, date, true);
        lv.setUint32(14, crc, true);
        lv.setUint32(18, size, true);
        lv.setUint32(22, size, true);
        lv.setUint16(26, nameBytes.length, true);
        lv.setUint16(28, 0, true);
        local.set(nameBytes, 30);

        const central = new Uint8Array(46 + nameBytes.length);
        const cv = new DataView(central.buffer);
        cv.setUint32(0, 0x02014b50, true);
        cv.setUint16(4, 20, true);          // version créatrice
        cv.setUint16(6, 20, true);          // version nécessaire
        cv.setUint16(8, 0x0800, true);
        cv.setUint16(10, 0, true);
        cv.setUint16(12, time, true);
        cv.setUint16(14, date, true);
        cv.setUint32(16, crc, true);
        cv.setUint32(20, size, true);
        cv.setUint32(24, size, true);
        cv.setUint16(28, nameBytes.length, true);
        cv.setUint32(42, offset, true);     // position de l'en-tête local
        central.set(nameBytes, 46);

        locals.push(local, entry.data);
        centrals.push(central);
        offset += local.length + size;
    });

    const centralSize = centrals.reduce((sum, c) => sum + c.length, 0);
    const end = new Uint8Array(22);
    const ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);

    const out = new Uint8Array(offset + centralSize + end.length);
    let pos = 0;
    for (const part of [...locals, ...centrals, end]) {
        out.set(part, pos);
        pos += part.length;
    }
    return out;
}
