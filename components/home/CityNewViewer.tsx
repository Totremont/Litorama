import {Button, Divider, Icon, Portal, RadioButton, TextInput, useTheme} from "react-native-paper";
import {NativeScrollEvent, NativeSyntheticEvent, Platform, ScrollView, StyleSheet, View} from "react-native";
import {appWidth, borderRadius, customColors, fontFamily, iconSize, size, spacing} from "@/utils/react";
import {useCallback, useEffect, useMemo, useRef, useState} from "react";
import {CityNew} from "@/utils/types/database";
import {
    AuthUser,
    CanRefreshData,
    CityNewsFilter,
    CityNewType,
    HasParentStyle,
    NewCategory,
    totalCategories
} from "@/utils/types/shared-types";
import {removeUserNew, saveUserNew} from "@/services/data-service";
import {createDefaultPage} from "@/utils/appwrite";
import {FlashList, FlashListRef, ListRenderItemInfo} from "@shopify/flash-list";
import CityNewItem from "@/components/home/CityNewItem";
import EmptyResult from "@/components/shared/EmptyResult";
import {InformationAlert, InformationAlertType} from "@/components/shared/InformationAlert";
import {getCityNews} from "@/services/home-service";
import Overlay from "@/components/shared/Overlay";
import {getLoggedInUser} from "@/services/auth-service";
import RichHeader from "@/components/shared/RichHeader";
import CustomProgressBar from "@/components/shared/CustomProgressBar";
import HorizontalView from "@/components/shared/HorizontalView";
import {ColorMode, CustomChip} from "@/components/shared/CustomChip";
import CustomText from "@/components/shared/CustomText";
import i18n from "@/i18n";
import { actionByPlatform } from "@/utils/resources";
import useDesktopScrollControls from "@/utils/useDesktopScrollControls";

type CityNewsCriteria = Omit<CityNewsFilter, 'page'>;

