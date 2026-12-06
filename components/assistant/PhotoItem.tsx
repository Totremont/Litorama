import { ReactElement, useCallback, useEffect, useMemo, useState } from "react";
import { Button, Card, Divider, Icon, IconButton, Portal, useTheme } from "react-native-paper";
import { Platform, StyleSheet, View } from "react-native";
import { borderRadius, iconSize, size, spacing } from "@/utils/react";
import { findPhotoFileSource, removePhoto } from "@/services/data-service";
import { RemoteImageSource, UserPhoto } from "@/utils/types/database";
import { formatDateTime } from "@/utils/times";
import { withRetry } from "@/utils/resources";
import RemoteImage from "@/components/shared/RemoteImage";
import Overlay from "@/components/shared/Overlay";
import { InformationAlert, InformationAlertType } from "@/components/shared/InformationAlert";
import CustomText from "@/components/shared/CustomText";
import HorizontalView from "@/components/shared/HorizontalView";
import EmptyView from "@/components/shared/EmptyView";
import i18n from "@/i18n";
import BadgeList from "../shared/BadgeList";
import { getIconForPrediction } from "@/services/assistant-service";

export interface PhotoItemProps {
    item: UserPhoto,
    onClick: (photo: UserPhoto) => void,
    onRemoved?: (photoId: string) => void,
}

const styles = StyleSheet.create({
    root: {
        marginRight: spacing.NORMAL,
        marginBottom : Platform.OS === 'web' ? spacing.SMALL : 0,
        minHeight: size.CUSTOM(440),
        maxHeight: size.CUSTOM(440),
    },
    container: {
        minWidth: size.CUSTOM(300),
        maxWidth: size.CUSTOM(300),
        flex : 1,
        borderRadius: borderRadius.NORMAL,
        gap: spacing.NORMAL,
    },
    cover: {
        borderTopLeftRadius: borderRadius.NORMAL,
        borderTopRightRadius: borderRadius.NORMAL,
        width: size.FULL,
        minHeight: size.CUSTOM(210),
        maxHeight: size.CUSTOM(210)
    },
    content: {
        flex: 1, 
        alignItems: 'stretch',
        gap : spacing.NORMAL
    },
    predictions: {
        flexDirection: 'row', 
        gap: spacing.SMALL, 
        alignItems: 'center'
    },
    body: {
        gap: spacing.SMALL,
        alignItems: 'stretch',
    },
    footer : {
        gap: spacing.SMALL_EXTRA, 
        alignItems: 'stretch', 
        paddingHorizontal: spacing.SMALL,
        marginBottom : spacing.SMALL 
    }
});

