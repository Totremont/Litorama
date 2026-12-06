import {
    AppwritePage,
    AuthUser,
    CanRefreshData,
    HasParentStyle,
    PhotoFilter,
    Recyclable, totalRecyclables
} from "@/utils/types/shared-types";
import { Button, Icon, Portal, useTheme } from "react-native-paper";
import { NativeScrollEvent, NativeSyntheticEvent, Platform, ScrollView, StyleSheet, View } from "react-native";
import { appWidth, borderRadius, fontFamily, iconSize, size, spacing } from "@/utils/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { findUserPhotos } from "@/services/data-service";
import { createDefaultPage } from "@/utils/appwrite";
import { UserPhoto } from "@/utils/types/database";
import { FlashList, FlashListRef, ListRenderItemInfo } from "@shopify/flash-list";
import PhotoItem from "@/components/assistant/PhotoItem";
import { getLoggedInUser } from "@/services/auth-service";
import EmptyResult from "@/components/shared/EmptyResult";
import { InformationAlert, InformationAlertType } from "@/components/shared/InformationAlert";
import RichHeader from "@/components/shared/RichHeader";
import CustomProgressBar from "@/components/shared/CustomProgressBar";
import { ColorMode, CustomChip } from "@/components/shared/CustomChip";
import CustomText from "@/components/shared/CustomText";
import i18n from "@/i18n";
import { actionByPlatform } from "@/utils/resources";
import useDesktopScrollControls from "@/utils/useDesktopScrollControls";

