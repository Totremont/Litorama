'use strict';

const babelJest = require('babel-jest');
const {resolveBabelOptions} = require('jest-expo/src/resolveBabelOptions');

const upstream = babelJest.createTransformer(resolveBabelOptions(process.cwd()));

const DYNAMIC_IMPORT = /import\(\s*(['"]maplibre-gl\/dist\/maplibre-gl\.mjs['"])\s*\)/g;

module.exports = {
    getCacheKey(sourceText, sourcePath, transformOptions) {
        return upstream.getCacheKey(sourceText, sourcePath, transformOptions) + ':maplibre-dynamic-import';
    },
    process(sourceText, sourcePath, transformOptions) {
        const result = upstream.process(sourceText, sourcePath, transformOptions);
        const code = typeof result === 'string' ? result : result.code;
        const patched = code.replace(
            DYNAMIC_IMPORT,
            'Promise.resolve().then(() => require($1))',
        );
        if (typeof result === 'string') {
            return patched;
        }
        return {...result, code: patched};
    },
};
