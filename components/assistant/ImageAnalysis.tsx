import {View, StyleSheet, useWindowDimensions} from "react-native";
import React, {useMemo, useState} from "react";
import {borderRadius, borderWidth, customColors, iconSize, size, spacing, useExtendedTheme} from "@/utils/react";
import {useTheme, TouchableRipple, Avatar, IconButton, Modal, Portal} from "react-native-paper";
import {Image} from 'expo-image';
import i18n from "@/i18n";
import RemoteImage from "@/components/shared/RemoteImage";
import {Prediction, UserPhoto} from "@/utils/types/database";
import {getImage, getScreenHeight} from "@/utils/resources";
import {
    getColorForPrediction,
    isValidBoundingBox,
    ValidBoundingBox,
} from "@/services/assistant-service";
import CustomText from "@/components/shared/CustomText";
import {TemporalImage} from "@/utils/types/shared-types";
import HorizontalView from "@/components/shared/HorizontalView";


export interface ImageDetectionProps {
    image? : UserPhoto | TemporalImage,
    predictions? : Prediction[],
    onClickPrediction : (prediction : Prediction, boxIndex?: number) => void,
    maximized : boolean,
    onMaximizedChange : (value : boolean) => void,
}

type ScaledBoundingBox = {
    box : ValidBoundingBox,
    boxIndex : number,
}

type ScaledPrediction = {
    prediction : Prediction,
    boxes : ScaledBoundingBox[],
}

type ScaledLayout = {
    predictions : ScaledPrediction[],
    offsetX : number,
    offsetY : number,
}

export function scalePredictions(
    image : {width : number, height : number},
    predictions : Prediction[] | undefined,
    width : number,
    height : number,
    mode : 'cover' | 'contain',
): ScaledLayout {
    if (!width || !height) {
        return {predictions: [], offsetX: 0, offsetY: 0};
    }

    const factor = mode === 'contain'
        ? Math.min(width / image.width, height / image.height)
        : Math.max(width / image.width, height / image.height);

    const scaled = (predictions ?? []).map(prediction => ({
        prediction,
        boxes: (prediction.boxes ?? [])
            .map((box, boxIndex) => {
                if (!isValidBoundingBox(box)) {
                    return null;
                }

                return {
                    box: {
                        width: factor * box.width,
                        height: factor * box.height,
                        centerX: factor * box.centerX,
                        centerY: factor * box.centerY,
                    },
                    boxIndex,
                } as ScaledBoundingBox;
            })
            .filter((item): item is ScaledBoundingBox => !!item),
    }));

    return {
        predictions: scaled,
        offsetX: (width - (image.width * factor)) / 2,
        offsetY: ((height - (image.height * factor)) / 2) - 18,
    };
}

function renderBoundingBoxes(
    layout : ScaledLayout,
    predictions : Prediction[] | undefined,
    onBoxPress : (prediction : Prediction, boxIndex : number) => void,
) {
    return layout.predictions
        .flatMap(({prediction, boxes}, predictionIndex) =>
            boxes.map(({box, boxIndex}, index) => (
                <BoundingBox
                    key={`${prediction.product.$id}-${predictionIndex}-${boxIndex}`}
                    prediction={prediction}
                    box={box}
                    index={index}
                    onClickPrediction={() => {
                        const sourcePrediction = predictions?.[predictionIndex] ?? prediction;
                        onBoxPress(sourcePrediction, boxIndex);
                    }}
                    offsetX={layout.offsetX}
                    offsetY={layout.offsetY}
                />
            ))
        );
}

