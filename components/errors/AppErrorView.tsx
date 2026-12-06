import {Divider, Button, useTheme} from "react-native-paper";
import {appWidth, customColors, fontFamily, fontSize, size, spacing} from "@/utils/react";
import {BackHandler, DimensionValue, ImageBackground, Platform, StyleSheet, View} from "react-native";
import CustomText from "@/components/shared/CustomText";
import HorizontalView from "@/components/shared/HorizontalView";
import {externalWebSites, getShape} from "@/utils/resources";
import {useMemo} from "react";
import i18n from "@/i18n";
import { openURL } from "expo-linking";

export interface AppErrorViewProps {
    title? : string,
    message? : string,
    buttonText? : string,
    onButtonPress? : () => any,
    secondaryButton? : {
        text : string,
        icon? : string,
        onPress : () => any
    },
    includeReportButton? : boolean,
}
export default function AppErrorView(props : AppErrorViewProps) {
    const theme = useTheme();
    const defaultAction = () => {
        if (Platform.OS === 'android') {
            BackHandler.exitApp();
        }
    };
    const styles = StyleSheet.create({
        container : {
            backgroundColor : theme.colors.surface,
            height: size.FULL,
            width: size.FULL,
            alignItems: "stretch",
            justifyContent: "center",
            gap : spacing.NORMAL,
            padding : spacing.NORMAL
        },
        content : {
            width: '95%' as DimensionValue,
            maxWidth: Platform.OS === 'web' ? size.CUSTOM(appWidth.mobile) : '95%' as DimensionValue,
            alignSelf : 'center',
            gap : spacing.NORMAL
        },
        bottom : {
            flex : 1,
            justifyContent : 'flex-end',
            margin : -spacing.NORMAL
        },
        bottomImage : {
            transform : [{rotateZ : '180deg'}],
            height : "75%",
            width : size.FULL,
        }
    });
    const splittedTitle = useMemo(() => {
        const title = props.title ?? i18n.t('app.errorView.defaultTitle') ?? '';
        const splitted = title.split(" ");
        if(splitted.length > 1) {
            return [splitted[0], splitted.slice(1).join(" ")];
        }
        else return splitted;
    }, [props.title]);

    return (
        <View style={styles.container}>
            <ImageBackground
                style={{flex: 0.75, margin : -spacing.NORMAL}}
                source={getShape('shape-3')}
                tintColor={customColors.withOpacity(0.75, theme.colors.secondaryContainer)}
                resizeMode={"stretch"}
            />
            <View style={styles.content}>
                <HorizontalView>
                    <CustomText
                        color={theme.colors.error}
                        style={{fontSize : fontSize.CUSTOM(85), color : theme.colors.error }}
                        bold
                    >
                        #!?
                    </CustomText>
                    <View>
                        <CustomText variant={'headlineLarge'} fontFamily={fontFamily.KANIT} color={theme.colors.onSurface}>{splittedTitle[0]}</CustomText>
                        {
                            splittedTitle.length > 1 ? (
                                <CustomText variant={'headlineLarge'} fontFamily={fontFamily.KANIT} color={theme.colors.onSurface}>{splittedTitle[1]}</CustomText>
                            ) : null
                        }
                    </View>
                </HorizontalView>
                <Divider/>
                <CustomText
                    variant={'bodyMedium'}
                    color={theme.colors.onSurface}
                >
                    {props.message ?? i18n.t('app.errorView.defaultMessage')}
                </CustomText>
                <CustomText
                    variant={'bodyMedium'}
                    bolder
                    color={theme.colors.onSurface}
                >
                    {i18n.t('app.errorView.apology')}
                </CustomText>
                <HorizontalView>
                    {
                        (Platform.OS !== 'web' || props.onButtonPress) ? (
                            <Button
                                mode={'contained'}
                                style={{ flex: 1, marginTop : spacing.SMALL }}
                                icon={'reload'}
                                onPress={props.onButtonPress ?? defaultAction}
                            >
                                {props.buttonText ?? i18n.t('app.errorView.defaultButtonText')}
                            </Button>
                        ) : null
                    }
                    {
                        props.secondaryButton ? (
                            <Button
                                onPress={props.secondaryButton.onPress}
                                mode={'contained-tonal'}
                                icon={props.secondaryButton.icon}
                            >
                                {props.secondaryButton.text}
                            </Button>
                        ) : null
                    }
                </HorizontalView>
                {
                    props.includeReportButton ? (
                        <Button
                            buttonColor={theme.colors.surfaceVariant}
                            icon={'github'}
                            onPress={() => openURL(externalWebSites.reportIssue)}
                        >
                            {i18n.t('app.errorView.reportError')}
                        </Button>
                    ) : null
                }
            </View>
            <View style={styles.bottom}>
                <ImageBackground
                    style={styles.bottomImage}
                    source={getShape('shape-3')}
                    tintColor={customColors.withOpacity(0.75, theme.colors.secondaryContainer)}
                    resizeMode={"stretch"}
                />
            </View>
        </View>
    )
}
