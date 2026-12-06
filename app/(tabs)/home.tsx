import {Platform, RefreshControl, StyleSheet, View} from "react-native";
import {Button, Divider, Icon, IconButton, Portal, Surface, useTheme} from "react-native-paper";
import {
    AppGlobalContext,
    borderRadius,
    customColors,
    fontFamily,
    fontSize,
    fontWeight,
    iconSize,
    routes,
    size,
    spacing,
    useExtendedTheme,
} from "@/utils/react";
import {ReactElement, useCallback, useContext, useEffect, useMemo, useRef, useState} from "react";
import {openURL} from "expo-linking";
import {getUserZoneByLocation} from "@/services/home-service";
import {AuthUser, HasParentStyle, PermissionType,} from "@/utils/types/shared-types";
import RichHeader from "@/components/shared/RichHeader";
import {getNextOperationalDay} from "@/services/map-service";
import {useFocusEffect, useRouter} from "expo-router";
import {getLoggedInUser} from "@/services/auth-service";
import {UserPhoto, Zone} from "@/utils/types/database";
import {formatTime, getDayFromDate} from "@/utils/times";
import CityNewViewer from "@/components/home/CityNewViewer";
import PhotoViewer from "@/components/assistant/PhotoViewer";
import CustomText from "@/components/shared/CustomText";
import HorizontalView from "@/components/shared/HorizontalView";
import {externalWebSites, getImage} from "@/utils/resources";
import {Image} from "expo-image";
import ViewIcon from "@/components/shared/ViewIcon";
import CustomDivider from "@/components/shared/CustomDivider";
import PrivacyDisclaimer from "@/components/shared/PrivacyDisclaimer";
import {InformationAlert, InformationAlertType} from "@/components/shared/InformationAlert";
import {openLegalPage} from "@/utils/legal";
import AnnouncementViewer from "@/components/home/AnnouncementViewer";
import AccountRemoval from "@/components/home/AccountRemoval";
import GlobalWrapper from "@/components/shared/GlobalWrapper";
import i18n from "@/i18n";

export default function Home() {
    const router = useRouter();
    const [refreshing, setRefreshing] = useState<boolean>(false);
    // Signal that will trigger refreshing in children
    const [refreshToggle, setRefreshToggle] = useState<boolean>(false);
    // Number of children refreshing
    const refreshQueue = useRef(0);
    const refreshingRef = useRef(false);

    const {pendingHomeRefresh, setPendingHomeRefresh, requestPermission, locationGranted} = useContext(AppGlobalContext);

    useEffect(() => {
        requestPermission(PermissionType.LOCATION);
        if(Platform.OS !== 'web') {
            requestPermission(PermissionType.NOTIFICATIONS);
        }
    }, [requestPermission]);

    const onRefresh = useCallback(() => {
        setRefreshToggle(prev => !prev);
        refreshingRef.current = true;
        setRefreshing(true);
        // GreetView, AnnouncementViewer, CityNewViewer, PhotoViewer, HeaderViewer
        refreshQueue.current = 5;
    }, []);

    const onChildrenFinishedRefreshing = useCallback(() => {
        if (refreshingRef.current) {
            refreshQueue.current = refreshQueue.current - 1;
            if (!refreshQueue.current) {
                refreshingRef.current = false;
                setRefreshing(false);
            }
        }
    }, []);

    const onSelectPhoto = useCallback((photo: UserPhoto) => {
        router.push({
            pathname: routes.ASSISTANT,
            params: {photoId: photo.$id}
        });
    }, [router]);

    const movedChildren = useMemo(() => {
        return [{
            child : (
                <View style={{margin: -spacing.NORMAL}}>
                    <NotificationBanner/>
                    <HeaderViewer
                        locationGranted={locationGranted}
                        refreshToggle={refreshToggle}
                        onFinishRefreshing={onChildrenFinishedRefreshing}
                    />
                </View>
            ),
            position : 0
        },
        {
            child : (
                <CityNewViewer 
                    refreshToggle={refreshToggle} 
                    onFinishRefreshing={onChildrenFinishedRefreshing}
                />
            ),
            position : 4
        },
        {
            child : (
                <PhotoViewer 
                    refreshToggle={refreshToggle} 
                    onFinishRefreshing={onChildrenFinishedRefreshing}
                    onSelectPhoto={onSelectPhoto}
                />
            ),
            position : 10
        }
    ];
    }, [locationGranted, refreshToggle, onChildrenFinishedRefreshing, onSelectPhoto]);

    // Refresh on focus only when returning from the assistant.
    useFocusEffect(useCallback(() => {
        if (pendingHomeRefresh) {
            setPendingHomeRefresh(false);
            onRefresh();
        }
    }, [pendingHomeRefresh, setPendingHomeRefresh, onRefresh]));

    return (
        <GlobalWrapper
            refreshControl={
                <RefreshControl refreshing={refreshing} onRefresh={onRefresh}/>
            }
            movedChildren={movedChildren}
        >
            <GreetView refreshToggle={refreshToggle} onFinishRefreshing={onChildrenFinishedRefreshing}/>
            <AnnouncementViewer
                locationGranted={locationGranted}
                refreshToggle={refreshToggle}
                onFinishRefreshing={onChildrenFinishedRefreshing}
            />
            <Divider/>
            <Divider/>
            <RichHeader
                badgeText={i18n.t('home.tools.badge')}
                titleFontFamily={fontFamily.KANIT}
                titleVariant={'headlineSmall'}
                title={i18n.t('home.tools.heading')}
                subtitle={i18n.t('home.tools.subtitle')}
                iconSrc={'tools'}
            />
            <MapTool/>
            <AssistantTool/>
            <Divider/>
            <Divider/>
            <SiteViewer/>
            <AccountRemoval/>
        </GlobalWrapper>
    )
}

