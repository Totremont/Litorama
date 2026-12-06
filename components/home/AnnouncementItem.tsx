import {useMemo} from "react";
import {Icon, IconButton, useTheme} from "react-native-paper";
import {Linking, StyleSheet, View} from "react-native";
import {useRouter} from "expo-router";
import {CityNewEvent, PowerOutage} from "@/utils/types/database";
import {formatCity, LatLng, MapDataType} from "@/utils/types/shared-types";
import {borderRadius, customColors, fontFamily, iconSize, routes, size, spacing} from "@/utils/react";
import HorizontalView from "@/components/shared/HorizontalView";
import CustomText from "@/components/shared/CustomText";
import HighText from "@/components/shared/HighText";
import EmptyView from "@/components/shared/EmptyView";
import CustomDivider from "@/components/shared/CustomDivider";
import {MapViewerQueryParams} from "@/app/(tabs)/map";
import {formatDateTime, getHoursDiffFrom} from "@/utils/times";
import {
    getClosestEventLocation,
    getDistanceFromPointToZone,
    pointInsideZone
} from "@/services/map-service";
import i18n from "@/i18n";
import { formatDistance } from "@/utils/distance";
import { getAnnouncementStatus } from "@/services/home-service";
import { externalWebSites } from "@/utils/resources";

export type AnnouncementData = CityNewEvent | PowerOutage;

export interface AnnouncementItemProps {
    item: AnnouncementData,
    home?: LatLng,
}

type CardState = {
    accent: string,
    onAccent: string,
    background: string,
    text: string,
}

type SectionProps = {
    title: string,
    icon: string,
    items: string[],
    sections? : string[],
    accent: string,
    onAccent: string,
    textColor: string,
    alignEnd?: boolean,
}

// Items less than 1 KM away are considered close
const MAX_KM_DISTANCE = 1;

