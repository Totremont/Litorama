// Generates the PWA icons from assets/images/ sources into public/icons/.
// Usage: node scripts/generate-pwa-icons.js

const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const SRC_LEGACY = path.join(__dirname, '..', 'assets', 'images', 'legacy-icon.png');
const SRC_ADAPTIVE = path.join(__dirname, '..', 'assets', 'images', 'adaptative-icon.png');
const SRC_SPLASH = path.join(__dirname, '..', 'assets', 'images', 'splash-icon.png');
const SRC_NOTIFICATION = path.join(path.dirname(SRC_SPLASH), 'notification-icon.png');
const OUT_DIR = path.join(__dirname, '..', 'public', 'icons');

async function main() {
    fs.mkdirSync(OUT_DIR, { recursive: true });

    // "any" icons with ~15% padding so Chrome's circle mask doesn't crop the art.
    for (const size of [192, 512]) {
        const inner = Math.round(size * 0.85);
        const pad = Math.floor((size - inner) / 2);
        await sharp(SRC_LEGACY)
            .resize(inner, inner)
            .extend({
                top: pad, left: pad,
                bottom: size - inner - pad, right: size - inner - pad,
                background: {r: 0, g: 0, b: 0, alpha: 0},
            })
            .png()
            .toFile(path.join(OUT_DIR, `icon-${size}.png`));
    }

    // Maskable icons for Android, center-cropped so the masked art looks ~5% smaller.
    await sharp(SRC_ADAPTIVE).extract({left: 109, top: 109, width: 806, height: 806}).resize(192, 192).flatten({background: '#ffffff'}).png().toFile(path.join(OUT_DIR, 'icon-maskable-v2-192.png'));
    await sharp(SRC_ADAPTIVE).extract({left: 109, top: 109, width: 806, height: 806}).resize(512, 512).flatten({background: '#ffffff'}).png().toFile(path.join(OUT_DIR, 'icon-maskable-v2-512.png'));

    // apple-touch-icon (iOS ignores the manifest), 180x180 from the plain icon.
    await sharp(SRC_LEGACY).extract({left: 162, top: 162, width: 700, height: 700}).resize(180, 180).png().toFile(path.join(OUT_DIR, 'apple-touch-icon.png'));

    // Standard 32x32 favicon (the current favicon.png is 48x48).
    await sharp(SRC_LEGACY).resize(32, 32).png().toFile(path.join(OUT_DIR, 'favicon-32.png'));

    await sharp(SRC_ADAPTIVE)
        .trim()
        .resize(176, 176, {fit: 'contain', background: {r: 0, g: 0, b: 0, alpha: 0}})
        .extend({top: 8, bottom: 8, left: 8, right: 8, background: {r: 0, g: 0, b: 0, alpha: 0}})
        .png()
        .toFile(path.join(OUT_DIR, 'notification-icon-192.png'));
    await sharp(SRC_NOTIFICATION).resize(96, 96).png().toFile(path.join(OUT_DIR, 'notification-badge-96.png'));

    console.log('Iconos PWA generados en', path.relative(process.cwd(), OUT_DIR));
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
