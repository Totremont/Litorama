import {StyleSheet, View} from "react-native";
import {Divider, Icon, TouchableRipple, useTheme} from "react-native-paper";
import {borderRadius, customColors, iconSize, size, spacing} from "@/utils/react";
import {useCallback, useMemo} from "react";
import HighText from "@/components/shared/HighText";
import {Transient, LatLng, MapDataType, formatCity, HasParentStyle} from "@/utils/types/shared-types";
import {
    AnyMapDataType, getDistanceFromPointToZone,
    getItemDistance,
    getMapaDataType
} from "@/services/map-service";
import {CityNewEvent, EcoPunto, PowerOutage, Zone} from "@/utils/types/database";
import CustomText from "@/components/shared/CustomText";
import {formatDateTime} from "@/utils/times";
import HorizontalView from "@/components/shared/HorizontalView";
import {getIcon} from "@/utils/resources";
import {getCityNewIcon} from "@/components/map/MarkerDrawer";
import {Image} from "expo-image";
import i18n from "@/i18n";
import { formatDistance } from "@/utils/distance";

export interface MapItemDrawerProps extends HasParentStyle {
    item: AnyMapDataType,
    home?: LatLng,
    selected?: boolean
    onClick: (item: AnyMapDataType) => any
}

export interface MapItemProps<T> extends HasParentStyle {
    item: Transient<T>,
    home?: LatLng,
    onPress?: () => any
}

export default function MapItemDrawer(props: MapItemDrawerProps) {
    const theme = useTheme();
    const {item, onClick} = props;
    const styles = useMemo(() => StyleSheet.create({
        container: {
            minWidth: size.CUSTOM(125),
            width: size.CUSTOM(125),
            maxWidth: size.CUSTOM(125),
            height: size.CUSTOM(130),
            maxHeight: size.CUSTOM(135),
            minHeight: size.CUSTOM(135),
            padding: spacing.NORMAL,
            borderRadius: borderRadius.NORMAL,
            marginRight: spacing.NORMAL,
            boxSizing: "content-box",
            borderWidth : 1,
            borderColor : theme.colors.onSurface,
            alignItems: "stretch",
        }
    }), [theme.colors.onSurface])

    const onPress = useCallback(() => {
        onClick(item);
    }, [onClick, item]);

    const itemType = getMapaDataType(props.item);
    switch (itemType) {
        case MapDataType.ECOPUNTOS:
            return (
                <EcoPuntoItem
                    item={props.item as Transient<EcoPunto>}
                    home={props.home}
                    onPress={onPress}
                    parentStyle={[styles.container, props.parentStyle]}
                />
            );
        case MapDataType.TRUCK_ZONES:
            return (
                <TruckZoneItem
                    item={props.item as Transient<Zone>}
                    home={props.home}
                    onPress={onPress}
                    parentStyle={[styles.container, props.parentStyle]}
                />
            )
        case MapDataType.CITY_EVENTS:
            return (
                <NewEventItem
                    item={props.item as Transient<CityNewEvent>}
                    home={props.home}
                    onPress={onPress}
                    parentStyle={[styles.container, props.parentStyle]}
                />
            )
        case MapDataType.POWER_OUTAGE_ZONES:
            return (
                <PowerOutageZoneItem
                    item={props.item as Transient<PowerOutage>}
                    home={props.home}
                    onPress={onPress}
                    parentStyle={[styles.container, props.parentStyle]}
                />
            )
    }
}

function EcoPuntoItem(props: MapItemProps<EcoPunto>) {
    const theme = useTheme();
    const {item, home} = props;
    const styles = useMemo(() => StyleSheet.create({
        layout: {
            alignItems: "stretch",
            gap: spacing.SMALL,
            flex: 1,
        },
        iconContainer: {
            padding: spacing.SMALL_EXTRA,
            borderRadius: borderRadius.FULL,
            backgroundColor: item.isEcoCarga ? customColors.blue : customColors.green
        }
    }), [item.isEcoCarga]);

    const distance = useMemo(() => home ? getItemDistance(item, home) : null, [item, home]);

    const distanceLabel = useMemo(() => {
        return distance ? formatDistance(distance) : formatCity(item.city);
    }, [distance, item.city]);


    return (
        <TouchableRipple style={props.parentStyle} onPress={props.onPress} borderless={true}>
            <View style={styles.layout}>
                <HorizontalView>
                    <CustomText
                        variant={'titleSmall'}
                        bold
                        color={theme.colors.onSurface}
                        style={{flex: 1}}
                    >
                        {props.item.isEcoCarga ? i18n.t('map.item.ecoCarga') : i18n.t('map.item.ecoPunto')}
                    </CustomText>
                    <View style={styles.iconContainer}>
                        <Icon
                            source={'recycle'}
                            color={customColors.onGreen}
                            size={iconSize.SMALL_EXTRA}
                        />
                    </View>
                </HorizontalView>
                <Divider/>
                <CustomText
                    variant="labelMedium"
                    textAlign={'left'}
                    color={theme.colors.onSurface}
                    style={{flex: 1}}
                >
                    {props.item.name}
                </CustomText>
                <HighText
                    parentStyle={{marginTop: spacing.SMALL}}
                    text={distanceLabel}
                />
            </View>
        </TouchableRipple>
    )
}

