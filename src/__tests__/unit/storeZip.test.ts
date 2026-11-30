import { describe, it, expect } from 'vitest';
import { buildStoreZip, crc32, uniqueNames } from '@/lib/zip/storeZip';

/** Relit l'archive via son répertoire central — ce que fait un extracteur. */
function readZip(bytes: Uint8Array): { name: string; data: Uint8Array; crc: number }[] {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const endPos = bytes.length - 22;
    expect(view.getUint32(endPos, true)).toBe(0x06054b50);
    const count = view.getUint16(endPos + 10, true);
    let pos = view.getUint32(endPos + 16, true);
    const out = [];
    const decoder = new TextDecoder();
    for (let i = 0; i < count; i++) {
        expect(view.getUint32(pos, true)).toBe(0x02014b50);
        expect(view.getUint16(pos + 10, true)).toBe(0); // stored
        const crc = view.getUint32(pos + 16, true);
        const size = view.getUint32(pos + 20, true);
        const nameLen = view.getUint16(pos + 28, true);
        const local = view.getUint32(pos + 42, true);
        const name = decoder.decode(bytes.subarray(pos + 46, pos + 46 + nameLen));
        expect(view.getUint32(local, true)).toBe(0x04034b50);
        const localNameLen = view.getUint16(local + 26, true);
        const start = local + 30 + localNameLen;
        out.push({ name, data: bytes.subarray(start, start + size), crc });
        pos += 46 + nameLen;
    }
    return out;
}

describe('crc32', () => {
    it('donne la valeur de référence pour « 123456789 »', () => {
        expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
    });

    it('vaut 0 pour un contenu vide', () => {
        expect(crc32(new Uint8Array())).toBe(0);
    });
});

describe('uniqueNames', () => {
    it('suffixe les doublons avant l\'extension, sans tenir compte de la casse', () => {
        expect(uniqueNames(['a.jpg', 'A.JPG', 'a.jpg', 'b'])).toEqual(['a.jpg', 'A (2).JPG', 'a (3).jpg', 'b']);
    });

    it('suffixe un nom sans extension', () => {
        expect(uniqueNames(['photo', 'photo'])).toEqual(['photo', 'photo (2)']);
    });
});

describe('buildStoreZip', () => {
    it('produit une archive relisible avec contenus et CRC exacts', () => {
        const a = new Uint8Array([1, 2, 3, 4, 5]);
        const b = new TextEncoder().encode('scène été');
        const zip = buildStoreZip([{ name: 'été.jpg', data: a }, { name: 'été.jpg', data: b }]);
        const entries = readZip(zip);
        expect(entries.map(e => e.name)).toEqual(['été.jpg', 'été (2).jpg']);
        expect([...entries[0].data]).toEqual([...a]);
        expect([...entries[1].data]).toEqual([...b]);
        expect(entries[0].crc).toBe(crc32(a));
    });

    it('archive vide valide', () => {
        const zip = buildStoreZip([]);
        expect(zip.length).toBe(22);
        expect(readZip(zip)).toEqual([]);
    });
});
