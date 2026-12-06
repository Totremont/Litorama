import {BackHandler, LayoutChangeEvent, Platform, RefreshControl, ScrollView, StyleSheet, View} from "react-native";
import {
    ActivityIndicator,
    Button,
    Divider,
    Icon,
    IconButton,
    Modal,
    Portal,
    Surface,
    TouchableRipple,
    useTheme
} from "react-native-paper";
import {
    AppGlobalContext,
    appWidth,
    borderRadius,
    borderWidth,
    customColors,
    fontFamily,
    fontSize,
    iconSize,
    routes,
    size,
    spacing
} from "@/utils/react";
import {useCallback, useContext, useEffect, useMemo, useRef, useState} from "react";
import {
    analyzeImage,
    createPredictionFromProduct,
    getIconForLevel,
    getIconForRecyclable,
    getLevelProgress,
    getLevelTarget,
    getNextLevel,
    getSelectedOrFirstBoundingBox,
    getUserLevel,
    IMAGE_MAX_BYTE_SIZE,
    TOTAL_PRODUCT_COUNT,
} from "@/services/assistant-service";
import {
    convertImageFile,
    launchCamera,
    launchFilePicker,
    prepareImageForManipulation,
} from "@/services/assistant-media-service";
import {optimizeImageForAnalysis} from "@/services/assistant-image-service";
import {
    AssistantResultStatus,
    AuthUser,
    ColorPair,
    MapDataType,
    PermissionType,
    ProductId,
    Recyclable,
    RecyclableType,
    TemporalImage
} from "@/utils/types/shared-types";
import Overlay from "@/components/shared/Overlay";
import {InformationAlert, InformationAlertType} from "@/components/shared/InformationAlert";
import {findPhotoFileSource, findProducts, findUserData, findUserPhoto} from "@/services/data-service";
import {useLocalSearchParams, useNavigation, useRouter} from "expo-router";
import {getLoggedInUser} from "@/services/auth-service";
import {Prediction, Product, RecyclingStep, RemoteImageSource, UserPhoto} from "@/utils/types/database";
import PhotoViewer from "@/components/assistant/PhotoViewer";
import ImageAnalysis from "@/components/assistant/ImageAnalysis";
import {actionByPlatform, getImage} from "@/utils/resources";
import HorizontalView from "@/components/shared/HorizontalView";
import CustomText from "@/components/shared/CustomText";
import ViewIcon from "@/components/shared/ViewIcon";
import HighText from "@/components/shared/HighText";
import EmptyView from "@/components/shared/EmptyView";
import type {WithSpringConfig} from "react-native-reanimated";
import Animated, {useAnimatedStyle, useSharedValue, withSpring} from "react-native-reanimated";
import {Gesture, GestureDetector, GestureHandlerRootView} from "react-native-gesture-handler";
import {scheduleOnRN} from "react-native-worklets";
import {ImageManipulator} from "expo-image-manipulator";
import RemoteImage from "@/components/shared/RemoteImage";
import Carousel from "@/components/shared/Carousel";
import CustomDivider from "@/components/shared/CustomDivider";
import {ColorMode, CustomChip} from "@/components/shared/CustomChip";
import AppBar from "@/components/shared/AppBar";
import {MapViewerQueryParams} from "@/app/(tabs)/map";
import EcoBanner from "@/components/assistant/EcoBanner";
import GlobalWrapper from "@/components/shared/GlobalWrapper";
import i18n from "@/i18n";
import CustomLoading from "@/components/shared/CustomLoading";
import useDesktopScrollControls from "@/utils/useDesktopScrollControls";

export type AssistantParams = {
    photoId: string,
}
interface Message {
    message: string;
    isError: boolean;
    icon: string;
}

const EMPTY_PREDICTIONS: Prediction[] = [];

const PHOTO_RESULT_LOAD_TIMEOUT_MS = 15000;

async function loadAnalyzedPhoto(photoId: string): Promise<UserPhoto | null> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        return await Promise.race([
            findUserPhoto(photoId),
            new Promise<never>((_, reject) => {
                timer = setTimeout(
                    () => reject(new Error('Timed out loading analyzed photo')),
                    PHOTO_RESULT_LOAD_TIMEOUT_MS
                );
            }),
        ]);
    } finally {
        if (timer !== undefined) {
            clearTimeout(timer);
        }
    }
}

function hasUsablePredictions(predictions: Prediction[] | undefined): predictions is Prediction[] {
    return Array.isArray(predictions)
        && predictions.length > 0
        && predictions.every(prediction => typeof prediction?.product === 'object' && !!prediction.product?.$id);
}

