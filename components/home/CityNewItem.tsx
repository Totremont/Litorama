import {ReactElement, useCallback, useEffect, useMemo, useState} from "react";
import {Button, Card, Divider, IconButton, Portal,Icon} from "react-native-paper";
import {Linking, Platform, ScrollView, StyleSheet, View} from "react-native";
import {borderRadius, customColors, fontFamily, iconSize, routes, size, spacing, useExtendedTheme} from "@/utils/react";
import {CityNew, CityNewEvent,} from "@/utils/types/database";
import {formatDateTime} from "@/utils/times";
import Overlay from "@/components/shared/Overlay";
import {MapViewerQueryParams} from "@/app/(tabs)/map";
import {useRouter} from "expo-router";
import Carousel from "@/components/shared/Carousel";
import HorizontalView from "@/components/shared/HorizontalView";
import CustomText from "@/components/shared/CustomText";

import EmptyView from "@/components/shared/EmptyView";
import RemoteImage from "@/components/shared/RemoteImage";
import {ColorState, formatCity, MapDataType, NewCategory} from "@/utils/types/shared-types";
import EmptyResult from "@/components/shared/EmptyResult";
import i18n from "@/i18n";
import CustomDivider from "../shared/CustomDivider";
import BadgeList from "../shared/BadgeList";
import {getImage} from "@/utils/resources";

export interface NewItemProps {
    item: CityNew,
    onClick: (item: CityNew) => Promise<any>,
}

const styles = StyleSheet.create({
    root: {
        marginRight: spacing.NORMAL,
        marginBottom : Platform.OS === 'web' ? spacing.SMALL : 0
    },
    card : {
        flex: 1,
        gap: spacing.NORMAL,
        alignItems: 'stretch',
    },
    container: {
        minWidth: size.CUSTOM(300),
        maxWidth: size.CUSTOM(300),
        minHeight: size.CUSTOM(585),
        maxHeight: size.CUSTOM(585),
        borderRadius: borderRadius.NORMAL,
        gap: spacing.SMALL
    },
    title : {
        height: size.CUSTOM(60),
        maxHeight: size.CUSTOM(60),
    },
    cover: {
        borderTopLeftRadius: borderRadius.NORMAL,
        borderTopRightRadius: borderRadius.NORMAL,
        minHeight: size.CUSTOM(180),
        maxHeight: size.CUSTOM(180)
    },
    source: {
        position: 'absolute',
        top: spacing.SMALL,
        right: spacing.SMALL,
        maxWidth: '90%',
        paddingHorizontal: spacing.SMALL,
        paddingVertical: spacing.SMALL_EXTRA,
        borderRadius: borderRadius.NORMAL,
        backgroundColor: customColors.withOpacity(0.5, customColors.black),
    },
    events: {
        minHeight: size.CUSTOM(525),
        alignItems: 'stretch',
        gap: spacing.NORMAL
    }
})

const eventViewerStyles = StyleSheet.create({
    container: {
        gap: spacing.SMALL,
        alignItems : 'stretch',
    },
    header : {
        alignItems : 'stretch',
        gap: spacing.SMALL,
        height : size.CUSTOM(170),
        maxHeight : size.CUSTOM(170),
    },
    description : {
        flex : 1
    },
    scroll : {
        maxHeight : size.CUSTOM(125),
        height : size.CUSTOM(125),
    }
});