export default function CityNewViewer(props: HasParentStyle & CanRefreshData) {
    const theme = useTheme();
    const showDesktopScrollControls = useDesktopScrollControls();
    const {onFinishRefreshing, refreshToggle, parentStyle} = props;
    const styles = useMemo(() => StyleSheet.create({
        container : {
            width : size.FULL,
            alignItems : 'stretch',
            gap : spacing.NORMAL
        },
        listWrapper: {
            width: size.FULL,
            height: size.CUSTOM(590),
            overflow: Platform.OS === 'web' ? 'hidden' : 'visible'
        },
        empty : {
            padding : spacing.NORMAL,
            borderRadius : borderRadius.NORMAL,
            backgroundColor: theme.colors.surfaceVariant,
            gap : spacing.NORMAL,
            alignSelf : 'center',
            width : size.FULL
        },
        end : {
            width: size.CUSTOM(180), 
            height : size.FULL, 
            justifyContent: 'center', 
            alignItems: 'center',
            gap : spacing.SMALL,
            marginLeft: spacing.SMALL,
            backgroundColor: theme.colors.surfaceVariant,
            borderRadius: borderRadius.NORMAL,
        },
        list : {
            width: size.FULL,
            alignSelf: 'center',
        }
    }), [theme.colors.surfaceVariant])

    const [user, setUser] = useState<AuthUser>();
    const [data, setData] = useState<CityNew[]>();
    const [alertVisible, setAlertVisible] = useState<boolean>(false);
    const [loading, setLoading] = useState(false);
    const [hasMoreData, setHasMoreData] = useState(true);

    const list = useRef<FlashListRef<CityNew>>(null);
    const [alertMessage, setAlertMessage] = useState('');
    const [alertType, setAlertType] = useState(InformationAlertType.INFO);
    const currentFilterRef = useRef<CityNewsFilter | undefined>(undefined);
    const pageRef = useRef(createDefaultPage());
    const loadingRef = useRef(false);
    const requestIdRef = useRef(0);
    const resetScrollRef = useRef(false);

    const onNetworkError = useCallback(() => {
        setAlertMessage(i18n.t('home.news.networkError'));
        setAlertType(InformationAlertType.ERROR);
        setAlertVisible(true);
    }, []);
    const onOperationError = useCallback(() => {
        setAlertMessage(i18n.t('home.news.operationError'));
        setAlertType(InformationAlertType.ERROR);
        setAlertVisible(true);
    }, []);
    const onOperationSuccessful = useCallback((deletion: boolean) => {
        setAlertMessage(deletion ? i18n.t('home.news.removedSuccess') : i18n.t('home.news.savedSuccess'));
        setAlertType(deletion ? InformationAlertType.INFO : InformationAlertType.SUCCESS);
        setAlertVisible(true);
    }, []);

    const fetchData = useCallback(async (filter: CityNewsFilter, reset = false) => {
        if (!reset && loadingRef.current) {
            return;
        }

        const nextPage = reset ? createDefaultPage() : {...pageRef.current};
        const requestFilter = {...filter, page: nextPage};
        const requestId = ++requestIdRef.current;
        currentFilterRef.current = requestFilter;
        loadingRef.current = true;
        setLoading(true);

        try {
            const result = await getCityNews(requestFilter);
            if (requestId !== requestIdRef.current) {
                return;
            }
            if (result) {
                if (reset) {
                    resetScrollRef.current = true;
                }
                setData(prev => reset ? result : [...(prev ?? []), ...result]);
                pageRef.current = {
                    ...nextPage,
                    offset: nextPage.offset + result.length,
                };
                setHasMoreData(result.length >= nextPage.limit);
            } else {
                onNetworkError();
            }
        } finally {
            if (requestId === requestIdRef.current) {
                loadingRef.current = false;
                setLoading(false);
            }
        }
    }, [onNetworkError]);

    const onEndReached = useCallback(() => {
        const filter = currentFilterRef.current;
        if (!filter || loadingRef.current || !hasMoreData) {
            return;
        }
        void fetchData(filter);
    }, [fetchData, hasMoreData]);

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
            onEndReached();
        }
    }, [onEndReached]);

    const onClick = useCallback(async (item: CityNew) => {
        let nextUserSave = item.userSave;
        if (item.userSave) {
            const res = await removeUserNew(item.userSave.$id);
            if (res) {
                onOperationSuccessful(true);
                nextUserSave = undefined;
            } else {
                onOperationError();
                return;
            }
        } else {
            const res = await saveUserNew(user!.id, item);
            if (res) {
                onOperationSuccessful(false);
                nextUserSave = res;
            } else {
                onOperationError();
                return;
            }
        }
        setData(prev => prev?.map(it =>
            it.$id === item.$id ? {...it, userSave: nextUserSave} : it
        ));
    }, [onOperationError, onOperationSuccessful, user]);

    const renderItem = useCallback((bundle: ListRenderItemInfo<CityNew>) => (
        <CityNewItem item={bundle.item} onClick={onClick}/>
    ), [onClick]);

    const keyExtractor = useCallback((item: CityNew) => item.$id, []);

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
                    {i18n.t('home.news.endOfList.title')}
                </CustomText>
                <CustomText variant={'labelMedium'} color={theme.colors.onSurfaceVariant}>
                    {i18n.t('home.news.endOfList.subtitle')}
                </CustomText>
                {
                    (data?.length ?? 0) > 10 ? (
                        <Button onPress={() => list.current?.scrollToOffset({ offset: 0, animated: true })}>
                            {i18n.t('home.news.endOfList.backToTop')}
                        </Button>
                    ) : null
                }
            </View>
        );
    }, [hasMoreData, loading, data?.length, styles.end, theme.colors.onSurfaceVariant]);

    const onFilterUpdate = useCallback((criteria: CityNewsCriteria) => {
        const firstPage = createDefaultPage();
        pageRef.current = firstPage;
        setHasMoreData(true);
        void fetchData({...criteria, page: firstPage}, true);
    }, [fetchData]);

    // Only re-fetch when the parent toggle flips; refs hold the latest filter/onRefresh
    useEffect(() => {
        const filter = currentFilterRef.current;
        if(filter) {
            void fetchData(filter, true).finally(onFinishRefreshing);
        } else {
            // No filter to refresh with — release the parent's queue slot.
            onFinishRefreshing();
        }
    }, [fetchData, onFinishRefreshing, refreshToggle]);

    const globalWidth = useMemo(() => actionByPlatform(
        () => size.FULL,
        () => size.CUSTOM(appWidth.mobile - spacing.NORMAL * 2)
    ), []);

    // Capping the list at the content width keeps short lists centered.
    const listContentWidth = (data?.length ?? 0) * (size.CUSTOM(300) + spacing.NORMAL)
        + (!loading && !hasMoreData ? size.CUSTOM(180) + spacing.SMALL : 0);

    useEffect(() => {
        getLoggedInUser().then(setUser).catch(onNetworkError);
    }, [onNetworkError]);

    useEffect(() => {
        if (resetScrollRef.current && data?.length) {
            resetScrollRef.current = false;
            list.current?.scrollToOffset({offset: 0, animated: false});
        }
    }, [data]);

    const extraData = useMemo(() => [loading, hasMoreData], [loading, hasMoreData]);

    return (
        <View style={[styles.container, parentStyle]}>
            <Header
                onFilterUpdate={onFilterUpdate}
                userId={user?.id}
                loading={loading}
                parentStyle={{maxWidth: globalWidth}}
            />
            {
                data?.length ? (
                    <View style={styles.listWrapper}>
                        <FlashList
                            ref={list}
                            style={{...styles.list, maxWidth: listContentWidth}}
                            data={data}
                            renderItem={renderItem}
                            extraData={extraData}
                            horizontal
                            showsHorizontalScrollIndicator={showDesktopScrollControls}
                            ListFooterComponent={renderEndOfList}
                            keyExtractor={keyExtractor}
                            onScroll={onListScroll}
                            scrollEventThrottle={16}
                            onEndReached={Platform.OS === 'web' ? undefined : onEndReached}
                            // Will trigger when end of the list is equal or below the total visible length (100%)
                            onEndReachedThreshold={1}
                        />
                    </View>
                ) : (
                    <View style={[styles.empty, { maxWidth: globalWidth }]}>
                        <EmptyResult
                            subtitle={i18n.t('home.news.empty')}
                            icon={'newspaper'}
                        />
                    </View>
                )
            }
            <Portal>
                <InformationAlert
                    visible={alertVisible}
                    iconSrc={'alert-circle'}
                    type={alertType}
                    setVisible={setAlertVisible}
                    message={alertMessage}
                />
            </Portal>
        </View>
    )
}