function GreetView(props : {refreshToggle : boolean, onFinishRefreshing : () => any}) {
    const theme = useTheme();
    const {setAppBarMenuVisible} = useContext(AppGlobalContext);
    const [user, setUser] = useState<AuthUser>();

    useEffect(() => {
        getLoggedInUser()
            .then(u => setUser(u))
            .catch(() => {})
            .finally(props.onFinishRefreshing);
    }, [props.refreshToggle, props.onFinishRefreshing]);

    return (
        <View style={{gap: spacing.SMALL}}>
            <RichHeader
                iconSrc='hand-wave'
                title={i18n.t('home.greet.hello', {name: user?.name ?? i18n.t('home.greet.anonymous')})}
                titleVariant={'headlineSmall'}
                maxTitleLines={1}
                titleColor={theme.colors.primary}
                titleFontFamily={fontFamily.KANIT}
                subtitle={i18n.t('home.greet.subtitle')}

            >
                <IconButton
                    mode='contained'
                    onPress={() => setAppBarMenuVisible(true)}
                    icon='cog'
                />
            </RichHeader>
        </View>
    )
}

// Banner shown above HeaderViewer while notifications are disabled
export function NotificationBanner(): ReactElement | null {
    const {pushGranted, pushChecked, togglePermissionVisibility} = useContext(AppGlobalContext);
    const style = useMemo(() => StyleSheet.create({
        container: {
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: spacing.NORMAL,
            paddingVertical: spacing.SMALL_EXTRA,
            backgroundColor: customColors.deepOrange,
            gap: spacing.SMALL,
        },
    }), []);

    if (!pushChecked || pushGranted) {
        return null;
    }

    return (
        <View style={style.container}>
            <Icon
                size={iconSize.SMALL}
                color={customColors.onDeepOrange}
                source={'information'}
            />
            <CustomText
                color={customColors.onDeepOrange}
                variant={'bodySmall'}
                style={{flex: 1}}
            >
                {i18n.t('home.pushBanner.message')}
            </CustomText>
            <Button
                mode={'text'}
                textColor={customColors.onAmber}
                onPress={togglePermissionVisibility}
            >
                {i18n.t('home.pushBanner.enable')}
            </Button>
        </View>
    )
}