export default function CityNewItem(props: NewItemProps): ReactElement {
    const theme = useExtendedTheme();
    const router = useRouter();
    const [selectedEvent, setSelectedEvent] = useState<CityNewEvent | null>();
    const [eventOverlayVisible, setEventOverlayVisible] = useState(false);
    const [loading, setLoading] = useState(false);
    const [imageError, setImageError] = useState(false);

    // Reset transient UI state when the recycled cell shows another item
    useEffect(() => {
        const t = setTimeout(() => {
            setEventOverlayVisible(false);
            setLoading(false);
            setImageError(false);
        }, 0);
        return () => clearTimeout(t);
    }, [props.item.$id]);

    const onNavigateToEvent = useCallback((event: CityNewEvent) => {
        router.push({
            pathname: routes.MAP,
            params: {itemId: event.$id, filterTypes: JSON.stringify([MapDataType.CITY_EVENTS])} as MapViewerQueryParams
        });
        setEventOverlayVisible(false);
    }, [router]);

    const buttonColors = useMemo(() => (
        {
            unselected: {
                color: customColors.withOpacity(0.1, theme.colors.secondary),
                onColor: theme.colors.secondary
            },
            selected: {
                color: theme.colors.primary,
                onColor: theme.colors.onPrimary
            }
        } as ColorState
    ), [theme.colors.primary, theme.colors.onPrimary, theme.colors.secondary]);

    const onRenderEvent = useCallback((item: CityNewEvent) => {
        return <EventViewer event={item} onNavigate={onNavigateToEvent}/>
    }, [onNavigateToEvent]);

    const eventIdProvider = useCallback((item: CityNewEvent) => item.$id, []);

    const onEventVisible = useCallback((item: CityNewEvent) => setSelectedEvent(item), []);

    const bookmarked = !!props.item.userSave;

    const categories = useMemo(() => {
        const cats = [...props.item.categories];
        // Push generic categories to the end
        cats.sort((a, b) => {
            if (a === NewCategory.SANTO_TOME) return 1;
            if (b === NewCategory.SANTO_TOME) return -1;
            if (a === NewCategory.SANTA_FE) return 1;
            if (b === NewCategory.SANTA_FE) return -1;
            return a.localeCompare(b);
        });
        return cats;
    }, [props.item.categories]);

    const onClick = async () => {
        setLoading(true);
        await props.onClick(props.item);
        setLoading(false);
    }

    useEffect(() => {
        const t = setTimeout(() => setSelectedEvent(props.item.events && props.item.events.length > 0 ? props.item.events[0] : null), 0);
        return () => clearTimeout(t);
    }, [props.item]);

    return (
        <Card
            mode='contained'
            style={styles.root}
            contentStyle={styles.container}
        >
            <View>
                <RemoteImage
                    style={styles.cover}
                    source={!props.item.picture || imageError ? getImage('new-placeholder') : props.item.picture}
                    fadeInMs={1000}
                    recyclingKey={props.item.$id}
                    onError={() => setImageError(true)}
                />
                <View style={styles.source}>
                    <CustomText
                        variant={'labelSmall'}
                        color={customColors.white}
                        numberOfLines={1}
                    >
                        {i18n.t('home.news.source', {city: formatCity(props.item.city)})}
                    </CustomText>
                </View>
            </View>
            <Card.Content style={styles.card}>
                <BadgeList
                    names={categories}
                    color={theme.colors.tertiary}
                    parentStyle={{ marginVertical: spacing.SMALL_EXTRA}}
                />
                <HorizontalView style={{gap: spacing.NORMAL}}>
                    <HorizontalView style={{gap: spacing.SMALL_EXTRA}}>
                        <Icon
                            size={iconSize.SMALL_EXTRA} source={'calendar'} color={theme.colors.onSurfaceVariant}
                        />
                        <CustomText
                            variant={'bodySmall'}
                            color={theme.colors.onSurfaceVariant}
                        >
                            {formatDateTime({date : props.item.date, withDay : false, withTime : false})}
                        </CustomText>
                    </HorizontalView>
                    <HorizontalView style={{gap: spacing.SMALL_EXTRA}}>
                        <Icon
                            size={iconSize.SMALL_EXTRA} source={'city'} color={theme.colors.onSurfaceVariant}
                        />
                        <CustomText
                            variant={'bodySmall'}
                            color={theme.colors.onSurfaceVariant}
                        >
                            {formatCity(props.item.city)}
                        </CustomText>
                    </HorizontalView>
                </HorizontalView>
                <Divider/>
                <CustomText
                    variant="titleSmall"
                    bold
                    color={theme.colors.secondary}
                    numberOfLines={3}
                    style={styles.title}
                    textAlign="justify"
                >
                    {props.item.title}
                </CustomText>
                <CustomText
                    variant="bodyMedium"
                    color={theme.colors.onSurfaceVariant}
                    style={{flex: 1, marginTop : -spacing.SMALL, textOverflow: 'ellipsis'}}
                    numberOfLines={7}
                    textAlign="justify"
                >
                    {props.item.summary}
                </CustomText>
            </Card.Content>
            <Card.Actions style={{flexWrap: 'wrap'}}>
                <Divider style={{width: size.FULL, flexShrink: 0, marginBottom: spacing.SMALL}}/>
                <Button
                    mode={'contained'}
                    compact={true}
                    onPress={() => Linking.openURL(props.item.link)}
                >
                    {i18n.t('home.news.readMore')}
                </Button>
                <EmptyView parentStyle={{flex: 1}}/>
                {
                    props.item.events?.length ? (
                        <IconButton
                            containerColor={buttonColors.unselected.color}
                            iconColor={buttonColors.unselected.onColor}
                            onPress={() => setEventOverlayVisible(true)}
                            icon={'map-marker-radius'}
                        />
                    ) : null
                }
                <IconButton
                    containerColor={(
                        bookmarked
                            ? buttonColors.selected.color
                            : buttonColors.unselected.color
                    )}
                    iconColor={(
                        bookmarked
                            ? buttonColors.selected.onColor
                            : buttonColors.unselected.onColor
                    )}
                    disabled={loading}
                    mode={'contained'}
                    icon={bookmarked ? 'heart' : 'heart-outline'}
                    onPress={() => onClick()}
                />
            </Card.Actions>
            <Portal>
                <Overlay
                    visible={eventOverlayVisible}
                    setVisible={setEventOverlayVisible}
                    title={i18n.t('home.news.relatedEvents', {count: Math.min(props.item.eventCount ?? 0, 18)})}
                    titleFontFamily={fontFamily.KANIT}
                    dismissable={true}
                >
                    <View style={styles.events}>
                        {
                            props.item.events?.length ? (
                                <Carousel
                                    style={{flex: 1}}
                                    idProvider={eventIdProvider}
                                    items={props.item.events ?? [] as CityNewEvent[]}
                                    renderItem={onRenderEvent}
                                    onViewableItemChanged={onEventVisible}
                                    maxItems={18}
                                />
                            ) : (
                                <EmptyResult
                                    title={i18n.t('home.news.noRelatedEvents')}
                                    subtitle={i18n.t('home.news.noRelatedEventsSubtitle')}
                                />
                            )
                        }
                        <Divider/>
                        <HorizontalView>
                            {
                                selectedEvent ? (
                                    <Button
                                        mode={'contained'}
                                        icon={'map'}
                                        style={{flex: 2}}
                                        onPress={() => {
                                            if (selectedEvent) {
                                                onNavigateToEvent(selectedEvent);
                                            }
                                        }}
                                    >
                                        {i18n.t('home.news.viewOnMap')}
                                    </Button>
                                ) : null
                            }
                            <Button
                                mode={'contained-tonal'}
                                style={{flex: 1}}
                                onPress={() => setEventOverlayVisible(false)}
                            >
                                {i18n.t('common.actions.exit')}
                            </Button>
                        </HorizontalView>
                    </View>
                </Overlay>
            </Portal>
        </Card>
    )
}

