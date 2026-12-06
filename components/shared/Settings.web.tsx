import Overlay from "@/components/shared/Overlay";
import {ReactNode, useCallback, useContext, useEffect, useState} from "react";
import {ScrollView, StyleSheet, View} from "react-native";
import {Button, Divider, Portal, RadioButton, useTheme} from "react-native-paper";
import {AppGlobalContext, fontFamily, size, spacing} from "@/utils/react";
import CustomText from "@/components/shared/CustomText";
import i18n from "@/i18n";
import {
    getPushAvailability,
    registerWebPushTarget,
    requestWebPushToken,
} from '@/services/push-service.web';
import {UnsupportedNotificationsNotice} from "@/components/shared/InstallationGuide";
import {getLoggedInUser} from "@/services/auth-service";
import {findUserData, updateUserData} from "@/services/data-service";
import {UserData} from "@/utils/types/database";
import {City, NewCategory, totalCategories, totalCities} from "@/utils/types/shared-types";
import {CategoryFilter} from "@/components/home/CityNewViewer";
import HorizontalView from "@/components/shared/HorizontalView";
import RichHeader from "@/components/shared/RichHeader";
import {InformationAlert, InformationAlertType} from "@/components/shared/InformationAlert";

export interface SettingsProps {
    visible: boolean,
    setVisible: (visible: boolean) => any,
}