interface PhotoViewerProps extends HasParentStyle, CanRefreshData {
    onSelectPhoto?: (photo: UserPhoto) => void,
    onDataModified?: () => void,
}
interface Message {
    message: string;
    isError: boolean;
    icon: string;
}
export default function PhotoViewer(props: PhotoViewerProps) {
    const theme = useTheme();
    const showDesktopScrollControls = useDesktopScrollControls();
    const { onSelectPhoto, onDataModified, onFinishRefreshing, parentStyle, refreshToggle } = props;
    const styles = useMemo(() => StyleSheet.create({
        container: {
            width: size.FULL,
            alignItems: 'stretch',
            alignSelf: 'center',
            gap: spacing.NORMAL,
            padding: spacing.NORMAL,
            borderRadius: borderRadius.NORMAL,
            backgroundColor: theme.colors.surfaceVariant,
        },
        filters: {
            gap: Platform.OS === 'web' ? spacing.SMALL : spacing.NORMAL,
        },
        listWrapper: {
            width: size.FULL,
            minHeight: size.CUSTOM(450),
            maxHeight: size.CUSTOM(450),
            overflow: Platform.OS === 'web' ? 'hidden' : 'visible'
        },
        list : {
            width : size.FULL,
            alignSelf: 'center',
        },
        chips: {
            alignItems: "center",
            gap: spacing.SMALL,
            flexDirection: 'row',
            paddingVertical: Platform.OS === 'web' ? spacing.NORMAL : 0
        },
        empty: {
            padding: spacing.NORMAL,
            borderRadius: borderRadius.NORMAL,
            backgroundColor: theme.colors.surfaceVariant,
            alignSelf : 'center',
            width : size.FULL
        },
        end: {
            width: size.CUSTOM(180),
            minHeight: size.CUSTOM(440),
            maxHeight: size.CUSTOM(440),
            justifyContent: 'center',
            alignItems: 'center',
            gap: spacing.SMALL,
            backgroundColor: theme.colors.surfaceVariant,
            borderRadius: borderRadius.NORMAL,
        }
    }), [theme.colors.surfaceVariant]);

    const [user, setUser] = useState<AuthUser>();
    const [data, setData] = useState<UserPhoto[]>([]);
    const [classFilters, setClassFilters] = useState<Recyclable[]>([]);
    const [alert, setAlert] = useState<Message>();
    const [filterVisible, setFilterVisible] = useState(false);
    const [loading, setLoading] = useState(false);
    const [hasMoreData, setHasMoreData] = useState(true);

    const page = useRef<AppwritePage>(createDefaultPage());
    const listRef = useRef<FlashListRef<UserPhoto>>(null);
    const loadingRef = useRef(false);
    const hasMoreDataRef = useRef(true);
    const resetScrollRef = useRef(false);

    const handleSelectPhoto = useCallback((photo: UserPhoto) => {
        onSelectPhoto?.(photo);
    }, [onSelectPhoto]);

    const onPhotoRemoved = useCallback((photoId: string) => {
        setData(current => current.filter(photo => photo.$id !== photoId));
        setAlert({
            message: i18n.t('home.photos.item.removeSuccess'),
            isError: false,
            icon: 'information',
        });
        onDataModified?.();
    }, [onDataModified]);

    const renderItem = useCallback((bundle: ListRenderItemInfo<UserPhoto>) => (
        <PhotoItem item={bundle.item} onClick={handleSelectPhoto} onRemoved={onPhotoRemoved} />
    ), [handleSelectPhoto, onPhotoRemoved]);

    const scrollToTop = useCallback((animated = true) => {
        listRef.current?.scrollToOffset({ offset: 0, animated });
    }, []);

    const renderEndOfList = useCallback(() => {
        if (loading || hasMoreData) {
            return null;
        }
        return (
            <View style={styles.end}>
                <Icon
                    source="sign-direction"
                    size={iconSize.NORMAL}
                    color={theme.colors.onSurfaceVariant}
                />
                <CustomText variant={'labelLarge'} color={theme.colors.onSurfaceVariant} bold>
                    {i18n.t('home.photos.endOfList.title')}
                </CustomText>
                <CustomText variant={'labelMedium'} color={theme.colors.onSurfaceVariant}>
                    {i18n.t('home.photos.endOfList.subtitle')}
                </CustomText>
                {
                    data.length > 10 ? (
                        <Button onPress={() => scrollToTop()}>
                            {i18n.t('home.photos.endOfList.backToTop')}
                        </Button>
                    ) : null
                }
            </View>
        );
    }, [hasMoreData, loading, data.length, scrollToTop, styles.end, theme.colors.onSurfaceVariant]);

    const keyExtractor = useCallback((item: UserPhoto) => item.$id, []);

    const onFilterPressed = useCallback((filter: Recyclable) => {
        setClassFilters(prev =>
            prev.includes(filter)
                ? prev.filter(f => f !== filter)
                : [...prev, filter]
        );
    }, []);

    const onAllPressed = useCallback(() => {
        setClassFilters([]);
    }, []);

    const createPhotoFilter = useCallback((nextPage: AppwritePage) => {
        const allSelected = !classFilters.length || classFilters.length === totalRecyclables.length;
        return {
            classFilters,
            allSelected,
            userId: user!.id,
            page: nextPage,
        } as PhotoFilter
    }, [classFilters, user]);

    const fetchData = useCallback(async (reset: boolean = false) => {
        if (!user || loadingRef.current || (!reset && !hasMoreDataRef.current)) {
            return;
        }

        loadingRef.current = true;
        setLoading(true);
        const nextPage = reset
            ? createDefaultPage()
            : { ...page.current };

        try {
            const res = await findUserPhotos(createPhotoFilter(nextPage));
            if (res) {
                if (reset) {
                    resetScrollRef.current = true;
                }
                setData(prev => {
                    if (reset) {
                        return res;
                    }
                    if (!res.length) {
                        return prev;
                    }
                    return [...prev, ...res];
                });

                page.current = {
                    ...nextPage,
                    offset: nextPage.offset + res.length,
                };

                const more = res.length >= nextPage.limit;
                hasMoreDataRef.current = more;
                setHasMoreData(more);
            } else {
                setAlert({
                    message: i18n.t('home.photos.fetchError'),
                    isError: true,
                    icon: 'information',
                });
            }
        } finally {
            loadingRef.current = false;
            setLoading(false);
        }
    }, [createPhotoFilter, user]);

    const onListScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
        if (Platform.OS !== 'web') {
            return;
        }
        const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
        if (layoutMeasurement.width <= 0) {
            return;
        }
        const endThreshold = layoutMeasurement.width;
        const distanceFromEnd = contentSize.width - layoutMeasurement.width - contentOffset.x;
        if (contentOffset.x > 0 && distanceFromEnd <= endThreshold) {
            void fetchData();
        }
    }, [fetchData]);

    const onRefresh = useCallback(() => {
        if (user) {
            page.current = createDefaultPage();
            hasMoreDataRef.current = true;
            setHasMoreData(true);
            setAlert(undefined);
            void fetchData(true).finally(onFinishRefreshing);
        } else {
            // No user loaded yet — release the parent's refresh queue slot.
            onFinishRefreshing();
        }
    }, [fetchData, onFinishRefreshing, user]);

    const toggleFilterVisible = useCallback(() => {
        setFilterVisible(prev => !prev);
    }, []);

    useEffect(() => {
        getLoggedInUser().then(u => setUser(u));
    }, []);

    useEffect(() => {
        if (resetScrollRef.current && data.length) {
            resetScrollRef.current = false;
            scrollToTop(false);
        }
    }, [data, scrollToTop]);

    useEffect(() => {
        const timeout = setTimeout(onRefresh, 0);
        return () => clearTimeout(timeout);
    }, [classFilters, onRefresh, refreshToggle, user]);

    const globalWidth = useMemo(() => actionByPlatform(
        () => size.FULL,
        () => size.CUSTOM(appWidth.mobile - spacing.NORMAL * 2)
    ), []);

    // Capping the list at the content width keeps short lists centered.
    const listContentWidth = data.length * (size.CUSTOM(300) + spacing.NORMAL)
        + (!loading && !hasMoreData ? size.CUSTOM(180) : 0);

    const onEndReached = useCallback(() => {
        void fetchData();
    }, [fetchData]);

    const extraData = useMemo(() => [classFilters, loading, hasMoreData], [classFilters, loading, hasMoreData]);

    return (
        <View style={[{ gap: spacing.NORMAL }, parentStyle]}>
            <View style={[styles.container, { maxWidth: globalWidth }]}>
                <RichHeader
                    iconSrc={'recycle'}
                    iconColor={theme.colors.secondary}
                    title={i18n.t('home.photos.title')}
                    titleVariant={'headlineSmall'}
                    titleFontFamily={fontFamily.KANIT}
                >
                    <Button
                        mode={'contained'}
                        icon={filterVisible ? 'chevron-up' : 'chevron-down'}
                        onPress={toggleFilterVisible}
                    >
                        {i18n.t('common.actions.search')}
                    </Button>
                </RichHeader>
                {
                    loading ? (
                        <CustomProgressBar indeterminate={true} visible={loading} />
                    ) : null
                }
                {
                    filterVisible ? (
                        <View style={styles.filters}>
                            <CustomText
                                variant={'titleSmall'}
                                color={theme.colors.onSurfaceVariant}
                            >
                                {i18n.t('home.photos.searchByCategoryLabel')}
                            </CustomText>
                            <ScrollView
                                horizontal
                                contentContainerStyle={styles.chips}
                                showsHorizontalScrollIndicator={showDesktopScrollControls}
                            >
                                <CustomChip
                                    colorMode={ColorMode.SECONDARY}
                                    compact={true}
                                    onPress={onAllPressed}
                                    selected={!classFilters.length}
                                >
                                    {i18n.t('home.photos.allChip')}
                                </CustomChip>
                                {totalRecyclables.map(category => (
                                    <CustomChip
                                        key={category}
                                        colorMode={ColorMode.SECONDARY}
                                        compact={true}
                                        onPress={() => onFilterPressed(category)}
                                        selected={classFilters.includes(category)}
                                    >
                                        {category}
                                    </CustomChip>
                                ))}
                            </ScrollView>
                        </View>
                    ) : null
                }
            </View>
            {
                data.length ?
                    <View style={styles.listWrapper}>
                        <FlashList
                            ref={listRef}
                            style={{...styles.list, maxWidth: listContentWidth}}
                            data={data}
                            renderItem={renderItem}
                            horizontal
                            showsHorizontalScrollIndicator={showDesktopScrollControls}
                            ListFooterComponent={renderEndOfList}
                            keyExtractor={keyExtractor}
                            extraData={extraData}
                            onScroll={onListScroll}
                            scrollEventThrottle={16}
                            onEndReached={Platform.OS === 'web' ? undefined : onEndReached}
                            onEndReachedThreshold={1}
                        />
                    </View>
                    : (
                        <View style={[styles.empty, { maxWidth: globalWidth }]}>
                            <EmptyResult
                                icon={'camera'}
                                subtitle={i18n.t('home.photos.empty')}
                            />
                        </View>
                    )
            }
            <Portal>
                <InformationAlert
                    visible={!!alert}
                    iconSrc={alert?.icon}
                    setVisible={visible => {
                        if (!visible) setAlert(undefined);
                    }}
                    message={alert?.message ?? ''}
                    type={alert?.isError ? InformationAlertType.ERROR : InformationAlertType.INFO}
                />
            </Portal>
        </View>
    )
}