import Overlay from "@/components/shared/Overlay";
import {ReactNode, useContext, useEffect, useMemo, useState} from "react";
import {AppGlobalContext, fontFamily, spacing} from "@/utils/react";
import {AppState, StyleSheet, View} from "react-native";
import * as Linking from "expo-linking";
import CustomText from "@/components/shared/CustomText";
import {Button, Divider, Portal, RadioButton, useTheme} from "react-native-paper";
import HorizontalView from "@/components/shared/HorizontalView";
import {City, NewCategory, PermissionType, totalCategories, totalCities} from "@/utils/types/shared-types";
import {CategoryFilter} from "@/components/home/CityNewViewer";
import {getLoggedInUser} from "@/services/auth-service";
import {findUserData, updateUserData} from "@/services/data-service";
import RichHeader from "@/components/shared/RichHeader";
import * as Notifications from "expo-notifications";
import {InformationAlert, InformationAlertType} from "@/components/shared/InformationAlert";
import {UserData} from "@/utils/types/database";
import i18n from "@/i18n";

export interface SettingsProps {
    visible: boolean,
    setVisible: (visible: boolean) => any,
}

const styles = StyleSheet.create({
    subitems: {
        gap: spacing.SMALL, marginLeft: spacing.SMALL, alignItems: 'stretch'
    },
    subitem: {
        alignItems: 'center', gap: spacing.NORMAL
    },
    subheader: {
        gap: spacing.SMALL, flex: 1, alignItems: 'stretch'
    },
    optionText: {
        flex: 1,
        alignItems: "stretch",
        gap: spacing.SMALL_EXTRA
    }
})