export default function AnnouncementItem(props: AnnouncementItemProps) {
    const theme = useTheme();
    const router = useRouter();

    const isOutage = useMemo(() => isPowerOutage(props.item), [props.item]);

    const affected = useMemo(() => {
        if(!props.home || !isPowerOutage(props.item) || !props.item.polygon?.length) {
            return false;
        }
        return pointInsideZone(props.home, props.item.polygon[0]);
    }, [props.home, props.item]);

    const urgentOutage = useMemo(() => {
        if(isPowerOutage(props.item)) {
            return isUrgentPowerOutage(props.item);
        }
        return false;
    }, [props.item]);

    const colors = useMemo<CardState>(() => {
        if(urgentOutage) {
            return {
                accent: theme.colors.error,
                onAccent: theme.colors.onError,
                background: customColors.withOpacity(0.1, theme.colors.error),
                text: theme.colors.onSurfaceVariant,
            };
        }
        return {
            accent: theme.colors.tertiary,
            onAccent: theme.colors.onTertiary,
            background: theme.colors.surfaceVariant,
            text: theme.colors.onSurfaceVariant,
        };
    }, [theme, urgentOutage]);

    const styles = useMemo(() => StyleSheet.create({
        wrapper: {
            flex : 1,
            height: size.CUSTOM(360),
            maxHeight: size.CUSTOM(360),
            borderRadius: borderRadius.NORMAL,
        },
        header : {
            paddingHorizontal: spacing.NORMAL,
            height: size.CUSTOM(40),
            maxHeight: size.CUSTOM(40),
            alignItems : 'center'
        },
        container: {
            flex : 1,
            borderRadius: borderRadius.NORMAL,
            backgroundColor: colors.background,
            gap: spacing.SMALL,
            paddingVertical: spacing.NORMAL,
        },
        description: {
            flex : 1,
            paddingHorizontal: spacing.NORMAL,
            // Keeps the outage source at the bottom of the text box
            justifyContent: 'space-between',
        },
        footer : {
            alignItems: 'flex-start',
            gap : '0',
            height : size.CUSTOM(105),
            maxHeight: size.CUSTOM(105),
            overflow: 'hidden',
        }
    }), [colors.background]);

    const status = useMemo(() => getAnnouncementStatus(getStartDate(props.item), getEndDate(props.item)), [props.item]);

    const badge = useMemo(() =>
        getLocationBadge(props.item, props.home, affected, !status?.contrast),
        [props.item, props.home, affected, status]
    );

    const title = useMemo(() => {
        if(isPowerOutage(props.item)) {
            return props.item.reason ?? props.item.name;
        }
        return props.item.title;
    }, [props.item]);

    const withLocations = useMemo(() => {
        if(isOutage) {
            return (props.item as PowerOutage).polygon?.length
        }
        else {
            return (props.item as CityNewEvent).locations?.length
        }
    }, [isOutage, props.item]);

    const description = useMemo(() => {
        if(isPowerOutage(props.item)) {
            const outage = props.item as PowerOutage;
            return outage.name + '\n\n' + i18n.t('home.announcements.affectedAddresses') + '\n' + outage.addresses.join(', ');
        }
        return props.item.summary;
    }, [props.item]);

    const addresses = useMemo(() => {
        const addr = props.item.addresses;
        if(isOutage) {
            const outage = props.item as PowerOutage;
            if(!outage.polygon?.length) {
                return [i18n.t('home.announcements.undeterminedZone')]
            }
            if(!props.home) {
                return [i18n.t('home.announcements.locationUnavailable')]
            }
            const distance = getDistanceFromPointToZone(props.home, outage.polygon[0]);
            if(!distance) {
                return [i18n.t('home.announcements.affectsYourLocation')]
            }
            return [formatDistance(distance)]
        }
        if(addr?.length) {
            if(addr.length > 1) {
                return [i18n.t('home.announcements.multipleLocations')];
            }
            else {
                const address = addr[0];
                const sfIndex = address.indexOf('Santa Fe, Argentina');
                const stIndex = address.indexOf('Santo Tomé, Argentina');
                if(sfIndex > 0) {
                    return [address.substring(0, sfIndex - 2)]
                }
                if(stIndex > 0) {
                    return [address.substring(0, stIndex - 2)]
                }
                return [addr[0]];
            }
        }
        return [i18n.t('home.announcements.unknownLocation')]
    }, [isOutage, props.item, props.home]);

    const dateLines = useMemo(() => {
        return [
            props.item.startDate ? formatDateTime({
                date : props.item.startDate,
                withDay : false,
            }) : i18n.t('home.news.unspecifiedDate'),
            props.item.endDate ? formatDateTime({
                date : props.item.endDate,
                withDay : false,
            }) : i18n.t('home.news.unspecifiedDate')
        ];
    }, [props.item]);

    return (
        <View style={styles.wrapper}>
            <View style={styles.container}>
                <HorizontalView style={styles.header}>
                    {
                        status != null ? (
                            <HighText
                                parentStyle={{alignSelf: 'flex-start'}}
                                text={status.text}
                                color={colors.accent}
                                onColor={colors.onAccent}
                                contrast={status.contrast}
                                icon={status.icon}
                            />
                        ) : null
                    }
                    <HighText
                        parentStyle={{ alignSelf: 'flex-start' }}
                        text={badge.text}
                        color={colors.accent}
                        icon={badge.icon}
                        onColor={colors.onAccent}
                        contrast={badge.contrast}
                    />
                    <EmptyView parentStyle={{flex: 1}}/>
                    {
                        !isOutage ? (
                            <IconButton
                                style={{marginTop: -spacing.SMALL_EXTRA, marginRight: -spacing.SMALL_EXTRA}}
                                icon={'newspaper'}
                                size={iconSize.SMALL}
                                iconColor={colors.onAccent}
                                containerColor={colors.accent}
                                onPress={() => Linking.openURL((props.item as CityNewEvent).cityNew.link)}
                            />
                        ) : null
                    }
                    {
                        withLocations ? (
                            <IconButton
                                style={{marginTop: -spacing.SMALL_EXTRA, marginRight: -spacing.SMALL_EXTRA}}
                                icon={'map'}
                                size={iconSize.SMALL}
                                iconColor={colors.onAccent}
                                containerColor={colors.accent}
                                onPress={() => router.push({
                                    pathname: routes.MAP,
                                    params: {
                                        itemId: props.item.$id,
                                        filterTypes: JSON.stringify([MapDataType.POWER_OUTAGE_ZONES, MapDataType.CITY_EVENTS]),
                                    } as MapViewerQueryParams,
                                })}
                            />
                        ) : isOutage ? (
                            <IconButton
                                style={{marginTop: -spacing.SMALL_EXTRA, marginRight: -spacing.SMALL_EXTRA}}
                                icon={'lightning-bolt'}
                                size={iconSize.SMALL}
                                iconColor={colors.onAccent}
                                containerColor={colors.accent}
                                onPress={() => Linking.openURL((props.item as PowerOutage).source ?? externalWebSites.powerOutage)}
                            />
                        ) : null
                    }
                </HorizontalView>
                <View style={{paddingHorizontal: spacing.NORMAL}}>
                    <CustomText
                        variant={'titleMedium'}
                        fontFamily={fontFamily.KANIT}
                        color={colors.text}
                        numberOfLines={2}
                    >
                        {title}
                    </CustomText>
                </View>
                <CustomDivider 
                    color={customColors.withOpacity(0.4, colors.text)} 
                    style={{paddingHorizontal: spacing.NORMAL}}
                />
                <View style={styles.description}>
                    <CustomText
                        variant={'bodyMedium'}
                        color={colors.text}
                        numberOfLines={5}
                    >
                        {description}
                    </CustomText>
                    {
                        isOutage ? (
                            <CustomText
                                variant={'labelSmall'}
                                color={customColors.withOpacity(0.8, colors.text)}
                                numberOfLines={1}
                            >
                                {i18n.t('home.announcements.outageSource')}
                            </CustomText>
                        ) : null
                    }
                </View>
                <HorizontalView style={styles.footer}>
                    <AnnouncementSection
                        title={isOutage ? i18n.t('home.announcements.sections.proximity') : i18n.t('home.announcements.sections.addresses')}
                        icon={'dots-square'}
                        items={addresses}
                        accent={colors.accent}
                        onAccent={colors.onAccent}
                        textColor={colors.text}
                    />
                    <AnnouncementSection
                        title={i18n.t('home.announcements.sections.dates')}
                        icon={'calendar'}
                        items={dateLines}
                        sections={[i18n.t('home.announcements.sections.start'), i18n.t('home.announcements.sections.end')]}
                        accent={colors.accent}
                        onAccent={colors.onAccent}
                        textColor={colors.text}
                        alignEnd
                    />
                </HorizontalView>
            </View>
        </View>
    )
}