export default function Assistant() {
    const theme = useTheme();
    const showDesktopScrollControls = useDesktopScrollControls();
    const styles = useMemo(() => StyleSheet.create({
        scroller: {
            padding: spacing.NORMAL,
            gap: spacing.NORMAL,
            alignItems: 'stretch',
        },
        submission: {
            borderRadius: borderRadius.SMALL,
            borderWidth: borderWidth.SMALL,
            borderColor: theme.colors.outline,
        },
        header: {
            borderTopLeftRadius: borderRadius.SMALL,
            borderTopRightRadius: borderRadius.SMALL,
        },
        process: {
            alignItems: 'baseline',
            justifyContent: 'space-around',
            padding: spacing.SMALL,
            borderRadius: borderRadius.NORMAL,
            backgroundColor: theme.colors.surfaceVariant
        },
        surface: {
            alignItems: 'stretch',
            padding: spacing.NORMAL,
            paddingTop: 0, gap:
            spacing.NORMAL,
            borderRadius: borderRadius.NORMAL
        },
        banner: {
            position: 'absolute',
            bottom: spacing.CUSTOM(110),
            left : '50%',
            transform: [{translateX: '-50%'}]
        },
        categories : {
            marginTop: Platform.OS === 'web' ? -spacing.NORMAL : -spacing.SMALL,
            paddingVertical : Platform.OS === 'web' ? spacing.NORMAL : spacing.SMALL
        }
    }), [theme]);
    // Open the page using a UserPhoto id
    const parameters = useLocalSearchParams<AssistantParams>();
    // Guard against expo-router stringifying cleared params as "undefined".
    const photoIdParam = typeof parameters?.photoId === 'string'
        && parameters.photoId.length > 0
        && parameters.photoId !== 'undefined'
        ? parameters.photoId
        : undefined;
    const router = useRouter();
    // Avoid re-applying deep-link photoId when user/progress state refreshes.
    const appliedPhotoIdParamRef = useRef<string | undefined>(undefined);
    // Bumped when the user leaves a deep-linked photo so late responses are ignored.
    const photoParamLoadTokenRef = useRef(0);

    const [user, setUser] = useState<AuthUser>();
    const [storedImage, setStoredImage] = useState<UserPhoto>();
    const [temporalImage, setTemporalImage] = useState<TemporalImage>();
    const [selectedPrediction, setSelectedPrediction] = useState<Prediction>();
    const [selectedPredictionBoxIndex, setSelectedPredictionBoxIndex] = useState<number>();
    const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<Recyclable>();
    const [isProcessingImage, setIsProcessingImage] = useState(false);
    const [isImageMaximized, setIsImageMaximized] = useState(false);
    const [availableHeight, setAvailableHeight] = useState(0);
    const analysisInFlightRef = useRef(false);
    const [photoViewerRefreshToggle, setPhotoViewerRefreshToggle] = useState(false);
    const [discoveredProductIds, setDiscoveredProductIds] = useState<ProductId[]>([]);
    const [recentlyDiscoveredProductIds, setRecentlyDiscoveredProductIds] = useState<ProductId[]>([]);
    const discoveredProductsCount = discoveredProductIds.length;
    const levelIcon = useMemo(
        () => getIconForLevel(getUserLevel(discoveredProductsCount)),
        [discoveredProductsCount],
    );

    // Pull-to-refresh state; only PhotoViewer joins the refresh queue.
    const [refreshing, setRefreshing] = useState(false);
    const refreshingRef = useRef(false);
    const refreshQueue = useRef(0);

    const [alert, setAlert] = useState<Message>({message: '', isError: false, icon: ''});
    const [alertVisible, setAlertVisible] = useState(false);

    const [detailsVisible, setDetailsVisible] = useState(false);
    const [listVisible, setListVisible] = useState(false);

    const [progressVisible, setProgressVisible] = useState(false);

    const [loadingImage, setLoadingImage] = useState(false);

    const navigation = useNavigation();

    const {requestPermission, setAssistantProcessing} = useContext(AppGlobalContext);

    // Mark home for refresh on return, only when data is modified.
    const {setPendingHomeRefresh} = useContext(AppGlobalContext);

    useEffect(() => {
        navigation.setOptions({
            header: () => (
                <AppBar
                    extras={(
                        <IconButton
                            iconColor={theme.colors.primary}
                            icon={levelIcon}
                            onPress={() => {
                                setProgressVisible(prev => !prev);
                            }}
                        />
                    )}
                />
            ),
        });
    }, [levelIcon, navigation, theme.colors.primary]);

    const mainScroll = useRef<ScrollView | null>(null);

    const showError = useCallback((message: string) => {
        setAlert({
            message,
            isError: true,
            icon: 'information'
        });
        setAlertVisible(true);
    }, []);

    const onUnknownParameter = useCallback(() => {
        showError(i18n.t('assistant.errors.unknownParameter'));
    }, [showError]);

    const showSuccess = useCallback((message: string) => {
        setAlert({
            message,
            isError: false,
            icon: 'recycle'
        });
        setAlertVisible(true);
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

    const onRefresh = useCallback(() => {
        refreshingRef.current = true;
        setRefreshing(true);
        refreshQueue.current = 1;
        setPhotoViewerRefreshToggle(prev => !prev);
    }, []);

    const refreshUserProgress = useCallback(async () => {
        const user = await getLoggedInUser();
        const userData = await findUserData(user.id);
        const discoveredIds = Array.from(new Set(userData?.discoveredProductIds ?? [])) as ProductId[];
        setDiscoveredProductIds(discoveredIds);
        setUser(user);
        if(discoveredIds.length) {
            setProgressVisible(true);
        }
    }, []);

    const resetSelectionState = useCallback(() => {
        setSelectedPrediction(undefined);
        setSelectedPredictionBoxIndex(undefined);
        setSelectedCategoryFilter(undefined);
        setDetailsVisible(false);
        setListVisible(false);
        setRecentlyDiscoveredProductIds([]);
        setIsImageMaximized(false);
    }, []);

    const clearPhotoIdParam = useCallback(() => {
        // Invalidate any in-flight deep-link load before dropping the route param.
        photoParamLoadTokenRef.current += 1;

        if (!photoIdParam) {
            return;
        }

        // Keep this photoId handled until setParams clears it, so a refresh cannot reopen it.
        appliedPhotoIdParamRef.current = photoIdParam;
        router.setParams({photoId: undefined});
    }, [photoIdParam, router]);

    const resetAssistantView = useCallback(() => {
        clearPhotoIdParam();
        setStoredImage(undefined);
        setTemporalImage(undefined);
        resetSelectionState();
    }, [clearPhotoIdParam, resetSelectionState]);

    const updateTemporalPhoto = useCallback((image: TemporalImage) => {
        clearPhotoIdParam();
        setTemporalImage(image);
        setStoredImage(undefined);
        resetSelectionState();
    }, [clearPhotoIdParam, resetSelectionState]);

    const updateActivePhoto = useCallback(async (
        photo: UserPhoto,
    ) => {
        let nextPhoto = photo;
        if (!nextPhoto.fileSource && nextPhoto.fileId) {
            const fileSource = await findPhotoFileSource(nextPhoto.fileId);
            if (fileSource) {
                nextPhoto = {...nextPhoto, fileSource};
            }
        }

        setStoredImage(nextPhoto);
        setTemporalImage(undefined);
        resetSelectionState();

        return nextPhoto;
    }, [resetSelectionState]);

    const applyPhotoResultsToView = useCallback(async (photo: UserPhoto) => {
        const nextPhoto = await updateActivePhoto(photo);
        const predictions = nextPhoto.predictions ?? [];

        if (!predictions.length) {
            return;
        }

        setSelectedPrediction(predictions[0]);
        setSelectedPredictionBoxIndex(undefined);
        setDetailsVisible(true);

        mainScroll.current?.scrollTo({x: 0, y: 0, animated: true});
    }, [updateActivePhoto]);

    const queueImageForAnalysis = useCallback(async (picked: TemporalImage) => {
        if (analysisInFlightRef.current) {
            return false;
        }
        // Smaller uploads keep the assistant function under Appwrite's 30s sync limit
        const image = await optimizeImageForAnalysis(picked);
        const imageSize = image.byteSize ?? image.base64.length;
        if (imageSize > IMAGE_MAX_BYTE_SIZE) {
            showError(i18n.t('assistant.errors.imageTooLarge'));
            return false;
        }

        updateTemporalPhoto(image);
        return true;
    }, [showError, updateTemporalPhoto]);

    const processImage = useCallback(async (image: TemporalImage) => {
        let userId = user?.id;
        if (!userId) {
            try {
                const loggedInUser = await getLoggedInUser();
                setUser(loggedInUser);
                userId = loggedInUser.id;
            } catch {
                userId = undefined;
            }
        }

        if (!userId) {
            showError(i18n.t('assistant.errors.sessionInvalid'));
            return;
        }

        const assistantResult = await analyzeImage(image);
        let savedPhoto = assistantResult?.userPhoto;

        if (!assistantResult) {
            showError(i18n.t('assistant.errors.analyzeFailed'));
            return;
        }

        if (assistantResult.status !== AssistantResultStatus.SUCCESS) {
            if (assistantResult.status === AssistantResultStatus.MAX_AI_USAGE_REACHED) {
                showError(i18n.t('assistant.errors.maxUsageReached'));
                return;
            }
            if (assistantResult.status === AssistantResultStatus.INVALID_IMAGE) {
                showError(i18n.t('assistant.errors.invalidImage'));
                return;
            }
            if (assistantResult.status === AssistantResultStatus.IMAGE_TOO_LARGE) {
                showError(i18n.t('assistant.errors.imageTooLarge'));
                return;
            }
            showError(i18n.t('assistant.errors.analyzeFailed'));
            return;
        }

        if (!savedPhoto) {
            showError(i18n.t('assistant.errors.savePhotoFailed'));
            return;
        }
        const saved = savedPhoto;

        const markPhotoSavedButUnloadable = (message = i18n.t('assistant.errors.savedPhotoLoadFailed')) => {
            setStoredImage({...saved, predictions: [], fileSource: saved.fileSource ?? {uri: image.uri}});
            setTemporalImage(undefined);
            resetSelectionState();
            setPhotoViewerRefreshToggle(previous => !previous);
            setPendingHomeRefresh(true);
            showError(message);
        };

        let photo = saved;
        try {
            photo = await loadAnalyzedPhoto(saved.$id) ?? saved;
        } catch {
            markPhotoSavedButUnloadable();
            return;
        }
        if (photo === saved && !hasUsablePredictions(photo.predictions)) {
            markPhotoSavedButUnloadable();
            return;
        }

        const predictions = photo.predictions;
        if (!hasUsablePredictions(predictions)) {
            markPhotoSavedButUnloadable(
                Array.isArray(photo.predictions) && photo.predictions.length === 0
                    ? i18n.t('assistant.errors.noValidRecyclables')
                    : i18n.t('assistant.errors.savedPhotoLoadFailed')
            );
            return;
        }

        const productIds = Array.from(new Set(
            predictions.map(prediction => prediction.product.$id as ProductId)
        ));

        const newlyDiscoveredIds = productIds
            .filter(productId => !discoveredProductIds.includes(productId));

        await applyPhotoResultsToView({...photo, fileSource: photo.fileSource ?? {uri: image.uri}});

        setRecentlyDiscoveredProductIds(newlyDiscoveredIds);

        setPhotoViewerRefreshToggle(previous => !previous);

        // A saved photo may change discovered products, so home refreshes on return.
        setPendingHomeRefresh(true);

        void refreshUserProgress().catch(() => {});

        if (newlyDiscoveredIds.length) {
            if (newlyDiscoveredIds.length === 1) {
                showSuccess(i18n.t('assistant.success.discoveredSingular'));
            } else {
                showSuccess(i18n.t('assistant.success.discoveredPlural', {count: newlyDiscoveredIds.length}));
            }
        } else {
            if (predictions.length === 1) {
                showSuccess(i18n.t('assistant.success.detectedSingular'));
            } else {
                showSuccess(i18n.t('assistant.success.detectedPlural', {count: predictions.length}));
            }
        }

    }, [applyPhotoResultsToView, discoveredProductIds, refreshUserProgress, resetSelectionState, setPendingHomeRefresh, showError, showSuccess, user]);

    const onTakePhotoPressed = useCallback(async () => {
        if (analysisInFlightRef.current) {
            return;
        }
        const result = await launchCamera();

        if (!result) {
            showError(i18n.t('assistant.errors.cameraAccess'));
            return;
        }

        if (result.canceled) {
            return;
        }

        const image = await convertImageFile(result);

        if (!image) {
            showError(i18n.t('assistant.errors.processPhotoFailed'));
            return;
        }

        await queueImageForAnalysis(image);

    }, [queueImageForAnalysis, showError]);

    const onUploadPhotoPressed = useCallback(async () => {
        if (analysisInFlightRef.current) {
            return;
        }
        const result = await launchFilePicker();

        if (!result) {
            showError(i18n.t('assistant.errors.galleryAccess'));
            return;
        }
        if (result.canceled) {
            return;
        }

        const image = await convertImageFile(result);

        if (!image) {
            showError(i18n.t('assistant.errors.processImageFailed'));
            return;
        }

        await queueImageForAnalysis(image);

    }, [queueImageForAnalysis, showError]);

    const onAnalyzeImagePressed = useCallback(async () => {
        if (analysisInFlightRef.current || !temporalImage) {
            return;
        }
        analysisInFlightRef.current = true;
        setIsProcessingImage(true);
        setAssistantProcessing(true);
        try {
            mainScroll.current?.scrollTo({x: 0, y: 0, animated: true});
            await processImage(temporalImage);
        } catch {
            showError(i18n.t('assistant.errors.analyzeFailed'));
        } finally {
            analysisInFlightRef.current = false;
            setIsProcessingImage(false);
            setAssistantProcessing(false);
        }
    }, [processImage, temporalImage, showError, setAssistantProcessing]);

    useEffect(() => {
        return () => setAssistantProcessing(false);
    }, [setAssistantProcessing]);

    useEffect(() => {
        if (Platform.OS !== 'android' || !isProcessingImage) {
            return;
        }
        const subscription = BackHandler.addEventListener('hardwareBackPress', () => true);
        return () => subscription.remove();
    }, [isProcessingImage]);

    useEffect(() => {
        if (Platform.OS !== 'web' || !isProcessingImage || typeof window === 'undefined') {
            return;
        }
        let restoring = false;
        const onPopState = (event: PopStateEvent) => {
            event.stopImmediatePropagation();
            if (restoring) {
                restoring = false;
                return;
            }
            restoring = true;
            window.history.forward();
        };
        window.addEventListener('popstate', onPopState, true);
        return () => window.removeEventListener('popstate', onPopState, true);
    }, [isProcessingImage]);

    const onCancelImagePressed = useCallback(() => {
        if (analysisInFlightRef.current) {
            return;
        }

        resetAssistantView();
    }, [resetAssistantView]);

    const currentPredictions = storedImage?.predictions ?? EMPTY_PREDICTIONS;

    const selectedPredictionIndex = useMemo(() => selectedPrediction
        ? currentPredictions.findIndex(prediction => prediction.$id === selectedPrediction.$id)
        : -1, [currentPredictions, selectedPrediction]);
    const hasNextDetectedPrediction = selectedPredictionIndex >= 0
        && selectedPredictionIndex < currentPredictions.length - 1;

    const onNextDetectedPrediction = useCallback(() => {
        if (!hasNextDetectedPrediction) {
            return;
        }

        setSelectedPrediction(currentPredictions[selectedPredictionIndex + 1]);
        setSelectedPredictionBoxIndex(undefined);
        setDetailsVisible(true);
    }, [currentPredictions, hasNextDetectedPrediction, selectedPredictionIndex]);

    const currentImageSource = useMemo<RemoteImageSource | undefined>(() => {
        if (storedImage?.fileSource) {
            return storedImage.fileSource;
        }
        return temporalImage?.uri ? {uri: temporalImage.uri} : undefined;
    }, [storedImage, temporalImage]);

    const currentImageSize = useMemo(() => {
        const image = storedImage ?? temporalImage;
        return image ? {width: image.width, height: image.height} : undefined;
    }, [storedImage, temporalImage]);

    const hasPendingImage = !!temporalImage;
    const hasSelectedImage = !!temporalImage || !!storedImage;

    const categoryChips = useMemo(() => {
        const categoryMap = new Map<Recyclable, number>();
        currentPredictions.forEach(prediction => {
            const category = prediction.product.category;
            categoryMap.set(category, (categoryMap.get(category) ?? 0) + 1);
        });

        return (Object.values(Recyclable) as Recyclable[])
            .map((category, order) => {
                const count = categoryMap.get(category) ?? 0;
                return {
                    category,
                    count,
                    detected: count > 0,
                    order,
                };
            })
            .sort((a, b) => {
                const byDetected = Number(b.detected) - Number(a.detected);
                if (byDetected !== 0) {
                    return byDetected;
                }

                const byCount = b.count - a.count;
                if (byCount !== 0) {
                    return byCount;
                }

                return a.order - b.order;
            });
    }, [currentPredictions]);

    const recentlyDiscoveredSet = useMemo(() =>
        new Set(recentlyDiscoveredProductIds), [recentlyDiscoveredProductIds]
    );

    // Load the deep-link photoId once per value; user refreshes must not override the new analysis.
    useEffect(() => {
        if (!photoIdParam) {
            appliedPhotoIdParamRef.current = undefined;
            return;
        }

        if (!user) {
            return;
        }

        if (appliedPhotoIdParamRef.current === photoIdParam) {
            return;
        }

        appliedPhotoIdParamRef.current = photoIdParam;
        const loadToken = ++photoParamLoadTokenRef.current;

        setLoadingImage(true);
        findUserPhoto(photoIdParam).then(r => {
            if (loadToken !== photoParamLoadTokenRef.current) {
                return;
            }
            if (r) {
                void applyPhotoResultsToView(r);
            } else {
                onUnknownParameter();
            }
            setLoadingImage(false);
        });
    }, [applyPhotoResultsToView, onUnknownParameter, photoIdParam, user]);

    useEffect(() => {
        const timeout = setTimeout(() => {
            void refreshUserProgress().catch(() => {
                showError(i18n.t('assistant.errors.sessionInvalid'));
            });
        }, 0);
        return () => clearTimeout(timeout);
    }, [refreshUserProgress, showError]);

    useEffect(() => {
        void requestPermission(PermissionType.IMAGE_PICKER);
        void requestPermission(PermissionType.CAMERA);
    }, [requestPermission]);

    useEffect(() => {
        if (!progressVisible) {
            return;
        }

        const timeout = setTimeout(() => {
            setProgressVisible(false);
        }, 7000);

        return () => {
            clearTimeout(timeout);
        };
    }, [progressVisible]);

    const onClickPrediction = useCallback((prediction: Prediction, boxIndex?: number) => {
        setIsImageMaximized(false);
        setSelectedPrediction(prediction);
        setSelectedPredictionBoxIndex(boxIndex);
        setDetailsVisible(true);
    }, []);

    const onCategoryChipPress = useCallback((category: Recyclable) => {
        setSelectedCategoryFilter(category);
        setListVisible(true);
    }, []);

    const onSelectCatalogPrediction = useCallback((prediction : Prediction) => {
        setSelectedPrediction(prediction);
        setSelectedPredictionBoxIndex(undefined);
        setDetailsVisible(true);
        setListVisible(false);
    }, []);

    const movedChildren = useMemo(() => {
        return [{
            child: (
                <PhotoViewer
                    refreshToggle={photoViewerRefreshToggle}
                    onFinishRefreshing={onChildrenFinishedRefreshing}
                    onSelectPhoto={applyPhotoResultsToView}
                    onDataModified={() => setPendingHomeRefresh(true)}
                />
            ),
            position: 1
        }
        ];
    }, [photoViewerRefreshToggle, onChildrenFinishedRefreshing, applyPhotoResultsToView, setPendingHomeRefresh]);

    return (
        <GestureHandlerRootView
            style={{flex: 1}}
            onLayout={event => setAvailableHeight(event.nativeEvent.layout.height)}
        >
            <GlobalWrapper
                ref={mainScroll}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh}/>
                }
                movedChildren={movedChildren}
            >
                <Surface style={styles.surface} elevation={1}>
                    <ImageAnalysis
                        image={storedImage ?? temporalImage}
                        predictions={currentPredictions}
                        onClickPrediction={onClickPrediction}
                        maximized={isImageMaximized}
                        onMaximizedChange={setIsImageMaximized}
                    />
                    <CustomText
                        variant={'titleSmall'}
                        bold
                        textAlign={'center'}
                        color={theme.colors.onSurface}
                    >
                        {i18n.t('assistant.home.categoriesTitle')}
                    </CustomText>
                    <ScrollView
                        style={styles.categories}
                        contentContainerStyle={{flexDirection: 'row', gap: spacing.SMALL}}
                        horizontal
                        showsHorizontalScrollIndicator={showDesktopScrollControls}
                    >
                        {
                            categoryChips.map(({category, count, detected}) => (
                                <CustomChip
                                    key={category}
                                    colorMode={ColorMode.PRIMARY}
                                    selected={detected}
                                    showSelectedCheck={false}
                                    onPress={() => onCategoryChipPress(category)}
                                >
                                    {detected ? `(${count}) ${category}` : category}
                                </CustomChip>
                            ))
                        }
                    </ScrollView>
                    {
                        hasSelectedImage ? (
                            <Button
                                mode={'contained-tonal'}
                                icon={'reload'}
                                onPress={onCancelImagePressed}
                                style={{marginTop: spacing.SMALL_EXTRA}}
                            >
                                {i18n.t('assistant.home.clearImage')}
                            </Button>
                        ) : (
                            <>
                                <View style={{gap: spacing.SMALL}}>
                                    <CustomText
                                        textAlign={'center'}
                                        fontFamily={fontFamily.ALEX_BRUSH}
                                        color={theme.colors.primary}
                                        style={{fontSize: fontSize.CUSTOM(50), marginTop: -spacing.SMALL}}
                                    >
                                        {i18n.t('assistant.home.title')}
                                    </CustomText>
                                    <Divider style={{marginTop: -spacing.SMALL}}/>
                                    <View>
                                        <CustomText
                                            textAlign={'center'}
                                            variant={'bodyMedium'}
                                            bolder
                                            color={theme.colors.primary}
                                        >
                                            {i18n.t('assistant.home.subtitle')}
                                        </CustomText>
                                        <CustomText textAlign={'center'} variant={'bodyMedium'}
                                                    color={theme.colors.onSurface}>
                                            {i18n.t('assistant.home.description')}
                                        </CustomText>
                                    </View>
                                </View>
                                <HorizontalView style={styles.process}>
                                    <ViewIcon
                                        iconSrc={'image'}
                                        backgroundColor={customColors.blue}
                                        iconColor={customColors.onBlue}
                                        textColor={theme.colors.onTertiaryContainer}
                                    >
                                        <View>
                                            <CustomText variant={'labelLarge'} textAlign={'center'} bold
                                                        color={theme.colors.onSurfaceVariant}>{i18n.t('assistant.home.steps.uploadTitle')}</CustomText>
                                            <CustomText textAlign={'center'} variant={'labelMedium'}
                                                        color={theme.colors.onSurfaceVariant}>{i18n.t('assistant.home.steps.uploadSubtitle')}</CustomText>
                                        </View>
                                    </ViewIcon>
                                    <ViewIcon
                                        iconSrc={'recycle'}
                                        backgroundColor={customColors.teal}
                                        iconColor={customColors.onTeal}
                                        textColor={theme.colors.onTertiaryContainer}
                                    >
                                        <View>
                                            <CustomText
                                                variant={'labelLarge'}
                                                textAlign={'center'}
                                                bold
                                                color={theme.colors.onSurfaceVariant}>
                                                {i18n.t('assistant.home.steps.learnTitle')}
                                            </CustomText>
                                            <CustomText
                                                textAlign={'center'}
                                                variant={'labelMedium'}
                                                color={theme.colors.onSurfaceVariant}>
                                                {i18n.t('assistant.home.steps.learnSubtitle')}
                                            </CustomText>
                                        </View>
                                    </ViewIcon>
                                </HorizontalView>
                                <Divider/>
                                <HorizontalView>
                                    {
                                        !hasPendingImage ? (
                                            <>
                                                <Button
                                                    icon={'camera'}
                                                    loading={isProcessingImage}
                                                    disabled={isProcessingImage}
                                                    style={{flex: 1, padding: spacing.NORMAL}}
                                                    mode={'contained'}
                                                    onPress={() => {
                                                        void onTakePhotoPressed();
                                                    }}
                                                >
                                                    {i18n.t('assistant.home.takePhoto')}
                                                </Button>
                                                <Button
                                                    icon={'upload'}
                                                    loading={isProcessingImage}
                                                    disabled={isProcessingImage}
                                                    style={{flex: 1, padding: spacing.NORMAL}}
                                                    mode={'contained'}
                                                    onPress={() => {
                                                        void onUploadPhotoPressed();
                                                    }}
                                                >
                                                    {i18n.t('assistant.home.uploadPhoto')}
                                                </Button>
                                            </>
                                        ) : null
                                    }
                                </HorizontalView>
                            </>
                        )
                    }
                </Surface>
            </GlobalWrapper>
            <Progress
                discoveredProductsCount={discoveredProductsCount}
                totalProducts={TOTAL_PRODUCT_COUNT}
                visible={progressVisible}
                setVisible={setProgressVisible}
            />
            <PredictionDetailsSheet
                availableHeight={availableHeight}
                item={selectedPrediction}
                imageSource={currentImageSource}
                imageSize={currentImageSize}
                selectedBoxIndex={selectedPredictionBoxIndex}
                isNewProduct={!!selectedPrediction && recentlyDiscoveredSet.has(selectedPrediction.product.$id as ProductId)}
                visible={detailsVisible && !!selectedPrediction}
                hasNextDetectedPrediction={hasNextDetectedPrediction}
                onNextDetectedPrediction={onNextDetectedPrediction}
                setVisible={setDetailsVisible}
            />
            <Modal dismissable={false} visible={isProcessingImage}><View/></Modal>
            <Portal>
                {
                    hasPendingImage ? (
                        <EcoBanner
                            parentStyle={styles.banner}
                            analyzing={isProcessingImage}
                            onAnalyze={() => {
                                void onAnalyzeImagePressed();
                            }}
                            onCancel={onCancelImagePressed}
                        />
                    ) : null
                }
                <InformationAlert
                    visible={alertVisible}
                    setVisible={setAlertVisible}
                    message={alert.message}
                    type={alert.isError ? InformationAlertType.ERROR : InformationAlertType.SUCCESS}
                    iconSrc={alert.icon}
                />
                <RecyclableTypes
                    visible={listVisible}
                    setVisible={setListVisible}
                    predictions={currentPredictions}
                    selectedCategory={selectedCategoryFilter}
                    discoveredProductIds={discoveredProductIds}
                    recentlyDiscoveredProductIds={recentlyDiscoveredProductIds}
                    onSelectPrediction={onSelectCatalogPrediction}
                />
                <CustomLoading title={i18n.t('assistant.home.loadingImage')} description={i18n.t('assistant.home.loadingImageDesc')} visible={loadingImage}/>
            </Portal>
        </GestureHandlerRootView>
    )
}

