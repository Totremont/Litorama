import {
    AssistantRequest,
    AssistantResult,
    ColorPair,
    ProductId,
    ProductType,
    Recyclable,
    RecyclableType,
    TemporalImage,
    UserLevel
} from "@/utils/types/shared-types";
import {BoundingBox, Prediction, Product} from "@/utils/types/database";
import {customColors} from "@/utils/react";
import {ExecutionMethod, functions} from "@/appwrite-client";
import {getIcon} from "@/utils/resources";
import type {IconSource} from "react-native-paper/lib/typescript/components/Icon";

export const IMAGE_MAX_BYTE_SIZE = 10 * 1024 * 1024;
export const ASSISTANT_FUNCTION_ID = process.env.EXPO_PUBLIC_APPWRITE_ASSISTANT_FUNCTION_ID ?? '';
export type ValidBoundingBox = {
    centerX : number,
    centerY : number,
    width : number,
    height : number,
}

export function isValidBoundingBox(box: BoundingBox | null | undefined): box is ValidBoundingBox {
    return !!box
        && box.centerX !== null
        && box.centerY !== null
        && box.width !== null
        && box.height !== null
        && box.width > 0
        && box.height > 0;
}

export function getPredictionBoundingBoxes(item : Prediction) : ValidBoundingBox[] {
    return (item.boxes ?? []).filter(isValidBoundingBox);
}

export function getSelectedOrFirstBoundingBox(item : Prediction, selectedBoxIndex?: number) : ValidBoundingBox | null {
    if (typeof selectedBoxIndex === 'number' && Number.isInteger(selectedBoxIndex)) {
        const selected = item.boxes?.[selectedBoxIndex];
        if (isValidBoundingBox(selected)) {
            return selected;
        }
    }

    return getPredictionBoundingBoxes(item)[0] ?? null;
}

// Create a Prediction from a Product
export function createPredictionFromProduct(product: Product): Prediction {
    return {
        $id : `product-preview-${product.$id}`,
        $createdAt : '',
        $updatedAt : '',
        product,
        boxes : [],
    };
}

// Submit image and receive a backend AssistantResult (status + persisted userPhoto)
export async function analyzeImage(data : TemporalImage) : Promise<AssistantResult | null> {
    try {
        const body = {
            imageBase64 : data.base64,
            title : data.title,
            width : data.width,
            height : data.height,
            extension : data.extension,
            mimeType : data.mimeType,
        } as AssistantRequest;

        const response = await functions.createExecution({
            functionId: ASSISTANT_FUNCTION_ID,
            body: JSON.stringify(body),
            async: false,
            method: ExecutionMethod.POST,
        });

        return JSON.parse(response.responseBody) as AssistantResult;
    }
    catch (e) {
        console.log('Assistant request error', e);
        return null;
    }
}

// Get a color pair (color and onColor) for a given prediction, based on product category.
export function getColorForPrediction(prediction : Prediction) : ColorPair {
    switch(prediction.product.recyclability) {
        case RecyclableType.RECYCLABLE:
            return {
                color : customColors.teal,
                onColor : customColors.onTeal,
            }
        case RecyclableType.NOT_RECYCLABLE:
            return {
                color : customColors.cherry,
                onColor : customColors.onCherry,
            }
        case RecyclableType.DEPENDS:
            return {
                color : customColors.yellow,
                onColor : customColors.onYellow,
            }
        case RecyclableType.COMPOSTABLE:
            return {
                color : customColors.dullBrown,
                onColor : customColors.onDullBrown,
            }
        default:
            return {
                color : customColors.yellow,
                onColor : customColors.onYellow,
            }
    }
}

// Distinct products needed to reach each level.
const LEVEL_THRESHOLDS = {
    [UserLevel.AVANZADO] : 12,
    [UserLevel.EXPERTO] : 32,
    [UserLevel.MAESTRO] : 58,
};

export function getUserLevel(discovered : number) : UserLevel {
    if(discovered < LEVEL_THRESHOLDS[UserLevel.AVANZADO]) return UserLevel.INICIADO;
    if(discovered < LEVEL_THRESHOLDS[UserLevel.EXPERTO]) return UserLevel.AVANZADO;
    if(discovered < LEVEL_THRESHOLDS[UserLevel.MAESTRO]) return UserLevel.EXPERTO;
    else return UserLevel.MAESTRO;
}