interface HeaderProps {
    onFilterUpdate : (filter : CityNewsCriteria) => void,
    userId? : string,
    loading : boolean
}
function Header(props : HeaderProps & HasParentStyle) {
    const theme = useTheme();
    const {onFilterUpdate, userId} = props;
    const styles = useMemo(() => StyleSheet.create({
        container: {
            width: size.FULL,
            alignItems: 'stretch',
            alignSelf: 'center',
            gap: spacing.SMALL,
            padding: spacing.NORMAL,
            borderRadius: borderRadius.NORMAL,
            backgroundColor: theme.colors.surfaceVariant,
        },
        filters : {
            gap: spacing.NORMAL,
        },
        filter : {
          gap : spacing.SMALL
        },
        input : {
            marginBottom: spacing.SMALL,
            marginTop: -spacing.SMALL_EXTRA,
            backgroundColor : customColors.withOpacity(0.1, theme.colors.secondary)
        },
    }), [theme.colors.surfaceVariant, theme.colors.secondary]);
    const [filtersVisible, setFiltersVisible] = useState(false);
    const [filterTypes, setFilterTypes] = useState<CityNewType[]>([
        CityNewType.SANTA_FE, CityNewType.SANTO_TOME
    ]);
    const [categories, setCategories] = useState<NewCategory[]>([...totalCategories]);
    const [titleFilter, setTitleFilter] = useState('');
    const [titleFilterUpdate, setTitleFilterUpdate] = useState('');
    const [categoryOverlay, setCategoryOverlay] = useState(false);

    const onFilterPressed = (filterType: CityNewType) => {
        let newFilter: CityNewType[] = [];
        if (filterTypes.includes(filterType)) {
            const filter = filterTypes.filter(f => f !== filterType);
            if(filter.includes(CityNewType.SANTO_TOME) || filter.includes(CityNewType.SANTA_FE)) {
                newFilter = filter;
            }
            else {
                newFilter = filterTypes;
            }
        } else {
            newFilter = [...filterTypes, filterType];
            if(filterType === CityNewType.SAVED_ONLY) {
                if(!newFilter.includes(CityNewType.SANTA_FE)) {
                    newFilter.push(CityNewType.SANTA_FE);
                }
                if(!newFilter.includes(CityNewType.SANTO_TOME)) {
                    newFilter.push(CityNewType.SANTO_TOME);
                }
                setCategories(totalCategories)
            }
        }
        setFilterTypes(newFilter);
    }

    const onTitleChangeComplete = () => {
        setTitleFilter(titleFilterUpdate);
    }

    const onClearTextFilter = () => {
        setTitleFilterUpdate('')
        setTitleFilter('');
    }

    const updateCategories = (newCats: NewCategory[]) => {
        if(newCats.length < totalCategories.length) {
            setFilterTypes(filterTypes.filter(f => f !== CityNewType.SAVED_ONLY))
        }
        setCategories(newCats);
    }

    useEffect(() => {
        if (!userId) {
            return;
        }
        onFilterUpdate({
            types: filterTypes,
            titleFilter: titleFilter,
            selectedCategories: categories,
            userId: userId,
        });
    }, [titleFilter, categories, filterTypes, userId, onFilterUpdate]);

    useEffect(() => {
        if(filterTypes.includes(CityNewType.SAVED_ONLY) && titleFilter) {
            const t = setTimeout(() => {
                setTitleFilterUpdate('');
                setTitleFilter('');
            }, 0);
            return () => clearTimeout(t);
        }
    }, [filterTypes, titleFilter]);
    
    return (
        <View style={[styles.container, props.parentStyle]}>
            <RichHeader
                title={i18n.t('home.news.title')}
                iconSrc={'newspaper'}
                iconColor={theme.colors.secondary}
                titleVariant={'headlineSmall'}
                titleFontFamily={fontFamily.KANIT}
            >
                <Button
                    icon={filtersVisible ? 'chevron-up' : 'chevron-down'}
                    onPress={() => setFiltersVisible(!filtersVisible)}
                    mode={'contained'}
                >
                    {i18n.t('common.actions.search')}
                </Button>
            </RichHeader>
            {
                props.loading ? (
                    <CustomProgressBar indeterminate={true} visible={props.loading} />
                ) : null
            }
            {
                filtersVisible ? (
                    <View style={styles.filters}>
                        <View style={styles.filter}>
                            <CustomText variant={'titleSmall'} color={theme.colors.onSurfaceVariant}>{i18n.t('home.news.searchByTitleLabel')}</CustomText>
                            <TextInput
                                right={
                                    titleFilter
                                        ? <TextInput.Icon icon={'close'} onPress={onClearTextFilter}/>
                                        : null
                                }
                                disabled={props.loading || filterTypes.includes(CityNewType.SAVED_ONLY)}
                                style={styles.input}
                                mode={'flat'}
                                textColor={theme.colors.secondary}
                                label={i18n.t('home.news.searchByTitlePlaceholder')}
                                dense={true}
                                value={titleFilterUpdate}
                                onChangeText={setTitleFilterUpdate}
                                onBlur={(_) => onTitleChangeComplete()}
                            />
                        </View>
                        <View style={styles.filter}>
                            <CustomText variant={'titleSmall'} color={theme.colors.onSurfaceVariant}>{i18n.t('home.news.searchByCategoryLabel')}</CustomText>
                            <HorizontalView>
                                <CustomChip
                                    colorMode={ColorMode.SECONDARY}
                                    disabled={props.loading}
                                    compact={true}
                                    onPress={() => setCategoryOverlay(true)}
                                    selected={categories.length < totalCategories.length}
                                    icon={categories.length >= totalCategories.length ? 'arrow-top-right' : undefined}
                                    showSelectedCheck={false}
                                >
                                    {
                                        categories.length < totalCategories.length
                                            ? `(${categories.length})`
                                            : null
                                    } {i18n.t('home.news.categoriesChip')}
                                </CustomChip>
                                <CustomChip
                                    colorMode={ColorMode.SECONDARY}
                                    disabled={props.loading}
                                    compact={true}
                                    onPress={() => onFilterPressed(CityNewType.EVENTS_ONLY)}
                                    selected={filterTypes.includes(CityNewType.EVENTS_ONLY)}
                                    showSelectedCheck={true}
                                >
                                    {i18n.t('home.news.eventsChip')}
                                </CustomChip>
                                <CustomChip
                                    colorMode={ColorMode.SECONDARY}
                                    disabled={props.loading}
                                    compact={true}
                                    onPress={() => onFilterPressed(CityNewType.SAVED_ONLY)}
                                    selected={filterTypes.includes(CityNewType.SAVED_ONLY)}
                                    showSelectedCheck={true}
                                >
                                    {i18n.t('home.news.savedChip')}
                                </CustomChip>
                            </HorizontalView>
                        </View>
                        <View style={styles.filter}>
                            <CustomText variant={'titleSmall'} color={theme.colors.onSurfaceVariant}>{i18n.t('home.news.searchByCityLabel')}</CustomText>
                            <HorizontalView>
                                <CustomChip
                                    colorMode={ColorMode.SECONDARY}
                                    disabled={props.loading}
                                    compact={true}
                                    onPress={() => onFilterPressed(CityNewType.SANTA_FE)}
                                    selected={filterTypes.includes(CityNewType.SANTA_FE)}
                                    showSelectedCheck={true}
                                >
                                    {i18n.t('home.news.santaFeChip')}
                                </CustomChip>
                                <CustomChip
                                    colorMode={ColorMode.SECONDARY}
                                    disabled={props.loading}
                                    compact={true}
                                    onPress={() => onFilterPressed(CityNewType.SANTO_TOME)}
                                    selected={filterTypes.includes(CityNewType.SANTO_TOME)}
                                    showSelectedCheck={true}
                                >
                                    {i18n.t('home.news.santoTomeChip')}
                                </CustomChip>
                            </HorizontalView>
                        </View>
                    </View>
                ) : null
            }
            <Portal>
                <CategoryFilter
                    visible={categoryOverlay}
                    setVisible={setCategoryOverlay}
                    categories={categories}
                    setCategories={updateCategories}
                />
            </Portal>
        </View>
    )
}

