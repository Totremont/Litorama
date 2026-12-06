// Copy the worker and shared ESM module; Metro cannot resolve import.meta URLs.
const fs = require('fs');
const path = require('path');

const distDir = path.join(__dirname, '..', 'node_modules', 'maplibre-gl', 'dist');
const publicDir = path.join(__dirname, '..', 'public');

for (const file of ['maplibre-gl-worker.mjs', 'maplibre-gl-shared.mjs']) {
    const src = path.join(distDir, file);
    const dest = path.join(publicDir, file);
    if (!fs.existsSync(src)) {
        console.warn(`[copy-maplibre-worker] ${file} not found in maplibre-gl/dist — skipping.`);
        continue;
    }
    fs.copyFileSync(src, dest);
    console.log(`[copy-maplibre-worker] ${file} -> public/`);
}
