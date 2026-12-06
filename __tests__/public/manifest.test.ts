import fs from 'fs';
import path from 'path';

const manifest = JSON.parse(
    fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'manifest.json'), 'utf8'),
);

describe('manifest.json', () => {
    it('launches into /home reusing the existing client', () => {
        expect(manifest.start_url).toBe('/home');
        expect(manifest.launch_handler).toEqual({client_mode: 'navigate-existing'});
        expect(manifest.id).toBe('/');
        expect(manifest.scope).toBe('/');
        expect(manifest.display).toBe('standalone');
    });

    it('references the regenerated maskable icons', () => {
        const maskable = manifest.icons.filter((icon: any) => icon.purpose === 'maskable');
        expect(maskable.map((icon: any) => icon.src)).toEqual([
            '/icons/icon-maskable-v2-192.png',
            '/icons/icon-maskable-v2-512.png',
        ]);
    });
});