interface CategoryFilterProps {
    visible : boolean,
    setVisible : (visible: boolean) => any,
    categories : NewCategory[],
    setCategories : (categories : NewCategory[]) => any,
}
export function CategoryFilter(props : CategoryFilterProps) {
    const theme = useTheme();
    const [categories, setCategories] = useState(props.categories);

    const onCategoryPressed = (category : NewCategory) => {
        if(categories.includes(category)) {
            if(categories.length > 1) {
                setCategories(categories.filter(c => c !== category));
            }
        } else {
            setCategories([...categories, category]);
        }
    }
    const onAllPressed = () => {
        if(categories.length === totalCategories.length) {
            setCategories([NewCategory.SANTA_FE, NewCategory.SANTO_TOME]);
        } else {
            setCategories(totalCategories);
        }
    }

    const onFinished = () => {
        props.setCategories(categories);
        props.setVisible(false);
    }

    useEffect(() => {
        const t = setTimeout(() => setCategories(props.categories), 0);
        return () => clearTimeout(t);
    }, [props.categories]);

    return (
        <Overlay
            visible={props.visible}
            setVisible={props.setVisible}
            title={i18n.t('home.news.categoryFilter.title')}
            titleFontFamily={fontFamily.KANIT}
            dismissable={true}
        >
            <View style={{gap : spacing.NORMAL}}>
                <HorizontalView>
                    <CustomText
                        color={theme.colors.onBackground}
                        variant={'titleSmall'}
                        style={{flex: 1}}
                    >
                        {i18n.t('home.news.categoryFilter.selectAll')}
                    </CustomText>
                    <RadioButton
                        value={''}
                        status={
                            categories.length >= totalCategories.length
                                ? 'checked'
                                : 'unchecked'
                        }
                        onPress={onAllPressed}
                    />
                </HorizontalView>
                <Divider/>
                <ScrollView
                    style={{maxHeight: size.CUSTOM(500)}}
                    contentContainerStyle={{gap : spacing.NORMAL}}
                    showsVerticalScrollIndicator={false}
                >
                    <CategoryOption
                        title={i18n.t('home.news.categoryFilter.santaFe.title')}
                        desc={i18n.t('home.news.categoryFilter.santaFe.description')}
                        filter={NewCategory.SANTA_FE}
                        categories={categories}
                        onCategoryPressed={onCategoryPressed}
                    />
                    <CategoryOption
                        title={i18n.t('home.news.categoryFilter.santoTome.title')}
                        desc={i18n.t('home.news.categoryFilter.santoTome.description')}
                        filter={NewCategory.SANTO_TOME}
                        categories={categories}
                        onCategoryPressed={onCategoryPressed}
                    />
                    <CategoryOption
                        title={i18n.t('home.news.categoryFilter.servicios.title')}
                        desc={i18n.t('home.news.categoryFilter.servicios.description')}
                        filter={NewCategory.SERVICIOS}
                        categories={categories}
                        onCategoryPressed={onCategoryPressed}
                    />
                    <CategoryOption
                        title={i18n.t('home.news.categoryFilter.tramites.title')}
                        desc={i18n.t('home.news.categoryFilter.tramites.description')}
                        filter={NewCategory.TRAMITES}
                        categories={categories}
                        onCategoryPressed={onCategoryPressed}
                    />
                    <CategoryOption
                        title={i18n.t('home.news.categoryFilter.alertas.title')}
                        desc={i18n.t('home.news.categoryFilter.alertas.description')}
                        filter={NewCategory.ALERTA}
                        categories={categories}
                        onCategoryPressed={onCategoryPressed}
                    />
                    <CategoryOption
                        title={i18n.t('home.news.categoryFilter.eventos.title')}
                        desc={i18n.t('home.news.categoryFilter.eventos.description')}
                        filter={NewCategory.EVENTO}
                        categories={categories}
                        onCategoryPressed={onCategoryPressed}
                    />
                    <CategoryOption
                        title={i18n.t('home.news.categoryFilter.educacion.title')}
                        desc={i18n.t('home.news.categoryFilter.educacion.description')}
                        filter={NewCategory.EDUCACION}
                        categories={categories}
                        onCategoryPressed={onCategoryPressed}
                    />
                    <CategoryOption
                        title={i18n.t('home.news.categoryFilter.capacitaciones.title')}
                        desc={i18n.t('home.news.categoryFilter.capacitaciones.description')}
                        filter={NewCategory.CAPACITACIONES}
                        categories={categories}
                        onCategoryPressed={onCategoryPressed}
                    />
                    <CategoryOption
                        title={i18n.t('home.news.categoryFilter.salud.title')}
                        desc={i18n.t('home.news.categoryFilter.salud.description')}
                        filter={NewCategory.SALUD}
                        categories={categories}
                        onCategoryPressed={onCategoryPressed}
                    />
                    <CategoryOption
                        title={i18n.t('home.news.categoryFilter.dengue.title')}
                        desc={i18n.t('home.news.categoryFilter.dengue.description')}
                        filter={NewCategory.DENGUE}
                        categories={categories}
                        onCategoryPressed={onCategoryPressed}
                    />
                    <CategoryOption
                        title={i18n.t('home.news.categoryFilter.deportes.title')}
                        desc={i18n.t('home.news.categoryFilter.deportes.description')}
                        filter={NewCategory.DEPORTE}
                        categories={categories}
                        onCategoryPressed={onCategoryPressed}
                    />
                    <CategoryOption
                        title={i18n.t('home.news.categoryFilter.transporte.title')}
                        desc={i18n.t('home.news.categoryFilter.transporte.description')}
                        filter={NewCategory.TRANSPORTE}
                        categories={categories}
                        onCategoryPressed={onCategoryPressed}
                    />
                    <CategoryOption
                        title={i18n.t('home.news.categoryFilter.seguridad.title')}
                        desc={i18n.t('home.news.categoryFilter.seguridad.description')}
                        filter={NewCategory.SEGURIDAD}
                        categories={categories}
                        onCategoryPressed={onCategoryPressed}
                    />
                    <CategoryOption
                        title={i18n.t('home.news.categoryFilter.controles.title')}
                        desc={i18n.t('home.news.categoryFilter.controles.description')}
                        filter={NewCategory.CONTROL}
                        categories={categories}
                        onCategoryPressed={onCategoryPressed}
                    />
                    <CategoryOption
                        title={i18n.t('home.news.categoryFilter.ambiente.title')}
                        desc={i18n.t('home.news.categoryFilter.ambiente.description')}
                        filter={NewCategory.AMBIENTE}
                        categories={categories}
                        onCategoryPressed={onCategoryPressed}
                    />
                    <CategoryOption
                        title={i18n.t('home.news.categoryFilter.cultura.title')}
                        desc={i18n.t('home.news.categoryFilter.cultura.description')}
                        filter={NewCategory.CULTURA}
                        categories={categories}
                        onCategoryPressed={onCategoryPressed}
                    />
                    <CategoryOption
                        title={i18n.t('home.news.categoryFilter.turismo.title')}
                        desc={i18n.t('home.news.categoryFilter.turismo.description')}
                        filter={NewCategory.TURISMO}
                        categories={categories}
                        onCategoryPressed={onCategoryPressed}
                    />
                    <CategoryOption
                        title={i18n.t('home.news.categoryFilter.genero.title')}
                        desc={i18n.t('home.news.categoryFilter.genero.description')}
                        filter={NewCategory.GENERO}
                        categories={categories}
                        onCategoryPressed={onCategoryPressed}
                    />
                    <CategoryOption
                        title={i18n.t('home.news.categoryFilter.obras.title')}
                        desc={i18n.t('home.news.categoryFilter.obras.description')}
                        filter={NewCategory.OBRAS}
                        categories={categories}
                        onCategoryPressed={onCategoryPressed}
                    />
                    <CategoryOption
                        title={i18n.t('home.news.categoryFilter.licitaciones.title')}
                        desc={i18n.t('home.news.categoryFilter.licitaciones.description')}
                        filter={NewCategory.LICITACIONES}
                        categories={categories}
                        onCategoryPressed={onCategoryPressed}
                    />
                    <CategoryOption
                        title={i18n.t('home.news.categoryFilter.economiaSocial.title')}
                        desc={i18n.t('home.news.categoryFilter.economiaSocial.description')}
                        filter={NewCategory.ECONOMIA_SOCIAL}
                        categories={categories}
                        onCategoryPressed={onCategoryPressed}
                    />
                </ScrollView>
                <Divider/>
                <Button mode={'contained-tonal'} onPress={onFinished}>{i18n.t('home.news.categoryFilter.back')}</Button>
            </View>
        </Overlay>
    )
}

interface CategoryOptionProps {
    title: string,
    desc: string,
    filter: NewCategory,
    categories: NewCategory[],
    onCategoryPressed: (category: NewCategory) => any,
}
const categoryOptionStyles = StyleSheet.create({
    text : {
        flex : 1,
        alignItems : "stretch",
        gap : spacing.SMALL_EXTRA
    }
});

function CategoryOption(props: CategoryOptionProps) {
    const theme = useTheme();
    const styles = categoryOptionStyles;
    const selected = props.categories.includes(props.filter);

    return (
        <HorizontalView>
            <View style={styles.text}>
                <CustomText
                    variant={'titleMedium'}
                    bold
                    color={theme.colors.onBackground}
                >
                    {props.title}
                </CustomText>
                <CustomText
                    textAlign={'left'}
                    variant={'labelMedium'}
                    color={theme.colors.onBackground}
                >
                    {props.desc}
                </CustomText>
            </View>
            <RadioButton
                value={props.filter}
                status={selected ? 'checked' : 'unchecked'}
                onPress={() => props.onCategoryPressed(props.filter)}
            />
        </HorizontalView>
    )
}