// Local PWA server with SPA fallback.
// Usage: node scripts/serve-pwa.js [port] (default: 8080).

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const DIST = path.join(__dirname, '..', 'dist');
const PORT = parseInt(process.argv[2] || '8080', 10);

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript',
    '.mjs': 'application/javascript',
    '.css': 'text/css',
    '.json': 'application/manifest+json',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.webp': 'image/webp',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.ttf': 'font/ttf',
    '.map': 'application/json',
    '.txt': 'text/plain',
};

function sendFile(res, filePath, status = 200) {
    fs.readFile(filePath, (err, buf) => {
        if (err) {
            res.writeHead(500);
            res.end('Error leyendo archivo');
            return;
        }
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(status, {
            'Content-Type': MIME[ext] || 'application/octet-stream',
            // Do not cache the SW or HTML so rebuilds are visible.
            'Cache-Control': (filePath.endsWith('firebase-messaging-sw.js') || filePath.endsWith('.html'))
                ? 'no-cache'
                : 'public, max-age=3600',
        });
        res.end(buf);
    });
}

const server = http.createServer((req, res) => {
    let urlPath = decodeURIComponent(req.url.split('?')[0]);
    if (urlPath === '/') urlPath = '/index.html';

    const filePath = path.join(DIST, urlPath);

    // Prevent path traversal outside dist/
    if (!filePath.startsWith(DIST)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
    }

    fs.stat(filePath, (err, stat) => {
        if (!err && stat.isFile()) {
            sendFile(res, filePath);
            return;
        }
        // For directories or missing paths, try .html (expo-router emits /home.html etc.).
        const htmlPath = filePath.endsWith('.html')
            ? filePath
            : path.join(DIST, urlPath + '.html');
        fs.stat(htmlPath, (e2, s2) => {
            if (!e2 && s2.isFile()) {
                sendFile(res, htmlPath);
                return;
            }
            // SPA fallback: everything else -> index.html (200, handled client-side).
            sendFile(res, path.join(DIST, 'index.html'));
        });
    });
});

server.listen(PORT, '0.0.0.0', () => {
    const nets = os.networkInterfaces();
    const ips = [];
    for (const name of Object.keys(nets)) {
        for (const net of nets[name] || []) {
            if (net.family === 'IPv4' && !net.internal) {
                ips.push(net.address);
            }
        }
    }
    console.log('Litorama PWA sirviendo dist/ en:');
    console.log('  PC (localhost):     http://localhost:' + PORT);
    for (const ip of ips) {
        console.log('  Móvil en misma red: http://' + ip + ':' + PORT);
    }
    console.log('  Emulador Android:   http://10.0.2.2:' + PORT);
    console.log('\nPresioná Ctrl+C para detener.');
});

server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
        console.error('El puerto ' + PORT + ' está en uso. Probá con: node scripts/serve-pwa.js 8081');
    } else {
        console.error(err);
    }
    process.exit(1);
});
