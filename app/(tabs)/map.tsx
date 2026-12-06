import {BackHandler, LayoutChangeEvent, Platform, ScrollView, StyleSheet, useWindowDimensions, View} from "react-native";
import {Button, IconButton, Portal, SegmentedButtons, Surface, useTheme} from "react-native-paper"
import {
    AppGlobalContext, appWidth,
    borderRadius,
    components,
    customColors,
    fontFamily,
    size,
    spacing,
    useExtendedTheme
} from "@/utils/react";
import {LatLng, MapDataType, PermissionType} from "@/utils/types/shared-types";
import EmptyView from "@/components/shared/EmptyView";
import React, {useCallback, useContext, useEffect, useMemo, useRef, useState} from "react";
import {
    AnyMapDataType,
    applyFilter,
    convertUserLocation,
    getClosestEventLocation,
    getMapaDataType,
    getMapData,
    groupMapPoints,
    INITIAL_FILTER,
    isMapPointGroup,
    MAP_ZOOM,
    MapData,
    MapPointGroup,
    MapTileProvider,
    SheetState,
} from "@/services/map-service";
import {getUserPosition} from '@/services/location-service';
import Animated, {cancelAnimation, useAnimatedStyle, useSharedValue, withSpring} from 'react-native-reanimated';
import {Gesture, GestureDetector, GestureHandlerRootView} from 'react-native-gesture-handler';
import MapItemDrawer from "@/components/map/MapItemDrawer";
import MapItemDetails from "@/components/map/MapItemDetails";
import {useLocalSearchParams, useNavigation} from "expo-router";
import {FlashList, FlashListRef, ListRenderItemInfo} from "@shopify/flash-list";
import {isEnumValue} from "@/utils/resources";
import {InformationAlert, InformationAlertType} from "@/components/shared/InformationAlert";
import HorizontalView from "@/components/shared/HorizontalView";
import CustomText from "@/components/shared/CustomText";
import type {WithSpringConfig} from "react-native-reanimated";
import {scheduleOnRN} from "react-native-worklets";
import SimpleMessage from "@/components/map/SimpleMessage";
import CustomLoading from "@/components/shared/CustomLoading";
import CustomDivider from "@/components/shared/CustomDivider";
import {CityNewEvent, EcoPunto, PowerOutage, Zone} from "@/utils/types/database";
import {convertFromPoint} from "@/utils/appwrite";
import MapCanvas, {MapCanvasHandle} from "@/components/map/MapCanvas";
import {MapAttribution, MapCreditsOverlay} from "@/components/map/MapAttribution";
import AppBar from "@/components/shared/AppBar";
import i18n from "@/i18n";
import useDesktopScrollControls from "@/utils/useDesktopScrollControls";

export type MapViewerQueryParams = {
    itemId?: string,
    // Pre applied filters (a stringified array of MapDataType)
    filterTypes?: string,
}

const SHEET_SLIDE_CONFIG: WithSpringConfig = {duration: 1200, dampingRatio: 0.9, overshootClamping: true};
const SHEET_SWAP_CONFIG: WithSpringConfig = {duration: 800, dampingRatio: 0.9};
const MAP_DETAILS_HISTORY_STATE = 'huellaEcoMapDetails';

