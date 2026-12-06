const {withMainActivity, withMainApplication} = require('expo/config-plugins');

const MARKER = 'withFixedFontScale';
const IMPORTS = ['android.content.Context', 'android.content.res.Configuration'];

// The layout expects a fixed text size, so the font scale is pinned to 1 in both contexts
// React Native reads it from. Only fontScale is overridden, so dark mode and locale still apply.
const ATTACH_BASE_CONTEXT = `
  // ${MARKER}: ignore the system font size; the layout is designed for a fixed text size.
  override fun attachBaseContext(base: Context) {
    val configuration = Configuration().apply { fontScale = 1f }
    super.attachBaseContext(base.createConfigurationContext(configuration))
  }
`;

function addFixedFontScale(contents, className) {
    if (contents.includes(MARKER)) {
        return contents;
    }

    let result = contents;
    for (const name of IMPORTS) {
        if (!new RegExp(`^import ${name.replace(/\./g, '\\.')}$`, 'm').test(result)) {
            result = result.replace(/^(package .+)$/m, `$1\nimport ${name}`);
        }
    }

    const classDeclaration = new RegExp(`^class ${className}\\b.*\\{$`, 'm');
    if (!classDeclaration.test(result)) {
        throw new Error(`with-fixed-font-scale: could not find the ${className} class declaration`);
    }
    return result.replace(classDeclaration, match => `${match}\n${ATTACH_BASE_CONTEXT}`);
}

function assertKotlin(language, file) {
    if (language !== 'kt') {
        throw new Error(`with-fixed-font-scale: ${file} must be Kotlin, got "${language}"`);
    }
}

module.exports = function withFixedFontScale(config) {
    config = withMainApplication(config, config => {
        assertKotlin(config.modResults.language, 'MainApplication');
        config.modResults.contents = addFixedFontScale(config.modResults.contents, 'MainApplication');
        return config;
    });
    return withMainActivity(config, config => {
        assertKotlin(config.modResults.language, 'MainActivity');
        config.modResults.contents = addFixedFontScale(config.modResults.contents, 'MainActivity');
        return config;
    });
};