function HeaderViewer(props: HasParentStyle & { locationGranted : boolean, refreshToggle : boolean, onFinishRefreshing : () => any }): ReactElement {
    const theme = useExtendedTheme();
    const style = useMemo(() => StyleSheet.create({
        container: {
            flexDirection: "row",
            alignItems: "center",
            paddingHorizontal: spacing.NORMAL,
            paddingVertical: spacing.SMALL,
            backgroundColor: theme.colors.secondaryContainer,
            gap: spacing.SMALL
        },
        highlight: {
            fontWeight: fontWeight.BOLD,
            color: theme.colors.tertiary,
        }
    }), [theme.colors.secondaryContainer, theme.colors.tertiary]);
    const [zone, setZone] = useState<Zone | null>(null);
    const [nextDay, setNextDay] = useState<string>();
    const {locationGranted} = props;

    const fetchZone = useCallback(() => {
        if (!locationGranted) {
            return Promise.resolve().then(() => {
                setZone(null);
                setNextDay(undefined);
            });
        }
        return getUserZoneByLocation().then(z => {
            if (z) {
                const today = getDayFromDate(Date.now());
                const next = getNextOperationalDay(z.schedule, z.startTime, z.endTime);
                if (next === today) {
                    setNextDay(i18n.t('home.wasteHeader.today'));
                } else {
                    setNextDay(next!.toString());
                }
                setZone(z);
            } else {
                setZone(null);
                setNextDay(undefined);
            }
        });
    }, [locationGranted]);

    // Runs on mount, on location change and on every refresh toggle change.
    useEffect(() => {
        fetchZone().finally(props.onFinishRefreshing);
    }, [locationGranted, props.refreshToggle, fetchZone, props.onFinishRefreshing]);

    return (
        <View style={[props.parentStyle, style.container]}>
            <Icon
                size={iconSize.SMALL}
                color={theme.colors.surface}
                source={zone ? 'truck' : 'delete-empty'}/>
            {
                zone
                    ? (
                        <CustomText
                            color={theme.colors.onSecondaryContainer}
                            variant={'bodySmall'}
                        >
                            {i18n.t('home.wasteHeader.collectionLabel')}
                            <CustomText
                                color={theme.colors.onSecondaryContainer}
                                variant={'bodySmall'}
                                bolder
                            >
                                {` ${nextDay ?? ''}`}
                            </CustomText>
                            {` ${i18n.t('home.wasteHeader.between')} `}
                            <CustomText
                                color={theme.colors.onSecondaryContainer}
                                variant={'bodySmall'}
                                bold
                            >
                                {`${formatTime(zone.startTime, false)} ${i18n.t('home.wasteHeader.hoursSuffix')} `}
                            </CustomText>
                            -
                            <CustomText
                                color={theme.colors.onSecondaryContainer}
                                variant={'bodySmall'}
                                bold
                            >
                                {` ${formatTime(zone.endTime, false)} ${i18n.t('home.wasteHeader.hoursSuffix')} `}
                            </CustomText>
                        </CustomText>
                    ) : (
                        <CustomText
                            color={theme.colors.onSecondaryContainer}
                            variant={'bodySmall'}
                        >
                            {i18n.t('home.wasteHeader.noScheduleHint')}
                        </CustomText>
                    )
            }
        </View>
    )
}