export default function MapViewer() {
    const [dataFilter, setDataFilter] = useState<MapDataType[]>(INITIAL_FILTER);
    const [completeData, setCompleteData] = useState<MapData>();
    const [selectedItem, setSelectedItem] = useState<AnyMapDataType>();
    // Key of the tapped co-located group; the sheet lists its items
    const [selectedGroupKey, setSelectedGroupKey] = useState<string>();
    const [selectedMarkerAnchor, setSelectedMarkerAnchor] = useState<LatLng>();
    const [networkAlertVisible, setNetworkAlertVisible] = useState<boolean>(false);
    const [availableHeight, setAvailableHeight] = useState(0);
    const [tileProvider, setTileProvider] = useState<MapTileProvider>();
    const [creditsVisible, setCreditsVisible] = useState(false);
    const navigation = useNavigation();

    // Map credits are also reachable from the app bar, like the assistant's own button
    useEffect(() => {
        navigation.setOptions({
            header: () => (
                <AppBar
                    extras={(
                        <IconButton
                            icon={'information'}
                            accessibilityLabel={i18n.t('map.attribution.button')}
                            onPress={() => setCreditsVisible(true)}
                        />
                    )}
                />
            ),
        });
    }, [navigation]);

    // Open the page using a location point or with a filter pre applied
    const queryParams = useLocalSearchParams<MapViewerQueryParams>();

    const [home, setHome] = useState<LatLng>();
    const [locationGranted, setLocationGranted] = useState<boolean>(false);
    const [refreshing, setRefreshing] = useState<boolean>(false);
    const [toggleRefresh, setToggleRefresh] = useState(false);

    const {requestPermission} = useContext(AppGlobalContext);

    const mapRef = useRef<MapCanvasHandle>(null);
    const sheetRef = useRef<SheetAPI>(null);

    const onRefresh = useCallback(() => {
        setRefreshing(true);
        getMapData().then(data => {
            const containsNull = !data.newsWithEvents || !data.ecopuntos || !data.powerOutageZones || !data.truckZones;
            setNetworkAlertVisible(containsNull);
            setCompleteData(data);
        }).catch(() => {
            setNetworkAlertVisible(true);
        }).finally(() => {
            setRefreshing(false);
        });
    }, []);

    const moveToRegion = useCallback((region: LatLng, zoom = MAP_ZOOM.CLOSE) => {
        mapRef.current?.moveToRegion(region, zoom)
    }, []);

    const filteredData = useMemo(() => {
        return completeData ? applyFilter(completeData, dataFilter, home) : undefined;
    }, [completeData, home, dataFilter]);

    const pointGroups = useMemo(
        () => groupMapPoints(filteredData?.list ?? []),
        [filteredData]
    );

    // Derived live so filter/refresh changes never leave stale members
    const selectedGroup = useMemo(
        () => pointGroups.find(g => g.key === selectedGroupKey && g.items.length > 1),
        [pointGroups, selectedGroupKey]
    );

    const onMapPressed = useCallback((item?: AnyMapDataType | MapPointGroup, coordinate?: LatLng) => {
        if (item && isMapPointGroup(item)) {
            setSelectedMarkerAnchor(coordinate);
            setSelectedGroupKey(item.key);
            setSelectedItem(undefined);
            sheetRef.current?.onShowList();
            return;
        }
        setSelectedGroupKey(undefined);
        if(item) {
            setSelectedMarkerAnchor(coordinate);
            if(item.$id !== selectedItem?.$id) {
                setSelectedItem(item);
            }
            else {
                sheetRef.current?.onMapItemClicked(item);
            }
        }
        else {
            sheetRef.current?.onHideSheet();
        }
    }, [selectedItem]);

    const onGroupExit = useCallback(() => {
        setSelectedItem(undefined);
        setSelectedGroupKey(undefined);
        setSelectedMarkerAnchor(undefined);
    }, []);

    const onListItemSelected = useCallback((item?: AnyMapDataType) => {
        setSelectedMarkerAnchor(undefined);
        // After Back the item stays selected, so reopen the details through the sheet
        if (item && item.$id === selectedItem?.$id) {
            sheetRef.current?.onMapItemClicked(item);
            return;
        }
        setSelectedItem(item);
    }, [selectedItem]);

    useEffect(() => {
        if (!completeData) {
            return;
        }
        const timeout = setTimeout(() => {
            setRefreshing(true);
            if (queryParams.itemId) {
                const item = completeData.list.find(i => i.$id === queryParams.itemId);
                if (item) {
                    setSelectedMarkerAnchor(undefined);
                    setSelectedItem(item);
                }
            }
            if(queryParams.filterTypes) {
                try {
                    const rawFilters: unknown = JSON.parse(queryParams.filterTypes);
                    if (Array.isArray(rawFilters)) {
                        const filters = rawFilters.filter(f => isEnumValue(MapDataType, f));
                        if (filters.length) {
                            setDataFilter(filters);
                        }
                    }
                } catch {
                }
            }
            setRefreshing(false);
        }, 1500);
        return () => clearTimeout(timeout);
    }, [completeData, queryParams.itemId, queryParams.filterTypes]);

    useEffect(() => {
        const t = setTimeout(onRefresh, 0);
        return () => clearTimeout(t);
    }, [toggleRefresh, onRefresh]);

    useEffect(() => {
        if(home) {
            moveToRegion(home, MAP_ZOOM.FAR);
        }
    }, [home, moveToRegion]);

    useEffect(() => {
        if(selectedItem) {
            const type = getMapaDataType(selectedItem);
            let region : LatLng | null = selectedMarkerAnchor ?? null;
            if (!region && selectedGroup?.items.some(i => i.$id === selectedItem.$id)) {
                // Group members center on the group's anchor point
                region = convertFromPoint(selectedGroup.point);
            } else if (!region) {
                switch(type) {
                    case MapDataType.ECOPUNTOS:
                        region = convertFromPoint((selectedItem as EcoPunto).location);
                        break;
                    case MapDataType.POWER_OUTAGE_ZONES:
                        const outage = (selectedItem as PowerOutage);
                        if(outage.center != null) {
                            region = convertFromPoint(outage.center);
                        }
                        break;
                    case MapDataType.TRUCK_ZONES:
                        const zone = (selectedItem as Zone);
                        if(zone.center != null) {
                            region = convertFromPoint(zone.center);
                        }
                        break;
                    case MapDataType.CITY_EVENTS:
                        region = getClosestEventLocation(selectedItem as CityNewEvent, home)?.location ?? null;
                        break;
                }
            }
            if(region) {
                moveToRegion(region);
            }
        }
    }, [selectedItem, selectedGroup, home, moveToRegion, selectedMarkerAnchor]);

    useEffect(() => {
        if(locationGranted) {
            getUserPosition().then(position => {
                setHome(position ? convertUserLocation(position) : undefined);
            }).catch(() => setHome(undefined));
        }
    }, [locationGranted]);

    useEffect(() => {
        requestPermission(PermissionType.LOCATION).then(granted => {
            setLocationGranted(granted);
        });
    }, [requestPermission]);

    return (
            <GestureHandlerRootView
                style={{height : size.FULL, width : size.FULL}}
                onLayout={event => setAvailableHeight(event.nativeEvent.layout.height)}
            >
                {
                    filteredData ? (
                        <TopBarFilterView
                            toggleRefresh={toggleRefresh}
                            setToggleRefresh={setToggleRefresh}
                            moveRegion={moveToRegion}
                            filter={dataFilter}
                            setFilter={setDataFilter}
                            data={filteredData}
                        />
                    ) : null
                }
                <View style={{flex: 1}}>
                    <MapCanvas
                        ref={mapRef}
                        data={filteredData}
                        selectedItem={selectedItem}
                        selectedGroupKey={selectedGroup?.key}
                        onMapPress={onMapPressed}
                        onTileProviderChange={setTileProvider}
                    />
                    <MapAttribution provider={tileProvider} onPress={() => setCreditsVisible(true)}/>
                </View>
                <SheetView
                    ref={sheetRef}
                    availableHeight={availableHeight}
                    data={filteredData}
                    selectedItem={selectedItem}
                    selectedGroup={selectedGroup}
                    onItemSelected={onListItemSelected}
                    onExitGroup={onGroupExit}
                    setRegion={moveToRegion}
                />
                <MapCreditsOverlay visible={creditsVisible} setVisible={setCreditsVisible} provider={tileProvider}/>
                <Portal>
                    <CustomLoading
                        title={i18n.t('map.viewer.loadingTitle')}
                        description={i18n.t('map.viewer.loadingDescription')}
                        visible={refreshing}
                    />
                    <InformationAlert
                        visible={networkAlertVisible}
                        setVisible={setNetworkAlertVisible}
                        iconSrc={'cloud-alert'}
                        message={i18n.t('map.viewer.networkError')}
                        type={InformationAlertType.ERROR}
                        actionText={i18n.t('map.viewer.refresh')}
                        onActionPress={() => setToggleRefresh(prev => !prev)}
                    />
                </Portal>
            </GestureHandlerRootView>
    )
}


