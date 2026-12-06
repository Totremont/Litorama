const fs = require('fs');

const GOOGLE_SERVICES_FILE = './cloud/google-services.json';

// Backend-specific values come from the environment (.env or EAS) instead of app.json.
module.exports = ({config}) => {
    const appwriteProjectId = process.env.EXPO_PUBLIC_APPWRITE_PROJECT_ID;
    const easProjectId = process.env.EAS_PROJECT_ID;
    const googleServicesFile = process.env.GOOGLE_SERVICES_JSON
        ?? (fs.existsSync(GOOGLE_SERVICES_FILE) ? GOOGLE_SERVICES_FILE : undefined);

    return {
        ...config,
        // Appwrite redirects native OAuth to appwrite-callback-<project id>.
        scheme: appwriteProjectId ? `appwrite-callback-${appwriteProjectId}` : 'litorama',
        android: {...config.android, ...(googleServicesFile && {googleServicesFile})},
        extra: {...config.extra, ...(easProjectId && {eas: {projectId: easProjectId}})},
    };
};
