import {StyleProp, ViewStyle} from "react-native";
import type {UserPhoto} from "@/utils/types/database";

// Component accepts styling from parent as props.parentStyle
export type HasParentStyle = {
    parentStyle? : StyleProp<ViewStyle>
}

// Component has an index and a distance (to user location)
export type Transient<T> = T & {
    index : number,
    distance? : number,
}

// Component has data that can be refreshed when required
export type CanRefreshData = {
    refreshToggle: boolean,
    onFinishRefreshing : () => any,
}

// A pair between a color and its contrasting on-color
export type ColorPair = {
    color : string,
    onColor : string,
}

export type ColorState = {
    unselected : ColorPair,
    selected : ColorPair,
}

// Month goes from 1-12
export type DateTime = {
    weekDay : WeekDay,
    day : number,
    month : number,
    year : number,
    time : Time
}

// Represents a time in either 24 Hs, AM or PM, determined by system
export type Time = {
    hours : number,
    minutes : number,
    seconds : number,
}

export enum WeekDay {
    SUNDAY = "Domingo",
    MONDAY = "Lunes",
    TUESDAY = "Martes",
    WEDNESDAY = "Miercoles",
    THURSDAY = "Jueves",
    FRIDAY = "Viernes",
    SATURDAY = "Sábado"
}

export type LatLng = {
    latitude: number,
    longitude: number
}

export enum PermissionType {
    CAMERA = 'CAMERA',
    LOCATION = 'LOCATION',
    NOTIFICATIONS = 'NOTIFICATIONS',
    CALENDAR = 'CALENDAR',
    IMAGE_PICKER = 'IMAGE_PICKER',
}

export type AppWritePoint = number[];

export enum AppTheme {LIGHT, DARK}

export enum AssistantResultStatus {
    SUCCESS = "SUCCESS",
    ERROR = "ERROR",
    MAX_AI_USAGE_REACHED = "MAX_AI_USAGE_REACHED",
    INVALID_IMAGE = "INVALID_IMAGE",
    IMAGE_TOO_LARGE = "IMAGE_TOO_LARGE",
}
export type AssistantResult = {
    status : AssistantResultStatus,
    userPhoto : UserPhoto | null,
}

export type AssistantRequest = {
    imageBase64 : string,
    title? : string,
    width? : number,
    height? : number,
    extension? : string,
    mimeType? : string,
}

export type AuthUser = {
    id : string,
    isAnonymous : boolean,
    name? : string,
    email? : string,
    photoURL? : string,
    creationDate? : string,
}

export type OAuth2Google = {
    id: string,
    email: string,
    verified_email: boolean,
    name: string,
    picture: string
}

export type TemporalImage = {
    uri : string,
    title? : string,
    byteSize? : number,
    width : number,
    height : number,
    base64 : string,
    extension : string,
    mimeType : string,
}

export type CityNewsFilter = {
    types : CityNewType[],
    titleFilter? : string,
    selectedCategories? : NewCategory[],
    userId? : string | null,
    page : AppwritePage,
}

export type PhotoFilter = {
    allSelected : boolean,
    classFilters? : Recyclable[],
    userId : string,
    page : AppwritePage,
}

export enum Recyclable {
    METAL = 'Metales',
    GLASS = 'Vidrios',
    RAEE = 'Aparatos Eléctricos',
    PAPER = 'Papeles',
    PLASTIC = 'Plásticos',
    TEXTIL = 'Textiles',
    CARTON = 'Cartón',
    STYROFOAM = 'Telgopor',
    ORGANIC = 'Residuos Orgánicos'
}

export enum UserLevel {
    INICIADO = 'Iniciado',
    AVANZADO = 'Avanzado',
    EXPERTO = 'Experto',
    MAESTRO = 'Maestro',

}

export type ProductId = keyof typeof ProductType;

