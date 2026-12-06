const fs = require('fs');
const path = require('path');

// The service worker cannot read EXPO_PUBLIC_* variables, so the Firebase web config is written
// to public/firebase-config.js (not versioned), which the worker imports.
const ROOT = path.join(__dirname, '..');
const OUTPUT = path.join(ROOT, 'public', 'firebase-config.js');

for (const file of ['.env.local', '.env']) {
    try {
        process.loadEnvFile(path.join(ROOT, file));
    } catch {
        // Missing env files are fine; variables may come from the environment.
    }
}

const env = process.env;
const config = {
    apiKey: env.EXPO_PUBLIC_FIREBASE_API_KEY,
    authDomain: env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
    storageBucket: env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    appId: env.EXPO_PUBLIC_FIREBASE_APP_ID,
};
const complete = config.apiKey && config.projectId && config.messagingSenderId && config.appId;

fs.writeFileSync(OUTPUT, `self.FIREBASE_CONFIG = ${complete ? JSON.stringify(config, null, 2) : 'null'};\n`);
console.log(complete
    ? 'Wrote public/firebase-config.js'
    : 'Firebase env vars missing: web push is disabled in the service worker');
