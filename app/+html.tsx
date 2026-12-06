import * as React from 'react';
import { ScrollViewStyleReset } from 'expo-router/html';

// Web HTML shell and PWA metadata.
// @see https://docs.expo.dev/router/reference/static-rendering/#root-html
export default function RootHTML({ children }: { children: React.ReactNode }) {
    return (
        <html lang="es">
            <head>
                <meta charSet="utf-8" />
                <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
                <meta
                    name="viewport"
                    content="width=device-width, initial-scale=1, viewport-fit=cover"
                />

                {/* PWA manifest */}
                <link rel="manifest" href="/manifest.json" />

                {/* Initial theme-color; _layout.tsx syncs it with the active theme */}
                <meta name="theme-color" media="(prefers-color-scheme: light)" content="#e3eae7" />
                <meta name="theme-color" media="(prefers-color-scheme: dark)" content="#2b3230" />
                <meta name="description" content="Una aplicación pensada para fomentar el reciclaje y la gestión responsable de residuos." />

                {/* iOS: Home Screen install + status bar */}
                <meta name="apple-mobile-web-app-capable" content="yes" />
                <meta name="mobile-web-app-capable" content="yes" />
                <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
                <meta name="apple-mobile-web-app-title" content="Litorama" />
                <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />

                {/* Favicon */}
                <link rel="icon" type="image/png" href="/icons/favicon-32.png" />
                <link rel="shortcut icon" href="/favicon.ico" />
                {/* Chrome Android uses the largest <link> icon for shortcuts */}
                <link rel="icon" type="image/png" sizes="512x512" href="/icons/icon-512.png" />

                {/* Service Worker registration (production only) */}
                <script dangerouslySetInnerHTML={{ __html: SW_REGISTER_SCRIPT }} />

                {/* Persistent desktop scrollbars (macOS overlay scrollbars auto-hide) */}
                <style dangerouslySetInnerHTML={{ __html: SCROLLBAR_CSS }} />

                <ScrollViewStyleReset />

                {/* Reclaims the iOS standalone dead strip; must follow ScrollViewStyleReset */}
                <style dangerouslySetInnerHTML={{ __html: STANDALONE_HEIGHT_CSS }} />
            </head>
            <body>{children}</body>
        </html>
    );
}

// Persistent scrollbars on fine-pointer devices only
const SCROLLBAR_CSS = `
@media (any-pointer: fine) {
  @supports selector(::-webkit-scrollbar) {
    * {
      scrollbar-width: auto;
      scrollbar-color: auto;
    }
    *:not([style*="scrollbar-width"])::-webkit-scrollbar {
      width: 10px;
      height: 10px;
    }
    *:not([style*="scrollbar-width"])::-webkit-scrollbar-track {
      background: transparent;
    }
    *:not([style*="scrollbar-width"])::-webkit-scrollbar-thumb {
      background: rgba(128, 128, 128, 0.45);
      border-radius: 5px;
      border: 2px solid transparent;
      background-clip: padding-box;
    }
    *:not([style*="scrollbar-width"])::-webkit-scrollbar-thumb:hover {
      background: rgba(128, 128, 128, 0.7);
      background-clip: padding-box;
    }
    ::-webkit-scrollbar-corner {
      background: transparent;
    }
  }
  @supports not selector(::-webkit-scrollbar) {
    * {
      scrollbar-width: thin;
      scrollbar-color: rgba(128, 128, 128, 0.45) transparent;
    }
  }
}
`;

// Reclaim the iOS standalone dead strip below the web viewport
const STANDALONE_HEIGHT_CSS = `
@media (display-mode: standalone) {
  html, body, #root {
    height: 100vh;
    height: 100lvh;
  }
}
`;

// Skip registration and clear stale caches on development hosts.
const SW_REGISTER_SCRIPT = `
if ('serviceWorker' in navigator) {
  window.addEventListener('load', function () {
    var host = location.hostname;
    var isDev = /^(localhost|127\\.0\\.0\\.1|\\[?::1\\]?)$/.test(host) ||
      /\\.local$/.test(host) ||
      /^(10\\.|192\\.168\\.|172\\.(1[6-9]|2\\d|3[01])\\.)/.test(host);
    if (isDev) {
      // A stale SW would serve cached dev bundles: unregister, clear caches and reload once.
      navigator.serviceWorker.getRegistrations().then(function (regs) {
        if (!regs.length) return;
        regs.forEach(function (reg) { reg.unregister(); });
        if ('caches' in window) {
          caches.keys().then(function (keys) {
            keys.forEach(function (key) { caches.delete(key); });
          });
        }
        location.reload();
      });
      return;
    }
    navigator.serviceWorker.register('/firebase-messaging-sw.js', { scope: '/' })
      .catch(function (err) {
        console.warn('[PWA] No se pudo registrar el Service Worker:', err);
      });
  });
}
`;