interface ProgressProps {
    discoveredProductsCount: number,
    totalProducts: number,
    visible: boolean,
    setVisible: (visible: boolean) => void,
}

function Progress(props: ProgressProps) {
    const theme = useTheme();
    const safeTotalProducts = Math.max(props.totalProducts, 1);
    const safeDiscoveredProducts = Math.max(0, Math.min(props.discoveredProductsCount, safeTotalProducts));

    const level = getUserLevel(safeDiscoveredProducts);
    const nextLevel = getNextLevel(level);
    const levelIcon = getIconForLevel(level);

    const levelTarget = getLevelTarget(level);

    const progressPercentage = getLevelProgress(safeDiscoveredProducts);
    const remainingProducts = levelTarget - safeDiscoveredProducts;

    const styles = useMemo(() => StyleSheet.create({
        container: {
            paddingVertical: spacing.LONG,
            paddingHorizontal: spacing.NORMAL,
            borderRadius: borderRadius.NORMAL,
            alignItems: 'center',
            backgroundColor: theme.colors.surface,
            position: 'absolute',
            top: spacing.NORMAL,
            right: spacing.NORMAL,
            gap: spacing.SMALL,
        },
        icon: {
            padding: spacing.SMALL,
            borderRadius: borderRadius.FULL,
            backgroundColor: theme.colors.primary,
            alignItems: 'center',
            justifyContent: 'center'
        },
        close: {
            marginTop: -spacing.NORMAL,
            marginRight: -spacing.SMALL,
            alignSelf: 'flex-end',
        },
        progress: {
            borderRadius: borderRadius.SMALL,
            borderWidth: borderWidth.SMALL,
            borderColor: theme.colors.secondaryContainer,
            alignSelf: 'stretch',
            flex: 1,
        },
        bar: {
            borderRadius: borderRadius.SMALL,
            backgroundColor: theme.colors.secondary,
            width: '70%',
            flex: 1,
        }
    }), [theme.colors.surface, theme.colors.primary, theme.colors.secondaryContainer, theme.colors.secondary])
    return (
        !props.visible ? null : (
            <Surface style={styles.container}>
                <IconButton
                    icon={'close'}
                    size={iconSize.SMALL_EXTRA}
                    style={styles.close}
                    onPress={() => props.setVisible(false)}
                />
                <View style={{alignItems: 'center', marginTop: -spacing.NORMAL, gap: spacing.SMALL_EXTRA}}>
                    <View style={styles.icon}>
                        <Icon size={iconSize.SMALL} source={levelIcon} color={theme.colors.onTertiary}/>
                    </View>
                    <CustomText
                        fontFamily={fontFamily.KANIT}
                        variant={'titleLarge'}
                        color={theme.colors.onSurface}
                    >
                        {level}
                    </CustomText>
                    <CustomText
                        variant={'bodySmall'}
                        bolder
                        color={theme.colors.onSurface}
                    >
                        {i18n.t('assistant.progress.currentLevel')}
                    </CustomText>
                    <CustomText
                        variant={'bodySmall'}
                        color={theme.colors.onSurface}
                    >
                        {i18n.t('assistant.progress.identifiedPrefix')} <CustomText variant={'bodySmall'} bolder color={theme.colors.primary}>{safeDiscoveredProducts}</CustomText> {safeDiscoveredProducts > 1 ? i18n.t('assistant.progress.identifiedSuffixPlural') : i18n.t('assistant.progress.identifiedSuffixSingular')}
                    </CustomText>
                </View>
                <Divider style={{alignSelf: 'stretch'}}/>
                <HorizontalView>
                    <CustomText
                        variant={'labelSmall'}
                        color={theme.colors.onSurface}
                    >
                        {level}
                    </CustomText>
                    <Icon
                        size={iconSize.SMALL}
                        source={'arrow-right-thin'}
                        color={theme.colors.onSurfaceVariant}
                    />
                    <CustomText
                        variant={'labelSmall'}
                        bolder
                        color={theme.colors.onSurface}
                    >
                        {nextLevel}
                    </CustomText>
                </HorizontalView>
                <HorizontalView style={{alignItems: 'stretch', marginTop: -spacing.SMALL_EXTRA, width : size.FULL}}>
                    <View style={styles.progress}>
                        <View style={[styles.bar, {width: `${progressPercentage}%`}]}></View>
                    </View>
                    <CustomText
                        variant={'labelSmall'}
                        bolder
                        color={theme.colors.onSurface}
                    >
                        {progressPercentage}%
                    </CustomText>
                </HorizontalView>
                <CustomText
                    variant={'labelSmall'}
                    color={theme.colors.onSurface}
                >
                    {i18n.t('assistant.progress.remaining')} <CustomText bolder variant={'labelSmall'} color={theme.colors.onSurface}>{remainingProducts}</CustomText>
                </CustomText>
            </Surface>
        )
    )
}