function TruckZoneItem(props: MapItemProps<Zone>) {
    const theme = useTheme();
    const {item, home} = props;
    const styles = useMemo(() => StyleSheet.create({
        layout: {
            alignItems: "stretch",
            gap: spacing.SMALL,
            flex: 1,
        },
        iconContainer: {
            padding: spacing.SMALL_EXTRA,
            borderRadius: borderRadius.FULL,
            backgroundColor: customColors.deepOrange
        }
    }), []);

    const zoneDistance = useMemo(
        () => (home && item.polygon) ? getDistanceFromPointToZone(home, item.polygon[0]) : null,
        [home, item.polygon]
    );

    const affected = zoneDistance === 0;

    const distanceLabel = useMemo(() => {
        if (zoneDistance !== null) {
            return zoneDistance === 0 ? i18n.t('map.item.yourZone') : formatDistance(zoneDistance);
        } else return formatCity(item.city);
    }, [zoneDistance, item.city]);

    return (
        <TouchableRipple style={props.parentStyle} onPress={props.onPress} borderless={true}>
            <View style={styles.layout}>
                <HorizontalView>
                    <CustomText
                        variant={'titleSmall'}
                        bold
                        color={theme.colors.onSurface}
                        style={{flex: 1}}
                    >
                        {i18n.t('map.item.collection')}
                    </CustomText>
                    <View style={styles.iconContainer}>
                        <Icon
                            source={'truck'}
                            color={customColors.onDeepOrange}
                            size={iconSize.SMALL_EXTRA}
                        />
                    </View>
                </HorizontalView>
                <Divider/>
                <CustomText
                    variant="labelMedium"
                    textAlign={'left'}
                    color={theme.colors.onSurface}
                    style={{flex: 1}}
                >
                    {props.item.name}
                </CustomText>
                <HighText
                    icon={affected ? 'star' : undefined}
                    parentStyle={{marginTop: spacing.SMALL}}
                    contrast={affected}
                    text={distanceLabel}
                />
            </View>
        </TouchableRipple>
    )
}

function PowerOutageZoneItem(props: MapItemProps<PowerOutage>) {
    const theme = useTheme();
    const {item, home} = props;
    const styles = useMemo(() => StyleSheet.create({
        layout: {
            alignItems: "stretch",
            gap: spacing.SMALL,
            flex: 1,
        },
        iconContainer: {
            padding: spacing.SMALL_EXTRA,
            borderRadius: borderRadius.FULL,
            backgroundColor: customColors.onYellow
        }
    }), [])

    const distanceLabel = useMemo(() => {
        if (home && item.polygon) {
            const distance = getDistanceFromPointToZone(home, item.polygon[0]);
            return distance === 0 ? i18n.t('map.item.yourZone') : formatDistance(distance);
        } else return formatCity(item.city);
    }, [home, item.polygon, item.city]);

    const startDate = useMemo(() => {
        return formatDateTime({date : item.startDate, withDay : false})
    }, [item.startDate]);

    const endDate = useMemo(() => {
        return formatDateTime({date : item.endDate, withDay : false})
    }, [item.endDate]);

    return (
        <TouchableRipple style={props.parentStyle} onPress={props.onPress} borderless={true}>
            <View style={styles.layout}>
                <HorizontalView>
                    <CustomText
                        variant={'titleSmall'}
                        bold
                        color={theme.colors.onSurface}
                        style={{flex: 1}}
                    >
                        {i18n.t('map.item.powerOutage')}
                    </CustomText>
                    <View style={styles.iconContainer}>
                        <Icon
                            source={'lightning-bolt'}
                            color={customColors.yellow}
                            size={iconSize.SMALL_EXTRA}
                        />
                    </View>
                </HorizontalView>
                <Divider/>
                <CustomText
                    variant="labelMedium"
                    textAlign={'left'}
                    color={theme.colors.onSurface}
                    style={{flex: 1}}
                >
                    {startDate}
                </CustomText>
                <CustomText
                    variant="labelMedium"
                    textAlign={'left'}
                    color={theme.colors.onSurface}
                    style={{flex: 1}}
                >
                    {endDate}
                </CustomText>
                <HighText
                    parentStyle={{marginTop: spacing.SMALL}}
                    contrast={distanceLabel.includes(i18n.t('map.item.yourZone'))}
                    text={distanceLabel}
                />
            </View>
        </TouchableRipple>
    )
}

function NewEventItem(props: MapItemProps<CityNewEvent>) {
    const theme = useTheme();
    const {item, home} = props;
    const styles = useMemo(() => StyleSheet.create({
        layout: {
            alignItems: "stretch",
            gap: spacing.SMALL,
            flex: 1,
        },
        iconContainer: {
            padding: spacing.SMALL_EXTRA,
            borderRadius: borderRadius.FULL,
            backgroundColor: customColors.blue
        }

    }), [])

    const distance = useMemo(() => home ? getItemDistance(item, home) : null, [item, home]);

    const location = useMemo(() => {
        return distance ? formatDistance(distance) : formatCity(item.cityNew.city);
    }, [distance, item.cityNew.city]);

    return (
        <TouchableRipple style={props.parentStyle} onPress={props.onPress} borderless={true}>
            <View style={styles.layout}>
                <HorizontalView>
                    <CustomText
                        variant={'titleSmall'}
                        bold
                        color={theme.colors.onSurface}
                        style={{flex: 1}}
                    >
                        {i18n.t('map.item.news')}
                    </CustomText>
                    <Image
                        source={getIcon(getCityNewIcon(props.item.cityNew))}
                        style={{width: iconSize.SMALL, height: iconSize.SMALL}}
                    />
                </HorizontalView>
                <Divider/>
                <CustomText
                    variant="labelMedium"
                    textAlign={'left'}
                    color={theme.colors.onSurface}
                    style={{flex: 1}}
                    numberOfLines={3}
                >
                    {props.item.title}
                </CustomText>
                <HighText
                    parentStyle={{marginTop: spacing.SMALL}}
                    text={location}
                />
            </View>
        </TouchableRipple>
    )
}
