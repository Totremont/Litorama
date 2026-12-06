import {DimensionValue, TextStyle} from "react-native";
import {createContext, forwardRef, ReactElement, useImperativeHandle} from "react";
import {MD3Theme, useTheme} from "react-native-paper";
import {CustomThemeProp} from "@/utils/theming/themes";
import {AppTheme, ColorPair, PermissionType} from "@/utils/types/shared-types";

export const customColors = {
    withOpacity(factor: number, color: string) {
        if (color.startsWith('rgb(')) {
            return color.replace('rgb(', 'rgba(').replace(')', `, ${factor})`);
        }

        if (color.startsWith('#')) {
            const r = parseInt(color.slice(1, 3), 16);
            const g = parseInt(color.slice(3, 5), 16);
            const b = parseInt(color.slice(5, 7), 16);
            return `rgba(${r}, ${g}, ${b}, ${factor})`;
        }

        return color;
    },
    black : '#000000',
    white : '#FFFFFF',

    dullBrown: '#6D4C41',
    onDullBrown: '#FFFFFF',

    teal: '#4DB6AC',
    onTeal: '#00332F',

    yellow: '#FFF4B8',
    onYellow: '#3D2E00',

    blue: '#64B5F6',
    onBlue: '#0D2A44',

    green: '#81C784',
    onGreen: '#0F2E14',

    pink: '#F06292',
    onPink: '#3B0018',

    slate: '#78909C',
    onSlate: '#102027',

    indigo: '#7986CB',
    onIndigo: '#1A237E',

    amber: '#FFD54F',
    onAmber: '#3E2A00',

    deepOrange: '#FF8A65',
    onDeepOrange: '#3A1200',

    purple: '#BA68C8',
    onPurple: '#2A0034',

    cherry: '#FFCDD2',
    onCherry: '#D32F2F',
}

export const totalColors : ColorPair[] = [
    {color : customColors.dullBrown, onColor : customColors.onDullBrown},
    {color : customColors.teal, onColor : customColors.onTeal},
    {color : customColors.yellow, onColor : customColors.onYellow},
    {color : customColors.blue, onColor : customColors.onBlue},
    {color : customColors.green, onColor : customColors.onGreen},
    {color : customColors.pink, onColor : customColors.onPink},
    {color : customColors.slate, onColor : customColors.onSlate},
    {color : customColors.indigo, onColor : customColors.onIndigo},
    {color : customColors.amber, onColor : customColors.onAmber},
    {color : customColors.deepOrange, onColor : customColors.onDeepOrange},
    {color : customColors.purple, onColor : customColors.onPurple}
]

export const useExtendedTheme : () => MD3Theme & CustomThemeProp  = useTheme;

export type AuthenticationState = 'unknown' | 'authenticated' | 'unauthenticated';

export type LoginNotice = 'removalRequested' | 'removalRequestedSessionError' | 'removalPending' | 'accountBlocked' | 'userDataError' | null;

export const AppGlobalContext = createContext({
    appTheme: AppTheme.LIGHT,
    setTheme: (_ : AppTheme) => {},
    authenticationState: 'unknown' as AuthenticationState,
    setAuthenticationState: (_ : AuthenticationState) => {},
    requestPermission : (_ : PermissionType) => Promise.resolve(false),
    // Kept in sync by PermissionHandler, whichever way the permission changes
    locationGranted : false,
    pushGranted : false,
    // True once the platform reported its first push permission result, so
    // consumers do not flash a "disabled" state while the check is in flight.
    pushChecked : false,
    setPushGranted : (_ : boolean) => {},
    togglePermissionVisibility : () => {},
    appBarMenuVisible : false,
    setAppBarMenuVisible : (_ : boolean) => {},
    // Flag set by the assistant screen so home can refresh itself when it
    // regains focus coming back from the assistant. Consumed and reset by home.
    pendingHomeRefresh: false,
    setPendingHomeRefresh : (_ : boolean) => {},
    assistantProcessing: false,
    setAssistantProcessing : (_ : boolean) => {},
    loginNotice: null as LoginNotice,
    setLoginNotice : (_ : LoginNotice) => {}
});

export const routes = {
    TEST : '/test' as '/test',
    HOME : '/home' as '/home',
    LOGIN : '/login' as '/login',
    MAP : '/map' as '/map',
    ASSISTANT : '/assistant' as '/assistant',
    NOTIFICATIONS : '/notifications' as '/notifications'
}

export const fontFamily = {
    KANIT : 'Kanit-Regular',
    GREAT_VIBES : 'Great-Vibes',
    ALEX_BRUSH : 'AlexBrush-Regular',
}

export const spacing = {
    SMALL_EXTRA : 4,
    SMALL : 8,
    NORMAL : 16,
    LONG : 24,
    LONG_EXTRA : 32,
    CUSTOM(val : number){return val}
}

export const appWidth = {
    mobile : 650,
    mobile_inside : 440,
    tablet : 800,
    CUSTOM(val : number){return val}
}

export const borderWidth = {
    SMALL : 1,
    NORMAL : 2,
    LONG : 4,
    LONG_EXTRA : 6,
    CUSTOM(val : number){return val}
}

export const borderRadius = {
    SMALL : 8,
    NORMAL : 16,
    BIG : 32,
    FULL : '50%'
}

export const size = {
    SMALL_EXTRA : 8,
    SMALL : 12,
    NORMAL: 24,
    BIG : 36,
    FULL : '100%' as DimensionValue,
    CUSTOM(val : number){return val}
}

export const iconSize = {
    SMALL_EXTRA : 16,
    SMALL : 24,
    NORMAL : 32,
    BIG: 42,
    BIG_EXTRA : 48,
    CUSTOM(val : number){return val}
}

export const fontWeight = {
    THIN : "100" as "100",
    NORMAL : "normal" as "normal",
    BOLDER : "700" as "700",
    BOLD : "600" as "600",
    SEMIBOLD : "500" as "500"
}

export const fontSize = {
    CUSTOM(val : number){return val}
}

export const components = {
    withAPI<API, Props>(render : (props : Props) => {impl : API, view :ReactElement}) {
        const WrappedComponent = forwardRef<API,Props>(
            (props, ref) => {
            const result = render(props as Props);
            useImperativeHandle(ref, () => result.impl);
            return result.view;
        });

        WrappedComponent.displayName = 'WithAPI';
        return WrappedComponent;
    },
    // To ensure text wraps
    textWrap : {
        flexWrap : 'wrap',
        wordWrap : 'break-word',
        flexShrink : 1,
        textOverflow : 'ellipsis',
    } as TextStyle,
}