// Supported products. The key is used as $id
export enum ProductType {
    // PLASTICS
    PLASTIC_BOTTLE = 'Botella de Plástico',
    SHAMPOO_BOTTLE = 'Envase de Shampoo',
    CLEANING_BOTTLE = 'Envase para Limpieza',
    JERRYCAN = 'Bidón',
    TUPPERWARE = 'Táper',
    PLASTIC_BUCKET = 'Balde de Plástico',
    PLASTIC_CUP = 'Vaso de Plástico',
    PLASTIC_BAG = 'Bolsa de Plástico',
    YOGURT_CONTAINER = 'Envase de Yogur',
    COSMETIC_CONTAINER = 'Envase para Cosmética',
    PLASTIC_WRAP = 'Papel Film',
    TOOTHPASTE_TUBE = 'Tubo de Dentífrico',
    MEDICINE_BLISTER = 'Blíster de Medicamentos',

    // CARDBOARD
    CARDBOARD_BOX = 'Caja de Cartón',
    CORRUGATED_CARDBOARD = 'Cartón Corrugado',
    EGG_CARTON = 'Huevera de Cartón',
    CARDBOARD_TUBE = 'Tubo de Cartón',
    TETRAPAK = 'Tetrapak',

    // PAPER
    NEWSPAPER_MAGAZINE = 'Diarios y Revistas',
    NOTEBOOK = 'Cuaderno',
    BOOK = 'Libro',
    PAPER_SHEET = 'Hojas de Papel',
    PAPER_ENVELOPE = 'Sobre de Papel',
    PAPER_BAG = 'Bolsa de Papel',

    // METALS
    ALUMINIUM_CAN = 'Lata de Aluminio',
    STEEL_CAN = 'Lata de Estaño',
    AEROSOL = 'Aerosol',
    ALUMINIUM_POT = 'Olla de Aluminio',
    METAL_CUTLERY = 'Cubiertos de Metal',
    ALUMINIUM_FOIL = 'Papel de Aluminio',
    FRYING_PAN = 'Sartén',

    // GLASS
    GLASS_BOTTLE = 'Botella de Vidrio',
    GLASS_JAR = 'Frasco de Vidrio',
    GLASS_CUP = 'Vaso de Vidrio',
    CRYSTAL_DECORATION = 'Decoración de Cristal',
    MIRROR = 'Espejo',
    CRYSTAL_GLASS = 'Copa de Cristal',
    GLASS_PLATE = 'Plato de Vidrio',

    // WEEE
    SMARTPHONE_TABLET = 'Smartphones y Tablets',
    LAPTOP = 'Notebook',
    ELECTRIC_CABLE = 'Cable Eléctrico',
    CHARGER = 'Cargador',
    BATTERY = 'Batería',
    LIGHT_BULB = 'Foco de Luz',

    // TEXTILES
    BEDSHEET = 'Sábana',
    TOWEL = 'Toalla',
    CLOTHING = 'Ropa',
    SHOES = 'Zapato',
    PILLOW = 'Almohada',

    // STYROFOAM
    STYROFOAM_TRAY = 'Bandeja de Telgopor',
    STYROFOAM_CONTAINER = 'Envase de Telgopor',
    STYROFOAM_CUP = 'Vaso de Telgopor',

    // ORGANICS (COMPOSTABLE)
    DRY_LEAVES = 'Hojas Secas',
    YERBA_MATE = 'Yerba Mate',
    GROUND_COFFEE = 'Café Molido',
    FRUIT_PEEL = 'Cáscara de Fruta',
    BONE = 'Hueso',
    COOKING_OIL = 'Aceite de Cocina',
}

export enum City {
    SANTA_FE = "SANTA FE",
    SANTO_TOME = "SANTO TOMÉ"
}

