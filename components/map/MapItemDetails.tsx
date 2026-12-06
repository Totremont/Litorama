import {
    AnyMapDataType,
    getMapExportUrl,
    getMapExportUniversalUrl,
    getItemDistance,
    getMapaDataType,
    getNextOperationalDay,
    pointInsideZone,
} from "@/services/map-service";
import {
    City,
    ColorPair,
    formatCity,
    GarbageType,
    LatLng,
    MapDataType,
    PermissionType,
    Time,
    Transient,
    WeekDay,
    ZoneScheduleType
} from "@/utils/types/shared-types";
import {LayoutChangeEvent, Linking, Platform, ScrollView, StyleSheet, View} from "react-native";
import {AppGlobalContext, borderRadius, customColors, fontFamily, iconSize, routes, size, spacing, useExtendedTheme} from "@/utils/react";
import {ReactNode, useContext, useEffect, useMemo, useState} from "react";
import {Button, Divider, Icon, Portal, useTheme} from "react-native-paper";
import KeyRow from "@/components/shared/KeyRow";
import HighText from "@/components/shared/HighText";
import {Image} from 'expo-image';
import {CityNewEvent, EcoPunto, PowerOutage, Zone} from "@/utils/types/database";
import {
    allWeekDays, DayFormat,
    formatDay,
    formatTime, getDayFromDate,
} from "@/utils/times";
import {externalWebSites, getImage} from "@/utils/resources";
import CustomText from "@/components/shared/CustomText";
import EmptyView from "@/components/shared/EmptyView";
import RemoteImage from "@/components/shared/RemoteImage";
import HorizontalView from "@/components/shared/HorizontalView";
import {ColorMode, CustomChip} from "@/components/shared/CustomChip";
import ViewIcon from "@/components/shared/ViewIcon";
import WeekViewer from "@/components/shared/WeekViewer";
import {InformationAlert, InformationAlertType} from "@/components/shared/InformationAlert";
import Overlay from "@/components/shared/Overlay";
import {getCityNewCategory} from "@/components/map/MarkerDrawer";
import {createCalendarEvent, openCalendarEvent} from "@/services/calendar-service";
import {useRouter} from "expo-router";
import i18n from "@/i18n";
import { getAnnouncementStatus } from "@/services/home-service";
import { formatDistance } from "@/utils/distance";
import useDesktopScrollControls from "@/utils/useDesktopScrollControls";

export interface MapDetailsViewProps {
    item?: AnyMapDataType,
    home?: LatLng,
    onBack: () => void,
    onContentHeightChange?: (height: number) => void,
    summaryAreaHeight?: number
}

interface ItemDetailsProps<T> {
    item: Transient<T>,
    home?: LatLng,
    onContentHeightChange?: (height: number) => void,
    summaryAreaHeight?: number
}

export interface MapDetailsLayoutProps {
    header: ReactNode,
    // Overview shown alone in the collapsed sheet; keeps a fixed size when expanded
    summary?: ReactNode,
    footer: ReactNode,
    children: ReactNode,
    // Height reserved for the header + summary band in the collapsed sheet
    summaryAreaHeight?: number,
    onContentHeightChange?: (height: number) => void
}

export function MapDetailsLayout(props: MapDetailsLayoutProps) {
    const [headerHeight, setHeaderHeight] = useState(0);
    const [summaryHeight, setSummaryHeight] = useState(0);
    const [bodyHeight, setBodyHeight] = useState(0);
    const [footerHeight, setFooterHeight] = useState(0);
    const showDesktopScrollControls = useDesktopScrollControls();
    const {onContentHeightChange} = props;
    // The summary band keeps a fixed size so it never resizes during sheet drags
    const summaryBandHeight = props.summaryAreaHeight == null
        ? undefined
        : Math.max(0, props.summaryAreaHeight - headerHeight);

    useEffect(() => {
        if (!onContentHeightChange) {
            return;
        }
        const total = headerHeight + summaryHeight + bodyHeight + footerHeight;
        const t = setTimeout(() => onContentHeightChange(total), 0);
        return () => clearTimeout(t);
    }, [headerHeight, summaryHeight, bodyHeight, footerHeight, onContentHeightChange]);

    return (
        <View style={{flex: 1, minHeight: 0}}>
            <View
                style={{flexShrink: 0, gap: spacing.NORMAL, paddingBottom: spacing.NORMAL}}
                onLayout={(event: LayoutChangeEvent) => setHeaderHeight(event.nativeEvent.layout.height)}
            >
                {props.header}
            </View>
            <ScrollView
                style={{height: summaryBandHeight, flexGrow: 0, flexShrink: 0, marginBottom : spacing.SMALL}}
                nestedScrollEnabled
                showsHorizontalScrollIndicator={showDesktopScrollControls}
                contentContainerStyle={{gap: spacing.SMALL, paddingBottom: spacing.SMALL, flexGrow: 1}}
                onLayout={(event: LayoutChangeEvent) => setSummaryHeight(event.nativeEvent.layout.height)}
            >
                {props.summary}
            </ScrollView>
            <ScrollView
                style={{flex: 1, minHeight: 0}}
                nestedScrollEnabled
                showsHorizontalScrollIndicator={showDesktopScrollControls}
                contentContainerStyle={{gap: spacing.SMALL, paddingBottom: spacing.SMALL}}
                onContentSizeChange={(_, h) => setBodyHeight(h)}
            >
                {props.children}
            </ScrollView>
            <View
                style={{flexShrink: 0, paddingVertical: spacing.NORMAL}}
                onLayout={(event: LayoutChangeEvent) => setFooterHeight(event.nativeEvent.layout.height)}
            >
                {props.footer}
            </View>
        </View>
    );
}

const mapItemDetailsStyles = StyleSheet.create({
    container: {
        flex: 1,
        minHeight: 0,
        width: size.FULL,
        alignItems: "stretch",
    },
});

export default function MapItemDetails(props: MapDetailsViewProps) {
    const {item, home, onBack, onContentHeightChange, summaryAreaHeight} = props;

    useEffect(() => {
        if (item) {
            return;
        }
        const t = setTimeout(() => onBack(), 0);
        return () => clearTimeout(t);
    }, [item, onBack]);

    const DetailView = useMemo(() => {
        if (!item) {
            return null;
        }
        switch (getMapaDataType(item)) {
            case MapDataType.ECOPUNTOS:
                const ecopunto = item as Transient<EcoPunto>;
                return (
                    <EcoPuntoDetails item={ecopunto} home={home} onContentHeightChange={onContentHeightChange} summaryAreaHeight={summaryAreaHeight}/>
                );
            case MapDataType.TRUCK_ZONES:
                const zone = item as Transient<Zone>;
                return <TruckZoneDetails item={zone} home={home} onContentHeightChange={onContentHeightChange} summaryAreaHeight={summaryAreaHeight}/>;
            case MapDataType.POWER_OUTAGE_ZONES:
                const outage = item as Transient<PowerOutage>;
                return <PowerOutageDetails key={outage.$id} item={outage} home={home} onContentHeightChange={onContentHeightChange} summaryAreaHeight={summaryAreaHeight}/>;
            case MapDataType.CITY_EVENTS:
                const event = item as Transient<CityNewEvent>;
                return <CityEventDetails key={event.$id} item={event} home={home} onContentHeightChange={onContentHeightChange} summaryAreaHeight={summaryAreaHeight}/>;
        }
    }, [item, home, onContentHeightChange, summaryAreaHeight]);

    return (
        <View style={mapItemDetailsStyles.container}>
            {DetailView}
        </View>
    )
}