export interface TopBarFilterViewProps {
    moveRegion: (region: LatLng) => any,
    filter: MapDataType[],
    setFilter: (filter: MapDataType[]) => any,
    setToggleRefresh: React.Dispatch<React.SetStateAction<boolean>>,
    toggleRefresh: boolean,
    data: MapData
}

const topBarFilterStyles = StyleSheet.create({
    layout: {
        position: 'absolute',
        alignItems : 'flex-start',
        marginTop: spacing.NORMAL,
        gap: spacing.SMALL,
        zIndex : 1000,
        top: 0,
        left: spacing.NORMAL,
        pointerEvents: 'box-none',
    },
    home : {
        borderRadius: borderRadius.NORMAL,
        padding: spacing.SMALL_EXTRA,
    },
    container: {
        zIndex : 1000,
        flexDirection: 'row',
        gap: spacing.NORMAL,
        borderRadius: borderRadius.NORMAL,
        padding: spacing.SMALL_EXTRA,
        alignItems: 'flex-start',
    },
    message : {
        width : size.FULL,
        maxWidth : size.CUSTOM(390)
    }
})

function TopBarFilterView(props: TopBarFilterViewProps) {
    const theme = useExtendedTheme();
    const styles = topBarFilterStyles;

    const [filterVisible, setFilterVisible] = useState<boolean>(false);
    const {setFilter: onSetFilter, moveRegion, setToggleRefresh: onSetToggleRefresh} = props;
    const dataHome = props.data?.home;

    const onFilter = useCallback((filterType: MapDataType) => {
        let filter: MapDataType[];
        if (props.filter.includes(filterType)) {
            if(props.filter.length > 1) {
                filter = props.filter.filter(it => it !== filterType);
            }
            else {
                filter = props.filter;
            }
        } else {
            filter = [...props.filter, filterType];
        }
        onSetFilter(filter);
    }, [props.filter, onSetFilter]);

    const missingOutageZones = useMemo(() => {
        const outagesIncluded = props.filter.includes(MapDataType.POWER_OUTAGE_ZONES);
        const missingOutages = (props.data?.powerOutageZones?.filter(z => !z.polygon).length ?? 0) > 0;
        return outagesIncluded && missingOutages;
    }, [props.filter, props.data]);

    const chipContainerColor = useCallback((selected: boolean) => selected
            ? theme.colors.tertiary
            : customColors.withOpacity(0.1, theme.colors.tertiary),
        [theme]
    );

    const chipIconColor = useCallback((selected: boolean) => selected
            ? theme.colors.onTertiary
            : theme.colors.tertiary,
        [theme]
    );

    useEffect(() => {
        const t = setTimeout(() => setFilterVisible(true), 0);
        return () => clearTimeout(t);
    }, [props.filter]);

    const toggleFilterVisible = useCallback(() => {
        setFilterVisible(prev => !prev);
    }, []);

    const filterPowerOutages = useCallback(() => onFilter(MapDataType.POWER_OUTAGE_ZONES), [onFilter]);
    const filterCityEvents = useCallback(() => onFilter(MapDataType.CITY_EVENTS), [onFilter]);
    const filterTruckZones = useCallback(() => onFilter(MapDataType.TRUCK_ZONES), [onFilter]);
    const filterEcopuntos = useCallback(() => onFilter(MapDataType.ECOPUNTOS), [onFilter]);

    const moveToHome = useCallback(() => {
        if (dataHome) {
            moveRegion(dataHome);
        }
    }, [dataHome, moveRegion]);

    const onToggleRefresh = useCallback(() => {
        onSetToggleRefresh(prev => !prev);
    }, [onSetToggleRefresh]);

    return (
        <View style={styles.layout}>
            <SimpleMessage visible={missingOutageZones} parentStyle={styles.message}/>
            <Surface style={styles.container} elevation={2}>
                <View style={{position : 'static'}}>
                    <IconButton
                        icon={filterVisible ? 'chevron-left' : 'chevron-right'}
                        containerColor={theme.colors.tertiary}
                        iconColor={theme.colors.onTertiary}
                        onPress={toggleFilterVisible}
                    />
                </View>
                {
                    filterVisible ? (
                        <HorizontalView>
                            <CustomDivider
                                vertical={true}
                                color={theme.colors.onSurfaceVariant}
                                style={{alignSelf : 'stretch', marginVertical : spacing.SMALL}}
                            />
                            <IconButton
                                icon={'lightning-bolt'}
                                mode={'contained'}
                                onPress={filterPowerOutages}
                                containerColor={chipContainerColor(props.filter.includes(MapDataType.POWER_OUTAGE_ZONES))}
                                iconColor={chipIconColor(props.filter.includes(MapDataType.POWER_OUTAGE_ZONES))}
                            />
                            <IconButton
                                icon={'newspaper'}
                                mode={'contained'}
                                onPress={filterCityEvents}
                                containerColor={chipContainerColor(props.filter.includes(MapDataType.CITY_EVENTS))}
                                iconColor={chipIconColor(props.filter.includes(MapDataType.CITY_EVENTS))}
                            />
                            <IconButton
                                icon={'truck'}
                                mode={'contained'}
                                onPress={filterTruckZones}
                                containerColor={chipContainerColor(props.filter.includes(MapDataType.TRUCK_ZONES))}
                                iconColor={chipIconColor(props.filter.includes(MapDataType.TRUCK_ZONES))}
                            />
                            <IconButton
                                icon={'recycle'}
                                mode={'contained'}
                                onPress={filterEcopuntos}
                                containerColor={chipContainerColor(props.filter.includes(MapDataType.ECOPUNTOS))}
                                iconColor={chipIconColor(props.filter.includes(MapDataType.ECOPUNTOS))}
                            />
                        </HorizontalView>
                    ) : null
                }
            </Surface>
            {
                props.data?.home ? (
                    <Surface style={styles.home} elevation={2}>
                        <IconButton
                            icon={'home'}
                            containerColor={customColors.pink}
                            iconColor={customColors.onPink}
                            onPress={moveToHome}
                        />
                    </Surface>
                ) : null
            }
            <Surface style={styles.home} elevation={2} >
                <IconButton
                    icon={'refresh'}
                    containerColor={theme.colors.secondaryContainer}
                    iconColor={theme.colors.onSecondaryContainer}
                    onPress={onToggleRefresh}
                />
            </Surface>
        </View>
    )
}