interface RecyclableTypesProps {
    visible: boolean,
    setVisible: (visible: boolean) => void,
    predictions: Prediction[],
    selectedCategory?: Recyclable,
    discoveredProductIds: ProductId[],
    recentlyDiscoveredProductIds?: ProductId[],
    onSelectPrediction: (prediction: Prediction) => void,
}

type RecyclableListFilter = 'all' | 'detected' | 'discovered';

function getPredictionProductId(prediction: Prediction): ProductId | null {
    const product = (prediction as unknown as { product?: unknown }).product;
    if (typeof product === 'string' && product.length) {
        return product as ProductId;
    }

    if (product && typeof product === 'object') {
        const productId = (product as { $id?: unknown }).$id;
        if (typeof productId === 'string' && productId.length) {
            return productId as ProductId;
        }
    }

    return null;
}

function getPredictionCategory(
    prediction: Prediction,
    catalogByProductId: Map<ProductId, Product>,
): Recyclable | null {
    const product = (prediction as unknown as { product?: unknown }).product;
    if (product && typeof product === 'object') {
        const category = (product as { category?: unknown }).category;
        if (typeof category === 'string') {
            return category as Recyclable;
        }
    }

    const productId = getPredictionProductId(prediction);
    if (!productId) {
        return null;
    }

    return catalogByProductId.get(productId)?.category ?? null;
}

