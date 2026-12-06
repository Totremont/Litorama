import HighText from "@/components/shared/HighText";
import {StyleSheet, View} from "react-native";
import {useCallback, useState} from "react";
import {useTheme} from "react-native-paper";
import {HasParentStyle, WeekDay} from "@/utils/types/shared-types";
import {customColors, spacing} from "@/utils/react";
import {getDayFromDate, weekDayKeys} from "@/utils/times";
import i18n from "@/i18n";

const weekOrder = [
    WeekDay.MONDAY,
    WeekDay.TUESDAY,
    WeekDay.WEDNESDAY,
    WeekDay.THURSDAY,
    WeekDay.FRIDAY,
    WeekDay.SATURDAY,
    WeekDay.SUNDAY,
];

interface WeekViewerProps {
    selected : WeekDay[]
}
export default function WeekViewer(props : WeekViewerProps & HasParentStyle) {
    const theme = useTheme();
    const styles = StyleSheet.create({
        container : {
            flexDirection : 'row',
            alignItems : 'center',
            gap : spacing.SMALL,
            flexWrap : 'wrap',
            justifyContent : 'space-evenly',
        }
    })
    const [today] = useState(() => getDayFromDate(Date.now()));

    const color = useCallback((day : WeekDay) => {
        if(props.selected.includes(day)) {
            if(day === today) return customColors.deepOrange
            else return theme.colors.tertiary
        }
        else return theme.colors.elevation.level2
    }, [props.selected, theme, today]);
    const onColor = useCallback((day : WeekDay) => {
        if(props.selected.includes(day)) {
            if(day === today) return customColors.onDeepOrange
            else return theme.colors.onTertiary
        }
        else return theme.colors.onSurface
    }, [props.selected, theme, today]);

    return (
        <View style={[props.parentStyle, styles.container]}>
            {
                weekOrder.map(day => (
                    <HighText
                        key={day}
                        text={i18n.t(`common.daysShort.${weekDayKeys[day]}`)}
                        textVariant={'labelMedium'}
                        contrast={true}
                        color={color(day)}
                        onColor={onColor(day)}
                        withBorder={!props.selected.includes(day)}
                    />
                ))
            }
        </View>
    )
}