export default function Settings(props: SettingsProps) {
    const theme = useTheme();
    const {setPushGranted} = useContext(AppGlobalContext);
    const styles = StyleSheet.create({
        container: {
            gap: spacing.NORMAL,
            alignItems: 'stretch',
            width: size.FULL
        },
        content: {
            gap: spacing.NORMAL,
            maxHeight: 620,
        },
        subitems: {
            gap: spacing.SMALL,
            marginLeft: spacing.SMALL,
            alignItems: 'stretch',
        },
        optionText: {
            flex: 1,
            alignItems: 'stretch',
            gap: spacing.SMALL_EXTRA,
        },
    });
    const [userData, setUserData] = useState<UserData>();
    const [cityNewCats, setCityNewCats] = useState<NewCategory[]>([]);
    const [cityNewCities, setCityNewCities] = useState<City[]>([]);
    const [outages, setOutages] = useState(false);
    const [events, setEvents] = useState(false);
    const [ecopuntos, setEcoPuntos] = useState(false);
    const [categoriesVisible, setCategoriesVisible] = useState(false);
    const [citiesVisible, setCitiesVisible] = useState(false);
    const [pushEnabled, setPushEnabled] = useState(false);
    const [pushAvailability, setPushAvailability] = useState<ReturnType<typeof getPushAvailability>>('unsupported');
    const [saving, setSaving] = useState(false);
    const [alert, setAlert] = useState<{message: string, type: InformationAlertType, icon: string}>();

    const cityNewsEnabled = cityNewCities.length > 0 && cityNewCats.length > 0;
    const anyEnabled = cityNewsEnabled || outages || events || ecopuntos;
    const categoriesCount = cityNewCats.length === totalCategories.length
        ? i18n.t('shared.settings.all')
        : cityNewCats.length;
    const citiesCount = cityNewCities.length === totalCities.length
        ? i18n.t('shared.settings.all')
        : cityNewCities.length;

    const applyUserData = useCallback((data: UserData) => {
        setUserData(data);
        setCityNewCats(data.catSubscriptions ?? []);
        setCityNewCities(data.citySubscriptions ?? []);
        setOutages(data.notifyNearbyOutages);
        setEvents(data.notifyNearbyEvents);
        setEcoPuntos(data.notifyNewData);
        setPushEnabled(typeof Notification !== 'undefined' && Notification.permission === 'granted' && !!data.targetId);
    }, []);

    const loadSettings = useCallback(async () => {
        const availability = getPushAvailability();
        try {
            const user = await getLoggedInUser();
            setPushAvailability(availability);
            applyUserData(await findUserData(user.id));
        } catch {
            setPushAvailability(availability);
            setAlert({
                message: i18n.t('shared.settings.saveFailed'),
                type: InformationAlertType.ERROR,
                icon: 'alert-circle',
            });
        }
    }, [applyUserData]);

    useEffect(() => {
        if (props.visible) {
            const t = setTimeout(() => void loadSettings(), 0);
            return () => clearTimeout(t);
        }
    }, [loadSettings, props.visible]);

    const onPressAll = () => {
        const enabled = !anyEnabled;
        setCityNewCats(enabled ? totalCategories : []);
        setCityNewCities(enabled ? totalCities : []);
        setOutages(enabled);
        setEvents(enabled);
        setEcoPuntos(enabled);
    };

    const onSelectCity = (city: City) => {
        setCityNewCities(current => current.includes(city)
            ? current.filter(value => value !== city)
            : [...current, city]);
    };

    const onSave = async () => {
        if (!userData) return;
        setSaving(true);
        const updated = await updateUserData({
            ...userData,
            catSubscriptions: cityNewCats,
            citySubscriptions: cityNewCities,
            notifyNearbyOutages: outages,
            notifyNearbyEvents: events,
            notifyNewData: ecopuntos,
        });
        setSaving(false);
        if (updated) {
            applyUserData(updated);
            setAlert({
                message: i18n.t('shared.settings.saveSuccess'),
                type: InformationAlertType.SUCCESS,
                icon: 'bell',
            });
            props.setVisible(false);
        } else {
            setAlert({
                message: i18n.t('shared.settings.saveFailed'),
                type: InformationAlertType.ERROR,
                icon: 'alert-circle',
            });
        }
    };

    const enablePermission = async () => {
        if (!userData) return;
        setSaving(true);
        const token = await requestWebPushToken();
        const succeeded = token ? await registerWebPushTarget(token) : false;
        if (succeeded) {
            const refreshed = await findUserData(userData.userId);
            applyUserData(refreshed);
            setPushGranted(true);
        } else {
            setAlert({
                message: i18n.t('shared.settings.enablePermissionFailed'),
                type: InformationAlertType.ERROR,
                icon: 'alert-circle',
            });
        }
        setSaving(false);
    };

    return (
        <Portal>
            <Overlay
                title={i18n.t('shared.settings.title')}
                titleFontFamily={fontFamily.KANIT}
                visible={props.visible}
                setVisible={props.setVisible}
                dismissable={false}
            >
                <View style={styles.container}>
                    <CustomText variant={'bodyMedium'} color={theme.colors.onBackground}>
                        {i18n.t('shared.settings.intro')}
                    </CustomText>
                    {
                        pushAvailability !== 'supported' ? (
                            <UnsupportedNotificationsNotice variant={'bodyMedium'} color={theme.colors.onBackground}/>
                        ) : null
                    }
                    {/* Only while the permission is missing; waits for the user data to avoid a flash */}
                    {
                        pushAvailability === 'supported' && userData && !pushEnabled ? (
                            <>
                                <CustomText variant={'bodyMedium'} bold color={theme.colors.error}>
                                    {i18n.t('shared.settings.noPermissions')}
                                </CustomText>
                                <Button mode={'contained'} disabled={saving} onPress={enablePermission}>
                                    {i18n.t('shared.settings.enablePermission')}
                                </Button>
                            </>
                        ) : null
                    }
                    <Divider />
                    <ScrollView style={styles.content} contentContainerStyle={{ gap: spacing.NORMAL }}>
                        <SingleOption
                            title={i18n.t('shared.settings.enableNotificationsTitle')}
                            description={i18n.t('shared.settings.enableNotificationsDesc')}
                            selected={anyEnabled}
                            onClick={onPressAll}
                        />
                        <View style={{ gap: spacing.NORMAL, marginLeft: spacing.SMALL }}>
                            <SingleOption
                                title={i18n.t('shared.settings.newsTitle')}
                                description={i18n.t('shared.settings.newsDesc')}
                                selected={cityNewsEnabled}
                                onClick={selected => {
                                    setCityNewCats(selected ? totalCategories : []);
                                    setCityNewCities(selected ? totalCities : []);
                                }}
                            />
                            <View style={styles.subitems}>
                                <SingleOption
                                    title={i18n.t('shared.settings.categoriesTitle')}
                                    titleVariant={'titleSmall'}
                                    description={`${i18n.t('shared.settings.categoriesHint')} ${categoriesCount}`}
                                    selected={!!cityNewCats.length && cityNewCats.length !== totalCategories.length}
                                    onClick={() => setCategoriesVisible(true)}
                                />
                                <SingleOption
                                    title={i18n.t('shared.settings.citiesTitle')}
                                    titleVariant={'titleSmall'}
                                    description={`${i18n.t('shared.settings.citiesHint')} ${citiesCount}`}
                                    selected={!!cityNewCities.length && cityNewCities.length !== totalCities.length}
                                    onClick={() => setCitiesVisible(true)}
                                />
                            </View>
                            <SingleOption
                                title={i18n.t('shared.settings.nearbyEventsTitle')}
                                description={i18n.t('shared.settings.nearbyEventsDesc')}
                                selected={events}
                                onClick={setEvents}
                            />
                            <SingleOption
                                title={i18n.t('shared.settings.powerOutagesTitle')}
                                description={i18n.t('shared.settings.powerOutagesDesc')}
                                selected={outages}
                                onClick={setOutages}
                            />
                            <SingleOption
                                title={i18n.t('shared.settings.updatesTitle')}
                                description={i18n.t('shared.settings.updatesDesc')}
                                selected={ecopuntos}
                                onClick={setEcoPuntos}
                            />
                        </View>
                    </ScrollView>
                    <Divider />
                    <HorizontalView>
                        <Button mode={'contained-tonal'} onPress={() => props.setVisible(false)}>
                            {i18n.t('shared.settings.cancel')}
                        </Button>
                        <Button mode={'contained'} style={{ flex: 1 }} disabled={!userData || saving} onPress={onSave}>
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
                    {totalCities.map(city => (
                        <SingleOption
                            key={city}
                            title={city === City.SANTA_FE ? i18n.t('shared.settings.santaFe') : i18n.t('shared.settings.santoTome')}
                            selected={cityNewCities.includes(city)}
                            onClick={() => onSelectCity(city)}
                        />
                    ))}
                    <Button mode={'contained-tonal'} onPress={() => setCitiesVisible(false)}>
                        {i18n.t('shared.settings.back')}
                    </Button>
                </View>
            </Overlay>
            <InformationAlert
                visible={!!alert}
                setVisible={visible => {
                    if (!visible) setAlert(undefined);
                }}
                message={alert?.message ?? ''}
                type={alert?.type ?? InformationAlertType.INFO}
                iconSrc={alert?.icon}
            />
        </Portal>
    );
}

interface SingleOptionProps {
    title: string,
    titleVariant? : string
    description?: string | ReactNode,
    selected: boolean,
    onClick: (selected: boolean) => any,
}

function SingleOption(props: SingleOptionProps) {
    const theme = useTheme();
    return (
        <HorizontalView>
            <View style={{flex: 1, alignItems: 'stretch', gap: spacing.SMALL_EXTRA}}>
                <RichHeader 
                    title={props.title} 
                    titleVariant={props.titleVariant ?? 'titleMedium'} 
                    titleBold={true}
                />
                {
                props.description ? (
                    <CustomText textAlign={'left'} variant={'labelMedium'} color={theme.colors.onBackground}>
                        {props.description}
                    </CustomText>
                ) : null}
            </View>
            <RadioButton
                value={''}
                status={props.selected ? 'checked' : 'unchecked'}
                onPress={() => props.onClick(!props.selected)}
            />
        </HorizontalView>
    );
}