function fillPredictionProduct(
    prediction: Prediction,
    catalogByProductId: Map<ProductId, Product>,
): Prediction {
    const productId = getPredictionProductId(prediction);
    if (!productId) {
        return prediction;
    }

    const catalogProduct = catalogByProductId.get(productId);
    if (!catalogProduct) {
        return prediction;
    }

    return {
        ...prediction,
        product: catalogProduct,
    };
}

function RecyclableTypes(props: RecyclableTypesProps) {
    const theme = useTheme();
    const [catalogProducts, setCatalogProducts] = useState<Product[]>([]);
    const [loadingCatalog, setLoadingCatalog] = useState(false);
    const [activeFilter, setActiveFilter] = useState<RecyclableListFilter>('all');
    const showDesktopScrollControls = useDesktopScrollControls();

    useEffect(() => {
        if (!props.visible) {
            return;
        }

        let cancelled = false;
        const timeout = setTimeout(() => {
            setLoadingCatalog(true);
            void findProducts()
                .then(products => {
                    if(!cancelled) setCatalogProducts(products ?? []);
                })
                .finally(() => {
                    if(!cancelled) setLoadingCatalog(false);
                });
        }, 0);

        return () => {
            cancelled = true;
            clearTimeout(timeout);
        };
    }, [props.visible]);

    const catalogByProductId = useMemo(() => {
        return new Map(
            catalogProducts.map(product => [product.$id as ProductId, product]),
        );
    }, [catalogProducts]);

    const filteredPredictions = useMemo(() => {
        return props.predictions.filter(prediction => {
            if (!props.selectedCategory) {
                return true;
            }

            return getPredictionCategory(prediction, catalogByProductId) === props.selectedCategory;
        });
    }, [props.predictions, props.selectedCategory, catalogByProductId]);

    useEffect(() => {
        if (!props.visible) {
            return;
        }

        const timeout = setTimeout(() => setActiveFilter('all'), 0);
        return () => clearTimeout(timeout);
    }, [props.visible, props.selectedCategory]);

    const filteredCatalogProducts = useMemo(() => {
        if (!props.selectedCategory) {
            return catalogProducts;
        }

        return catalogProducts.filter(product => product.category === props.selectedCategory);
    }, [catalogProducts, props.selectedCategory]);

    const detectedProducts = useMemo(() => {
        const grouped = new Map<string, {
            prediction: Prediction,
            count: number,
        }>();

        filteredPredictions.forEach((prediction) => {
            const productId = getPredictionProductId(prediction);
            if (!productId) {
                return;
            }

            const current = grouped.get(productId);
            if (current) {
                current.count = current.count + 1;
            } else {
                grouped.set(productId, {
                    prediction: fillPredictionProduct(prediction, catalogByProductId),
                    count: 1,
                });
            }
        });

        return Array.from(grouped.values())
            .sort((a, b) => b.count - a.count);
    }, [filteredPredictions, catalogByProductId]);

    const detectionMapByProductId = useMemo(() => {
        return new Map(
            detectedProducts.map(item => [item.prediction.product.$id as ProductId, item]),
        );
    }, [detectedProducts]);

    const discoveredSet = useMemo(() => new Set(props.discoveredProductIds), [props.discoveredProductIds]);
    const recentSet = useMemo(() => new Set(props.recentlyDiscoveredProductIds ?? []), [props.recentlyDiscoveredProductIds]);

    const displayItems = useMemo(() => {
        return filteredCatalogProducts
            .map(product => {
                const productId = product.$id as ProductId;
                const detected = detectionMapByProductId.get(productId);
                const count = detected?.count ?? 0;
                const discovered = discoveredSet.has(productId);
                const recentlyDiscovered = recentSet.has(productId);
                return {
                    productId,
                    prediction: detected?.prediction ?? createPredictionFromProduct(product),
                    count,
                    inCurrentImage: count > 0,
                    discoveredBefore: discovered && !recentlyDiscovered,
                    isDiscovered: discovered || recentlyDiscovered || count > 0,
                };
            })
            .sort((a, b) => {
                const byCurrent = Number(b.inCurrentImage) - Number(a.inCurrentImage);
                if (byCurrent !== 0) {
                    return byCurrent;
                }

                const byCount = b.count - a.count;
                if (byCount !== 0) {
                    return byCount;
                }

                return a.prediction.product.name.localeCompare(b.prediction.product.name);
            });
    }, [filteredCatalogProducts, detectionMapByProductId, discoveredSet, recentSet]);

    const visibleItems = useMemo(() => {
        if (activeFilter === 'detected') {
            return displayItems.filter(item => item.inCurrentImage);
        }

        if (activeFilter === 'discovered') {
            return displayItems.filter(item => item.isDiscovered);
        }

        return displayItems;
    }, [displayItems, activeFilter]);

    const totalProductsInCategory = filteredCatalogProducts.length;
    const discoveredProductsInCategory = useMemo(() => displayItems
        .filter(item => item.isDiscovered)
        .length, [displayItems]);

    const filterChipColors = useMemo(() => ({
        color: customColors.withOpacity(0.2, theme.colors.secondary),
        onColor: theme.colors.secondary,
    } as ColorPair), [theme.colors.secondary]);

    const filterChipSelectedColors = useMemo(() => ({
        color: theme.colors.secondary,
        onColor: theme.colors.onSecondary,
    } as ColorPair), [theme.colors.secondary, theme.colors.onSecondary]);

    return (
        <Overlay
            visible={props.visible}
            setVisible={props.setVisible}
            dismissable={true}
            title={i18n.t('assistant.catalog.title')}
        >
            <View style={{gap: spacing.NORMAL}}>
                <View style={{gap: spacing.SMALL}}>
                    <CustomText fontFamily={fontFamily.KANIT} variant={'titleLarge'} bold
                                color={theme.colors.onBackground}>
                        {
                            props.selectedCategory
                        }
                    </CustomText>
                    <CustomText variant={'bodyMedium'} color={theme.colors.onBackground}>{i18n.t('assistant.catalog.selectHint')}</CustomText>
                </View>
                <Divider/>
                <HorizontalView>
                    {
                        props.predictions?.length ? (
                            <CustomChip
                                colorMode={ColorMode.SECONDARY}
                                selected={activeFilter === 'detected'}
                                showSelectedCheck={false}
                                customColors={{
                                    unselected: filterChipColors,
                                    selected: filterChipSelectedColors,
                                }}
                                onPress={() => {
                                    setActiveFilter(current => current === 'detected' ? 'all' : 'detected');
                                }}
                            >
                                {i18n.t('assistant.catalog.analyzedChip')}
                            </CustomChip>
                        ) : null
                    }
                    <CustomChip
                        colorMode={ColorMode.SECONDARY}
                        selected={activeFilter === 'discovered'}
                        showSelectedCheck={false}
                        customColors={{
                            unselected: filterChipColors,
                            selected: filterChipSelectedColors,
                        }}
                        onPress={() => {
                            setActiveFilter(current => current === 'discovered' ? 'all' : 'discovered');
                        }}
                    >
                        {i18n.t('assistant.catalog.discoveredChip')}
                    </CustomChip>
                </HorizontalView>
                <ScrollView
                    style={{height: size.CUSTOM(400)}}
                    contentContainerStyle={{gap: spacing.SMALL}}
                    showsVerticalScrollIndicator={showDesktopScrollControls}
                >
                    {
                        loadingCatalog ? (
                            <View style={{alignItems: 'center'}}>
                                <ActivityIndicator/>
                                <CustomText
                                    variant={'labelMedium'}
                                    color={theme.colors.onBackground}
                                >
                                    {i18n.t('assistant.catalog.loading')}
                                </CustomText>
                            </View>
                        ) : visibleItems.length ? (
                            visibleItems.map(({productId, prediction, count, inCurrentImage, discoveredBefore}) => (
                                <RecyclableItem
                                    key={productId}
                                    title={prediction.product.name}
                                    category={prediction.product.category}
                                    count={count}
                                    inCurrentImage={inCurrentImage}
                                    discoveredBefore={discoveredBefore}
                                    recyclability={prediction.product.recyclability}
                                    onPress={() => props.onSelectPrediction(prediction)}
                                />
                            ))
                        ) : (
                            <CustomText variant={'bodyMedium'} color={theme.colors.onBackground}>
                                {
                                    activeFilter === 'detected'
                                        ? i18n.t('assistant.catalog.emptyDetected')
                                        : activeFilter === 'discovered'
                                            ? i18n.t('assistant.catalog.emptyDiscovered')
                                            : i18n.t('assistant.catalog.emptyAll')
                                }
                            </CustomText>
                        )
                    }
                </ScrollView>
                <View style={{alignItems: 'stretch', gap: spacing.SMALL}}>
                    <Divider/>
                    <HorizontalView>
                        <Icon
                            size={iconSize.SMALL_EXTRA}
                            source={'camera'}
                            color={theme.colors.primary}
                        />
                        <CustomText variant={'labelMedium'} color={theme.colors.onBackground}>
                            {i18n.t('assistant.catalog.discoveredCountPrefix')}
                            <CustomText
                                variant={'labelMedium'}
                                bolder
                                color={theme.colors.onBackground}
                            >
                                {` ${discoveredProductsInCategory}`}
                            </CustomText> {i18n.t('assistant.catalog.discoveredCountMiddle')}
                            <CustomText variant={'labelMedium'} bolder color={theme.colors.onBackground}>
                                {` ${totalProductsInCategory}`}
                            </CustomText>
                        </CustomText>
                        <EmptyView parentStyle={{flex: 1}}/>
                    </HorizontalView>
                </View>
                <Button
                    mode={'contained-tonal'}
                    onPress={() => props.setVisible(false)}
                >
                    {i18n.t('assistant.catalog.exit')}
                </Button>
            </View>
        </Overlay>
    )
}

