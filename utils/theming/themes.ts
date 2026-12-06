import {ThemeProp} from "react-native-paper/lib/typescript/types";
import {MD3LightTheme as DefaultTheme} from 'react-native-paper';

export type CustomThemeProp = {
    colors: {
        "custom": {
            "color": string,
            "onColor": string,
            "container": string,
            "onContainer": string
        }
    }
}
export const LIGHT_COLORS: ThemeProp & CustomThemeProp = {
    "colors": {
        "primary": "rgb(0, 62, 54)",
        "onPrimary": "rgb(255, 255, 255)",
        "primaryContainer": "rgb(31, 122, 109)",
        "onPrimaryContainer": "rgb(255, 255, 255)",

        "secondary": "rgb(34, 59, 54)",
        "onSecondary": "rgb(255, 255, 255)",
        "secondaryContainer": "rgb(89, 114, 108)",
        "onSecondaryContainer": "rgb(255, 255, 255)",

        "tertiary": "rgb(26, 57, 79)",
        "onTertiary": "rgb(255, 255, 255)",
        "tertiaryContainer": "rgb(83, 112, 136)",
        "onTertiaryContainer": "rgb(255, 255, 255)",

        "error": "rgb(116, 0, 6)",
        "onError": "rgb(255, 255, 255)",
        "errorContainer": "rgb(207, 44, 39)",
        "onErrorContainer": "rgb(255, 255, 255)",

        "background": "rgb(244, 251, 248)",
        "onBackground": "rgb(23, 29, 27)",

        "surface": "rgb(244, 251, 248)",
        "onSurface": "rgb(12, 18, 17)",

        "surfaceVariant": "rgb(218, 229, 225)",
        "onSurfaceVariant": "rgb(47, 56, 54)",

        "outline": "rgb(75, 84, 82)",
        "outlineVariant": "rgb(101, 111, 108)",

        "shadow": "rgb(0, 0, 0)",
        "scrim": "rgb(0, 0, 0)",

        "inverseSurface": "rgb(43, 50, 48)",
        "inverseOnSurface": "rgb(236, 242, 239)",
        "inversePrimary": "rgb(131, 213, 198)",

        "elevation": {
            "level0": "transparent",
            "level1": "rgb(239, 245, 242)",
            "level2": "rgb(227, 234, 231)",
            "level3": "rgb(216, 222, 219)",
            "level4": "rgb(210, 216, 213)",
            "level5": "rgb(205, 211, 208)"
        },

        "surfaceDisabled": "rgba(12, 18, 17, 0.12)",
        "onSurfaceDisabled": "rgba(12, 18, 17, 0.38)",
        "backdrop": "rgba(43, 50, 48, 0.4)",

        "custom": {
            "color": "rgb(144 74 67)",
            "onColor": "rgb(255 255 255)",
            "container": "rgb(255 218 214)",
            "onContainer": "rgb(115 51 45)"
        }
    }
}

export const DARK_COLORS: ThemeProp & CustomThemeProp = {
    "colors": {
        "primary": "rgb(176, 255, 239)",
        "onPrimary": "rgb(0, 0, 0)",
        "primaryContainer": "rgb(0, 80, 71)",
        "onPrimaryContainer": "rgb(159, 242, 226)",

        "secondary": "rgb(218, 246, 239)",
        "onSecondary": "rgb(0, 0, 0)",
        "secondaryContainer": "rgb(173, 200, 193)",
        "onSecondaryContainer": "rgb(0, 14, 11)",

        "tertiary": "rgb(229, 241, 255)",
        "onTertiary": "rgb(0, 0, 0)",
        "tertiaryContainer": "rgb(44, 74, 96)",
        "onTertiaryContainer": "rgb(255, 255, 255)",

        "error": "rgb(255, 236, 233)",
        "onError": "rgb(0, 0, 0)",
        "errorContainer": "rgb(255, 174, 164)",
        "onErrorContainer": "rgb(34, 0, 1)",

        "background": "rgb(14, 21, 19)",
        "onBackground": "rgb(221, 228, 225)",

        "surface": "rgb(14, 21, 19)",
        "onSurface": "rgb(255, 255, 255)",

        "surfaceVariant": "rgb(63, 73, 70)",
        "onSurfaceVariant": "rgb(255, 255, 255)",

        "outline": "rgb(232, 242, 238)",
        "outlineVariant": "rgb(186, 197, 193)",

        "shadow": "rgb(0, 0, 0)",
        "scrim": "rgb(0, 0, 0)",

        "inverseSurface": "rgb(221, 228, 225)",
        "inverseOnSurface": "rgb(0, 0, 0)",
        "inversePrimary": "rgb(0, 82, 72)",

        "elevation": {
            "level0": "transparent",
            "level1": "rgb(27, 33, 31)",
            "level2": "rgb(43, 50, 48)",
            "level3": "rgb(54, 61, 59)",
            "level4": "rgb(66, 72, 70)",
            "level5": "rgb(75, 81, 79)"
        },

        "surfaceDisabled": "rgba(221, 228, 225, 0.12)",
        "onSurfaceDisabled": "rgba(221, 228, 225, 0.38)",
        "backdrop": "rgba(43, 50, 48, 0.4)",

        "custom": {
            "color": "rgb(255 180 171)",
            "onColor": "rgb(86 30 25)",
            "container": "rgb(115 51 45)",
            "onContainer": "rgb(255 218 214)"
        }
    }
}

export const LIGHT = {
    ...DefaultTheme,
    dark : false,
    colors : LIGHT_COLORS.colors
}

export const DARK = {
    ...DefaultTheme,
    dark : true,
    colors : DARK_COLORS.colors
}