interface EventViewerProps {
    event: CityNewEvent,
    onNavigate: (event: CityNewEvent) => any
}

function EventViewer(props: EventViewerProps) {
    const theme = useExtendedTheme();
    const styles = eventViewerStyles;
    return (
        <View style={styles.container}>
            <View style={styles.header}>
                <CustomText
                    variant={'titleMedium'}
                    bold
                    color={theme.colors.secondary}
                    numberOfLines={3}
                >
                    {
                        props.event.emoji ? (
                            <CustomText
                                variant={'titleMedium'}
                                color={theme.colors.onBackground}
                            >
                                {props.event.emoji + " "}
                            </CustomText>
                        ) : null
                    }
                    {props.event.title}
                </CustomText>
                <ScrollView style={styles.description} showsVerticalScrollIndicator={Platform.OS === 'web'}>
                    <CustomText
                        variant={'bodyMedium'}
                        color={theme.colors.onBackground}
                        style={{ flex: 1 }}
                    >
                        {props.event.summary}
                    </CustomText>
                </ScrollView>
            </View>
            <CustomDivider/>
            <HorizontalView style={{marginTop: spacing.SMALL_EXTRA}}>
                <Icon size={iconSize.SMALL_EXTRA} source={'map-marker'} color={theme.colors.secondary}/>
                <CustomText 
                    variant={'labelLarge'} 
                    bold 
                    color={theme.colors.secondary}
                >
                    {i18n.t('home.news.locations', {count: props.event.addresses.length})}
                </CustomText>
            </HorizontalView>
            <ScrollView
                contentContainerStyle={{gap: spacing.SMALL, marginTop: spacing.SMALL_EXTRA}}
                showsVerticalScrollIndicator={Platform.OS === 'web'}
                style={styles.scroll}
            >
                {
                    props.event.addresses.map(addr => {
                        return (
                            <CustomText
                                key={addr}
                                variant={'bodyMedium'}
                                color={theme.colors.onBackground}
                            >
                                <CustomText
                                    bolder
                                    variant={'bodyMedium'}
                                    color={theme.colors.secondary}
                                >
                                    •
                                </CustomText>
                                {` ${addr}`}
                            </CustomText>
                        )
                    })
                }
            </ScrollView>
            <CustomDivider/>
            <HorizontalView style={{marginTop: spacing.SMALL_EXTRA}}>
                <View style={{gap: spacing.SMALL}}>
                    <HorizontalView>
                        <Icon size={iconSize.SMALL_EXTRA} source={'calendar'} color={theme.colors.secondary}/>
                        <CustomText variant={'labelLarge'} bold color={theme.colors.secondary}>
                            {i18n.t('home.news.startDate')}
                        </CustomText>
                    </HorizontalView>
                    <CustomText variant={'bodyMedium'} color={theme.colors.onBackground}>
                        {props.event.startDate ? formatDateTime({date : props.event.startDate, withDay : false}) : i18n.t('home.news.unspecifiedDate')}
                    </CustomText>
                </View>
                <EmptyView parentStyle={{flex: 1}}/>
                <View style={{gap: spacing.SMALL}}>
                    <HorizontalView>
                        <Icon size={iconSize.SMALL_EXTRA} source={'calendar'} color={theme.colors.secondary}/>
                        <CustomText variant={'labelLarge'} bold color={theme.colors.secondary}>{i18n.t('home.news.endDate')}</CustomText>
                    </HorizontalView>
                    <CustomText variant={'bodyMedium'} color={theme.colors.onBackground} textAlign={'right'}>
                        {props.event.endDate ? formatDateTime({date : props.event.endDate, withDay : false}) : i18n.t('home.news.unspecifiedDate')}
                    </CustomText>
                </View>
            </HorizontalView>
        </View>
    )
}