function MapTool() {
    const theme = useExtendedTheme();
    const router = useRouter();

    const styles = useMemo(() => StyleSheet.create({
        container: {
            elevation : 2,
            alignItems: 'stretch',
            gap: spacing.NORMAL,
            borderRadius: borderRadius.NORMAL,
            paddingBottom: spacing.NORMAL,
            backgroundColor: theme.colors.tertiaryContainer
        },
        image: {
            minHeight: size.CUSTOM(250),
            maxHeight: size.CUSTOM(250),
            borderTopLeftRadius: borderRadius.NORMAL,
            borderTopRightRadius: borderRadius.NORMAL
        },
        footer: {
            flex: 1,
            paddingHorizontal: spacing.NORMAL,
            gap: spacing.NORMAL,
        },
        feats: {
            flex: 1,
            justifyContent: 'space-evenly',
            alignItems: 'baseline'
        },
        feat: {
            alignItems: "center",
            gap: spacing.SMALL,
        },
        icon: {
            borderRadius: borderRadius.FULL,
            padding: spacing.SMALL,
        },
        text: {
            color: theme.colors.onTertiaryContainer,
            wordWrap: 'wrap',
            textAlign: 'center'
        },
        title: {
            textAlign: 'auto',
            color: theme.colors.onTertiary,
            backgroundColor: theme.colors.tertiary,
            width: size.FULL,
            paddingHorizontal: spacing.NORMAL,
        }
    }), [theme.colors.tertiaryContainer, theme.colors.onTertiaryContainer, theme.colors.onTertiary, theme.colors.tertiary])

    return (
        <Surface
            mode={'flat'}
            style={styles.container}
        >
            <Image
                style={styles.image}
                source={getImage('map')}
                contentFit={"cover"}
            />
            <CustomText
                variant={'headlineMedium'}
                fontFamily={fontFamily.KANIT}
                color={theme.colors.onTertiary}
                style={styles.title}
            >
                {i18n.t('home.tools.map.title')}
            </CustomText>
            <HorizontalView style={{paddingHorizontal: spacing.NORMAL, gap : spacing.NORMAL}}>
                <View style={{gap: spacing.SMALL_EXTRA, flex: 1}}>
                    <CustomText variant={'bodyMedium'} color={theme.colors.onTertiaryContainer}>
                        {i18n.t('home.tools.map.description')}
                    </CustomText>
                    <CustomText variant={'bodyMedium'} bold color={theme.colors.onTertiaryContainer}>
                        {i18n.t('home.tools.map.highlight')}
                    </CustomText>
                </View>
                <Icon
                    source={'compass'}
                    size={iconSize.CUSTOM(70)}
                    color={theme.colors.tertiary}
                />
            </HorizontalView>
            <CustomDivider
                color={customColors.withOpacity(0.25, theme.colors.tertiary)}
                style={{marginHorizontal: spacing.NORMAL}}
            />
            <View style={styles.footer}>
                <HorizontalView style={styles.feats}>
                    <ViewIcon
                        iconSrc={'recycle'}
                        backgroundColor={customColors.green}
                        iconColor={customColors.onGreen}
                        textColor={theme.colors.onTertiaryContainer}
                    >
                        {i18n.t('home.tools.map.ecopuntos')}
                    </ViewIcon>
                    <ViewIcon
                        iconSrc={'truck'}
                        backgroundColor={customColors.deepOrange}
                        iconColor={customColors.onDeepOrange}
                        textColor={theme.colors.onTertiaryContainer}
                    >
                        {i18n.t('home.tools.map.collection')}
                    </ViewIcon>
                    <ViewIcon
                        iconSrc={'lightning-bolt'}
                        backgroundColor={customColors.blue}
                        iconColor={customColors.onBlue}
                        textColor={theme.colors.onTertiaryContainer}
                    >
                        {i18n.t('home.tools.map.outages')}
                    </ViewIcon>
                    <ViewIcon
                        iconSrc={'calendar'}
                        backgroundColor={customColors.yellow}
                        iconColor={customColors.onYellow}
                        textColor={theme.colors.onTertiaryContainer}
                    >
                        {i18n.t('home.tools.map.events')}
                    </ViewIcon>
                </HorizontalView>
                <Button
                    icon={"compass"}
                    buttonColor={theme.colors.tertiary}
                    mode="contained"
                    onPress={() => router.push(routes.MAP)}
                >
                    {i18n.t('home.tools.visit')}
                </Button>
            </View>
        </Surface>
    )
}