function EcoPuntoDetails(props: ItemDetailsProps<EcoPunto>) {
    const theme = useExtendedTheme();
    const styles = useMemo(() => StyleSheet.create({
        layout: {
            flex: 1,
            minHeight: 0
        },
        image: {
            width: size.CUSTOM(150),
            height: size.CUSTOM(110),
            borderRadius: borderRadius.SMALL
        },
        scroll: {
            flex: 1,
            borderRadius: borderRadius.NORMAL,
            backgroundColor: theme.colors.surfaceVariant
        },
        text: {
            gap: spacing.SMALL,
            paddingVertical: spacing.SMALL_EXTRA,
            paddingHorizontal: spacing.NORMAL,
        },
        materials: {
            borderRadius: borderRadius.NORMAL,
            paddingVertical: spacing.NORMAL,
            paddingHorizontal: spacing.SMALL,
            backgroundColor: theme.colors.surfaceVariant,
            justifyContent: 'space-evenly',
            alignItems : 'flex-start',
        }
    }), [theme.colors.surfaceVariant]);

    const router = useRouter();

    const distance = useMemo(() => {
        const distance = getItemDistance(props.item, props.home);
        return distance ? formatDistance(distance) : formatCity(props.item.city);
    }, [props.item, props.home]);

    const exportUrl = useMemo(() => {
        return getMapExportUrl(props.item);
    }, [props.item]);

    const onExportPressed = () => {
        if (!exportUrl) {
            return;
        }
        if (Platform.OS === 'android') {
            void Linking.openURL(exportUrl).catch(() => {
                const fallbackUrl = getMapExportUniversalUrl(props.item);
                if (fallbackUrl) {
                    void Linking.openURL(fallbackUrl).catch(() => undefined);
                }
            });
            return;
        }
        void Linking.openURL(exportUrl);
    }

    return (
        <View style={styles.layout}>
            <MapDetailsLayout
                header={<>
                    <HorizontalView style={{alignItems: 'stretch', gap: spacing.NORMAL}}>
                    <Image
                        source={getImage(props.item.isEcoCarga ? 'ecocarga' : 'ecopunto')}
                        contentFit="cover"
                        style={styles.image}
                        transition={250}
                    />
                    <View style={{gap: spacing.SMALL}}>
                        <View style={{gap: spacing.SMALL_EXTRA}}>
                            <CustomText variant={'titleMedium'} fontFamily={fontFamily.KANIT} bolder
                                        color={theme.colors.primary}>{props.item.name}</CustomText>
                            <CustomText variant={'labelMedium'} color={theme.colors.onSurface}>
                                {props.item.isEcoCarga ? i18n.t('map.item.ecoCarga') : i18n.t('map.item.ecoPunto')}
                            </CustomText>
                        </View>
                        <HorizontalView>
                            <HighText
                                text={distance}
                                contrast={true}
                                color={theme.colors.tertiary}
                                onColor={theme.colors.onTertiary}
                            />
                            {
                                props.item.isLibrary ? (
                                    <HighText text={i18n.t('map.item.library')} color={theme.colors.primary}
                                              icon={'book-open-variant'}/>
                                ) : null
                            }
                        </HorizontalView>
                    </View>
                </HorizontalView>
                    <Divider/>
                </>}
                footer={
                    <HorizontalView style={{marginTop : spacing.NORMAL}}>
                        <Button
                            mode={'contained-tonal'}
                            style={{flex : 1}}
                            icon={'recycle'}
                            onPress={() => router.push(routes.ASSISTANT)}
                        >
                            {i18n.t('map.ecoPunto.learnToRecycle')}
                        </Button>
                        {
                            exportUrl ? (
                                <Button
                                    style={{flex : 1}}
                                    mode={'contained'}
                                    icon={'map'}
                                    onPress={onExportPressed}
                                >
                                    {i18n.t('map.ecoPunto.export')}
                                </Button>
                            ) : null
                        }
                    </HorizontalView>
                }
                onContentHeightChange={props.onContentHeightChange}
                summaryAreaHeight={props.summaryAreaHeight}
                summary={
                    <View style={[styles.scroll, styles.text]}>
                        {
                            props.item.isEcoCarga ? (
                                <KeyRow
                                    icon={'recycle'}
                                    collapsed={true}
                                    iconSize={iconSize.SMALL}
                                    iconCentered={true}
                                    iconColor={theme.colors.onSurfaceVariant}
                                >
                                    <HighlightedText
                                        text={i18n.t('map.ecoPunto.ecoCargaDesc')}
                                        color={theme.colors.onSurfaceVariant}
                                        highlightColor={theme.colors.primary}
                                    />
                                </KeyRow>
                            ) : (
                                <KeyRow
                                    icon={'recycle'}
                                    collapsed={true}
                                    iconSize={iconSize.SMALL}
                                    iconCentered={true}
                                    iconColor={theme.colors.onSurfaceVariant}
                                >
                                    <HighlightedText
                                        text={i18n.t('map.ecoPunto.ecoPuntoDesc')}
                                        color={theme.colors.onSurfaceVariant}
                                        highlightColor={theme.colors.primary}
                                    />
                                </KeyRow>
                            )
                        }
                        {
                            !props.item.isEcoCarga ? (
                                <KeyRow
                                    icon={'book-open-variant'}
                                    collapsed={true}
                                    iconSize={iconSize.SMALL}
                                    iconCentered={true}
                                    iconColor={theme.colors.onSurfaceVariant}
                                >
                                    <HighlightedText
                                        text={i18n.t('map.ecoPunto.librariesDesc')}
                                        color={theme.colors.onSurfaceVariant}
                                        highlightColor={theme.colors.tertiary}
                                    />
                                </KeyRow>
                            ) : null
                        }
                        {
                            !props.item.isEcoCarga ? (
                                <KeyRow
                                    icon={'handshake'}
                                    collapsed={true}
                                    iconSize={iconSize.SMALL}
                                    iconCentered={true}
                                    iconColor={theme.colors.onSurfaceVariant}
                                >
                                    <HighlightedText
                                        text={i18n.t('map.ecoPunto.amigosDesc')}
                                        color={theme.colors.onSurfaceVariant}
                                        highlightColor={theme.colors.secondary}
                                    />
                                </KeyRow>
                            ) : (
                                <KeyRow
                                    icon={'handshake'}
                                    collapsed={true}
                                    iconSize={iconSize.SMALL}
                                    iconCentered={true}
                                    iconColor={theme.colors.onSurfaceVariant}
                                >
                                    <HighlightedText
                                        text={i18n.t('map.ecoPunto.todaviaSirveDesc')}
                                        color={theme.colors.onSurfaceVariant}
                                        highlightColor={theme.colors.secondary}
                                    />
                                </KeyRow>
                            )
                        }
                    </View>
                }
            >
            <View style={{gap: spacing.SMALL}}>
                <KeyRow
                    parentStyle={{flex: 1}}
                    title={i18n.t('map.ecoPunto.direction')}
                    titleVariant={'titleSmall'}
                    labelColor={theme.colors.primary}
                    labelBold
                >
                    {`${props.item.address}, ${formatCity(props.item.city)}`}
                </KeyRow>
                <Schedule
                    days={props.item.schedule}
                    startTime={props.item.startTime}
                    endTime={props.item.endTime}
                    subtitle={props.item.isAutomatic ? i18n.t('map.ecoPunto.automaticAttention') : undefined}
                />
                <View style={{gap: spacing.NORMAL, marginTop: spacing.SMALL, alignItems: 'stretch'}}>
                    {
                        props.item.isEcoCarga ? (
                            <>
                                <HorizontalView style={styles.materials}>
                                    <ViewIcon
                                        parentStyle={{width : size.CUSTOM(115)}}
                                        iconSrc={'water-bottle'}
                                        customIcon={true}
                                        backgroundColor={theme.colors.secondary}
                                        iconColor={theme.colors.onSecondary}
                                    >
                                        <View style={{alignItems : 'center'}}>
                                            <CustomText
                                                variant={'labelMedium'}
                                                color={theme.colors.primary}
                                                bolder
                                            >
                                                {i18n.t('map.ecoPunto.steps.approach')}
                                            </CustomText>
                                            <CustomText
                                                variant={'labelMedium'}
                                                color={theme.colors.onSurfaceVariant}
                                                textAlign={'center'}
                                            >
                                                {i18n.t('map.ecoPunto.steps.approachDesc')}
                                            </CustomText>
                                        </View>
                                    </ViewIcon>
                                    <ViewIcon
                                        parentStyle={{width : size.CUSTOM(115)}}
                                        iconSrc={'format-color-fill'}
                                        backgroundColor={theme.colors.secondary}
                                        iconColor={theme.colors.onSecondary}
                                    >
                                        <View style={{alignItems : 'center'}}>
                                            <CustomText
                                                variant={'labelMedium'}
                                                color={theme.colors.primary}
                                                bolder
                                            >
                                                {i18n.t('map.ecoPunto.steps.load')}
                                            </CustomText>
                                            <CustomText
                                                variant={'labelMedium'}
                                                color={theme.colors.onSurfaceVariant}
                                                textAlign={'center'}
                                            >
                                                {i18n.t('map.ecoPunto.steps.loadDesc')}
                                            </CustomText>
                                        </View>
                                    </ViewIcon>
                                    <ViewIcon
                                        parentStyle={{width : size.CUSTOM(115)}}
                                        iconSrc={'cash'}
                                        backgroundColor={theme.colors.secondary}
                                        iconColor={theme.colors.onSecondary}
                                    >
                                        <View style={{alignItems : 'center'}}>
                                            <CustomText
                                                variant={'labelMedium'}
                                                color={theme.colors.primary}
                                                bolder
                                            >
                                                {i18n.t('map.ecoPunto.steps.pay')}
                                            </CustomText>
                                            <CustomText
                                                variant={'labelMedium'}
                                                color={theme.colors.onSurfaceVariant}
                                                textAlign={'center'}
                                            >
                                                {i18n.t('map.ecoPunto.steps.payDesc')}
                                            </CustomText>
                                        </View>
                                    </ViewIcon>
                                </HorizontalView>
                            </>
                        ) : (
                            <>
                                <HorizontalView style={styles.materials}>
                                    <ViewIcon
                                        parentStyle={{width : size.CUSTOM(75)}}
                                        iconSrc={'package-variant'}
                                        backgroundColor={theme.colors.secondary}
                                        iconColor={theme.colors.onSecondary}
                                        textColor={theme.colors.onSurfaceVariant}
                                    >
                                        <View style={{alignItems : 'center'}}>
                                            <View style={{alignItems : 'center'}}>
                                                <CustomText
                                                    variant={'labelLarge'}
                                                    color={theme.colors.onSurfaceVariant}
                                                    bold
                                                >
                                                    {i18n.t('map.ecoPunto.materials.paper')}
                                                </CustomText>
                                                <CustomText
                                                    variant={'labelLarge'}
                                                    color={theme.colors.onSurfaceVariant}
                                                    bold
                                                >
                                                    {i18n.t('map.ecoPunto.materials.cardboard')}
                                                </CustomText>
                                            </View>
                                        </View>
                                    </ViewIcon>
                                    <ViewIcon
                                        parentStyle={{width : size.CUSTOM(75)}}
                                        iconSrc={'soda-can'}
                                        customIcon={true}
                                        backgroundColor={theme.colors.secondary}
                                        iconColor={theme.colors.onSecondary}
                                        textColor={theme.colors.onSurfaceVariant}
                                    >
                                        <View style={{alignItems : 'center'}}>
                                            <CustomText
                                                variant={'labelLarge'}
                                                color={theme.colors.onSurfaceVariant}
                                                bold
                                            >
                                                {i18n.t('map.ecoPunto.materials.cans')}
                                            </CustomText>
                                        </View>
                                    </ViewIcon>
                                    <ViewIcon
                                        parentStyle={{width : size.CUSTOM(75)}}
                                        iconSrc={'glass-wine'}
                                        backgroundColor={theme.colors.secondary}
                                        iconColor={theme.colors.onSecondary}
                                        textColor={theme.colors.onSurfaceVariant}
                                    >
                                        <View style={{alignItems : 'center'}}>
                                            <CustomText
                                                variant={'labelLarge'}
                                                color={theme.colors.onSurfaceVariant}
                                                bold
                                            >
                                                {i18n.t('map.ecoPunto.materials.glass')}
                                            </CustomText>
                                        </View>
                                    </ViewIcon>
                                    <ViewIcon
                                        parentStyle={{width : size.CUSTOM(75)}}
                                        iconSrc={'water-bottle'}
                                        customIcon={true}
                                        backgroundColor={theme.colors.secondary}
                                        iconColor={theme.colors.onSecondary}
                                        textColor={theme.colors.onSurfaceVariant}
                                    >
                                        <View style={{alignItems : 'center'}}>
                                            <CustomText
                                                variant={'labelLarge'}
                                                color={theme.colors.onSurfaceVariant}
                                                bold
                                            >
                                                {i18n.t('map.ecoPunto.materials.plastic')}
                                            </CustomText>
                                            <CustomText
                                                variant={'labelLarge'}
                                                color={theme.colors.onSurfaceVariant}
                                                bold
                                            >
                                                {i18n.t('map.ecoPunto.materials.styrofoam')}
                                            </CustomText>
                                        </View>
                                    </ViewIcon>
                                </HorizontalView>
                            </>
                        )
                    }
                </View>
            </View>
            </MapDetailsLayout>
        </View>
    )
}

