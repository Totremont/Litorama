import {useCallback, useEffect, useMemo, useState} from "react";
import {Portal, useTheme} from "react-native-paper";
import {StyleSheet, View} from "react-native";
import {CityNewEvent, PowerOutage} from "@/utils/types/database";
import {CanRefreshData, City, HasParentStyle, LatLng, MapDataType} from "@/utils/types/shared-types";
import {borderRadius, fontFamily, iconSize, size, spacing} from "@/utils/react";
import {ColorMode, CustomChip} from "@/components/shared/CustomChip";
import RichHeader from "@/components/shared/RichHeader";
import CustomProgressBar from "@/components/shared/CustomProgressBar";
import HorizontalView from "@/components/shared/HorizontalView";
import EmptyResult from "@/components/shared/EmptyResult";
import Carousel from "@/components/shared/Carousel";
import AnnouncementItem, {AnnouncementData} from "@/components/home/AnnouncementItem";
import {InformationAlert} from "@/components/shared/InformationAlert";
import {findCityNewEvents, findPowerOutages} from "@/services/data-service";
import {convertUserLocation} from "@/services/map-service";
import {getUserPosition} from "@/services/location-service";
import {sortCityEvents, sortPowerOutages} from "@/utils/announcements";
import i18n from "@/i18n";
import { Query } from "react-native-appwrite";

const MAX_EVENT_COUNT = 15;
const MAX_OUTAGE_COUNT = 15;

type AnnouncementViewerProps = HasParentStyle & CanRefreshData & {
    locationGranted: boolean,
}