export default function ImageAnalysis(props : ImageDetectionProps): React.JSX.Element {
    const theme = useTheme();
    const [windowWidth, setWindowWidth] = useState<number>(0);
    const styles = useMemo(() => StyleSheet.create({
        container : {
            borderTopLeftRadius : borderRadius.NORMAL,
            borderTopRightRadius : borderRadius.NORMAL,
            position: 'relative',
            marginHorizontal : -spacing.NORMAL
        },
        image : {
            borderTopLeftRadius : borderRadius.NORMAL,
            borderTopRightRadius : borderRadius.NORMAL,
            width: size.FULL,
            borderStyle : 'dashed',
            borderBottomWidth : borderWidth.SMALL,
            borderTopWidth : borderWidth.SMALL,
            borderColor : theme.colors.outline
        },
        camera : {
            width: size.FULL,
            position: 'relative',
            borderBottomWidth : borderWidth.SMALL,
            borderColor : theme.colors.outline,
            borderStyle : 'dashed',
            justifyContent : 'center'
        },
        cameraIcon : {
            backgroundColor: theme.colors.elevation.level1,
            borderColor: theme.colors.onSurface,
            borderWidth : borderWidth.SMALL,
            borderStyle : 'dashed',
            position : 'absolute',
            bottom : -iconSize.SMALL / 2,
            left : (windowWidth / 2) - iconSize.SMALL / 2,
        },
        placeholder : {
            borderTopLeftRadius : borderRadius.NORMAL,
            borderTopRightRadius : borderRadius.NORMAL,
            minHeight: size.CUSTOM(250),
            maxHeight: size.CUSTOM(250),
            opacity : 0.85,
            width: size.FULL,
        },
        box: {
            borderWidth: borderWidth.NORMAL,
            borderColor : theme.colors.surface,
            backgroundColor : theme.colors.outline,
            opacity : 0.3,
        },
        boxLabel : {
            backgroundColor : theme.colors.surfaceVariant,
            color : theme.colors.onSurfaceVariant,
            paddingHorizontal : spacing.SMALL_EXTRA,
        },
        title : {
            alignSelf : 'stretch',
        },
        expandButton : {
            position : 'absolute',
            top : spacing.SMALL,
            right : spacing.SMALL,
            margin : 0,
            zIndex : 1000,
        }
    }), [theme, windowWidth]);

    const windowHeight = useMemo(() => getScreenHeight() - 300, []);
    const windowDimensions = useWindowDimensions();
    const [modalSize, setModalSize] = useState<{width : number, height : number}>({width: 0, height: 0});

    const imageSource = useMemo(() => {
        if (!props.image) {
            return undefined;
        }

        if ('fileSource' in props.image && props.image.fileSource) {
            return props.image.fileSource;
        }

        if ('uri' in props.image && props.image.uri) {
            return {uri: props.image.uri};
        }

        return undefined;
    }, [props.image]);

    const scaledLayout = useMemo(() => {
        if (!props.image) {
            return {predictions: [] as ScaledPrediction[], offsetX: 0, offsetY: 0};
        }
        return scalePredictions(props.image, props.predictions, windowWidth, windowHeight, 'cover');
    }, [props.image, props.predictions, windowHeight, windowWidth]);

    const modalWidth = modalSize.width || windowDimensions.width;
    const modalHeight = modalSize.height || windowDimensions.height;
    const maximizedLayout = useMemo(() => {
        if (!props.image || !imageSource) {
            return {predictions: [] as ScaledPrediction[], offsetX: 0, offsetY: 0};
        }
        return scalePredictions(props.image, props.predictions, modalWidth, modalHeight, 'contain');
    }, [props.image, imageSource, props.predictions, modalWidth, modalHeight]);

    return (
        <View style={styles.container}>
            {
                props.image && imageSource ? (
                    <RemoteImage
                        key={'image-selected'}
                        style={[styles.image, {height: windowHeight}]}
                        source={imageSource}
                        fadeInMs={150}
                        onLayout={ev => setWindowWidth(ev.nativeEvent.layout.width) }
                    />
                ) : (
                    <Image
                        key={'image-placeholder'}
                        style={styles.placeholder}
                        contentFit={'contain'}
                        source={getImage('photo-gif')}
                        transition={150}
                        onLayout={ev => setWindowWidth(ev.nativeEvent.layout.width) }
                    />
                )
            }
            <HorizontalView style={styles.camera}>
                <Avatar.Icon
                    style={styles.cameraIcon}
                    size={iconSize.SMALL}
                    icon="camera"
                    color={theme.colors.secondary}
                />
            </HorizontalView>
            {
                imageSource ? (
                    <IconButton
                        icon={props.maximized ? 'fullscreen-exit' : 'fullscreen'}
                        accessibilityLabel={i18n.t(props.maximized ? 'assistant.home.collapseImage' : 'assistant.home.expandImage')}
                        iconColor={theme.colors.onSurface}
                        containerColor={theme.colors.elevation.level3}
                        style={styles.expandButton}
                        onPress={() => props.onMaximizedChange(!props.maximized)}
                    />
                ) : null
            }
            {renderBoundingBoxes(scaledLayout, props.predictions, props.onClickPrediction)}
            <Portal>
                <Modal
                    visible={props.maximized && !!imageSource}
                    onDismiss={() => props.onMaximizedChange(false)}
                    contentContainerStyle={{flex: 1, backgroundColor: theme.colors.background}}
                >
                    <View
                        style={{flex: 1}}
                        onLayout={ev => setModalSize({
                            width: ev.nativeEvent.layout.width,
                            height: ev.nativeEvent.layout.height,
                        })}
                    >
                        <RemoteImage
                            style={{flex: 1}}
                            source={imageSource}
                            contentFit={'contain'}
                            fadeInMs={150}
                        />
                        <IconButton
                            icon={'fullscreen-exit'}
                            accessibilityLabel={i18n.t('assistant.home.collapseImage')}
                            iconColor={theme.colors.onSurface}
                            containerColor={theme.colors.elevation.level3}
                            style={styles.expandButton}
                            onPress={() => props.onMaximizedChange(false)}
                        />
                        {renderBoundingBoxes(maximizedLayout, props.predictions, (prediction, boxIndex) => {
                            props.onMaximizedChange(false);
                            props.onClickPrediction(prediction, boxIndex);
                        })}
                    </View>
                </Modal>
            </Portal>
        </View>
    )
}

