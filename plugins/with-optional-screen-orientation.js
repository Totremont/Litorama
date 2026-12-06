const {withAndroidManifest} = require('expo/config-plugins');

const FEATURES = ['android.hardware.screen.portrait', 'android.hardware.screen.landscape'];

// Google Play infers a required portrait feature from the orientation lock; declare both as optional.
module.exports = function withOptionalScreenOrientation(config) {
    return withAndroidManifest(config, config => {
        const manifest = config.modResults.manifest;
        const features = manifest['uses-feature'] ?? [];
        for (const name of FEATURES) {
            const existing = features.find(feature => feature.$['android:name'] === name);
            if (existing) {
                existing.$['android:required'] = 'false';
            } else {
                features.push({$: {'android:name': name, 'android:required': 'false'}});
            }
        }
        manifest['uses-feature'] = features;
        return config;
    });
};