function AnnouncementSection(props: SectionProps) {
    const styles = useMemo(() => StyleSheet.create({
        container: {
            width: '50%',
            gap: spacing.SMALL_EXTRA,
            alignItems : 'stretch',
        },
        header: {
            backgroundColor: props.accent,
            paddingLeft: props.alignEnd ? spacing.SMALL : spacing.NORMAL,
            paddingRight: props.alignEnd ? spacing.NORMAL : spacing.SMALL,
            justifyContent : props.alignEnd ? 'flex-end' : 'flex-start',
        },
        content : {
            paddingLeft: props.alignEnd ? spacing.SMALL : spacing.NORMAL,
            paddingRight: props.alignEnd ? spacing.NORMAL : spacing.SMALL,
        }
    }), [props.accent, props.alignEnd]);

    return (
        <View style={styles.container}>
            <HorizontalView style={styles.header}>
                {
                    props.alignEnd ? (
                        <>
                            <CustomText
                                variant={'labelLarge'}
                                bold
                                color={props.onAccent}
                            >
                                {props.title}
                            </CustomText>
                            <Icon
                                size={iconSize.SMALL_EXTRA}
                                color={props.onAccent}
                                source={props.icon}
                            />
                        </>
                    ) : (
                        <>
                            <Icon
                                size={iconSize.SMALL_EXTRA}
                                color={props.onAccent}
                                source={props.icon}
                            />
                            <CustomText
                                variant={'labelLarge'}
                                bold
                                color={props.onAccent}
                            >
                                {props.title}
                            </CustomText>
                        </>
                    )
                }
            </HorizontalView>
            <View style={styles.content}>
                {props.items.map((item, index) => (
                    <View style={{ marginTop: spacing.SMALL_EXTRA }} key={'item-' + index}>
                        {
                            props.sections?.at(index) ? (
                                <CustomText
                                    variant={'labelSmall'}
                                    bold
                                    textAlign={props.alignEnd ? 'right' : 'left'}
                                    color={props.textColor}
                                >
                                    {props.sections?.at(index)}
                                </CustomText>
                            ) : null
                        }
                        <CustomText
                            variant={'labelLarge'}
                            color={props.textColor}
                            textAlign={props.alignEnd ? 'right' : 'left'}
                        >
                            {item}
                        </CustomText>
                    </View>
                ))}
            </View>
        </View>
    );
}

function isPowerOutage(item: AnnouncementData): item is PowerOutage {
    return 'polygon' in item && 'reason' in item;
}

function getStartDate(item: AnnouncementData): number | null | undefined {
    return item.startDate;
}

function getEndDate(item: AnnouncementData): number | null | undefined {
    return item.endDate;
}

function isUrgentPowerOutage(item: PowerOutage) {
    const now = Date.now();
    const startDate = item.startDate;
    const endDate = item.endDate;
    if((startDate && endDate) && (now >= startDate && now <= endDate)) {
        return true;
    }
    else if(startDate) {
        const hoursDiff = getHoursDiffFrom(startDate, now);
        return hoursDiff > 0 && hoursDiff < 12;
    }
    return false;

}

function getLocationBadge(item: AnnouncementData, home?: LatLng, affected?: boolean, contrast? : boolean) {
    if(isPowerOutage(item) && affected) {
        return {
            text: i18n.t('home.announcements.badge.affected'),
            icon: 'lightning-bolt',
            contrast : true,
        };
    }

    const distance = getAnnouncementDistance(item, home);
    if(distance !== undefined && distance <= MAX_KM_DISTANCE) {
        return {
            text: i18n.t('home.announcements.badge.near'),
            icon: undefined,
            contrast : true,
        }
    }

    return {
        text: isPowerOutage(item) ? formatCity(item.city) : formatCity(item.cityNew.city),
        icon: undefined,
        contrast : contrast,
    };
}

function getAnnouncementDistance(item: AnnouncementData, home?: LatLng) {
    if(!home) {
        return undefined;
    }
    if(isPowerOutage(item)) {
        if(item.polygon?.length) {
            return getDistanceFromPointToZone(home, item.polygon[0]);
        }
        return undefined;
    }
    return getClosestEventLocation(item, home)?.distance;
}