export default function Settings(props: SettingsProps) {
    const theme = useTheme();
    const [userData, setUserData] = useState<UserData>();
    const [cityNewCats, setCityNewCats] = useState<NewCategory[]>([]);
    const [cityNewCities, setCityNewCities] = useState<City[]>([]);
    const [outages, setOutages] = useState(false);
    const [events, setEvents] = useState(false);
    const [updatedData, setUpdatedData] = useState(false);
    const [categoriesVisible, setCategoriesVisible] = useState(false);
    const [citiesVisible, setCitiesVisible] = useState(false);
    const [permissionEnabled, setPermissionEnabled] = useState(true);
    const [saving, setSaving] = useState(false);
    const [requesting, setRequesting] = useState(false);
    const {requestPermission} = useContext(AppGlobalContext);

    const [alertType, setAlertType] = useState<InformationAlertType>(InformationAlertType.SUCCESS);
    const [alertMessage, setAlertMessage] = useState('');
    const [alertVisible, setAlertVisible] = useState(false);
    const [alertIcon, setAlertIcon] = useState('bell');

    const cityNewsEnabled = cityNewCities.length > 0 && cityNewCats.length > 0;

    const categoriesCount = useMemo(() => {
        return (cityNewCats.length !== totalCategories.length)
            ? cityNewCats.length : i18n.t('shared.settings.all')
    }, [cityNewCats]);

    const citiesCount = useMemo(() => {
        return (cityNewCities.length !== totalCities.length)
            ? cityNewCities.length : i18n.t('shared.settings.all')
    }, [cityNewCities]);

    const anyEnabled = cityNewsEnabled || outages || events || updatedData;

    const onPressAll = () => {
        if(anyEnabled) {
            setCityNewCats([]);
            setCityNewCities([]);
            setOutages(false);
            setEvents(false);
            setUpdatedData(false);
        }
        else if(userData) {
            setCityNewCats(userData.catSubscriptions);
            setCityNewCities(userData.citySubscriptions);
            setOutages(userData.notifyNearbyOutages);
            setEvents(userData.notifyNearbyEvents);
            setUpdatedData(userData.notifyNewData);
        }
    }

    const onSelectCity = (city: City) => {
        if (cityNewCities.includes(city)) {
            setCityNewCities(totalCities.filter(c => c !== city));
        } else {
            setCityNewCities([...cityNewCities, city]);
        }
    }

    const enableNews = () => {
        if (!cityNewCats?.length) {
            setCityNewCats(totalCategories);
        }
        if (!cityNewCities?.length) {
            setCityNewCities(totalCities);
        }
    }

    const disableNews = () => {
        setCityNewCats([]);
        setCityNewCities([]);
    }

    const onSave = async () => {
        setSaving(true);
        if(userData) {
            const updated = {
                ...userData,
                catSubscriptions: cityNewCats,
                citySubscriptions: cityNewCities,
                notifyNearbyOutages: outages,
                notifyNearbyEvents: events,
                notifyNewData: updatedData,
            };
            const result = await updateUserData(updated);
            if(result) {
                onSavingSuccess();
            }
            else {
                onSavingError();
            }

        }
        setSaving(false);
        props.setVisible(false);
    }

    const onSavingError = () => {
        setAlertType(InformationAlertType.ERROR);
        setAlertMessage(i18n.t('shared.settings.saveFailed'));
        setAlertIcon('alert-circle');
        setAlertVisible(true);
    }

    const onSavingSuccess = () => {
        setAlertType(InformationAlertType.SUCCESS);
        setAlertMessage(i18n.t('shared.settings.saveSuccess'));
        setAlertIcon('bell');
        setAlertVisible(true);
    }

    useEffect(() => {
        Notifications.getPermissionsAsync().then(res => setPermissionEnabled(res.granted));
    }, [props.visible]);

    // Re-checks after coming back from the system settings
    useEffect(() => {
        if (!props.visible) {
            return;
        }
        const subscription = AppState.addEventListener('change', state => {
            if (state === 'active') {
                Notifications.getPermissionsAsync().then(res => setPermissionEnabled(res.granted));
            }
        });
        return () => subscription.remove();
    }, [props.visible]);

    // Asks again while the system allows it; otherwise only the system settings can grant it
    const enablePermission = async () => {
        setRequesting(true);
        try {
            const {canAskAgain} = await Notifications.getPermissionsAsync();
            if (canAskAgain) {
                setPermissionEnabled(await requestPermission(PermissionType.NOTIFICATIONS));
            } else {
                await Linking.openSettings();
            }
        } finally {
            setRequesting(false);
        }
    }

    useEffect(() => {
        getLoggedInUser().then(u => findUserData(u.id)).then(data => {
            setUserData(data);
            setCityNewCats(data.catSubscriptions);
            setCityNewCities(data.citySubscriptions);
            setOutages(data.notifyNearbyOutages);
            setEvents(data.notifyNearbyEvents);
            setUpdatedData(data.notifyNewData);
        })
    }, [props.visible]);


    return (
        <Portal>
            <Overlay
                title={i18n.t('shared.settings.title')}
                titleFontFamily={fontFamily.KANIT}
                visible={props.visible}
                setVisible={props.setVisible}
                dismissable={false}
            >
                <View style={{gap: spacing.NORMAL}}>
                    <View style={{gap: spacing.SMALL}}>
                        <CustomText variant={'bodyMedium'} color={theme.colors.onBackground}>
                            {i18n.t('shared.settings.intro')}
                        </CustomText>
                        {
                            !permissionEnabled ? (
                                <>
                                    <CustomText
                                        variant={'bodyMedium'}
                                        bold
                                        color={theme.colors.error}
                                    >
                                        {i18n.t('shared.settings.noPermissions')}
                                    </CustomText>
                                    <Button mode={'contained'} disabled={requesting} onPress={enablePermission}>
                                        {i18n.t('shared.settings.enablePermission')}
                                    </Button>
                                </>
                            ) : null
                        }
                    </View>
                    <Divider/>
                    <SingleOption
                        title={i18n.t('shared.settings.enableNotificationsTitle')}
                        description={i18n.t('shared.settings.enableNotificationsDesc')}
                        selected={anyEnabled}
                        onClick={onPressAll}
                    />
                    <View style={{gap: spacing.NORMAL, marginLeft: spacing.SMALL}}>
                        <SingleOption
                            title={i18n.t('shared.settings.newsTitle')}
                            description={i18n.t('shared.settings.newsDesc')}
                            selected={cityNewsEnabled}
                            onClick={cityNewsEnabled ? disableNews : enableNews}
                        />
                        <View style={styles.subitems}>
                            <SingleOption
                                title={i18n.t('shared.settings.categoriesTitle')}
                                titleVariant={'titleSmall'}
                                description={(
                                    <CustomText
                                        variant={'labelMedium'}
                                        color={theme.colors.onBackground}
                                    >
                                        {i18n.t('shared.settings.categoriesHint')}
                                        <CustomText variant={'labelMedium'} bold color={theme.colors.onBackground}>{` ${categoriesCount}`}</CustomText>
                                    </CustomText>
                                )}
                                selected={!!cityNewCats.length && (cityNewCats.length !== totalCategories.length)}
                                onClick={() => setCategoriesVisible(true)}
                            />
                            <SingleOption
                                title={i18n.t('shared.settings.citiesTitle')}
                                titleVariant={'titleSmall'}
                                description={(
                                    <CustomText
                                        variant={'labelMedium'}
                                        color={theme.colors.onBackground}
                                    >
                                        {i18n.t('shared.settings.citiesHint')}
                                        <CustomText variant={'labelMedium'} bold color={theme.colors.onBackground}>{` ${citiesCount}`}</CustomText>
                                    </CustomText>
                                )}
                                selected={!!cityNewCities.length && (cityNewCities.length !== totalCities.length)}
                                onClick={() => setCitiesVisible(true)}
                            />
                        </View>
                        <SingleOption
                            title={i18n.t('shared.settings.nearbyEventsTitle')}
                            badge={i18n.t('shared.settings.nearbyEventsBadge')}
                            description={i18n.t('shared.settings.nearbyEventsDesc')}
                            selected={events}
                            onClick={setEvents}
                        />
                        <SingleOption
                            title={i18n.t('shared.settings.powerOutagesTitle')}
                            badge={i18n.t('shared.settings.powerOutagesBadge')}
                            description={i18n.t('shared.settings.powerOutagesDesc')}
                            selected={outages}
                            onClick={setOutages}
                        />
                        <SingleOption
                            title={i18n.t('shared.settings.updatesTitle')}
                            description={i18n.t('shared.settings.updatesDesc')}
                            selected={updatedData}
                            onClick={setUpdatedData}
                        />
                    </View>
                    <Divider/>
                    <HorizontalView>
                        <Button
                            mode={'contained-tonal'}
                            onPress={() => props.setVisible(false)}
                        >
                            {i18n.t('shared.settings.cancel')}
                        </Button>
                        <Button
                            mode={'contained'}
                            style={{flex: 1}}
                            disabled={!userData || saving}
                            onPress={onSave}
                        >
                            {i18n.t('shared.settings.save')}
                        </Button>
                    </HorizontalView>
                </View>
            </Overlay>
            <CategoryFilter
                visible={categoriesVisible}
                setVisible={setCategoriesVisible}
                categories={cityNewCats}
                setCategories={setCityNewCats}
            />
            <Overlay
                title={i18n.t('shared.settings.filterByCity')}
                titleFontFamily={fontFamily.KANIT}
                visible={citiesVisible}
                setVisible={setCitiesVisible}
                dismissable={true}
            >
                <View style={{gap: spacing.NORMAL}}>
                    <SingleOption
                        title={i18n.t('shared.settings.selectAll')}
                        selected={cityNewCities.length === totalCities.length}
                        onClick={() => setCityNewCities(totalCities)}
                    />
                    <Divider/>
                    <SingleOption
                        title={i18n.t('shared.settings.santaFe')}
                        description={i18n.t('shared.settings.santaFeDesc')}
                        selected={cityNewCities.includes(City.SANTA_FE)}
                        onClick={() => onSelectCity(City.SANTA_FE)}
                    />
                    <SingleOption
                        title={i18n.t('shared.settings.santoTome')}
                        description={i18n.t('shared.settings.santoTomeDesc')}
                        selected={cityNewCities.includes(City.SANTO_TOME)}
                        onClick={() => onSelectCity(City.SANTO_TOME)}
                    />
                    <Divider/>
                    <Button mode={'contained-tonal'} onPress={() => setCitiesVisible(false)}>
                        {i18n.t('shared.settings.back')}
                    </Button>
                </View>
            </Overlay>
            <InformationAlert
                visible={alertVisible}
                setVisible={setAlertVisible}
                message={alertMessage}
                type={alertType}
                iconSrc={alertIcon}
            />
        </Portal>
    )
}

interface SingleOptionProps {
    title: string,
    titleVariant? : string
    badge?: string,
    description?: string | ReactNode,
    selected: boolean,
    onClick: (selected: boolean) => any,
}

function SingleOption(props: SingleOptionProps) {
    const theme = useTheme();

    return (
        <HorizontalView>
            <View style={styles.optionText}>
                <RichHeader
                    title={props.title}
                    titleVariant={props.titleVariant ?? 'titleMedium'}
                    titleBold={true}
                    badgeText={props.badge}
                />
                {
                    props.description ? (
                        <CustomText
                            textAlign={'left'}
                            variant={'labelMedium'}
                            color={theme.colors.onBackground}
                        >
                            {props.description}
                        </CustomText>
                    ) : null
                }
            </View>
            <View>
                <RadioButton
                    value={""}
                    status={props.selected ? 'checked' : 'unchecked'}
                    onPress={() => props.onClick(!props.selected)}
                />
            </View>
        </HorizontalView>
    )
}