function AssistantTool(): ReactElement {
    const theme = useExtendedTheme();
    const router = useRouter();
    const styles = useMemo(() => StyleSheet.create({
        container: {
            elevation : 2,
            alignItems: "stretch",
            alignSelf: "stretch",
            gap: spacing.NORMAL,
            backgroundColor: theme.colors.primaryContainer,
            borderRadius: borderRadius.NORMAL,
            paddingBottom: spacing.NORMAL
        },
        header: {
            paddingHorizontal: spacing.NORMAL,
            backgroundColor: theme.colors.primary,
        },
        image: {
            height: size.CUSTOM(250),
            maxHeight: size.CUSTOM(250),
            borderTopLeftRadius: borderRadius.NORMAL,
            borderTopRightRadius: borderRadius.NORMAL
        },
        text: {
            gap: spacing.SMALL,
            flex: 1,
        },
        layout : {
            marginTop : -spacing.NORMAL,
            padding : spacing.NORMAL,
            gap : spacing.NORMAL,
            alignItems : 'stretch'
        },
        content: {
            width : size.FULL,
            gap : spacing.NORMAL
        },
        icon : {
            padding : spacing.SMALL,
            borderRadius : borderRadius.FULL,
            backgroundColor : theme.colors.onPrimaryContainer,
        },
        process: {
            alignItems: 'baseline',
            justifyContent: 'space-around',
            padding: spacing.SMALL,
            borderRadius: borderRadius.NORMAL,
            backgroundColor: theme.colors.primary
        },
    }), [theme.colors.primaryContainer, theme.colors.primary, theme.colors.onPrimaryContainer])

    return (
        <Surface mode={'flat'} style={styles.container}>
            <Image
                style={styles.image}
                source={getImage('ecopunto')}
                contentFit={'cover'}
            />
            <HorizontalView style={styles.header}>
                <CustomText
                    variant="headlineLarge"
                    style={{fontSize: fontSize.CUSTOM(42), marginTop: spacing.SMALL_EXTRA, width : size.FULL}}
                    color={theme.colors.onPrimary}
                    fontFamily={fontFamily.ALEX_BRUSH}
                    textAlign={'center'}
                >
                    {i18n.t('home.tools.assistant.title')}
                </CustomText>
            </HorizontalView>
            <View style={styles.layout}>
                <CustomText
                    color={theme.colors.onPrimaryContainer}
                    variant={'bodyMedium'}
                    textAlign={'center'}
                    bold
                >
                    {i18n.t('home.tools.assistant.description')}
                </CustomText>
                <HorizontalView style={styles.content}>
                    <View style={{ flex: 1, gap: spacing.SMALL }}>
                        <CustomText
                            color={theme.colors.onPrimaryContainer}
                            variant={'bodyMedium'}
                        >
                            {i18n.t('home.tools.assistant.learn')}
                        </CustomText>
                        <CustomText
                            color={theme.colors.onPrimaryContainer}
                            variant={'bodyMedium'}
                        >
                            {i18n.t('home.tools.assistant.impact')}
                        </CustomText>
                    </View>
                    <View style={styles.icon}>
                        <Icon
                            source={'recycle'}
                            size={iconSize.CUSTOM(45)}
                            color={theme.colors.primaryContainer}
                        />
                    </View>
                </HorizontalView>
                <CustomDivider
                    color={customColors.withOpacity(0.25, theme.colors.onPrimaryContainer)}
                />
                <View>
                    <CustomText
                        fontFamily={fontFamily.KANIT}
                        variant={'titleMedium'}
                        color={theme.colors.secondary}
                        textAlign={'center'}
                        bold
                    >
                        {i18n.t('home.tools.assistant.howItWorksTitle')}
                    </CustomText>
                    <CustomText 
                        textAlign={'center'} 
                        variant={'bodyMedium'} 
                        color={theme.colors.onPrimaryContainer}
                    >
                        <CustomText 
                            textAlign={'center'} 
                            variant={'bodyMedium'} 
                            color={theme.colors.onPrimaryContainer} 
                            bold
                        >
                            {i18n.t('home.tools.assistant.title')}
                        </CustomText> 
                        {' ' + i18n.t('home.tools.assistant.howItWorksDescription')}
                    </CustomText>
                </View>
                <HorizontalView style={styles.process}>
                    <ViewIcon
                        iconSrc={'image'}
                        backgroundColor={customColors.blue}
                        iconColor={customColors.onBlue}
                    >
                        <View>
                            <CustomText
                                variant={'labelLarge'}
                                textAlign={'center'}
                                bold
                                color={theme.colors.onPrimary}
                            >
                                {i18n.t('home.tools.assistant.steps.uploadTitle')}
                            </CustomText>
                            <CustomText
                                textAlign={'center'}
                                variant={'labelMedium'}
                                color={theme.colors.onPrimary}
                            >
                                {i18n.t('home.tools.assistant.steps.uploadSubtitle')}
                            </CustomText>
                        </View>
                    </ViewIcon>
                    <ViewIcon
                        iconSrc={'recycle'}
                        backgroundColor={customColors.teal}
                        iconColor={customColors.onTeal}
                    >
                        <View>
                            <CustomText
                                variant={'labelLarge'}
                                textAlign={'center'}
                                bold
                                color={theme.colors.onPrimary}
                            >
                                {i18n.t('home.tools.assistant.steps.learnTitle')}
                            </CustomText>
                            <CustomText
                                textAlign={'center'}
                                variant={'labelMedium'}
                                color={theme.colors.onPrimary}
                            >
                                {i18n.t('home.tools.assistant.steps.learnSubtitle')}
                            </CustomText>
                        </View>
                    </ViewIcon>
                </HorizontalView>
                <CustomDivider
                    style={{marginTop : spacing.SMALL}}
                    color={customColors.withOpacity(0.25, theme.colors.onPrimaryContainer)}
                />
                <CustomText
                    color={theme.colors.secondary}
                    bolder
                    variant={'labelMedium'}
                    textAlign={'center'}
                >
                    {i18n.t('home.tools.assistant.cta')}
                </CustomText>
                <View style={[styles.content, {gap: spacing.NORMAL}]}>
                    <Button
                        onPress={() => router.push(routes.ASSISTANT)}
                        mode="contained"
                        icon={'star-four-points'}
                    >
                        {i18n.t('home.tools.visit')}
                    </Button>
                    <CustomText
                        color={theme.colors.onPrimaryContainer}
                        style={{textAlign: 'center'}}
                        variant={'labelSmall'}
                    >
                        {i18n.t('home.tools.assistant.disclaimer')}
                    </CustomText>
                </View>
            </View>
        </Surface>
    )
}