// SheetView that also exposes an API to update when the map is pressed
export type SheetProps = {
    availableHeight: number,
    data?: MapData,
    selectedItem?: AnyMapDataType,
    // When set, the list shows only this coordinate group's items
    selectedGroup?: MapPointGroup,
    onItemSelected: (item?: AnyMapDataType) => any,
    onExitGroup: () => any,
    setRegion: (region: LatLng) => any,
}

export interface SheetAPI {
    onHideSheet: () => any;
    onMapItemClicked: (item: AnyMapDataType) => any;
    onShowList: () => any;
}

export const SheetView = components.withAPI<SheetAPI, SheetProps>(props => {
    const theme = useTheme();
    const styles = useMemo(() => StyleSheet.create({
        modal: {
            zIndex: 1000,
            position: "absolute",
            boxSizing: "border-box",
            alignItems: 'stretch',
            alignSelf : 'center',
            overflow : 'hidden',
            bottom: 0,
            width: size.FULL,
            paddingHorizontal: spacing.NORMAL,
            backgroundColor: theme.colors.elevation.level1,
            borderTopLeftRadius: borderRadius.BIG,
            borderTopRightRadius: borderRadius.BIG,
        },
        handleContainer: {
            paddingVertical: spacing.SMALL,
            flexDirection : 'row',
            alignItems : 'flex-start',
            justifyContent : 'space-between',
            flexShrink: 0,
            cursor : 'grab' as any,
            touchAction : 'none' as any
        },
        handle: {
            width: size.BIG,
            height: size.CUSTOM(5),
            borderRadius: borderRadius.NORMAL,
            backgroundColor: theme.colors.inverseSurface,
            alignSelf: "center",
        },
        shadow: {
            shadowColor: customColors.black,
            shadowOffset: {
                width: 0,
                height: -3,
            },
            shadowOpacity: 0.25,
            shadowRadius: 10,
            elevation: 8,
        },
        contentContainer: {
            flex: 1,
            minHeight: 0,
            gap: spacing.NORMAL,
            overflow: 'hidden',
            flexDirection : 'row',
        },
    }), [theme.colors.elevation.level1, theme.colors.inverseSurface]);
    const dimensions = useWindowDimensions();
    const width = Platform.OS === 'web' ? Math.min(dimensions.width, appWidth.tablet) : dimensions.width;

    const heightOffset = useSharedValue(0);
    const contentOffset = useSharedValue(0);
    const dragStart = useSharedValue(0);
    const dragActive = useSharedValue(false);

    const sheetState = useRef(SheetState.HIDDEN);

    // Capture heights to move sheet in sections
    const [hiddenStateHeight, setHiddenStateHeight] = useState<number>(0);
    const [listContentHeight, setListContentHeight] = useState<number>(0);
    const [detailsMeasurement, setDetailsMeasurement] = useState<{itemId: string, height: number} | null>(null);
    const detailsContentHeight = detailsMeasurement !== null
        && detailsMeasurement.itemId === props.selectedItem?.$id
        ? detailsMeasurement.height
        : 0;

    const [detailsVisible, setDetailsVisible] = useState(false);
    const webDetailsHistoryActive = useRef(false);
    const autoOpenedRef = useRef(false);

    const maxSheetHeight = Math.max(0, props.availableHeight - spacing.LONG);
    const bodyLimit = Math.max(0, maxSheetHeight - hiddenStateHeight);
    const listStateHeight = hiddenStateHeight + Math.min(listContentHeight, bodyLimit);
    const detailsStateHeight = hiddenStateHeight + Math.min(detailsContentHeight || listContentHeight, bodyLimit);
    // The details pane keeps its expanded height so the sheet clips it like a
    // natural section instead of unmounting it.
    const detailsPaneHeight = Math.max(0, detailsStateHeight - hiddenStateHeight);

    const captureHeaderHeight = useCallback((ev: LayoutChangeEvent) => {
        setHiddenStateHeight(ev.nativeEvent.layout.height);
    }, []);

    const onDetailsContentHeight = useCallback((height: number) => {
        const itemId = props.selectedItem?.$id;
        if (!itemId) {
            return;
        }
        setDetailsMeasurement(prev =>
            prev?.itemId === itemId && prev.height === height ? prev : {itemId, height});
    }, [props.selectedItem?.$id]);

    const moveSheet = useCallback((state: SheetState, afterAction?: () => void) => {
        if (dragActive.value) {
            return;
        }
        let nextValue;
        switch (state) {
            case SheetState.HIDDEN:
                nextValue = Math.min(hiddenStateHeight, maxSheetHeight);
                break;
            case SheetState.LIST:
                nextValue = Math.min(listStateHeight, maxSheetHeight);
                break;
            case SheetState.DETAILS:
                nextValue = Math.min(detailsStateHeight, maxSheetHeight);
        }
        sheetState.current = state;
        heightOffset.value = withSpring(nextValue, SHEET_SLIDE_CONFIG, (ok, _) => {
            if (afterAction && ok) {
                afterAction();
            }
        });
    }, [hiddenStateHeight, listStateHeight, detailsStateHeight, maxSheetHeight, dragActive, heightOffset]);

    const completeSheetDrag = useCallback((state: SheetState) => {
        sheetState.current = state;
        dragActive.value = false;
    }, [dragActive]);

    const onBackPressed = useCallback(() => {
        if (Platform.OS === 'web' && webDetailsHistoryActive.current && typeof window !== 'undefined') {
            webDetailsHistoryActive.current = false;
            window.history.back();
        }
        setDetailsVisible(false);
    }, []);

    useEffect(() => {
        if (Platform.OS !== 'android' || !detailsVisible) {
            return;
        }
        const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
            // Intercept back button to hide details
            onBackPressed();
            return true;
        });
        return () => subscription.remove();
    }, [detailsVisible, onBackPressed]);

    useEffect(() => {
        if (Platform.OS !== 'web' || !detailsVisible || typeof window === 'undefined') {
            return;
        }
        const historyState = window.history.state;
        if (historyState?.[MAP_DETAILS_HISTORY_STATE]) {
            webDetailsHistoryActive.current = true;
        }
        else {
            window.history.pushState({
                ...(historyState && typeof historyState === 'object' ? historyState : {}),
                [MAP_DETAILS_HISTORY_STATE]: true,
            }, '', window.location.href);
            webDetailsHistoryActive.current = true;
        }
        const onPopState = () => {
            if (!webDetailsHistoryActive.current) {
                return;
            }
            webDetailsHistoryActive.current = false;
            setDetailsVisible(false);
        };
        window.addEventListener('popstate', onPopState);
        return () => window.removeEventListener('popstate', onPopState);
    }, [detailsVisible]);

    const onMapItemClicked = useCallback((item: AnyMapDataType) => {
        // If the item was already selected, bring the details up again
        if (props.selectedItem && props.selectedItem.$id === item.$id) {
            if (!detailsVisible) {
                setDetailsVisible(true);
            }
            else {
                moveSheet(SheetState.DETAILS);
            }
        }
    }, [props.selectedItem, moveSheet, detailsVisible]);

    // Delay showing the details to capture the details height.
    const latestDetailsRef = useRef({detailsVisible, moveSheet});
    useEffect(() => {
        latestDetailsRef.current = {detailsVisible, moveSheet};
    });

    useEffect(() => {
        if (!props.selectedItem) {
            return;
        }

        const t = setTimeout(() => {
            const {detailsVisible: visible, moveSheet: move} = latestDetailsRef.current;
            if(!visible) {
                setDetailsVisible(true);
            }
            else {
                if(sheetState.current === SheetState.HIDDEN) {
                    move(SheetState.DETAILS);
                }
            }
        }, 250);
        // A group tap (or deselect) before the delay must not reopen details
        return () => clearTimeout(t);
    }, [props.selectedItem]);

    const lastSwapVisibleRef = useRef<boolean | null>(null);
    const lastSwapWidthRef = useRef<number | null>(null);

    useEffect(() => {
        const visibilityChanged = lastSwapVisibleRef.current !== detailsVisible;
        const widthChanged = lastSwapWidthRef.current !== width;
        lastSwapVisibleRef.current = detailsVisible;
        lastSwapWidthRef.current = width;
        if (visibilityChanged) {
            moveSheet(detailsVisible ? SheetState.DETAILS : SheetState.LIST);
        }
        if (visibilityChanged || widthChanged) {
            contentOffset.value = withSpring(
                detailsVisible ? width - spacing.NORMAL : 0,
                SHEET_SWAP_CONFIG,
            );
        }
    }, [detailsVisible, contentOffset, moveSheet, width]);

    useEffect(() => {
        if (!hiddenStateHeight) {
            return;
        }
        if (!autoOpenedRef.current) {
            if (!listContentHeight) {
                moveSheet(SheetState.HIDDEN);
                return;
            }
            autoOpenedRef.current = true;
            moveSheet(SheetState.LIST);
            return;
        }
        moveSheet(sheetState.current);
    }, [hiddenStateHeight, listContentHeight, detailsContentHeight, maxSheetHeight, moveSheet]);

    const panHandler = useMemo(() => Gesture.Pan()
        .onBegin(() => {
            dragActive.value = true;
            cancelAnimation(heightOffset);
            dragStart.value = heightOffset.value;
        })
        .onUpdate((event) => {
            if (!maxSheetHeight) {
                return;
            }
            const lower = Math.min(hiddenStateHeight, maxSheetHeight);
            const upper = Math.min(
                detailsVisible ? detailsStateHeight : listStateHeight,
                maxSheetHeight,
            );
            heightOffset.value = Math.max(lower, Math.min(upper, dragStart.value - event.translationY));
        })
        .onFinalize((_, success) => {
            if (!success) {
                dragActive.value = false;
                return;
            }
            const hidden = Math.min(hiddenStateHeight, maxSheetHeight);
            const list = Math.min(listStateHeight, maxSheetHeight);
            const details = Math.min(detailsStateHeight, maxSheetHeight);
            const offset = heightOffset.value;
            let state = detailsVisible ? SheetState.DETAILS : SheetState.LIST;
            let target = detailsVisible ? details : list;
            let distance = Math.abs(offset - target);
            const listDistance = Math.abs(offset - list);
            if (listDistance < distance) {
                state = SheetState.LIST;
                target = list;
                distance = listDistance;
            }
            if (Math.abs(offset - hidden) < distance) {
                state = SheetState.HIDDEN;
                target = hidden;
            }
            heightOffset.value = withSpring(target, SHEET_SLIDE_CONFIG);
            scheduleOnRN(completeSheetDrag, state);
        }), [completeSheetDrag, detailsStateHeight, detailsVisible, dragActive, dragStart, heightOffset, hiddenStateHeight, listStateHeight, maxSheetHeight]);

    const animatedSlide = useAnimatedStyle(() => ({
            height: Math.max(0, Math.min(heightOffset.value, maxSheetHeight)),
        }
    ), [maxSheetHeight])

    const animatedSwap = useAnimatedStyle(() => ({
        transform: [{translateX: -contentOffset.value}],
    }));

    // @ts-ignore
    return {
        impl: {
            // Makes the sheet slide down when the user taps outside of it
            onHideSheet() {
                if (sheetState.current === SheetState.DETAILS) {
                    moveSheet(SheetState.LIST);
                }
            },
            onMapItemClicked,
            // Shows the LIST section without selecting an item
            onShowList() {
                onBackPressed();
                contentOffset.value = 0;
                moveSheet(SheetState.LIST);
            },
        },
        view: (
            <Animated.View
                style={[styles.modal, animatedSlide, styles.shadow, {maxWidth : width, maxHeight: maxSheetHeight}]}
            >
                <GestureDetector gesture={panHandler}>
                    <View style={styles.handleContainer} onLayout={captureHeaderHeight}>
                        {
                            detailsVisible ? (
                                <Button
                                    mode={'text'}
                                    icon={'chevron-left'}
                                    style={{width : '25%'}}
                                    onPress={onBackPressed}
                                >
                                    {i18n.t('map.viewer.back')}
                                </Button>
                            ) : <EmptyView parentStyle={{paddingVertical : spacing.CUSTOM(19), width : '25%'}}/>
                        }
                        <EmptyView parentStyle={styles.handle} class="handle"/>
                        <EmptyView parentStyle={{width : '25%'}}/>
                    </View>
                </GestureDetector>
                {
                    (hiddenStateHeight && props.data) ? (
                        <Animated.View
                            style={[
                                styles.contentContainer,
                                animatedSwap,
                                {width : width * 2}
                            ]}
                        >
                            <ScrollView
                                style={{width: width - spacing.NORMAL * 2, height: '100%', minHeight: 0, flexGrow: 0, flexShrink: 0, alignSelf: 'stretch'}}
                                contentContainerStyle={{paddingBottom: spacing.NORMAL}}
                                nestedScrollEnabled
                                onContentSizeChange={(_, h) => setListContentHeight(h)}
                            >
                                <View style={{flexShrink: 0}}>
                                    <FeatureList
                                        data={props.data}
                                        group={props.selectedGroup}
                                        selectedItem={props.selectedItem}
                                        onItemSelected={props.onItemSelected}
                                        onExitGroup={props.onExitGroup}
                                    />
                                </View>
                            </ScrollView>
                            {
                                props.selectedItem ? (
                                    <View
                                        style={{width: width - spacing.NORMAL * 2, height: detailsPaneHeight, minHeight: 0, flexGrow: 0, flexShrink: 0, alignSelf: 'flex-start'}}
                                    >
                                        <MapItemDetails
                                            key={props.selectedItem.$id}
                                            onBack={onBackPressed}
                                            item={props.selectedItem}
                                            home={props.data.home}
                                            onContentHeightChange={onDetailsContentHeight}
                                            summaryAreaHeight={Math.max(0, listStateHeight - hiddenStateHeight)}
                                        />
                                    </View>
                                ) : null
                            }
                        </Animated.View>
                    ) : null
                }
            </Animated.View>
        )
    }
});