export default function AnnouncementViewer(props: AnnouncementViewerProps) {
    const theme = useTheme();
    const {locationGranted, onFinishRefreshing, refreshToggle, parentStyle} = props;
    const [selectedType, setSelectedType] = useState<MapDataType>(MapDataType.POWER_OUTAGE_ZONES);
    const [selectedCity, setSelectedCity] = useState<City>(City.SANTA_FE);
    const [home, setHome] = useState<LatLng>();
    const [events, setEvents] = useState<[CityNewEvent[], CityNewEvent[]]>([[], []]);
    const [outages, setOutages] = useState<[PowerOutage[], PowerOutage[]]>([[], []]);
    const [refreshedAt, setRefreshedAt] = useState(() => Date.now());
    const [error, setError] = useState(false);
    const [loading, setLoading] = useState(false);

    const styles = useMemo(() => StyleSheet.create({
        container: {
            gap: spacing.NORMAL,
        },
        header: {
            padding: spacing.NORMAL,
            borderRadius: borderRadius.NORMAL,
            backgroundColor: theme.colors.surfaceVariant,
            gap : spacing.SMALL
        },
        city : {
            padding: spacing.NORMAL,
            borderRadius: borderRadius.NORMAL,
            backgroundColor: theme.colors.surfaceVariant,
            gap : spacing.SMALL,
        },
        empty: {
            padding: spacing.NORMAL,
            borderRadius: borderRadius.NORMAL,
            backgroundColor: theme.colors.surfaceVariant,
            gap : spacing.NORMAL
        },
        carousel: {
            minHeight: size.CUSTOM(410),
            maxHeight: size.CUSTOM(410),
        },
    }), [theme.colors.surfaceVariant]);

    const onRefresh = useCallback(async () => {
        setError(false);
        setLoading(true);
        try {
            const MAX_END_DATE_AGE = 1 * 24 * 60 * 60 * 1000; // 1 day
            const outageQueries = [
                Query.orderAsc('startDate'),
                Query.greaterThan('endDate', Date.now() - MAX_END_DATE_AGE),
                Query.limit(MAX_OUTAGE_COUNT),
            ];
            const powerOutages = await Promise.all([
                findPowerOutages([
                    ...outageQueries,
                    Query.equal('city', City.SANTO_TOME),
                ]),
                findPowerOutages([
                    ...outageQueries,
                    Query.equal('city', City.SANTA_FE),
                ])
            ]);

            const cityQueries = [
                Query.select(['*', 'cityNew.*']),
                Query.isNotNull("cityNew"),
                Query.orderDesc('startDate'),
                Query.limit(MAX_EVENT_COUNT)
            ]

            const cityEvents = await Promise.all([
                findCityNewEvents([
                    ...cityQueries,
                    Query.equal('cityNew.city', City.SANTO_TOME),
                ]),
                findCityNewEvents([
                    ...cityQueries,
                    Query.equal('cityNew.city', City.SANTA_FE),
                ])
            ]);

            if(isEmpty(powerOutages) || isEmpty(cityEvents)) {
                setError(true);
                return;
            }

            setRefreshedAt(Date.now());
            setOutages([
                powerOutages[0] ?? [],
                powerOutages[1] ?? [],
            ]);

            setEvents([
                cityEvents[0] ?? [],
                cityEvents[1] ?? [],
            ]);
        }
        finally {
            onFinishRefreshing();
            setLoading(false);
        }
    }, [onFinishRefreshing]);

    const items = useMemo<AnnouncementData[]>(() => {
        if (selectedType === MapDataType.POWER_OUTAGE_ZONES) {
            return sortPowerOutages(
                selectedCity === City.SANTO_TOME ? outages[0] : outages[1],
                home,
                refreshedAt
            );
        }
        else {
            return sortCityEvents(
                selectedCity === City.SANTO_TOME ? events[0] : events[1],
                refreshedAt
            );
        }
    }, [events, outages, selectedCity, selectedType, home, refreshedAt]);

    const renderItem = useCallback((item: AnnouncementData) => {
        return (
            <AnnouncementItem
                item={item}
                home={home}
            />
        );
    }, [home]);

    const selectOutages = useCallback(() => {
        setSelectedType(MapDataType.POWER_OUTAGE_ZONES);
    }, []);

    const selectEvents = useCallback(() => {
        setSelectedType(MapDataType.CITY_EVENTS);
    }, []);

    const selectCity = useCallback((city: City) => {
        setSelectedCity(city);
    }, []);

    useEffect(() => {
        const t = setTimeout(onRefresh, 0);
        return () => clearTimeout(t);
    }, [refreshToggle, onRefresh]);

    // Separate from onRefresh so announcements never wait for the device position
    useEffect(() => {
        let cancelled = false;
        getAvailableUserLocation(locationGranted).then(location => {
            if (!cancelled) {
                setHome(location);
            }
        });
        return () => {
            cancelled = true;
        };
    }, [locationGranted, refreshToggle]);

    return (
        <View style={[styles.container, parentStyle]}>
            <View style={styles.header}>
                <HorizontalView>
                    <RichHeader
                        title={i18n.t('home.announcements.title')}
                        titleVariant={'titleLarge'}
                        titleFontFamily={fontFamily.KANIT}
                        titleColor={theme.colors.tertiary}
                        iconSrc={'bullhorn'}
                        iconSize={iconSize.SMALL}
                        iconColor={theme.colors.tertiary}
                        parentStyle={{flex: 1}}
                    />
                    <CustomChip
                        colorMode={ColorMode.TERTIARY}
                        selected={selectedType === MapDataType.POWER_OUTAGE_ZONES}
                        onPress={selectOutages}
                    >
                        {i18n.t('home.announcements.outagesChip')}
                    </CustomChip>
                    <CustomChip
                        colorMode={ColorMode.TERTIARY}
                        selected={selectedType === MapDataType.CITY_EVENTS}
                        onPress={selectEvents}
                    >
                        {i18n.t('home.announcements.eventsChip')}
                    </CustomChip>
                </HorizontalView>
                {
                    loading ? (
                        <CustomProgressBar indeterminate={true} visible={loading} />
                    ) : null
                }
            </View>
            <HorizontalView style={styles.city}>
                <RichHeader
                    title={i18n.t('home.announcements.city')}
                    titleVariant={'titleLarge'}
                    titleFontFamily={fontFamily.KANIT}
                    titleColor={theme.colors.tertiary}
                    iconSrc={'city'}
                    iconSize={iconSize.SMALL}
                    iconColor={theme.colors.tertiary}
                    parentStyle={{ flex: 1 }}
                />
                <CustomChip
                    compact
                    colorMode={ColorMode.TERTIARY}
                    selected={selectedCity === City.SANTA_FE}
                    onPress={() => selectCity(City.SANTA_FE)}
                >
                    {i18n.t('home.announcements.santaFe')}
                </CustomChip>
                <CustomChip
                    compact
                    colorMode={ColorMode.TERTIARY}
                    selected={selectedCity === City.SANTO_TOME}
                    onPress={() => selectCity(City.SANTO_TOME)}
                >
                    {i18n.t('home.announcements.santoTome')}
                </CustomChip>
            </HorizontalView>
            {
                items.length ? (
                    <Carousel
                        style={styles.carousel}
                        idProvider={item => item.$id}
                        items={items}
                        renderItem={renderItem}
                    />
                ) : (
                    <View style={styles.empty}>
                        <EmptyResult
                            subtitle={
                                selectedType === MapDataType.POWER_OUTAGE_ZONES
                                    ? i18n.t('home.announcements.emptyOutages')
                                    : i18n.t('home.announcements.emptyEvents')
                            }
                            icon={selectedType === MapDataType.POWER_OUTAGE_ZONES ? 'lightning-bolt' : 'calendar'}
                        />
                    </View>
                )
            }
            <Portal>
                <InformationAlert
                    visible={error}
                    setVisible={setError}
                    iconSrc={'cloud-alert'}
                    message={i18n.t('home.announcements.fetchError')}
                />
            </Portal>
        </View>
    )
}

async function getAvailableUserLocation(locationGranted: boolean): Promise<LatLng | undefined> {
    try {
        return locationGranted ? convertUserLocation(await getUserPosition()) : undefined;
    } catch {
        console.log('Error requesting current location. The service is unavailable, probably due to a missing network connection.');
        return undefined;
    }
}

function isEmpty(arr?: any[]) {
    return !arr || arr.every(item => !item);
}