export function SiteViewer(): ReactElement {
    const theme = useTheme();
    const [privacyVisible, setPrivacyVisible] = useState(false);
    const [legalError, setLegalError] = useState(false);
    const styles = useMemo(() => StyleSheet.create({
        container : {
            gap : spacing.NORMAL,
        },
        header : {
            padding : spacing.NORMAL,
            backgroundColor : theme.colors.surfaceVariant,
            borderRadius : borderRadius.NORMAL,
            gap : spacing.SMALL,
            alignItems : 'stretch'
        }
    }), [theme.colors.surfaceVariant])
    return (
        <>
            <View style={styles.container}>
                <View style={styles.header}>
                    <CustomText
                        variant={'headlineSmall'}
                        color={theme.colors.onSurfaceVariant}
                        fontFamily={fontFamily.KANIT}
                    >
                        {i18n.t('home.sites.title')}
                    </CustomText>
                </View>
                <HorizontalView>
                    <View style={[styles.header, {flex : 1}]}>
                        <CustomText variant={'titleMedium'} bold textAlign={'center'} color={theme.colors.onSurfaceVariant}>
                            {i18n.t('home.sites.santaFe')}
                        </CustomText>
                        <HorizontalView style={{justifyContent : 'space-evenly', gap : 0}}>
                            <IconButton
                                icon={'newspaper'}
                                mode={'contained'}
                                containerColor={theme.colors.primary}
                                iconColor={theme.colors.onPrimary}
                                onPress={() => openURL(externalWebSites.santaFe.site)}
                            />
                            <IconButton
                                icon={'instagram'}
                                mode={'contained'}
                                containerColor={theme.colors.tertiary}
                                iconColor={theme.colors.onTertiary}
                                onPress={() => openURL(externalWebSites.santaFe.instagram)}
                            />
                            <IconButton
                                icon={'youtube'}
                                mode={'contained'}
                                containerColor={theme.colors.error}
                                iconColor={theme.colors.onError}
                                onPress={() => openURL(externalWebSites.santaFe.youtube)}
                            />
                        </HorizontalView>
                    </View>
                    <View style={[styles.header, {flex : 1}]}>
                        <CustomText variant={'titleMedium'} bold textAlign={'center'} color={theme.colors.onSurfaceVariant}>
                            {i18n.t('home.sites.santoTome')}
                        </CustomText>
                        <HorizontalView style={{justifyContent : 'space-evenly', gap : 0}}>
                            <IconButton
                                icon={'newspaper'}
                                mode={'contained'}
                                containerColor={theme.colors.primary}
                                iconColor={theme.colors.onPrimary}
                                onPress={() => openURL(externalWebSites.santoTome.site)}
                            />
                            <IconButton
                                icon={'facebook'}
                                mode={'contained'}
                                containerColor={theme.colors.secondary}
                                iconColor={theme.colors.onSecondary}
                                onPress={() => openURL(externalWebSites.santoTome.facebook)}
                            />
                            <IconButton
                                icon={'instagram'}
                                mode={'contained'}
                                containerColor={theme.colors.tertiary}
                                iconColor={theme.colors.onTertiary}
                                onPress={() => openURL(externalWebSites.santoTome.instagram)}
                            />
                        </HorizontalView>
                    </View>
                </HorizontalView>
                <View style={[styles.header, {gap : spacing.NORMAL}]}>
                    <CustomText
                        variant={'titleMedium'}
                        bold
                        textAlign={'center'}
                        color={theme.colors.onSurfaceVariant}
                    >
                        {i18n.t('home.sites.other')}
                    </CustomText>
                    <CustomText variant={'bodySmall'} color={theme.colors.onSurfaceVariant}>
                        {i18n.t('home.sites.description')}
                    </CustomText>
                    <CustomText variant={'bodySmall'} bold color={theme.colors.onSurface}>
                        {i18n.t('home.sites.audience')}
                    </CustomText>
                    <CustomText variant={'bodySmall'} color={theme.colors.onSurfaceVariant}>
                        {i18n.t('home.sites.sourceInfo')}
                    </CustomText>
                    <CustomText variant={'bodySmall'} color={theme.colors.onSurface} bold>
                        {i18n.t('home.sites.disclaimer')}
                    </CustomText>
                    <Divider/>
                    <HorizontalView>
                        <Button
                            mode={'contained-tonal'}
                            icon={'file-document-outline'}
                            style={{flex : 1}}
                            onPress={() => openLegalPage('terms').catch(() => setLegalError(true))}
                        >
                            {i18n.t('home.sites.terms')}
                        </Button>
                        <Button
                            mode={'contained-tonal'}
                            icon={'shield-account'}
                            style={{flex : 1}}
                            onPress={() => setPrivacyVisible(true)}
                        >
                            {i18n.t('home.sites.privacy')}
                        </Button>
                    </HorizontalView>
                </View>
            </View>
            <Portal>
                <PrivacyDisclaimer visible={privacyVisible} setVisible={setPrivacyVisible}/>
                <InformationAlert
                    visible={legalError}
                    setVisible={setLegalError}
                    message={i18n.t('common.errors.generic')}
                    type={InformationAlertType.ERROR}
                />
            </Portal>
        </>
    );
}