interface RecyclableItemProps {
    title: string,
    category: Recyclable,
    count: number,
    inCurrentImage: boolean,
    discoveredBefore: boolean,
    recyclability: RecyclableType,
    onPress: () => void
}

function RecyclableItem(props: RecyclableItemProps) {
    const theme = useTheme();
    const hasCameraIcon = props.discoveredBefore || props.inCurrentImage;
    const titleColor = props.inCurrentImage
        ? theme.colors.onTertiary
        : theme.colors.onSurface;
    const subtitleColor = props.inCurrentImage
        ? theme.colors.onTertiary
        : theme.colors.primary;

    const styles = useMemo(() => StyleSheet.create({
        layout: {
            padding: spacing.NORMAL,
            borderWidth: 1,
            borderRadius: borderRadius.NORMAL,
            borderColor: customColors.withOpacity(0.3, theme.colors.onSurfaceVariant),
            backgroundColor: props.inCurrentImage
                ? theme.colors.tertiary
                : theme.colors.surface
            ,
            flexDirection: 'row',
            alignItems: 'center',
        }
    }), [props.inCurrentImage, theme.colors.onSurfaceVariant, theme.colors.tertiary, theme.colors.surface])

    const recyclable = {
        color: customColors.teal,
        onColor: customColors.onTeal
    } as ColorPair

    const notRecyclable = {
        color: theme.colors.errorContainer,
        onColor: theme.colors.onErrorContainer
    } as ColorPair

    const depends = {
        color: customColors.amber,
        onColor: customColors.onAmber
    } as ColorPair

    const compostable = {
        color: customColors.dullBrown,
        onColor: customColors.onDullBrown
    } as ColorPair

    return (
        <TouchableRipple onPress={props.onPress}>
            <View style={styles.layout}>
                <View style={{flex: 1}}>
                    <HorizontalView>
                        {
                            hasCameraIcon ? (
                                <Icon
                                    size={iconSize.SMALL_EXTRA}
                                    source={'camera'}
                                    color={titleColor}
                                />
                            ) : null
                        }
                        <CustomText
                            variant={'titleSmall'}
                            bold
                            color={titleColor}
                        >
                            {props.title}
                        </CustomText>
                    </HorizontalView>
                    <CustomText variant={'labelSmall'} color={subtitleColor}>
                        {`${props.category}${props.discoveredBefore ? ' | ' : ''}`}
                        <CustomText
                            variant={'labelSmall'}
                            bold
                            color={subtitleColor}
                        >
                            {props.discoveredBefore ? i18n.t('assistant.catalog.discoveredLabel') : ''}
                        </CustomText>
                    </CustomText>
                </View>
                <View style={{
                    padding: spacing.SMALL,
                    borderRadius: borderRadius.FULL,
                    backgroundColor: props.recyclability === RecyclableType.RECYCLABLE
                        ? recyclable.color
                        : props.recyclability === RecyclableType.NOT_RECYCLABLE
                            ? notRecyclable.color
                            : props.recyclability === RecyclableType.COMPOSTABLE
                                ? compostable.color
                                : depends.color
                }}>
                    <Icon size={iconSize.SMALL_EXTRA} source={
                        props.recyclability === RecyclableType.RECYCLABLE ? 'recycle'
                            : props.recyclability === RecyclableType.NOT_RECYCLABLE ? 'close'
                                : props.recyclability === RecyclableType.COMPOSTABLE ? 'sprout'
                                    : 'help-rhombus'
                    }
                          color={props.recyclability === RecyclableType.RECYCLABLE
                              ? recyclable.onColor
                              : props.recyclability === RecyclableType.NOT_RECYCLABLE
                                  ? notRecyclable.onColor
                                  : props.recyclability === RecyclableType.COMPOSTABLE
                                      ? compostable.onColor
                                      : depends.onColor
                          }
                    />
                </View>
            </View>
        </TouchableRipple>
    )
}

function parseRecyclingStep(value: unknown): RecyclingStep | null {
    let source = value;

    if (typeof source === 'string') {
        try {
            source = JSON.parse(source);
        } catch {
            return null;
        }
    }

    if (!source || typeof source !== 'object') {
        return null;
    }

    const candidate = source as Partial<RecyclingStep>;
    const step = Number(candidate.step);
    const title = typeof candidate.title === 'string' ? candidate.title : '';
    const emojies = Array.isArray(candidate.emojies)
        ? candidate.emojies.filter((emoji): emoji is string => typeof emoji === 'string')
        : [];
    const description = Array.isArray(candidate.description)
        ? candidate.description.filter((line): line is string => typeof line === 'string')
        : [];

    if (!Number.isFinite(step) || !title.length) {
        return null;
    }

    return {
        step,
        title,
        emojies,
        description,
    };
}