function Schedule(props: { days: WeekDay[], startTime: Time, endTime: Time, subtitle?: string }) {
    const theme = useTheme();
    const [today] = useState(() => getDayFromDate(Date.now()));
    const nextDay = useMemo(
        () => getNextOperationalDay(props.days, props.startTime, props.endTime),
        [props.days, props.startTime, props.endTime]
    );
    const nextDayLabel = nextDay === today ? i18n.t('map.schedule.today') : nextDay ? formatDay(nextDay) : null;
    const someDays = useMemo(() => allWeekDays.filter(d => !props.days.includes(d)).length, [props.days]);
    const prefix = useMemo(() => {
        if (someDays) {
            return i18n.t('map.schedule.highlightedDays');
        } else {
            return i18n.t('map.schedule.everyDay');
        }
    }, [someDays]);

    return (
        <HorizontalView style={{flexWrap: 'wrap', width: size.FULL, gap: spacing.SMALL}}>
            <KeyRow
                parentStyle={{flex: 1}}
                title={i18n.t('map.schedule.title')}
                titleVariant={'labelLarge'}
            >
                <View>
                    <CustomText variant={'labelLarge'} color={theme.colors.onSurface}>
                        {prefix} {i18n.t('map.schedule.fromTo')} <CustomText variant={'labelLarge'}
                                                bolder color={theme.colors.onSurface}>{formatTime(props.startTime)}</CustomText> {i18n.t('map.schedule.to')} <CustomText
                        variant={'labelLarge'} bolder color={theme.colors.onSurface}>{formatTime(props.endTime)}</CustomText>
                    </CustomText>
                    {
                        props.subtitle ? (
                            <CustomText variant={'labelMedium'} color={theme.colors.tertiary} bold>
                                {props.subtitle}
                            </CustomText>
                        ) : null
                    }
                </View>
            </KeyRow>
            {
                someDays ? (
                    <WeekViewer selected={props.days} parentStyle={{width: size.FULL, flexShrink: 0}}/>
                ) : nextDayLabel ? (
                    <HighText
                        text={nextDayLabel}
                        color={theme.colors.tertiary}
                        contrast={today === nextDay}
                        compact={true}
                    />
                ) : null
            }
        </HorizontalView>
    )
}

// Renders a translated description: <text> is highlighted with highlightColor and *text* is shown in bold
export function HighlightedText(props: { text: string, color: string, highlightColor: string }) {
    const parts = props.text.split(/(<[^>]+>|\*[^*]+\*)/).filter(Boolean);
    return (
        <CustomText variant={'bodyMedium'} color={props.color}>
            {
                parts.map((part, index) => {
                    if (part.startsWith('<') && part.endsWith('>')) {
                        return (
                            <CustomText key={index} variant={'bodyMedium'} bolder color={props.highlightColor}>
                                {part.slice(1, -1)}
                            </CustomText>
                        );
                    }
                    if (part.length > 2 && part.startsWith('*') && part.endsWith('*')) {
                        return (
                            <CustomText key={index} variant={'bodyMedium'} bold color={props.color}>
                                {part.slice(1, -1)}
                            </CustomText>
                        );
                    }
                    return part;
                })
            }
        </CustomText>
    )
}

function formatGarbageType(type: GarbageType): string {
    if (type === GarbageType.SECO) return i18n.t('map.truckZone.dryGarbage');
    if (type === GarbageType.HUMEDO) return i18n.t('map.truckZone.wetGarbage');
    return i18n.t('map.truckZone.allGarbage');
}

