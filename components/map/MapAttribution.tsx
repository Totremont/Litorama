import {Image, Linking, Pressable, StyleSheet, Text, View} from "react-native";
import {Button, Portal} from "react-native-paper";
import Overlay from "@/components/shared/Overlay";
import CustomText from "@/components/shared/CustomText";
import {customColors, spacing} from "@/utils/react";
import {getImage} from "@/utils/resources";
import {MapTileProvider} from "@/services/map-service";
import i18n from "@/i18n";
import CustomDivider from "../shared/CustomDivider";

export const MAP_CREDIT_URLS = {
    OPENSTREETMAP: 'https://www.openstreetmap.org/copyright',
    MAPTILER: 'https://www.maptiler.com/copyright/',
    MAPTILER_SITE: 'https://www.maptiler.com/',
};

// The logo is 268x80
const LOGO_HEIGHT = 10;
const LOGO_WIDTH = LOGO_HEIGHT * 268 / 80;

// Raster tiles are always light, so the credits use fixed light colors in both themes
const styles = StyleSheet.create({
    container: {
        position: 'absolute',
        top: 2,
        left: 0,
        right: 0,
        alignItems: 'center',
        zIndex: 999,
        pointerEvents: 'box-none',
    },
    pill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.SMALL,
        paddingHorizontal: spacing.SMALL,
        borderRadius: 4,
        backgroundColor: customColors.withOpacity(0.70, customColors.white),
    },
    logo: {
        height: LOGO_HEIGHT,
        width: LOGO_WIDTH,
    },
    text: {
        fontSize: 9,
        lineHeight: 12,
        color: customColors.black,
    },
});

function openUrl(url: string) {
    void Linking.openURL(url).catch(() => {});
}

// Renders a credit sentence with the provider name in bold
function ProviderCredit(props: {text: string, name: string}) {
    const [before, after] = props.text.split('{name}');
    return (
        <CustomText variant={'bodyMedium'}>
            {before}
            <CustomText variant={'bodyMedium'} bold>{props.name}</CustomText>
            {after}
        </CustomText>
    );
}

// Text button with the external link icon on the right
function CreditLink(props: {label: string, url: string}) {
    return (
        <Button
            mode={'text'}
            icon={'open-in-new'}
            contentStyle={{flexDirection: 'row-reverse'}}
            onPress={() => openUrl(props.url)}
        >
            {props.label}
        </Button>
    );
}

export interface MapAttributionProps {
    // Unknown until the map reports which tile source it uses
    provider?: MapTileProvider,
    onPress: () => void,
}

// Credit line required by the OpenStreetMap licence and MapTiler's terms
export function MapAttribution(props: MapAttributionProps) {
    if (!props.provider) {
        return null;
    }
    const mapTiler = props.provider === MapTileProvider.MAPTILER;
    return (
        <View style={styles.container}>
            <View style={styles.pill}>
                {
                    mapTiler ? (
                        <Pressable
                            accessibilityRole={'link'}
                            accessibilityLabel={i18n.t('map.attribution.mapTilerLogo')}
                            onPress={() => openUrl(MAP_CREDIT_URLS.MAPTILER_SITE)}
                        >
                            <Image source={getImage('maptiler-logo')} style={styles.logo} resizeMode={'contain'}/>
                        </Pressable>
                    ) : null
                }
                <Pressable
                    accessibilityRole={'button'}
                    accessibilityLabel={i18n.t('map.attribution.button')}
                    onPress={props.onPress}
                >
                    <Text style={styles.text}>
                        {mapTiler ? '© MapTiler © OpenStreetMap' : '© OpenStreetMap'}
                    </Text>
                </Pressable>
            </View>
        </View>
    );
}

export interface MapCreditsOverlayProps {
    visible: boolean,
    setVisible: (visible: boolean) => void,
    provider?: MapTileProvider,
}

export function MapCreditsOverlay(props: MapCreditsOverlayProps) {
    const mapTiler = props.provider === MapTileProvider.MAPTILER;
    return (
        <Portal>
            <Overlay
                visible={props.visible}
                setVisible={props.setVisible}
                title={i18n.t('map.attribution.title')}
                dismissable={true}
                withDismissButton={true}
            >
                <View style={{gap: spacing.SMALL, alignItems: 'stretch'}}>
                    <ProviderCredit text={i18n.t('map.attribution.openStreetMap')} name={'OpenStreetMap'}/>
                    <CreditLink label={i18n.t('map.attribution.openStreetMapLink')} url={MAP_CREDIT_URLS.OPENSTREETMAP}/>
                    {
                        mapTiler ? (
                            <>
                                <ProviderCredit text={i18n.t('map.attribution.mapTiler')} name={'MapTiler'}/>
                                <CreditLink label={i18n.t('map.attribution.mapTilerLink')} url={MAP_CREDIT_URLS.MAPTILER}/>
                            </>
                        ) : null
                    }
                    <CustomDivider/>
                    <Button
                        mode={'contained-tonal'}
                        style={{alignSelf: 'stretch', marginTop: spacing.SMALL}}
                        onPress={() => props.setVisible(false)}
                    >
                        {i18n.t('map.attribution.close')}
                    </Button>
                </View>
            </Overlay>
        </Portal>
    );
}