interface BoundingBoxProps {
    prediction : Prediction,
    box : ValidBoundingBox,
    index : number,
    onClickPrediction : () => void,
    offsetX : number,
    offsetY : number,
}
function BoundingBox(props: BoundingBoxProps) {
    const theme = useExtendedTheme();
    const colors = useMemo(() => getColorForPrediction(props.prediction), [props.prediction]);
    const styles = useMemo(() => StyleSheet.create({
        outerbox: {
            width: props.box.width,
            height: props.box.height,
            borderWidth: borderWidth.SMALL,
            borderColor: customColors.black,
        },
        innerbox: {
            backgroundColor: theme.colors.outline,
            opacity: 0.3,
            flex: 1,
        },
        label: {
            backgroundColor: colors.color,
            borderWidth: borderWidth.SMALL,
            borderBottomWidth: 0,
            borderColor: customColors.black,
            paddingHorizontal: spacing.SMALL_EXTRA,
            maxWidth : props.box.width,
            height : size.CUSTOM(18)
        },
        position : {
            left: (props.box.centerX - (props.box.width / 2)) + props.offsetX,
            top: (props.box.centerY - (props.box.height / 2)) + props.offsetY,
            position: 'absolute',
            zIndex: props.index
        },
        ripple: {
            borderRadius: borderRadius.SMALL,
            overflow: 'hidden',
        }
    }), [colors, props.box, props.index, props.offsetX, props.offsetY, theme]);

    return (
        <TouchableRipple
            key={props.index}
            style={[styles.position, styles.ripple]}
            onPress={props.onClickPrediction}
            borderless={false}
            rippleColor={customColors.withOpacity(0.35, colors.color)}
        >
            <View>
                <View style={styles.label}>
                    <CustomText color={colors.onColor} variant={'labelSmall'}>{props.prediction.product.name}</CustomText>
                </View>
                <View style={styles.outerbox}>
                    <View style={styles.innerbox}/>
                </View>
            </View>
        </TouchableRipple>
    )
}