function TruckZoneDetails(props: ItemDetailsProps<Zone>) {
    const theme = useExtendedTheme();
    const [selectedType, setSelectedType] = useState<GarbageType>(props.item.pickups?.[0]?.type);
    const styles = useMemo(() => StyleSheet.create({
        layout: {
            flex: 1,
            minHeight: 0
        },
        image: {
            width: size.CUSTOM(150),
            height: size.CUSTOM(110),
            borderRadius: borderRadius.SMALL
        },
        scroll: {
            flex: 1,
            borderRadius: borderRadius.NORMAL,
            backgroundColor: theme.colors.surfaceVariant
        },
        text: {
            gap: spacing.SMALL,
            paddingVertical: spacing.SMALL_EXTRA,
            paddingHorizontal: spacing.NORMAL,
        }
    }), [theme.colors.surfaceVariant]);
    const pointInZone = useMemo(() => {
        return props.home ? pointInsideZone(props.home, props.item.polygon[0]) : false
    }, [props.home, props.item]);

    const lastUpdated = useMemo(() => {
        return DayFormat({date : Date.parse(props.item.$updatedAt)});
    }, [props.item])

    const scheduleType = props.item.scheduleType === ZoneScheduleType.MORNING ?
        (<HighText
            text={i18n.t('map.truckZone.morning')}
            color={customColors.blue}
            onColor={customColors.onBlue}
            contrast={true}
        />)
        : props.item.scheduleType === ZoneScheduleType.AFTERNOON ?
            (<HighText
                text={i18n.t('map.truckZone.afternoon')}
                color={customColors.deepOrange}
                onColor={customColors.onDeepOrange}
                contrast={true}
            />)
            : (<HighText
                text={i18n.t('map.truckZone.night')}
                color={customColors.slate}
                onColor={customColors.onSlate}
                contrast={true}
            />)

    const officialUrl = props.item.city === City.SANTA_FE
        ? 'https://santafeciudad.gov.ar/residuos/'
        : 'https://www.santotome.gob.ar/ciudadania/Medio_Ambiente_y_Zoonosis/Recoleccion_de_Residuos';

    const typeSchedule = useMemo(() => {
        if (selectedType === GarbageType.SECO) {
            return props.item.pickups.find(p => p.type === GarbageType.SECO)?.schedule ?? []
        }
        if (selectedType === GarbageType.HUMEDO) {
            return props.item.pickups.find(p => p.type === GarbageType.HUMEDO)?.schedule ?? []
        }
        if (selectedType === GarbageType.ALL) {
            return props.item.pickups.find(p => p.type === GarbageType.ALL)?.schedule ?? []
        }
        return [];
    }, [selectedType, props.item.pickups]);

    useEffect(() => {
        const t = setTimeout(() => setSelectedType(props.item.pickups?.[0]?.type), 0);
        return () => clearTimeout(t);
    }, [props.item])

    return (
        <View style={styles.layout}>
            <MapDetailsLayout
                header={<>
                    <HorizontalView style={{alignItems: 'stretch', gap: spacing.NORMAL}}>
                    <Image
                        source={getImage('truck-zone')}
                        contentFit="cover"
                        style={styles.image}
                        transition={250}
                    />
                    <View style={{gap: spacing.SMALL}}>
                        <View style={{gap: spacing.SMALL_EXTRA}}>
                            <CustomText variant={'titleMedium'} fontFamily={fontFamily.KANIT} bolder
                                        color={theme.colors.primary}>{props.item.name}</CustomText>
                            <CustomText variant={'labelMedium'} color={theme.colors.onSurface}>{i18n.t('map.truckZone.subtitle')}</CustomText>
                        </View>
                        <HorizontalView>
                            {
                                scheduleType
                            }
                            {
                                pointInZone ? (
                                    <HighText
                                        text={i18n.t('map.item.yourZone')}
                                        icon={'star'}
                                        color={customColors.indigo}
                                        onColor={customColors.onIndigo}
                                        contrast={true}
                                    />
                                ) : (
                                    <HighText
                                        text={formatCity(props.item.city)}
                                        color={theme.colors.primary}
                                    />
                                )
                            }
                        </HorizontalView>
                    </View>
                </HorizontalView>
                    <Divider/>
                </>}
                footer={
                    <Button
                        mode={'contained-tonal'}
                        icon={'open-in-new'}
                        onPress={() => Linking.openURL(officialUrl)}
                    >
                        {i18n.t('map.truckZone.checkUpdated')}
                    </Button>
                }
                onContentHeightChange={props.onContentHeightChange}
                summaryAreaHeight={props.summaryAreaHeight}
                summary={
                    <View style={[styles.scroll, styles.text]}>
                        <KeyRow
                            icon={'recycle'}
                            collapsed={true}
                            iconSize={iconSize.SMALL}
                            iconCentered={true}
                            iconColor={theme.colors.onSurfaceVariant}
                        >
                            <HighlightedText
                                text={i18n.t('map.truckZone.intro')}
                                color={theme.colors.onSurfaceVariant}
                                highlightColor={theme.colors.primary}
                            />
                        </KeyRow>
                        {
                            props.item.city === City.SANTA_FE ? (
                                <>
                                    <KeyRow
                                        icon={'water'}
                                        collapsed={true}
                                        iconSize={iconSize.SMALL} iconCentered={true}
                                        iconColor={theme.colors.onSurfaceVariant}
                                    >
                                        <HighlightedText
                                            text={i18n.t('map.truckZone.humedosDesc')}
                                            color={theme.colors.onSurfaceVariant}
                                            highlightColor={theme.colors.tertiary}
                                        />
                                    </KeyRow>
                                    <KeyRow
                                        icon={'package-variant'}
                                        collapsed={true}
                                        iconSize={iconSize.SMALL}
                                        iconCentered={true}
                                        iconColor={theme.colors.onSurfaceVariant}
                                    >
                                        <HighlightedText
                                            text={i18n.t('map.truckZone.secosDesc')}
                                            color={theme.colors.onSurfaceVariant}
                                            highlightColor={theme.colors.secondary}
                                        />
                                    </KeyRow>
                                </>
                            ) : (
                                <>
                                    <KeyRow
                                        icon={'delete'}
                                        collapsed={true}
                                        iconSize={iconSize.SMALL}
                                        iconCentered={true}
                                        iconColor={theme.colors.onSurfaceVariant}
                                    >
                                        <HighlightedText
                                            text={i18n.t('map.truckZone.embolsadosDesc')}
                                            color={theme.colors.onSurfaceVariant}
                                            highlightColor={theme.colors.tertiary}
                                        />
                                    </KeyRow>
                                    <KeyRow
                                        icon={'calendar-clock'}
                                        collapsed={true}
                                        iconSize={iconSize.SMALL}
                                        iconCentered={true}
                                        iconColor={theme.colors.onSurfaceVariant}
                                    >
                                        <HighlightedText
                                            text={i18n.t('map.truckZone.weatherAlertDesc')}
                                            color={theme.colors.onSurfaceVariant}
                                            highlightColor={theme.colors.error}
                                        />
                                    </KeyRow>
                                    <KeyRow
                                        icon={'home-alert'}
                                        collapsed={true}
                                        iconSize={iconSize.SMALL}
                                        iconCentered={true}
                                        iconColor={theme.colors.onSurfaceVariant}
                                    >
                                        <CustomText variant={'bodyMedium'} color={theme.colors.onSurfaceVariant}>
                                            {i18n.t('map.truckZone.weekendDesc')}
                                        </CustomText>
                                    </KeyRow>
                                </>
                            )
                        }
                    </View>
                }
            >
            <View style={{gap: spacing.SMALL}}>
                <Schedule
                    days={typeSchedule}
                    startTime={props.item.startTime}
                    endTime={props.item.endTime}
                    subtitle={selectedType ? formatGarbageType(selectedType) : undefined}
                />
                {
                    !props.item.pickups.filter(p => p.type === GarbageType.ALL).length ? (
                        <HorizontalView
                            style={{justifyContent: 'center', gap: spacing.NORMAL, marginTop: spacing.NORMAL}}>
                            <CustomChip
                                colorMode={ColorMode.TERTIARY}
                                selected={selectedType === GarbageType.SECO}
                                onPress={() => setSelectedType(GarbageType.SECO)}
                                icon={(props) => (
                                    <Icon
                                        source={'package-variant'}
                                        size={props.size}
                                        color={selectedType === GarbageType.SECO ? theme.colors.onTertiary : props.color}
                                    />
                                )}
                            >
                                {i18n.t('map.truckZone.dryChip')}
                            </CustomChip>
                            <CustomChip
                                colorMode={ColorMode.TERTIARY}
                                selected={selectedType === GarbageType.HUMEDO}
                                onPress={() => setSelectedType(GarbageType.HUMEDO)}
                                icon={(props) => (
                                    <Icon
                                        source={'water'}
                                        size={props.size}
                                        color={selectedType === GarbageType.HUMEDO ? theme.colors.onTertiary : props.color}
                                    />
                                )}
                            >
                                {i18n.t('map.truckZone.wetChip')}
                            </CustomChip>
                        </HorizontalView>
                    ) : null
                }
                <View style={{gap: spacing.NORMAL, marginTop: spacing.NORMAL}}>
                    <Divider/>
                    <KeyRow
                        icon={'update'}
                        collapsed={true}
                        iconSize={iconSize.SMALL}
                        iconCentered={true}
                        iconColor={theme.colors.outline}
                    >
                        <CustomText variant={'bodyMedium'} color={theme.colors.onSurfaceVariant}>
                            {i18n.t('map.truckZone.lastUpdate')} <CustomText variant={'bodyMedium'} bold color={theme.colors.onSurfaceVariant}>{lastUpdated}</CustomText>
                        </CustomText>
                    </KeyRow>
                </View>
            </View>
            </MapDetailsLayout>
        </View>
    );
}