function parseRecyclingSteps(value: unknown): RecyclingStep[] {
    if (!Array.isArray(value)) {
        return [];
    }

    return value
        .map(parseRecyclingStep)
        .filter((step): step is RecyclingStep => !!step);
}

enum SheetState {
    HIDDEN, VISIBLE
}

// Hide after user tried to drag the modal below 25% of the size
const HIDE_AFTER_PERCENTAGE = 0.70;
const SLIDE_CONFIG: WithSpringConfig = {duration: 800, dampingRatio: 0.9, overshootClamping: true};

interface PredictionDetailsSheetProps {
    availableHeight: number,
    item?: Prediction,
    imageSource?: RemoteImageSource,
    imageSize?: {width : number, height : number},
    selectedBoxIndex?: number,
    isNewProduct?: boolean,
    hasNextDetectedPrediction?: boolean,
    onNextDetectedPrediction?: () => void,
    visible: boolean,
    setVisible: (visible: boolean) => void
}

export function PredictionDetailsSheet(props: PredictionDetailsSheetProps) {
    const theme = useTheme();
    const [grabHeight, setGrabHeight] = useState(0);
    const [footerHeight, setFooterHeight] = useState(0);
    const maxSheetHeight = Math.max(0, props.availableHeight - spacing.LONG);
    const styles = useMemo(() => StyleSheet.create({
        modal: {
            zIndex: 1000,
            position: "absolute",
            boxSizing: "border-box",
            alignItems: 'stretch',
            top: size.FULL,
            width: size.FULL,
            alignSelf : 'center',
            paddingBottom: 0,
            overflow: 'hidden',
            backgroundColor: theme.colors.elevation.level1,
            borderTopLeftRadius: borderRadius.BIG,
            borderTopRightRadius: borderRadius.BIG,
        },
        grab: {
            flexShrink: 0,
            paddingVertical: spacing.NORMAL,
            alignItems: 'center',
            backgroundColor: theme.colors.tertiaryContainer,
            borderTopLeftRadius: borderRadius.BIG,
            borderTopRightRadius: borderRadius.BIG,
            cursor: 'grab' as any,
            touchAction: 'none' as any,
        },
        handle: {
            width: size.BIG,
            height: size.CUSTOM(5),
            borderRadius: borderRadius.NORMAL,
            backgroundColor: customColors.withOpacity(0.7, theme.colors.onTertiaryContainer),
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
        image: {
            borderRadius: borderRadius.SMALL,
            borderWidth: borderWidth.SMALL,
            borderColor: theme.colors.onTertiaryContainer,
            height: size.FULL,
            width: size.CUSTOM(125)
        },
        header: {
            flexShrink: 0,
            height: Math.max(0, size.CUSTOM(150) - grabHeight),
            backgroundColor: theme.colors.tertiaryContainer,
            paddingHorizontal: spacing.NORMAL,
            paddingBottom: spacing.NORMAL,
            alignItems: 'stretch'
        },
        bodyScroll: {
            flexGrow: 0,
            flexShrink: 1,
            minHeight: 0,
            maxHeight: Math.max(0, maxSheetHeight - size.CUSTOM(150) - footerHeight),
        },
        footer: {
            flexShrink: 0,
            padding: spacing.NORMAL,
            paddingTop: spacing.NORMAL + spacing.SMALL,
        }
    }), [theme.colors.elevation.level1, theme.colors.tertiaryContainer, theme.colors.onTertiaryContainer, grabHeight, footerHeight, maxSheetHeight]);
    const router = useRouter();

    const heightOffset = useSharedValue(0);
    const dragStart = useSharedValue(0);

    const cropKey = `${props.item?.$id ?? 'none'}-${props.selectedBoxIndex ?? 'default'}-${props.imageSource?.uri ?? 'none'}`;
    const [croppedImage, setCroppedImage] = useState<{key : string, uri? : string}>();
    const croppedImageUri = croppedImage?.key === cropKey ? croppedImage.uri : undefined;

    const animatedSlide = useAnimatedStyle(() => ({
            transform: [{translateY: -Math.max(0, Math.min(heightOffset.value, maxSheetHeight))}],
        }
    ), [maxSheetHeight]);

    const [height, setHeight] = useState(0);

    const globalWidth = useMemo(() => actionByPlatform(
        () => size.FULL,
        () => size.CUSTOM(appWidth.tablet)
    ), []);

    const captureHeight = useCallback((ev: LayoutChangeEvent) => {
        const modalHeight = ev.nativeEvent.layout.height;
        setHeight(modalHeight);
    }, []);

    const moveSheet = useCallback((state: SheetState) => {
        let nextValue;
        switch (state) {
            case SheetState.HIDDEN:
                nextValue = 0;
                break;
            case SheetState.VISIBLE:
                nextValue = height;
                break;
        }
        heightOffset.set(withSpring(nextValue, SLIDE_CONFIG, (finished) => {
            if (!finished || state !== SheetState.HIDDEN) {
                return;
            }

            scheduleOnRN(props.setVisible, false)
        }));
    }, [height, heightOffset, props.setVisible]);

    const panHandler = useMemo(() => Gesture.Pan()
        .onBegin(() => {
            dragStart.set(heightOffset.get());
        })
        .onUpdate((event) => {
            if (!height) {
                return;
            }
            heightOffset.set(Math.max(0, Math.min(height, dragStart.get() - event.translationY)));
        })
        .onFinalize(() => {
            if (!height) {
                return;
            }
            const percentage = heightOffset.get() / height;
            scheduleOnRN(
                moveSheet,
                percentage < HIDE_AFTER_PERCENTAGE ? SheetState.HIDDEN : SheetState.VISIBLE,
            );
        }), [height, heightOffset, dragStart, moveSheet]);

    const onPressMap = useCallback(() => {
        router.push({
                pathname: routes.MAP,
                params: {
                    filterTypes: JSON.stringify([MapDataType.ECOPUNTOS, MapDataType.TRUCK_ZONES])
                } as MapViewerQueryParams
            }
        );
    }, [router]);

    useEffect(() => {
        if (Platform.OS !== 'android') {
            return;
        }
        const subscription = BackHandler.addEventListener(
            'hardwareBackPress', () => {
                // Intercept back button to hide details
                moveSheet(SheetState.HIDDEN);
                return true;
            });
        return () => subscription.remove();
    }, [moveSheet]);

    useEffect(() => {
        if (props.visible && !height) {
            return;
        }
        if (props.visible) {
            moveSheet(SheetState.VISIBLE);
        } else {
            moveSheet(SheetState.HIDDEN);
        }
    }, [props.visible, height, moveSheet])

    useEffect(() => {
        let cancelled = false;

        const box = props.item
            ? getSelectedOrFirstBoundingBox(props.item, props.selectedBoxIndex)
            : null;
        if (!box || !props.imageSource || !props.imageSize) {
            return;
        }

        const originX = Math.max(0, Math.min(
            props.imageSize.width - 1,
            box.centerX - (box.width / 2),
        ));
        const originY = Math.max(0, Math.min(
            props.imageSize.height - 1,
            box.centerY - (box.height / 2),
        ));
        const width = Math.max(1, Math.min(box.width, props.imageSize.width - originX));
        const height = Math.max(1, Math.min(box.height, props.imageSize.height - originY));

        prepareImageForManipulation(props.imageSource)
            .then(imageUri => ImageManipulator
                .manipulate(imageUri)
                .crop({originX, originY, width, height})
                .renderAsync()
            )
            .then(result => result.saveAsync())
            .then(saved => {
                if (!cancelled) {
                    setCroppedImage({key: cropKey, uri: saved.uri});
                }
            })
            .catch(() => {
                if (!cancelled) {
                    setCroppedImage({key: cropKey});
                }
            });

        return () => {
            cancelled = true;
        };
    }, [cropKey, props.imageSize, props.imageSource, props.item, props.selectedBoxIndex]);

    const processSteps = useMemo(() => parseRecyclingSteps(props.item?.product.recyclingProcess?.steps), [props.item?.product.recyclingProcess?.steps]);

    if (!props.item) {
        return null;
    }

    const product = props.item.product;

    const recyclable = {
        color: customColors.teal,
        onColor: customColors.onTeal
    } as ColorPair;

    const notRecyclable = {
        color: theme.colors.errorContainer,
        onColor: theme.colors.onErrorContainer
    } as ColorPair;

    const depends = {
        color: customColors.amber,
        onColor: customColors.onAmber
    } as ColorPair;

    const compostable = {
        color: customColors.dullBrown,
        onColor: customColors.onDullBrown
    } as ColorPair;

    const recyclabilityStyle = product.recyclability === RecyclableType.RECYCLABLE
        ? {icon: 'recycle', color: recyclable.color, onColor: recyclable.onColor}
        : product.recyclability === RecyclableType.NOT_RECYCLABLE
            ? {icon: 'close', color: notRecyclable.color, onColor: notRecyclable.onColor}
            : product.recyclability === RecyclableType.COMPOSTABLE
                ? {icon: 'sprout', color: compostable.color, onColor: compostable.onColor}
                : {icon: 'help-rhombus', color: depends.color, onColor: depends.onColor};

    return (
        <Animated.View
            style={[styles.modal, animatedSlide, styles.shadow, {opacity: height ? 1 : 0}, {maxWidth : globalWidth, maxHeight: maxSheetHeight}]}
            onLayout={captureHeight}
        >
            <GestureDetector gesture={panHandler}>
                <View
                    style={styles.grab}
                    onLayout={event => setGrabHeight(event.nativeEvent.layout.height)}
                >
                    <EmptyView parentStyle={styles.handle} class="handle"/>
                </View>
            </GestureDetector>
            <View style={styles.header}>
                    <HorizontalView style={{alignItems: 'stretch', flex: 1}}>
                        <View style={{flex: 1}}>
                            <IconButton
                                style={{marginTop: -spacing.SMALL}}
                                icon={'close'}
                                size={iconSize.SMALL}
                                containerColor={theme.colors.onTertiaryContainer}
                                iconColor={theme.colors.tertiaryContainer}
                                onPress={() => moveSheet(SheetState.HIDDEN)}
                            />
                            <EmptyView parentStyle={{flex: 1}}/>
                            <CustomText
                                variant={'titleSmall'}
                                fontFamily={fontFamily.KANIT}
                                color={theme.colors.onTertiaryContainer}
                            >
                                {product.category}
                            </CustomText>
                            <HorizontalView style={{gap : spacing.SMALL}}>
                                <CustomText
                                    variant={'titleLarge'}
                                    bold
                                    textAlign={'left'}
                                    fontFamily={fontFamily.KANIT}
                                    color={theme.colors.onTertiaryContainer}
                                    style={{flex : 1, textOverflow : 'ellipsis'}}
                                >
                                    {product.name}
                                </CustomText>
                            </HorizontalView>
                        </View>
                        <View style={{alignItems: 'stretch'}}>
                            <RemoteImage
                                key={`${props.item.$id}-${props.selectedBoxIndex ?? 'default'}-${croppedImageUri ?? product.picture}`}
                                source={croppedImageUri ?? product.picture ?? getImage('image-placeholder')}
                                style={styles.image}
                            />
                            <View style={{height: size.BIG, alignItems: 'stretch'}}>
                                <View style={{backgroundColor: theme.colors.primary, width: size.NORMAL}}/>
                            </View>
                        </View>
                    </HorizontalView>
                </View>
            <ScrollView
                style={styles.bodyScroll}
                nestedScrollEnabled
                keyboardShouldPersistTaps={'handled'}
                contentContainerStyle={{paddingHorizontal: spacing.NORMAL, gap: spacing.SMALL, paddingBottom: spacing.NORMAL}}
            >
                <HorizontalView>
                    <HighText
                        text={product.recyclability}
                        color={recyclabilityStyle.color}
                        onColor={recyclabilityStyle.onColor}
                        contrast={true}
                        compact={true}
                        icon={'recycle'}
                        parentStyle={{ flex: 1, marginTop : spacing.SMALL }}
                    />
                    {
                        props.isNewProduct ? (
                            <HighText
                                text={i18n.t('assistant.detail.newBadge')}
                                color={theme.colors.tertiary}
                                onColor={theme.colors.onTertiary}
                                icon={'star'}
                                contrast={true}
                                parentStyle={{marginTop : spacing.SMALL}}
                            />
                        ) : null
                    }
                </HorizontalView>
                <CustomText
                    variant={'bodyMedium'}
                    color={theme.colors.primary}
                    bold
                    style={{marginVertical: spacing.SMALL_EXTRA}}
                >
                    {product.description}
                </CustomText>
                <HorizontalView style={{alignItems: 'stretch', gap : spacing.NORMAL}}>
                    <View style={{flex: 1, gap : spacing.SMALL_EXTRA}}>
                        {
                            product.tips.map((tips, index) => {
                                if(Platform.OS !== 'web' && index > 1) return;
                                return (
                                    <CustomText
                                        key={index}
                                        variant={'bodyMedium'}
                                        color={theme.colors.onSurface}
                                    >
                                        {tips}
                                    </CustomText>
                                );
                            })
                        }
                    </View>
                    <View style={{gap: spacing.SMALL}}>
                    </View>
                </HorizontalView>
                <View style={{gap : spacing.SMALL_EXTRA}}>
                    {
                        product.impact.map((impact, index) => {
                            if(Platform.OS !== 'web' && index > 1) return;
                            return (
                                <CustomText key={index} variant={'bodyMedium'} color={theme.colors.onSurface}>
                                    {impact}
                                </CustomText>
                            );
                        })
                    }
                </View>
                <Divider style={{marginVertical: spacing.SMALL}}/>
                {
                    processSteps.length ? (
                        <>
                            <HorizontalView>
                                <CustomText variant="titleSmall" textAlign='left' bold style={{ flex: 1 }}>
                                    {i18n.t('assistant.detail.process')}
                                </CustomText>
                                <HighText
                                    icon={getIconForRecyclable(product.category)}
                                    compact
                                    color={theme.colors.secondary}
                                    text={product.category}
                                />
                            </HorizontalView>
                            <View style={{
                                backgroundColor: theme.colors.surfaceVariant,
                                borderRadius: borderRadius.NORMAL,
                                padding: spacing.NORMAL
                            }}>
                                <Carousel
                                    style={{
                                        backgroundColor: theme.colors.surfaceVariant,
                                        borderRadius: borderRadius.NORMAL
                                    }}
                                    items={processSteps}
                                    renderItem={step => <ProcessStep item={step}/>}
                                    idProvider={step => `${product.$id}-${step.title}`}
                                />
                            </View>
                        </>
                    ) : null
                }
            </ScrollView>
            <HorizontalView
                style={styles.footer}
                onLayout={event => setFooterHeight(event.nativeEvent.layout.height)}
            >
                <Button
                    mode={'contained-tonal'}
                    onPress={() => moveSheet(SheetState.HIDDEN)}
                    style={{flex: 1}}
                >
                    {i18n.t('assistant.detail.exit')}
                </Button>
                {
                    props.item.product.recyclability === RecyclableType.RECYCLABLE ? (
                        <Button
                            mode={'contained'}
                            onPress={onPressMap} icon={'map'} style={{flex: 1}}
                        >
                            {i18n.t('assistant.detail.ecopuntos')}
                        </Button>
                    ) : null
                }
                {
                    props.hasNextDetectedPrediction ? (
                        <Button
                            mode={'contained-tonal'}
                            onPress={props.onNextDetectedPrediction}
                            icon={'arrow-right'}
                        >
                            {i18n.t('assistant.detail.next')}
                        </Button>
                    ) : null
                }
            </HorizontalView>
        </Animated.View>
    )
}

function ProcessStep(props: { item: RecyclingStep }) {
    const theme = useTheme();
    const styles = useMemo(() => StyleSheet.create({
        layout: {
            borderRadius: borderRadius.NORMAL,
            backgroundColor: theme.colors.surfaceVariant,
            gap: spacing.SMALL
        }
    }), [theme.colors.surfaceVariant])

    return (
        <View style={styles.layout}>
            <HorizontalView>
                <CustomText bolder color={theme.colors.onSurfaceVariant} variant={'titleMedium'}>
                    {props.item.step}
                </CustomText>
                <CustomDivider vertical={true} style={{alignSelf: 'stretch'}} color={theme.colors.secondary}/>
                <CustomText
                    variant={'titleMedium'}
                    bold
                    fontFamily={fontFamily.KANIT}
                    color={theme.colors.onSurfaceVariant}
                >
                    {props.item.title}
                </CustomText>
                <EmptyView parentStyle={{flex: 1}}/>
                {props.item.emojies.map(
                    (emoji: string) => (
                        <CustomText
                            key={emoji}
                            color={theme.colors.onSurfaceVariant}
                        >
                            {emoji}
                        </CustomText>
                    ))
                }
            </HorizontalView>
            <Divider/>
            <ScrollView
                style={{maxHeight : size.CUSTOM(100)}}
                showsVerticalScrollIndicator={Platform.OS === 'web'}
            >
                {props.item.description.map((line: string, index: number) => (
                    <CustomText
                        key={`${props.item.step}-${index}`}
                        variant={'bodySmall'}
                        color={theme.colors.onSurfaceVariant}
                    >
                        {line}
                    </CustomText>
                ))}
            </ScrollView>
        </View>
    )
}