export enum NewCategory {
    SANTO_TOME = 'SANTO TOMÉ',
    SANTA_FE = 'SANTA FE',
    DENGUE = "DENGUE",
    EVENTO = "EVENTO",
    OBRAS = "OBRAS",
    CAPACITACIONES = "CAPACITACIONES",
    CULTURA = "CULTURA",
    SALUD = "SALUD",
    CONTROL = "CONTROL",
    TURISMO = "TURISMO",
    DEPORTE = "DEPORTE",
    EDUCACION = "EDUCACIÓN",
    SERVICIOS = "SERVICIOS",
    TRAMITES = "TRÁMITES",
    GENERO = "GÉNERO",
    AMBIENTE = "AMBIENTE",
    TRANSPORTE = "TRANSPORTE",
    ALERTA = "ALERTA",
    LICITACIONES = "LICITACIONES",
    ECONOMIA_SOCIAL = "ECONOMÍA SOCIAL",
    SEGURIDAD = "SEGURIDAD",
}

export type PickUps = {
    type : GarbageType,
    schedule : WeekDay[],
}

export enum GarbageType {
    ALL= 'ALL',
    SECO = 'SECO',
    HUMEDO = 'HÚMEDO',
}

export enum CityNewType {
    EVENTS_ONLY = 'EVENTS_ONLY',
    SAVED_ONLY = 'SAVED_ONLY',
    SANTA_FE = 'SANTA_FE',
    SANTO_TOME = 'SANTO_TOME',
}

export enum MapDataType {
    CITY_EVENTS = 'Eventos',
    POWER_OUTAGE_ZONES = 'Cortes',
    TRUCK_ZONES = 'Zonas',
    ECOPUNTOS = 'EcoPuntos',
}

export type AppwritePage = {
    limit : number,
    offset: number
}

export enum ZoneScheduleType {
    MORNING = 'MORNING',
    AFTERNOON = 'AFTERNOON',
    NIGHT = 'NIGHT',
}

export const totalCategories = [
    NewCategory.SANTA_FE,
    NewCategory.SANTO_TOME,
    NewCategory.SERVICIOS,
    NewCategory.TRAMITES,
    NewCategory.ALERTA,
    NewCategory.EVENTO,
    NewCategory.EDUCACION,
    NewCategory.CAPACITACIONES,
    NewCategory.SALUD,
    NewCategory.DENGUE,
    NewCategory.DEPORTE,
    NewCategory.TRANSPORTE,
    NewCategory.SEGURIDAD,
    NewCategory.CONTROL,
    NewCategory.AMBIENTE,
    NewCategory.CULTURA,
    NewCategory.TURISMO,
    NewCategory.GENERO,
    NewCategory.OBRAS,
    NewCategory.LICITACIONES,
    NewCategory.ECONOMIA_SOCIAL,
];

export const totalCities = [
    City.SANTA_FE,
    City.SANTO_TOME,
]

export const totalRecyclables = [
    Recyclable.PLASTIC,
    Recyclable.METAL,
    Recyclable.RAEE,
    Recyclable.PAPER,
    Recyclable.CARTON,
    Recyclable.TEXTIL,
    Recyclable.STYROFOAM,
    Recyclable.GLASS,
    Recyclable.ORGANIC,
]

export function formatCity(city : City) : string {
    return city === City.SANTA_FE ? 'Santa Fe' : 'Santo Tomé';
}

export enum RecyclableType {
    RECYCLABLE = 'Reciclable',
    NOT_RECYCLABLE = 'No reciclable',
    DEPENDS = 'Depende',
    COMPOSTABLE = 'Compostable'
}

export type NotificationPayload = {
    type : NotificationType,
    mapId? : string,
    mapTypes? : string,
    itemId? : string,
    filterTypes? : string,
    title? : string,
    body? : string
}

export enum NotificationType {
    NEWS = 'NEWS',
    EVENTS = 'EVENTS',
    POWER_OUTAGES = 'POWER_OUTAGES',
    ECOPUNTOS = 'ECOPUNTOS',
}
