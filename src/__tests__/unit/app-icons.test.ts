import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

const file = (url: string) => path.join(process.cwd(), 'public', url);
const manifest = JSON.parse(readFileSync(file('manifest.json'), 'utf8')) as {
    icons: { src: string; sizes: string; type: string; purpose: string }[];
    shortcuts: { icons: { src: string; sizes: string }[] }[];
};
const pngs = [...manifest.icons, ...manifest.shortcuts.flatMap(s => s.icons), { src: '/icons/martine-apple-180.png', sizes: '180x180' }]
    .filter(i => i.src.endsWith('.png'));

describe("icône de l'application", () => {
    it.each(pngs)('$src existe et mesure $sizes', async ({ src, sizes }) => {
        const { width, height } = await sharp(file(src)).metadata();
        expect(`${width}x${height}`).toBe(sizes);
    });

    it('le manifeste propose 192 et 512 px, et une version à masquer', () => {
        expect(manifest.icons.map(i => `${i.sizes} ${i.purpose}`)).toEqual(expect.arrayContaining(['192x192 any', '512x512 any', '512x512 maskable']));
    });

    it.each(['martine-maskable-512.png', 'martine-apple-180.png'])("%s n'a pas de transparence : le système découpe lui-même", async name => {
        expect((await sharp(file(`/icons/${name}`)).metadata()).hasAlpha).toBe(false);
    });

    it.each(['martine-192.png', 'martine-512.png', 'martine-apple-180.png', 'martine-maskable-512.png', 'martine.svg', 'martine-onglet.svg'])('%s a le fond rouge de la charte', async name => {
        const { data, info } = await sharp(file(`/icons/${name}`)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
        const i = (Math.floor(info.height / 2) * info.width + Math.round(info.width * 0.05)) * info.channels;
        expect([...data.subarray(i, i + 3)]).toEqual([0xe3, 0x06, 0x13]);
    });

    it.each(['src/app/layout.tsx', 'public/sw.js', 'public/manifest.json'])("%s : chaque icône citée existe, servie sans connexion depuis /icons", source => {
        const urls = [...readFileSync(path.join(process.cwd(), source), 'utf8').matchAll(/['"](\/[^'"]+\.(?:svg|png))['"]/g)].map(m => m[1]);
        const icons = urls.filter(u => u.includes('martine'));
        expect(icons.length).toBeGreaterThan(0);
        for (const url of icons) {
            expect(url.startsWith('/icons/')).toBe(true);
            expect(existsSync(file(url))).toBe(true);
        }
    });
});
