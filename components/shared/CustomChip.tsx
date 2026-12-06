import {Chip, useTheme,Icon} from "react-native-paper";
import {ReactNode, useMemo} from "react";
import { ColorState} from "@/utils/types/shared-types";

import type {IconSource} from "react-native-paper/lib/typescript/components/Icon";
import {customColors, iconSize} from "@/utils/react";

export interface CustomChipProps {
    children: ReactNode,
    colorMode?: ColorMode,
    mode?: 'flat' | 'outlined',
    compact?: boolean,
    disabled?: boolean,
    onPress?: () => void,
    selected?: boolean,
    icon?: IconSource,
    showSelectedCheck?: boolean,
    customColors? : ColorState
}

export enum ColorMode {
    PRIMARY = 'PRIMARY',
    SECONDARY = 'SECONDARY',
    TERTIARY = 'TERTIARY',
}
export function CustomChip(props: CustomChipProps) {
    const theme = useTheme();
    const colorMode = useMemo<ColorState | undefined>(() => {
        const opacity = 0.1;
        if (props.colorMode) {
            switch (props.colorMode) {
                case ColorMode.PRIMARY:
                    return {
                        selected : {
                            color: theme.colors.primary,
                            onColor: theme.colors.onPrimary,
                        },
                        unselected : {
                            color : customColors.withOpacity(opacity, theme.colors.primary),
                            onColor : theme.colors.primary,
                        },
                    }
                case ColorMode.SECONDARY:
                    return {
                        selected : {
                            color: theme.colors.secondary,
                            onColor: theme.colors.onSecondary,
                        },
                        unselected : {
                            color : customColors.withOpacity(opacity, theme.colors.secondary),
                            onColor : theme.colors.secondary,
                        },
                    }
                case ColorMode.TERTIARY:
                    return {
                        selected : {
                            color: theme.colors.tertiary,
                            onColor: theme.colors.onTertiary,
                        },
                        unselected : {
                            color : customColors.withOpacity(opacity, theme.colors.tertiary),
                            onColor : theme.colors.tertiary,
                        },
                    }
                default:
                    return undefined;
            }
        }
        return undefined;
    }, [props.colorMode, theme.colors.primary, theme.colors.onPrimary, theme.colors.secondary, theme.colors.onSecondary, theme.colors.tertiary, theme.colors.onTertiary]);

    const colors = props.customColors ?? colorMode;

    const selectedColorState = props.selected ? colors?.selected : colors?.unselected;

    const icon = useMemo(() => {
        const ChipIcon = () => props.icon ? (
            <Icon
                size={iconSize.SMALL_EXTRA}
                source={props.icon}
                color={selectedColorState?.onColor}
            />
        ) : undefined;

        return ChipIcon;
    }, [props.icon, selectedColorState])

    return (
        <Chip
            icon={icon}
            disabled={props.disabled}
            onPress={props.onPress}
            showSelectedCheck={props.showSelectedCheck}
            mode={props.mode}
            compact={props.compact}
            selected={props.selected}
            style={{backgroundColor: selectedColorState?.color}}
            textStyle={{color: selectedColorState?.onColor}}
        >
            {props.children}
        </Chip>
    );
}