export default function PhotoItem(props: PhotoItemProps): ReactElement {
    const theme = useTheme();
    const { item, onClick, onRemoved } = props;

    const date = useMemo(
        () => formatDateTime({ date: item.date, withDay: false, withTime: false }),
        [item.date],
    );

    const [loadedImage, setLoadedImage] = useState<{
        fileId: string,
        source: RemoteImageSource,
    }>();

    const imageSource = loadedImage?.fileId === item.fileId
        ? loadedImage.source
        : undefined;

    const [confirmationPhotoId, setConfirmationPhotoId] = useState<string>();

    const confirmationVisible = confirmationPhotoId === item.$id;

    const [alert, setAlert] = useState<{
        photoId: string,
        message: string,
        isError: boolean,
        icon?: string,
    }>();

    const [deleting, setDeleting] = useState(false);

    const alertVisible = alert?.photoId === item.$id;

    const title = useMemo(() => {
        const uniqueNames = Array.from(
            new Set(item.predictions.map(p => p.product.name).filter(Boolean)),
        );
        if (!uniqueNames.length) {
            return i18n.t('home.photos.item.analyzedTitle');
        }
        if (uniqueNames.length === 1) {
            return uniqueNames[0];
        }
        return i18n.t('home.photos.item.multipleProductsTitle');
    }, [item.predictions]);

    const onRemove = useCallback(async () => {
        setDeleting(true);
        const removed = await removePhoto(item.$id, item.fileId);
        const succeeded = !!removed;
        // On success the element is removed; only errors need a message.
        if (!succeeded) {
            setAlert({
                photoId: item.$id,
                message: i18n.t('home.photos.item.removeError'),
                isError: true,
                icon: 'information',
            });
        }
        setConfirmationPhotoId(undefined);
        setDeleting(false);
        if (succeeded) {
            onRemoved?.(item.$id);
        }
    }, [item.$id, item.fileId, onRemoved]);

    useEffect(() => {
        let cancelled = false;
        withRetry(
            () => findPhotoFileSource(item.fileId),
            null
        ).then(source => {
            if (!cancelled && source) {
                setLoadedImage({ fileId: item.fileId, source });
            }
        });
        return () => {
            cancelled = true;
        };
    }, [item.fileId, item.$id]);

    return (
        <Card
            mode='contained'
            style={styles.root}
            contentStyle={styles.container}
        >
            <RemoteImage
                style={styles.cover}
                source={imageSource}
                fadeInMs={1000}
                recyclingKey={item.$id}
            />
            <Card.Content style={styles.content}>
                <BadgeList
                    names={item.predictions.map(p => p.product.name)}
                    color={theme.colors.primary}
                    icons={item.predictions.map(p => getIconForPrediction(p))}
                />
                <View style={styles.body}>
                    <CustomText variant={'titleMedium'} bold color={theme.colors.onSurfaceVariant}>{title}</CustomText>
                    <HorizontalView>
                        <Icon size={iconSize.SMALL_EXTRA} source={'calendar'} />
                        <CustomText variant={'bodySmall'} color={theme.colors.onSurfaceVariant}>{date}</CustomText>
                    </HorizontalView>
                </View>
                {
                    item.predictions.length > 1 ? (
                        <CustomText variant={'labelMedium'} color={theme.colors.onSurfaceVariant}>
                            {i18n.t('home.photos.item.detectedPrefixPlural')} <CustomText variant={'labelMedium'} bolder color={theme.colors.onSurfaceVariant}>{item.predictions.length}</CustomText> {i18n.t('home.photos.item.detectedSuffixPlural')}
                        </CustomText>
                    ) : <CustomText variant={'labelMedium'} color={theme.colors.onSurfaceVariant}>
                        {i18n.t('home.photos.item.detectedPrefixSingular')} <CustomText variant={'labelMedium'} bolder color={theme.colors.onSurfaceVariant}>1</CustomText> {i18n.t('home.photos.item.detectedSuffixSingular')}
                    </CustomText>
                }
            </Card.Content>
            <View style={styles.footer}>
                <Divider />
                <HorizontalView>
                    <Button
                        mode={'contained-tonal'}
                        style={{ marginLeft: spacing.SMALL }}
                        onPress={() => onClick(item)}
                    >
                        {i18n.t('home.photos.item.details')}
                    </Button>
                    <EmptyView parentStyle={{ flex: 1 }} />
                    <IconButton
                        containerColor={theme.colors.errorContainer}
                        iconColor={theme.colors.onErrorContainer}
                        icon={'delete'}
                        size={size.NORMAL}
                        onPress={() => setConfirmationPhotoId(item.$id)}
                    />
                </HorizontalView>
            </View>
            <Portal>
                <Overlay
                    visible={confirmationVisible}
                    setVisible={visible => setConfirmationPhotoId(visible ? item.$id : undefined)}
                    dismissable={!deleting}
                    title={i18n.t('home.photos.item.removeTitle')}
                    desc={i18n.t('home.photos.item.removeDesc')}
                    onConfirmText={i18n.t('home.photos.item.removeConfirm')}
                    onConfirm={onRemove}
                    confirmColors={{ color: theme.colors.errorContainer, onColor: theme.colors.onErrorContainer }}
                    confirmMode={'contained'}
                    confirmDisabled={deleting}
                    onCancel={() => setConfirmationPhotoId(undefined)}
                    onCancelText={i18n.t('common.actions.cancel')}
                />
                <InformationAlert
                    visible={alertVisible}
                    setVisible={visible => {
                        if (!visible) setAlert(undefined);
                    }}
                    message={alert?.message ?? ''}
                    type={alert?.isError ? InformationAlertType.ERROR : InformationAlertType.SUCCESS}
                    iconSrc={alert?.icon}
                />
            </Portal>
        </Card>
    )
}