// Copy the MaterialCommunityIcons TTF into assets/fonts so Expo exports it
// under /assets/assets/fonts/ instead of serving it from node_modules paths.
const fs = require('fs');
const path = require('path');

const src = require.resolve('@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/MaterialCommunityIcons.ttf');
const dest = path.join(__dirname, '..', 'assets', 'fonts', 'MaterialCommunityIcons.ttf');

fs.copyFileSync(src, dest);
console.log(`[copy-icon-font] ${path.basename(src)} -> assets/fonts/`);