interface FeatureListProps {
    data: MapData,
    // When set, only this group's items are listed
    group?: MapPointGroup,
    selectedItem?: AnyMapDataType
    onItemSelected: (item: AnyMapDataType) => any
    onExitGroup: () => any
}

// Temporary segment shown while a group is selected; other segments exit it
const GROUP_SEGMENT = '__group__';

const featureListStyles = StyleSheet.create({
    layout: {
        gap: spacing.NORMAL,
        alignItems: "stretch",
    },
    list: {
        alignItems: "stretch",
        flexDirection: 'row',
    },
    empty : {
        gap: spacing.SMALL,
        alignItems: 'stretch',
        width: size.FULL,
        marginTop : spacing.SMALL
    }
});

// Horizontal list of map items
export function FeatureList(props: FeatureListProps) {
    const theme = useTheme();
    const showDesktopScrollControls = useDesktopScrollControls();
    const styles = featureListStyles;
    const {onExitGroup} = props;

    const [width, setWidth] = useState(0);

    const [itemType, setItemType] = useState<MapDataType>();
    // Category chosen from the segments; scrolls once the full list is shown
    const [pendingType, setPendingType] = useState<MapDataType>();

    const scroller = useRef<FlashListRef<AnyMapDataType>>(null);

    // Group taps narrow the list to the group's members
    const items = props.group?.items ?? props.data.list;

    const renderItem = useCallback((bundle: ListRenderItemInfo<AnyMapDataType>) => (
            <MapItemDrawer
                item={bundle.item}
                home={props.data.home}
                selected={bundle.item.$id === props.selectedItem?.$id}
                onClick={props.onItemSelected}
                parentStyle={{marginBottom : Platform.OS === 'web' ? spacing.NORMAL : 0}}
            />
        ), [props.data.home, props.selectedItem?.$id, props.onItemSelected]
    );

    const keyExtractor = useCallback((item: AnyMapDataType) => item.$id, []);

    const scrollToItem = useCallback((item: AnyMapDataType | undefined) => {
        if (scroller.current && item) {
            const index = items.findIndex(i =>
                i.$id === item.$id && getMapaDataType(i) === getMapaDataType(item));
            if (index >= 0) {
                scroller.current.scrollToIndex({
                    index,
                    animated: true,
                    viewPosition: 0
                });
            }
        }
    }, [items]);

    const scrollToStartOfType = useCallback((type: MapDataType) => {
        const item = items.find(i => getMapaDataType(i) === type);
        if (item) {
            scrollToItem(item);
            return;
        }
        scroller.current?.scrollToTop();
    }, [items, scrollToItem]);

    const segmentedButtons = useMemo(() => {
        const buttons = [];
        if(props.group) {
            buttons.push({value: GROUP_SEGMENT, icon: 'map-marker'});
        }
        if(props.data.newsWithEvents?.length) {
            buttons.push({value: MapDataType.CITY_EVENTS, icon: 'newspaper'});
        }
        if(props.data.powerOutageZones?.length) {
            buttons.push({value: MapDataType.POWER_OUTAGE_ZONES, icon: 'lightning-bolt'});
        }
        if(props.data.truckZones?.length) {
            buttons.push({value: MapDataType.TRUCK_ZONES, icon: 'truck'});
        }
        if(props.data.ecopuntos?.length) {
            buttons.push({value: MapDataType.ECOPUNTOS, icon: 'recycle'});
        }
        return buttons;
    }, [props.data, props.group]);

    const segmentedButtonsKey = useMemo(
        () => segmentedButtons.map(b => b.value).join(','),
        [segmentedButtons]
    );

    // Listed types without the group segment, so entering or exiting a group is not a filter change
    const listedTypesKey = useMemo(
        () => segmentedButtons.filter(b => b.value !== GROUP_SEGMENT).map(b => b.value).join(','),
        [segmentedButtons]
    );
    const previousTypesKey = useRef(listedTypesKey);

    const onSegmentedValueChange = useCallback((val: string) => {
        if (!val || val === GROUP_SEGMENT) {
            return;
        }
        const type = val as MapDataType;
        setItemType(type);
        // Queue the scroll until the full list is restored after a group exit
        setPendingType(type);
        if (props.group) {
            onExitGroup();
        }
    }, [props.group, onExitGroup]);

    // Keep the segment in sync with the selected item; without one, keep the
    // current type if still listed and scroll to the group start on entry.
    useEffect(() => {
        const t = setTimeout(() => {
            if (props.selectedItem) {
                setItemType(getMapaDataType(props.selectedItem));
                scrollToItem(props.selectedItem);
                return;
            }
            if (props.group) {
                scroller.current?.scrollToTop();
            }
            setItemType(current => current && items.some(i => getMapaDataType(i) === current)
                ? current
                : items[0] ? getMapaDataType(items[0]) : undefined);
        }, 0);
        return () => clearTimeout(t);
    }, [props.selectedItem, props.group, items, scrollToItem]);

    // Pending category navigation runs once the group is cleared
    useEffect(() => {
        if (!pendingType || props.group) {
            return;
        }
        const t = setTimeout(() => {
            scrollToStartOfType(pendingType);
            setPendingType(undefined);
        }, 0);
        return () => clearTimeout(t);
    }, [pendingType, props.group, scrollToStartOfType]);

    // A filtered-out type can leave FlashList scrolled past the end (blank on native);
    // re-anchor to the current type, or to the first item.
    useEffect(() => {
        if (previousTypesKey.current === listedTypesKey) {
            return;
        }
        previousTypesKey.current = listedTypesKey;
        const t = setTimeout(() => {
            const target = items.find(i => itemType !== undefined && getMapaDataType(i) === itemType) ?? items[0];
            if (target) {
                scrollToItem(target);
            }
        }, 0);
        return () => clearTimeout(t);
    }, [listedTypesKey, items, itemType, scrollToItem]);

    return (
        <View style={styles.layout} onLayout={e => setWidth(e.nativeEvent.layout.width)} >
            <CustomText
                variant={'titleLarge'}
                fontFamily={fontFamily.KANIT}
                color={theme.colors.onSurface}
                style={{textAlign: 'center'}}
            >
                {i18n.t('map.viewer.exploreTitle')}
            </CustomText>
            {
                segmentedButtons.length === 1 ? (
                    <Button
                        icon={segmentedButtons[0].icon}
                        mode={'contained-tonal'}
                    >
                        {segmentedButtons[0].value}
                    </Button>
                ) : (
                    <SegmentedButtons
                        key={segmentedButtonsKey}
                        value={props.group ? GROUP_SEGMENT : (itemType ?? '')}
                        onValueChange={onSegmentedValueChange}
                        buttons={segmentedButtons}
                    />
                )
            }
            <View style={styles.list}>
                {
                    items.length ? (
                        <FlashList
                            contentContainerStyle={Platform.OS === 'web' ? { width } : undefined}
                            ref={scroller}
                            data={items}
                            keyExtractor={keyExtractor}
                            showsHorizontalScrollIndicator={showDesktopScrollControls}
                            horizontal
                            renderItem={renderItem}
                        />
                    ) : (
                        <View style={styles.empty}>
                            <CustomDivider />
                            <CustomText
                                bold
                                variant="titleMedium"
                                textAlign="center"
                                style={{ marginTop: spacing.SMALL }}
                            >
                                {i18n.t('map.viewer.empty.title')}
                            </CustomText>
                            <CustomText variant="bodyMedium" textAlign="center">
                                {i18n.t('map.viewer.empty.description')}
                            </CustomText>
                            <CustomText variant="labelLarge" textAlign="center" color={customColors.withOpacity(0.75, theme.colors.onSurface)}>
                                {i18n.t('map.viewer.empty.suggestion')}
                            </CustomText>
                        </View>
                    )
                }
            </View>
        </View>
    )
}