// Products needed to reach the next level; the last level returns its own threshold.
export function getLevelTarget(level : UserLevel) {
    switch(level) {
        case UserLevel.INICIADO:
            return LEVEL_THRESHOLDS[UserLevel.AVANZADO];
        case UserLevel.AVANZADO:
            return LEVEL_THRESHOLDS[UserLevel.EXPERTO];
        case UserLevel.EXPERTO:
        case UserLevel.MAESTRO:
            return LEVEL_THRESHOLDS[UserLevel.MAESTRO];
    }
}

export function getNextLevel(level : UserLevel) {
    const levelIndex = Object.values(UserLevel).indexOf(level);
    return Object.values(UserLevel).length > levelIndex + 1 ? Object.values(UserLevel)[levelIndex + 1] : null;
}

export function getLevelProgress(discovered : number) {
    const level = getUserLevel(discovered);
    switch(level) {
        case UserLevel.INICIADO:
            return getProgressBetween(discovered, 0, LEVEL_THRESHOLDS[UserLevel.AVANZADO]);
        case UserLevel.AVANZADO:
            return getProgressBetween(discovered, LEVEL_THRESHOLDS[UserLevel.AVANZADO], LEVEL_THRESHOLDS[UserLevel.EXPERTO]);
        case UserLevel.EXPERTO:
            return getProgressBetween(discovered, LEVEL_THRESHOLDS[UserLevel.EXPERTO], LEVEL_THRESHOLDS[UserLevel.MAESTRO]);
        case UserLevel.MAESTRO:
            return 100;
    }
}

function getProgressBetween(discovered : number, start : number, end : number) {
    return Math.round(((discovered - start) / (end - start)) * 100);
}

export function getIconForLevel(level : UserLevel) {
    switch(level) {
        case UserLevel.INICIADO:
            return 'school';
        case UserLevel.AVANZADO:
            return 'hexagram';
        case UserLevel.EXPERTO:
            return 'rocket-launch';
        case UserLevel.MAESTRO:
            return 'creation';
    }
}

// Get an icon name for a given prediction, based on its product id/category.
export function getIconForPrediction(prediction : Prediction) : IconSource {
    const productId = prediction.product.$id as ProductId;
    switch(productId) {
        case 'ALUMINIUM_FOIL':
            return getIcon('foil-roll');
        case 'ALUMINIUM_CAN':
            return getIcon('soda-can');
        case 'STEEL_CAN':
            return getIcon('tin-can');
        case 'CARDBOARD_BOX':
        case 'CORRUGATED_CARDBOARD':
        case 'EGG_CARTON':
        case 'CARDBOARD_TUBE':
            return 'package-variant'
        case 'TETRAPAK':
            return getIcon('cereal');
        case 'GLASS_BOTTLE':
            return getIcon('beer-bottle');
        case 'GLASS_JAR':
            return getIcon('glass-jar');
        case 'NEWSPAPER_MAGAZINE':
        case 'PAPER_SHEET':
            return 'newspaper'
        case 'BOOK':
            return 'book-open-blank-variant'
        case 'SHAMPOO_BOTTLE':
        case 'CLEANING_BOTTLE':
            return getIcon('dispenser');
        case 'PLASTIC_BOTTLE':
            return getIcon('water-bottle');
        case 'BATTERY':
            return 'battery';
        case 'LIGHT_BULB':
            return 'lightbulb';
        case 'ELECTRIC_CABLE':
            return 'cable-data';
        case 'SMARTPHONE_TABLET':
        case 'LAPTOP':
            return 'cellphone';
        case 'STYROFOAM_CONTAINER':
        case 'STYROFOAM_TRAY':
            return 'food-takeout-box';
        case 'STYROFOAM_CUP':
            return getIcon('coffee-cup');
        case 'CLOTHING':
            return getIcon('pant');
        case 'BEDSHEET':
        case 'TOWEL':
            return 'tshirt-crew';
        case 'SHOES':
            return 'shoe-formal';
        default:
            return getIconForRecyclable(prediction.product.category)
    }
}

export function getIconForRecyclable(clazz : Recyclable) {
    switch(clazz) {
        case Recyclable.METAL:
            return getIcon('soda-can');
        case Recyclable.CARTON:
            return 'package-variant';
        case Recyclable.GLASS:
            return 'mirror';
        case Recyclable.PAPER:
            return 'newspaper';
        case Recyclable.PLASTIC:
            return getIcon('water-bottle');
        case Recyclable.RAEE:
            return 'cellphone';
        case Recyclable.STYROFOAM:
            return 'food-takeout-box';
        case Recyclable.TEXTIL:
            return 'tshirt-crew';
        case Recyclable.ORGANIC:
            return 'leaf';
        default:
            return 'help';
    }
}

export const TOTAL_PRODUCT_COUNT = Object.keys(ProductType).length;
