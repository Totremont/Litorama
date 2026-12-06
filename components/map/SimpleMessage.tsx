import {Icon, Surface} from "react-native-paper";
import {borderRadius, customColors, iconSize, spacing} from "@/utils/react";
import {StyleSheet, View} from "react-native";
import CustomText from "@/components/shared/CustomText";
import {HasParentStyle} from "@/utils/types/shared-types";

import {useEffect, useState} from "react";
import i18n from "@/i18n";

export interface SimpleMessageProps {
    visible : boolean
}
export default function SimpleMessage(props : SimpleMessageProps & HasParentStyle) {
    const styles = StyleSheet.create({
        container : {
            flexDirection : 'row',
            gap : spacing.SMALL,
            backgroundColor : customColors.amber,
            borderRadius : borderRadius.NORMAL,
            padding : spacing.SMALL,
            alignItems: 'center',
        },
        alert : {
            flex: 1,
            alignItems : 'stretch',
            gap : spacing.SMALL_EXTRA
        }
    });

    const [visible, setVisible] = useState<boolean>(props.visible);

    useEffect(() => {
        const t = setTimeout(() => setVisible(props.visible), 0);
        if(props.visible) {
            setTimeout(() => {
                setVisible(false)
            }, 7000)
        }
        return () => clearTimeout(t);
    }, [props.visible]);

    return (
        visible ? (
            <Surface style={[styles.container, props.parentStyle]}>
                <Icon
                    source={'information'}
                    size={iconSize.SMALL}
                    color={customColors.onAmber}
                />
                <View style={styles.alert}>
                    <CustomText variant={'labelSmall'} color={customColors.onAmber} bold>
                        {i18n.t('map.simpleMessage.title')}
                    </CustomText>
                    <CustomText variant={'labelSmall'} color={customColors.onAmber}>
                        {i18n.t('map.simpleMessage.body')}
                    </CustomText>
                </View>
            </Surface>
        ) : null
    )
}