function CityEventDetails(props: ItemDetailsProps<CityNewEvent>) {
    const theme = useExtendedTheme();
    const styles = useMemo(() => StyleSheet.create({
        layout: {
            flex: 1,
            minHeight: 0
        },
        image: {
            width: size.CUSTOM(150),
            height: size.CUSTOM(110),
            borderRadius: borderRadius.SMALL
        },
        scroll: {
            flex: 1,
            borderRadius: borderRadius.NORMAL,
            backgroundColor: theme.colors.surfaceVariant
        },
        text: {
            gap: spacing.SMALL,
            paddingVertical: spacing.SMALL,
            paddingHorizontal: spacing.NORMAL,
        },
        disclaimer: {
            marginTop: spacing.NORMAL,
            gap: spacing.SMALL,
            borderRadius: borderRadius.NORMAL,
            backgroundColor: theme.colors.surfaceVariant,
            padding: spacing.NORMAL,
            alignItems: 'flex-start'
        }
    }), [theme.colors.surfaceVariant]);

    const category = useMemo(() => {
        return getCityNewCategory(props.item.cityNew)
    }, [props.item]);
    const startDate = props.item.startDate ? props.item.startDate : null;
    const endDate = props.item.endDate ? props.item.endDate : null;
    const distance = useMemo(() => {
        const distance = getItemDistance(props.item, props.home);
        return distance ? formatDistance(distance) : formatCity(props.item.cityNew.city);
    }, [props.item, props.home]);

    const exportUrl = useMemo(() => {
        return getMapExportUrl(props.item);
    }, [props.item]);

    const [now] = useState(() => Date.now());
    const isEventPast = useMemo(() => {
        if (props.item.endDate) return props.item.endDate <= now;
        return props.item.startDate ? props.item.startDate <= now : true;
    }, [props.item.startDate, props.item.endDate, now]);

    const [reminderSnackVisible, setReminderSnackVisible] = useState(false);
    const [calendarGranted, setCalendarGranted] = useState<boolean>(false);
    const [reminderSnackType, setReminderSnackType] = useState<InformationAlertType>();
    const [reminderSnackMessage, setReminderSnackMessage] = useState<string>();
    const [confirmOverlayVisible, setConfirmOverlayVisible] = useState(false);
    const [eventId, setEventId] = useState<string | null>(null);
    const [selectedReminderHours, setSelectedReminderHours] = useState<number[]>([1, 3]);

    const {requestPermission} = useContext(AppGlobalContext);

    const onReminderPress = async () => {
        if (eventId) {
            await openCreatedEvent();
            return;
        }
        let granted = calendarGranted;
        try {
            if (!granted) {
                granted = await requestPermission(PermissionType.CALENDAR);
                setCalendarGranted(granted);
            }
        } catch {
            setReminderSnackType(InformationAlertType.ERROR);
            setReminderSnackMessage(i18n.t('map.cityEvent.reminderFailed'));
            setReminderSnackVisible(true);
            return;
        }
        if (!granted) {
            setReminderSnackType(InformationAlertType.ERROR);
            setReminderSnackMessage(i18n.t('map.cityEvent.reminderFailed'));
            setReminderSnackVisible(true);
            return;
        }
        setConfirmOverlayVisible(true);
    };

    const onConfirmReminder = async () => {
        const reminderHours = Platform.OS === 'web' ? [] : selectedReminderHours;
        setConfirmOverlayVisible(false);
        setSelectedReminderHours([1, 3]);
        try {
            const notes = [
                i18n.t('map.cityEvent.notes', {title: props.item.title, summary: props.item.summary ?? ''}).trim(),
                props.item.addresses?.length ? `${i18n.t('map.cityEvent.addresses')}:\n${props.item.addresses.join('\n')}` : null,
                props.item.cityNew.link ? `${i18n.t('map.cityEvent.newsDisclaimer')}:\n${props.item.cityNew.link}` : null,
            ].filter(Boolean).join('\n\n');
            const eventStart = new Date(props.item.startDate!);
            const eventEnd = props.item.endDate ? new Date(props.item.endDate) : new Date(props.item.startDate! + 3600000);
            const createdId = await createCalendarEvent({
                title: props.item.title,
                notes,
                startDate: eventStart,
                endDate: eventEnd,
                reminderHours,
            });
            if (createdId?.length) {
                setEventId(createdId);
                setReminderSnackType(InformationAlertType.SUCCESS);
                setReminderSnackMessage(i18n.t('map.cityEvent.reminderSuccess'));
                setReminderSnackVisible(true);
            } else {
                setReminderSnackType(InformationAlertType.ERROR);
                setReminderSnackMessage(i18n.t('map.cityEvent.reminderFailed'));
                setReminderSnackVisible(true);
            }
        } catch {
            setEventId(null);
            setReminderSnackType(InformationAlertType.ERROR);
            setReminderSnackMessage(i18n.t('map.cityEvent.reminderFailed'));
            setReminderSnackVisible(true);
        }
    }

    const openCreatedEvent = async () => {
        if (!eventId) return;
        try {
            await openCalendarEvent(eventId);
        } catch {
            setEventId(null);
            setReminderSnackType(InformationAlertType.WARNING);
            setReminderSnackMessage(i18n.t('map.cityEvent.reminderNotFound'));
            setReminderSnackVisible(true);
            setConfirmOverlayVisible(true);
        }
    }

    const onExportPressed = () => {
        if (!exportUrl) {
            return;
        }
        if (Platform.OS === 'android') {
            void Linking.openURL(exportUrl).catch(() => {
                const fallbackUrl = getMapExportUniversalUrl(props.item);
                if (fallbackUrl) {
                    void Linking.openURL(fallbackUrl).catch(() => undefined);
                }
            });
            return;
        }
        void Linking.openURL(exportUrl);
    }

    const onAlertPressed = (hour: number) => {
        if (selectedReminderHours.includes(hour)) {
            setSelectedReminderHours(selectedReminderHours.filter(h => h !== hour));
        } else {
            setSelectedReminderHours([...selectedReminderHours, hour]);
        }
    }

    return (
        <View style={styles.layout}>
            <MapDetailsLayout
                header={<>
                    <HorizontalView style={{alignItems: 'stretch', gap: spacing.NORMAL}}>
                    <RemoteImage
                        source={props.item.cityNew.picture ?? getImage('santa-fe')}
                        style={styles.image}
                    />
                    <View style={{gap: spacing.SMALL, flex: 1}}>
                        <View style={{gap: spacing.SMALL_EXTRA}}>
                            <CustomText
                                variant={'titleMedium'}
                                fontFamily={fontFamily.KANIT}
                                bolder
                                color={theme.colors.primary}
                                numberOfLines={2}
                                textAlign={'left'}
                            >
                                {props.item.title}
                            </CustomText>
                            <CustomText variant={'labelMedium'} color={theme.colors.onSurface}>{i18n.t('map.cityEvent.subtitle')}</CustomText>
                        </View>
                        <HorizontalView>
                            <HighText
                                text={distance}
                                contrast={true}
                                color={theme.colors.tertiary}
                                onColor={theme.colors.onTertiary}
                            />
                            {
                                props.item.startDate && props.item.endDate ? (
                                    <Countdown
                                        start={props.item.startDate}
                                        endDate={props.item.endDate}
                                    />
                                ) : null
                            }
                        </HorizontalView>
                    </View>
                </HorizontalView>
                    <Divider/>
                </>}
                footer={
                    <HorizontalView style={{gap: spacing.NORMAL}}>
                        {
                            props.item.startDate && !isEventPast ? (
                                <Button
                                    style={{flex: 1}}
                                    mode={'contained'}
                                    icon={'bell'}
                                    onPress={onReminderPress}
                                >
                                    {i18n.t('map.cityEvent.reminder')}
                                </Button>
                            ) : null
                        }
                        <Button
                            style={{flex: 1}}
                            mode={'contained-tonal'}
                            icon={'newspaper'}
                            onPress={() => Linking.openURL(props.item.cityNew.link)}
                        >
                            {i18n.t('map.cityEvent.readNews')}
                        </Button>
                        {
                            exportUrl ? (
                                <Button
                                    style={{flex: 1}}
                                    mode={'contained'}
                                    icon={'map'}
                                    onPress={onExportPressed}
                                >
                                    {i18n.t('map.cityEvent.export')}
                                </Button>
                            ) : null
                        }
                    </HorizontalView>
                }
                onContentHeightChange={props.onContentHeightChange}
                summaryAreaHeight={props.summaryAreaHeight}
                summary={
                    <View style={[styles.scroll, styles.text]}>
                        <HorizontalView>
                            <Icon source={'star-four-points'} size={iconSize.SMALL} color={theme.colors.primary}/>
                            <CustomText variant={'labelLarge'} color={theme.colors.onSurfaceVariant} bolder
                                        style={{flex: 1}}>
                                {i18n.t('map.cityEvent.summary')}
                            </CustomText>
                            <EmptyView/>
                            {
                                category ? (
                                    <HighText
                                        text={category}
                                        compact={true}
                                        color={theme.colors.secondary}
                                    />
                                ) : null
                            }
                        </HorizontalView>
                        <CustomText variant={'labelLarge'} color={theme.colors.onSurfaceVariant} style={{flex: 1}}>
                            {props.item.summary}
                        </CustomText>
                    </View>
                }
            >
            <View style={{gap: spacing.SMALL}}>
                <KeyRow
                    title={i18n.t('map.cityEvent.addresses')}
                    titleVariant={'labelLarge'}
                    labelColor={theme.colors.primary}
                    labelBold
                >
                    <View style={{gap: spacing.SMALL}}>
                        {props.item.addresses.map(a => (
                            <CustomText key={a} variant={'labelLarge'} color={theme.colors.primary} bold>
                                {a.split(',')[0].trim()}
                            </CustomText>
                        ))}
                    </View>
                </KeyRow>
                <HorizontalView>
                    <KeyRow
                        title={i18n.t('map.cityEvent.start')}
                        titleVariant={'labelLarge'}
                        parentStyle={{flex: 1}}
                    >
                        <DayFormat date={startDate ?? undefined}/>
                    </KeyRow>
                </HorizontalView>
                <KeyRow
                    title={i18n.t('map.cityEvent.end')}
                    titleVariant={'labelLarge'}
                >
                    <DayFormat date={endDate ?? undefined}/>
                </KeyRow>
                <View style={{gap: spacing.NORMAL, marginTop: spacing.NORMAL}}>
                    <Divider/>
                    <HorizontalView style={styles.disclaimer}>
                        <Icon source={'newspaper'} size={iconSize.SMALL} color={theme.colors.primary}/>
                        <View style={{gap: spacing.SMALL, flex: 1}}>
                            <CustomText variant={'labelLarge'} bolder color={theme.colors.onSurfaceVariant}>
                                {i18n.t('map.cityEvent.newsDisclaimer')}
                            </CustomText>
                            <CustomText
                                variant={'labelLarge'}
                                color={theme.colors.onSurfaceVariant}
                                numberOfLines={2}
                            >
                                {props.item.cityNew.title}
                            </CustomText>
                        </View>
                    </HorizontalView>
                </View>
            </View>
            </MapDetailsLayout>
            <Portal>
                <Overlay
                    title={i18n.t('map.cityEvent.addReminder')}
                    titleFontFamily={fontFamily.KANIT}
                    visible={confirmOverlayVisible}
                    setVisible={setConfirmOverlayVisible}
                    dismissable={true}
                >
                    <View style={{gap: spacing.NORMAL, alignItems: 'stretch'}}>
                        <CustomText variant={'bodyMedium'} color={theme.colors.onSurface}>
                            {i18n.t('map.cityEvent.confirmReminder')}
                        </CustomText>
                        <Divider/>
                        <KeyRow title={i18n.t('map.cityEvent.event')} titleVariant={'labelLarge'}>
                            {props.item.title}
                        </KeyRow>
                        <KeyRow
                            title={i18n.t('map.cityEvent.start')}
                            titleVariant={'labelLarge'}
                            iconColor={theme.colors.secondary}
                        >
                            <DayFormat date={startDate ?? undefined}/>
                        </KeyRow>
                        {
                            endDate ? (
                                <KeyRow
                                    title={i18n.t('map.cityEvent.end')}
                                    titleVariant={'labelLarge'}
                                    iconColor={theme.colors.secondary}
                                >
                                    <DayFormat date={endDate ?? undefined}/>
                                </KeyRow>
                            ) : null
                        }
                        {Platform.OS !== 'web' ? (
                        <KeyRow
                            title={i18n.t('map.cityEvent.alerts')}
                            titleVariant={'labelLarge'}
                            iconColor={theme.colors.secondary}
                        >
                            <View style={{alignItems: 'stretch', gap: spacing.SMALL, flex: 1}}>
                                <CustomText
                                    variant={'labelMedium'}
                                    color={theme.colors.onBackground}
                                    bold
                                >
                                    {i18n.t('map.cityEvent.alertHours')}
                                </CustomText>
                                <HorizontalView style={{flexWrap: 'wrap'}}>
                                    <CustomChip
                                        colorMode={ColorMode.PRIMARY}
                                        compact={true}
                                        showSelectedCheck={false}
                                        selected={selectedReminderHours.includes(1)}
                                        onPress={() => onAlertPressed(1)}
                                    >
                                        1
                                    </CustomChip>
                                    <CustomChip
                                        colorMode={ColorMode.PRIMARY}
                                        compact={true}
                                        showSelectedCheck={false}
                                        selected={selectedReminderHours.includes(3)}
                                        onPress={() => onAlertPressed(3)}
                                    >
                                        3
                                    </CustomChip>
                                    <CustomChip
                                        colorMode={ColorMode.PRIMARY}
                                        compact={true}
                                        showSelectedCheck={false}
                                        selected={selectedReminderHours.includes(8)}
                                        onPress={() => onAlertPressed(8)}
                                    >
                                        8
                                    </CustomChip>
                                    <CustomChip
                                        colorMode={ColorMode.TERTIARY}
                                        compact={true}
                                        showSelectedCheck={false}
                                        selected={selectedReminderHours.includes(24)}
                                        onPress={() => onAlertPressed(24)}
                                    >
                                        24
                                    </CustomChip>
                                </HorizontalView>
                                {
                                    !selectedReminderHours.length ? (
                                        <CustomText variant={'labelMedium'} bold color={theme.colors.errorContainer}>
                                            {i18n.t('map.cityEvent.noAlerts')}
                                        </CustomText>
                                    ) : null
                                }
                            </View>
                        </KeyRow>
                        ) : null}
                        <Divider/>
                        <HorizontalView style={{gap: spacing.NORMAL}}>
                            <Button
                                mode={'contained-tonal'}
                                style={{flex: 1}}
                                onPress={() => setConfirmOverlayVisible(false)}
                            >
                                {i18n.t('map.cityEvent.cancel')}
                            </Button>
                            <Button
                                mode={'contained'}
                                style={{flex: 1}}
                                onPress={onConfirmReminder}
                            >
                                {i18n.t('map.cityEvent.confirm')}
                            </Button>
                        </HorizontalView>
                    </View>
                </Overlay>
                <InformationAlert
                    visible={reminderSnackVisible}
                    setVisible={setReminderSnackVisible}
                    type={reminderSnackType}
                    iconSrc={reminderSnackType === InformationAlertType.SUCCESS ? 'bell-check' : 'bell-cancel'}
                    message={reminderSnackMessage ?? ''}
                    actionText={eventId ? i18n.t('map.cityEvent.open') : undefined}
                    onActionPress={eventId ? openCreatedEvent : undefined}
                />
            </Portal>
        </View>
    );
}

function PowerOutageDetails(props: ItemDetailsProps<PowerOutage>) {
    const theme = useExtendedTheme();
    const styles = useMemo(() => StyleSheet.create({
        layout: {
            flex: 1,
            minHeight: 0
        },
        image: {
            width: size.CUSTOM(150),
            height: size.CUSTOM(110),
            borderRadius: borderRadius.SMALL
        },
        scroll: {
            flex: 1,
            borderRadius: borderRadius.NORMAL,
            backgroundColor: theme.colors.surfaceVariant,
            padding: spacing.NORMAL
        },
        text: {
            gap: spacing.SMALL,
            paddingVertical: spacing.SMALL_EXTRA,
            paddingHorizontal: spacing.NORMAL,
        },
        disclaimer: {
            marginTop: spacing.NORMAL,
            gap: spacing.SMALL,
            borderRadius: borderRadius.NORMAL,
            backgroundColor: theme.colors.surfaceVariant,
            padding: spacing.NORMAL,
            alignItems: 'flex-start'
        }
    }), [theme.colors.surfaceVariant]);
    const affected = useMemo(() => {
        if (props.home && props.item.polygon) {
            return pointInsideZone(props.home, props.item.polygon[0]);
        } else return false;
    }, [props.home, props.item]);

    const distance = useMemo(() => {
        const distance = getItemDistance(props.item, props.home);
        return distance ? formatDistance(distance) : formatCity(props.item.city);
    }, [props.item, props.home]);

    const startDate = useMemo(() => {
        if (props.item.startDate) {
            return <DayFormat date={props.item.startDate ?? undefined}/>
        } else return i18n.t('map.powerOutage.unknown');
    }, [props.item.startDate])

    const endDate = useMemo(() => {
        if (props.item.endDate) {
            return <DayFormat date={props.item.endDate ?? undefined}/>
        } else return i18n.t('map.powerOutage.unknown');
    }, [props.item.endDate])

    const [now] = useState(() => Date.now());
    const isOutagePast = useMemo(() => {
        return props.item.endDate <= now;
    }, [props.item.endDate, now])

    const [reminderSnackVisible, setReminderSnackVisible] = useState(false);
    const [reminderSnackType, setReminderSnackType] = useState<InformationAlertType>();
    const [reminderSnackMessage, setReminderSnackMessage] = useState<string>();
    const [confirmOverlayVisible, setConfirmOverlayVisible] = useState(false);
    const [eventId, setEventId] = useState<string | null>(null);
    const [selectedReminderHours, setSelectedReminderHours] = useState<number[]>([1, 3]);
    const [calendarGranted, setCalendarGranted] = useState<boolean>(false);

    const {requestPermission} = useContext(AppGlobalContext);

    const onReminderPress = async () => {
        if (eventId) {
            await openCreatedEvent();
            return;
        }
        let granted = calendarGranted;
        try {
            if (!granted) {
                granted = await requestPermission(PermissionType.CALENDAR);
                setCalendarGranted(granted);
            }
        } catch {
            setReminderSnackType(InformationAlertType.ERROR);
            setReminderSnackMessage(i18n.t('map.powerOutage.reminderFailed'));
            setReminderSnackVisible(true);
            return;
        }
        if (!granted) {
            setReminderSnackType(InformationAlertType.ERROR);
            setReminderSnackMessage(i18n.t('map.powerOutage.reminderFailedPermissions'));
            setReminderSnackVisible(true);
            return;
        }
        setConfirmOverlayVisible(true);
    };

    const onConfirmReminder = async () => {
        const reminderHours = Platform.OS === 'web' ? [] : selectedReminderHours;
        setConfirmOverlayVisible(false);
        setSelectedReminderHours([1, 3]);
        try {
            const notes = [
                i18n.t(props.item.reason ? 'map.powerOutage.notesWithReason' : 'map.powerOutage.notes', {reason: props.item.reason ?? ''}),
                props.item.addresses?.length ? `${i18n.t('map.powerOutage.affectedStreets')}:\n${props.item.addresses.join('\n')}` : null,
            ].filter(Boolean).join('\n\n');
            const createdId = await createCalendarEvent({
                title: `${props.item.name}`,
                startDate: new Date(props.item.startDate),
                endDate: new Date(props.item.endDate),
                notes,
                reminderHours,
            });
            if (createdId?.length) {
                setEventId(createdId);
                setReminderSnackType(InformationAlertType.SUCCESS);
                setReminderSnackMessage(i18n.t('map.powerOutage.reminderSuccess'));
                setReminderSnackVisible(true);
            } else {
                setReminderSnackType(InformationAlertType.ERROR);
                setReminderSnackMessage(i18n.t('map.powerOutage.reminderFailedPermissions'));
                setReminderSnackVisible(true);
            }
        } catch {
            setEventId(null);
            setReminderSnackType(InformationAlertType.ERROR);
            setReminderSnackMessage(i18n.t('map.powerOutage.reminderFailed'));
            setReminderSnackVisible(true);
        }
    }

    const openCreatedEvent = async () => {
        if (!eventId) return;
        try {
            await openCalendarEvent(eventId);
        } catch {
            setEventId(null);
            setReminderSnackType(InformationAlertType.WARNING);
            setReminderSnackMessage(i18n.t('map.powerOutage.reminderNotFound'));
            setReminderSnackVisible(true);
            setConfirmOverlayVisible(true);
        }
    }

    const onAlertPressed = (hour: number) => {
        if (selectedReminderHours.includes(hour)) {
            setSelectedReminderHours(selectedReminderHours.filter(h => h !== hour));
        } else {
            setSelectedReminderHours([...selectedReminderHours, hour]);
        }
    }

    return (
        <View style={styles.layout}>
            <MapDetailsLayout
                header={<>
                    <HorizontalView style={{alignItems: 'stretch', gap: spacing.NORMAL}}>
                    <Image
                        source={getImage('power-outage')}
                        contentFit="cover"
                        style={styles.image}
                        transition={250}
                    />
                    <View style={{gap: spacing.SMALL, flex: 1}}>
                        <View style={{gap: spacing.SMALL_EXTRA}}>
                            <CustomText
                                variant={'titleMedium'}
                                fontFamily={fontFamily.KANIT}
                                bolder
                                color={theme.colors.onSurface}
                                numberOfLines={2}
                            >
                                {i18n.t('map.powerOutage.title')}
                            </CustomText>
                            {
                                props.item.reason ? (
                                    <CustomText
                                        variant={'titleSmall'}
                                        fontFamily={fontFamily.KANIT}
                                        color={theme.colors.error}
                                        bolder
                                        numberOfLines={1}
                                    >
                                        {props.item.reason}
                                    </CustomText>
                                ) : null
                            }
                            <CustomText variant={'labelMedium'} color={theme.colors.onSurface}>{i18n.t('map.powerOutage.company')}</CustomText>
                        </View>
                        <HorizontalView>
                            {
                                affected ? (
                                    <HighText
                                        text={i18n.t('map.powerOutage.affectsYou')}
                                        color={customColors.deepOrange}
                                        onColor={customColors.onDeepOrange}
                                        icon={'alert'}
                                        contrast={true}
                                    />
                                ) : (
                                    <HighText text={distance} color={theme.colors.secondary}/>
                                )
                            }
                            <Countdown
                                start={props.item.startDate}
                                endDate={props.item.endDate}
                            />
                        </HorizontalView>
                    </View>
                </HorizontalView>
                    <Divider/>
                </>}
                footer={
                    <HorizontalView style={{marginTop: spacing.NORMAL}}>
                        <Button
                            mode={'contained-tonal'}
                            icon={'lightning-bolt'}
                            style={{flex: 1}}
                            onPress={() => Linking.openURL(props.item.source ?? externalWebSites.powerOutage)}
                        >
                            {i18n.t('map.powerOutage.visitSource')}
                        </Button>
                    </HorizontalView>
                }
                onContentHeightChange={props.onContentHeightChange}
                summaryAreaHeight={props.summaryAreaHeight}
                summary={
                    <View style={styles.scroll}>
                        <KeyRow
                            icon={'lightning-bolt-circle'}
                            collapsed={true}
                            iconSize={iconSize.SMALL}
                            iconCentered={true}
                            iconColor={theme.colors.primary}
                        >
                            <CustomText variant={'bodyMedium'} color={theme.colors.onSurfaceVariant}>
                                <CustomText
                                    variant={'bodyMedium'}
                                    color={theme.colors.onSurfaceVariant}
                                    bold
                                >
                                    {i18n.t('map.powerOutage.serviceCut')}</CustomText> {i18n.t('map.powerOutage.serviceCutDesc')}
                            </CustomText>
                        </KeyRow>
                        <EmptyView parentStyle={{flex: 1}}/>
                        {
                            isOutagePast ? (
                                <HighText text={i18n.t('map.powerOutage.finished')} color={theme.colors.primary} />
                            ) : (
                                <Button
                                    icon={'bell'}
                                    mode={'contained'}
                                    onPress={onReminderPress}
                                >
                                    {i18n.t('map.powerOutage.reminder')}
                                </Button>
                            )
                        }
                    </View>
                }
            >
            <View style={{gap: spacing.SMALL}}>
                <KeyRow
                    title={i18n.t('map.powerOutage.affectedStreets')}
                    icon={'dots-square'}
                    titleVariant={'labelLarge'}
                >
                    <View style={{gap: spacing.SMALL}}>
                        {
                            props.item.addresses.map(a =>
                                <CustomText variant={'labelLarge'} key={a} color={theme.colors.primary}
                                            bold>{'• ' + a}</CustomText>
                            )
                        }
                    </View>
                </KeyRow>
                <HorizontalView>
                    <KeyRow
                        parentStyle={{flex: 1}}
                        title={i18n.t('map.powerOutage.start')}
                        titleVariant={'labelLarge'}
                        iconColor={theme.colors.secondary}
                    >
                        {startDate}
                    </KeyRow>
                </HorizontalView>
                <HorizontalView>
                    <KeyRow
                        parentStyle={{flex: 1}}
                        title={i18n.t('map.powerOutage.end')}
                        titleVariant={'labelLarge'}
                        iconColor={theme.colors.secondary}
                    >
                        {endDate}
                    </KeyRow>
                </HorizontalView>
            </View>
            <HorizontalView style={styles.disclaimer}>
                <Icon source={'lightning-bolt-circle'} size={iconSize.SMALL} color={theme.colors.onSurfaceVariant}/>
                <View style={{gap: spacing.SMALL, flex: 1}}>
                    <CustomText variant={'labelLarge'} bold color={theme.colors.onSurfaceVariant}>
                        {i18n.t('map.powerOutage.epeInfo')}
                    </CustomText>
                    <CustomText variant={'labelMedium'} color={theme.colors.onSurfaceVariant}>
                        {i18n.t('map.powerOutage.epeDisclaimer')}
                    </CustomText>
                </View>
            </HorizontalView>
            </MapDetailsLayout>
            <Portal>
                <Overlay
                    title={i18n.t('map.powerOutage.addReminder')}
                    titleFontFamily={fontFamily.KANIT}
                    visible={confirmOverlayVisible}
                    setVisible={setConfirmOverlayVisible}
                    dismissable={true}
                >
                    <View style={{gap: spacing.NORMAL, alignItems: 'stretch'}}>
                        <CustomText variant={'bodyMedium'} color={theme.colors.onBackground}>
                            {i18n.t('map.powerOutage.configureReminder')}
                        </CustomText>
                        <Divider/>
                        <KeyRow
                            title={i18n.t('map.powerOutage.event')}
                            titleVariant={'labelLarge'}
                        >
                            {props.item.name}
                        </KeyRow>
                        <KeyRow
                            title={i18n.t('map.powerOutage.start')}
                            titleVariant={'labelLarge'}
                            iconColor={theme.colors.secondary}
                        >
                            {startDate}
                        </KeyRow>
                        <KeyRow
                            title={i18n.t('map.powerOutage.end')}
                            titleVariant={'labelLarge'}
                            iconColor={theme.colors.secondary}
                        >
                            {endDate}
                        </KeyRow>
                        {
                            props.item.reason ? (
                                <KeyRow title={i18n.t('map.powerOutage.reason')} titleVariant={'labelLarge'}>
                                    <CustomText variant={'labelLarge'}>
                                        {props.item.reason}
                                    </CustomText>
                                </KeyRow>
                            ) : null
                        }
                        {Platform.OS !== 'web' ? (
                        <KeyRow
                            title={i18n.t('map.powerOutage.alerts')}
                            titleVariant={'labelLarge'}
                            iconColor={theme.colors.secondary}
                        >
                            <View style={{alignItems: 'stretch', gap: spacing.SMALL, flex: 1}}>
                                <CustomText
                                    variant={'labelSmall'}
                                    color={theme.colors.onBackground}
                                >
                                    {i18n.t('map.powerOutage.alertHours')}
                                </CustomText>
                                <HorizontalView style={{flexWrap: 'wrap'}}>
                                    <CustomChip
                                        colorMode={ColorMode.TERTIARY}
                                        compact={true}
                                        showSelectedCheck={false}
                                        selected={selectedReminderHours.includes(1)}
                                        onPress={() => onAlertPressed(1)}
                                    >
                                        1
                                    </CustomChip>
                                    <CustomChip
                                        colorMode={ColorMode.TERTIARY}
                                        compact={true}
                                        showSelectedCheck={false}
                                        selected={selectedReminderHours.includes(3)}
                                        onPress={() => onAlertPressed(3)}
                                    >
                                        3
                                    </CustomChip>
                                    <CustomChip
                                        colorMode={ColorMode.TERTIARY}
                                        compact={true}
                                        showSelectedCheck={false}
                                        selected={selectedReminderHours.includes(8)}
                                        onPress={() => onAlertPressed(8)}
                                    >
                                        8
                                    </CustomChip>
                                    <CustomChip
                                        colorMode={ColorMode.TERTIARY}
                                        compact={true}
                                        showSelectedCheck={false}
                                        selected={selectedReminderHours.includes(24)}
                                        onPress={() => onAlertPressed(24)}
                                    >
                                        24
                                    </CustomChip>
                                </HorizontalView>
                                {
                                    !selectedReminderHours.length ? (
                                        <CustomText variant={'labelMedium'} bold color={theme.colors.error}>
                                            {i18n.t('map.powerOutage.noAlerts')}
                                        </CustomText>
                                    ) : null
                                }
                            </View>
                        </KeyRow>
                        ) : null}
                        <Divider/>
                        <HorizontalView style={{gap: spacing.NORMAL}}>
                            <Button
                                mode={'contained-tonal'}
                                style={{flex: 1}}
                                onPress={() => setConfirmOverlayVisible(false)}
                            >
                                {i18n.t('map.powerOutage.cancel')}
                            </Button>
                            <Button
                                mode={'contained'}
                                style={{flex: 1}}
                                onPress={onConfirmReminder}
                            >
                                {i18n.t('map.powerOutage.confirm')}
                            </Button>
                        </HorizontalView>
                    </View>
                </Overlay>
                <InformationAlert
                    visible={reminderSnackVisible}
                    setVisible={setReminderSnackVisible}
                    type={reminderSnackType}
                    iconSrc={reminderSnackType === InformationAlertType.SUCCESS ? 'bell-check' : 'bell-cancel'}
                    message={reminderSnackMessage ?? ''}
                    actionText={eventId ? i18n.t('map.powerOutage.open') : undefined}
                    onActionPress={eventId ? openCreatedEvent : undefined}
                />
            </Portal>
        </View>
    );
}

interface CountdownProps {
    start: number,
    endDate: number
}

function Countdown(props: CountdownProps) {
    const theme = useTheme();
    const status = useMemo(() => getAnnouncementStatus(props.start, props.endDate), [props.start, props.endDate]);
    const colors = useMemo<ColorPair>(() => {
        if(status?.isClose) {
            return {
                color: theme.colors.errorContainer,
                onColor: theme.colors.onErrorContainer,
            }
        } else {
            return {
                color: theme.colors.secondary,
                onColor: theme.colors.onSecondary,
            }
        }
    }, [status, theme]);

    if (status?.text) {
        return (
            <HighText
                text={status.text}
                color={colors.color}
                onColor={colors.onColor}
                icon={status.icon}
                contrast={status.contrast}
            />
        )
    }

    return (
        status ? (
            <HighText
                text={status.text}
                color={theme.colors.primary}
                icon={status.icon}
            />
        ) : null
    )
}

