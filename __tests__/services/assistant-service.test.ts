import {
    analyzeImage,
    createPredictionFromProduct,
    getColorForPrediction,
    getIconForLevel,
    getIconForPrediction,
    getIconForRecyclable,
    getLevelProgress,
    getLevelTarget,
    getNextLevel,
    getPredictionBoundingBoxes,
    getSelectedOrFirstBoundingBox,
    getUserLevel,
    isValidBoundingBox,
    TOTAL_PRODUCT_COUNT,
} from '@/services/assistant-service';
import {ProductType, Recyclable, RecyclableType, UserLevel} from '@/utils/types/shared-types';
import type {BoundingBox, Prediction, Product} from '@/utils/types/database';
import {customColors} from '@/utils/react';

// appwrite-client mock for analyzeImage
jest.mock('@/appwrite-client', () => ({
    functions: {createExecution: jest.fn()},
    ExecutionMethod: {POST: 'POST'},
    account: {}, tablesDb: {}, storage: {}, ID: {}, Query: {}, OAuthProvider: {},
}));

// resources mock so getIcon returns a predictable value
jest.mock('@/utils/resources', () => ({
    getIcon: (src: string) => `icon:${src}`,
}));

function makeProduct(overrides: Partial<Product> = {}): Product {
    return {
        $id: 'PLASTIC_BOTTLE',
        $createdAt: '',
        $updatedAt: '',
        name: 'Botella de Plástico',
        category: Recyclable.PLASTIC,
        description: '',
        recyclability: RecyclableType.RECYCLABLE,
        impact: [],
        tips: [],
        picture: '',
        recyclingProcess: null,
        ...overrides,
    };
}

function makePrediction(overrides: Partial<Prediction> = {}): Prediction {
    return {
        $id: 'pred-1',
        $createdAt: '',
        $updatedAt: '',
        product: makeProduct(),
        boxes: [],
        ...overrides,
    };
}

function makeBox(overrides: Partial<BoundingBox> = {}): BoundingBox {
    return {centerX: 10, centerY: 20, width: 100, height: 50, ...overrides};
}

describe('isValidBoundingBox', () => {
    it('true para una caja válida', () => {
        expect(isValidBoundingBox(makeBox())).toBe(true);
    });
    it('false para null', () => {
        expect(isValidBoundingBox(null)).toBe(false);
    });
    it('false para undefined', () => {
        expect(isValidBoundingBox(undefined)).toBe(false);
    });
    it('false si algún campo es null', () => {
        expect(isValidBoundingBox(makeBox({width: null}))).toBe(false);
    });
    it('false si width o height son 0', () => {
        expect(isValidBoundingBox(makeBox({width: 0}))).toBe(false);
        expect(isValidBoundingBox(makeBox({height: 0}))).toBe(false);
    });
});

describe('getPredictionBoundingBoxes', () => {
    it('filtra solo las cajas válidas', () => {
        const pred = makePrediction({
            boxes: [makeBox(), makeBox({width: 0}), makeBox({centerX: null}), makeBox({width: 5})],
        });
        expect(getPredictionBoundingBoxes(pred)).toHaveLength(2);
    });
    it('devuelve array vacío si no hay boxes', () => {
        expect(getPredictionBoundingBoxes(makePrediction({boxes: []}))).toEqual([]);
    });
});

describe('getSelectedOrFirstBoundingBox', () => {
    it('devuelve la caja en el índice seleccionado si es válida', () => {
        const pred = makePrediction({boxes: [makeBox({centerX: 1}), makeBox({centerX: 2})]});
        expect(getSelectedOrFirstBoundingBox(pred, 1)?.centerX).toBe(2);
    });
    it('cae a la primera si el índice seleccionado no es válido', () => {
        const pred = makePrediction({boxes: [makeBox({centerX: 1}), makeBox({centerX: 2})]});
        expect(getSelectedOrFirstBoundingBox(pred, 5)?.centerX).toBe(1);
    });
    it('cae a la primera si no se pasa índice', () => {
        const pred = makePrediction({boxes: [makeBox({centerX: 1})]});
        expect(getSelectedOrFirstBoundingBox(pred)?.centerX).toBe(1);
    });
    it('devuelve null si no hay cajas válidas', () => {
        const pred = makePrediction({boxes: [makeBox({width: 0})]});
        expect(getSelectedOrFirstBoundingBox(pred)).toBeNull();
    });
});

describe('createPredictionFromProduct', () => {
    it('crea una predicción con id prefijado y sin cajas', () => {
        const product = makeProduct({$id: 'GLASS_BOTTLE'});
        const pred = createPredictionFromProduct(product);
        expect(pred.$id).toBe('product-preview-GLASS_BOTTLE');
        expect(pred.boxes).toEqual([]);
        expect(pred.product).toBe(product);
    });
});

describe('analyzeImage', () => {
    const {functions} = require('@/appwrite-client');

    beforeEach(() => jest.clearAllMocks());

    it('devuelve el AssistantResult parseado cuando la ejecución es exitosa', async () => {
        const result = {status: 'SUCCESS', userPhoto: null};
        functions.createExecution.mockResolvedValue({responseBody: JSON.stringify(result)});

        const data = {base64: 'abc', width: 100, height: 100, extension: 'jpg', mimeType: 'image/jpeg'} as any;
        await expect(analyzeImage(data)).resolves.toEqual(result);
        expect(functions.createExecution).toHaveBeenCalledWith(expect.objectContaining({
            functionId: expect.any(String),
            method: 'POST',
            async: false,
        }));
    });

    it('devuelve null cuando la ejecución falla', async () => {
        functions.createExecution.mockRejectedValue(new Error('network'));
        const data = {base64: 'abc', width: 100, height: 100} as any;
        await expect(analyzeImage(data)).resolves.toBeNull();
    });
});

describe('getColorForPrediction', () => {
    it('RECYCLABLE → teal', () => {
        expect(getColorForPrediction(makePrediction({product: makeProduct({recyclability: RecyclableType.RECYCLABLE})})))
            .toEqual({color: customColors.teal, onColor: customColors.onTeal});
    });
    it('NOT_RECYCLABLE → cherry', () => {
        expect(getColorForPrediction(makePrediction({product: makeProduct({recyclability: RecyclableType.NOT_RECYCLABLE})})))
            .toEqual({color: customColors.cherry, onColor: customColors.onCherry});
    });
    it('DEPENDS → yellow', () => {
        expect(getColorForPrediction(makePrediction({product: makeProduct({recyclability: RecyclableType.DEPENDS})})))
            .toEqual({color: customColors.yellow, onColor: customColors.onYellow});
    });
    it('COMPOSTABLE → dullBrown', () => {
        expect(getColorForPrediction(makePrediction({product: makeProduct({recyclability: RecyclableType.COMPOSTABLE})})))
            .toEqual({color: customColors.dullBrown, onColor: customColors.onDullBrown});
    });
    it('default → yellow', () => {
        expect(getColorForPrediction(makePrediction({product: makeProduct({recyclability: 'OTRO' as any})})))
            .toEqual({color: customColors.yellow, onColor: customColors.onYellow});
    });
});

describe('getUserLevel', () => {
    it('INICIADO para < 12', () => {
        expect(getUserLevel(0)).toBe(UserLevel.INICIADO);
        expect(getUserLevel(11)).toBe(UserLevel.INICIADO);
    });
    it('AVANZADO para 12..31', () => {
        expect(getUserLevel(12)).toBe(UserLevel.AVANZADO);
        expect(getUserLevel(31)).toBe(UserLevel.AVANZADO);
    });
    it('EXPERTO para 32..57', () => {
        expect(getUserLevel(32)).toBe(UserLevel.EXPERTO);
        expect(getUserLevel(57)).toBe(UserLevel.EXPERTO);
    });
    it('MAESTRO para >= 58', () => {
        expect(getUserLevel(58)).toBe(UserLevel.MAESTRO);
        expect(getUserLevel(100)).toBe(UserLevel.MAESTRO);
    });
});

describe('getLevelTarget', () => {
    it('devuelve el objetivo de cada nivel', () => {
        expect(getLevelTarget(UserLevel.INICIADO)).toBe(12);
        expect(getLevelTarget(UserLevel.AVANZADO)).toBe(32);
        expect(getLevelTarget(UserLevel.EXPERTO)).toBe(58);
    });
    it('MAESTRO no tiene siguiente nivel: el objetivo es su propio umbral', () => {
        expect(getLevelTarget(UserLevel.MAESTRO)).toBe(58);
    });
    it('coincide con el umbral en que getUserLevel cambia de nivel', () => {
        expect(getUserLevel(getLevelTarget(UserLevel.INICIADO))).toBe(UserLevel.AVANZADO);
        expect(getUserLevel(getLevelTarget(UserLevel.AVANZADO))).toBe(UserLevel.EXPERTO);
        expect(getUserLevel(getLevelTarget(UserLevel.EXPERTO))).toBe(UserLevel.MAESTRO);
        expect(getLevelTarget(getUserLevel(15)) - 15).toBe(17);
    });
});

describe('getNextLevel', () => {
    it('devuelve el siguiente nivel', () => {
        expect(getNextLevel(UserLevel.INICIADO)).toBe(UserLevel.AVANZADO);
        expect(getNextLevel(UserLevel.AVANZADO)).toBe(UserLevel.EXPERTO);
        expect(getNextLevel(UserLevel.EXPERTO)).toBe(UserLevel.MAESTRO);
    });
    it('devuelve null para el último nivel', () => {
        expect(getNextLevel(UserLevel.MAESTRO)).toBeNull();
    });
});

describe('getLevelProgress', () => {
    // Level boundaries are 12/32/58 (getUserLevel uses <).
    // Each level starts at 0% and never reaches 100% before the next one.
    it('INICIADO: 0% en 0, 92% en 11', () => {
        expect(getLevelProgress(0)).toBe(0);
        expect(getLevelProgress(11)).toBe(92);
    });
    it('AVANZADO: 0% en 12, 15% en 15, 95% en 31', () => {
        expect(getLevelProgress(12)).toBe(0);
        expect(getLevelProgress(15)).toBe(15);
        expect(getLevelProgress(31)).toBe(95);
    });
    it('EXPERTO: 0% en 32, 96% en 57', () => {
        expect(getLevelProgress(32)).toBe(0);
        expect(getLevelProgress(57)).toBe(96);
    });
    it('MAESTRO: siempre 100%', () => {
        expect(getLevelProgress(58)).toBe(100);
        expect(getLevelProgress(200)).toBe(100);
    });
});

describe('getIconForLevel', () => {
    it('devuelve un icono por nivel', () => {
        expect(getIconForLevel(UserLevel.INICIADO)).toBe('school');
        expect(getIconForLevel(UserLevel.AVANZADO)).toBe('hexagram');
        expect(getIconForLevel(UserLevel.EXPERTO)).toBe('rocket-launch');
        expect(getIconForLevel(UserLevel.MAESTRO)).toBe('creation');
    });
});

describe('getIconForPrediction', () => {
    it('usa un icono específico para ALUMINIUM_FOIL', () => {
        const pred = makePrediction({product: makeProduct({$id: 'ALUMINIUM_FOIL'})});
        expect(getIconForPrediction(pred)).toBe('icon:foil-roll');
    });
    it('usa un icono string para CARDBOARD_BOX', () => {
        const pred = makePrediction({product: makeProduct({$id: 'CARDBOARD_BOX'})});
        expect(getIconForPrediction(pred)).toBe('package-variant');
    });
    it('cae a getIconForRecyclable para un id desconocido', () => {
        const pred = makePrediction({product: makeProduct({$id: 'UNKNOWN', category: Recyclable.GLASS})});
        expect(getIconForPrediction(pred)).toBe('mirror');
    });
    it('mapea ALUMINIUM_CAN a icon:soda-can', () => {
        expect(getIconForPrediction(makePrediction({product: makeProduct({$id: 'ALUMINIUM_CAN'})}))).toBe('icon:soda-can');
    });
    it('mapea STEEL_CAN a icon:tin-can', () => {
        expect(getIconForPrediction(makePrediction({product: makeProduct({$id: 'STEEL_CAN'})}))).toBe('icon:tin-can');
    });
    it('mapea TETRAPAK a icon:cereal', () => {
        expect(getIconForPrediction(makePrediction({product: makeProduct({$id: 'TETRAPAK'})}))).toBe('icon:cereal');
    });
    it('mapea GLASS_BOTTLE a icon:beer-bottle', () => {
        expect(getIconForPrediction(makePrediction({product: makeProduct({$id: 'GLASS_BOTTLE'})}))).toBe('icon:beer-bottle');
    });
    it('mapea GLASS_JAR a icon:glass-jar', () => {
        expect(getIconForPrediction(makePrediction({product: makeProduct({$id: 'GLASS_JAR'})}))).toBe('icon:glass-jar');
    });
    it('mapea BOOK a book-open-blank-variant', () => {
        expect(getIconForPrediction(makePrediction({product: makeProduct({$id: 'BOOK'})}))).toBe('book-open-blank-variant');
    });
    it('mapea BATTERY a battery', () => {
        expect(getIconForPrediction(makePrediction({product: makeProduct({$id: 'BATTERY'})}))).toBe('battery');
    });
    it('mapea LIGHT_BULB a lightbulb', () => {
        expect(getIconForPrediction(makePrediction({product: makeProduct({$id: 'LIGHT_BULB'})}))).toBe('lightbulb');
    });
    it('mapea ELECTRIC_CABLE a cable-data', () => {
        expect(getIconForPrediction(makePrediction({product: makeProduct({$id: 'ELECTRIC_CABLE'})}))).toBe('cable-data');
    });
    it('mapea STYROFOAM_CUP a icon:coffee-cup', () => {
        expect(getIconForPrediction(makePrediction({product: makeProduct({$id: 'STYROFOAM_CUP'})}))).toBe('icon:coffee-cup');
    });
    it('mapea CLOTHING a icon:pant', () => {
        expect(getIconForPrediction(makePrediction({product: makeProduct({$id: 'CLOTHING'})}))).toBe('icon:pant');
    });
    it('mapea SHOES a shoe-formal', () => {
        expect(getIconForPrediction(makePrediction({product: makeProduct({$id: 'SHOES'})}))).toBe('shoe-formal');
    });
});

describe('getIconForRecyclable', () => {
    it('METAL → icon:soda-can', () => {
        expect(getIconForRecyclable(Recyclable.METAL)).toBe('icon:soda-can');
    });
    it('CARTON → package-variant', () => {
        expect(getIconForRecyclable(Recyclable.CARTON)).toBe('package-variant');
    });
    it('GLASS → mirror', () => {
        expect(getIconForRecyclable(Recyclable.GLASS)).toBe('mirror');
    });
    it('PAPER → newspaper', () => {
        expect(getIconForRecyclable(Recyclable.PAPER)).toBe('newspaper');
    });
    it('PLASTIC → icon:water-bottle', () => {
        expect(getIconForRecyclable(Recyclable.PLASTIC)).toBe('icon:water-bottle');
    });
    it('RAEE → cellphone', () => {
        expect(getIconForRecyclable(Recyclable.RAEE)).toBe('cellphone');
    });
    it('STYROFOAM → food-takeout-box', () => {
        expect(getIconForRecyclable(Recyclable.STYROFOAM)).toBe('food-takeout-box');
    });
    it('TEXTIL → tshirt-crew', () => {
        expect(getIconForRecyclable(Recyclable.TEXTIL)).toBe('tshirt-crew');
    });
    it('ORGANIC → leaf', () => {
        expect(getIconForRecyclable(Recyclable.ORGANIC)).toBe('leaf');
    });
    it('default → help', () => {
        expect(getIconForRecyclable('OTRO' as any)).toBe('help');
    });
});

describe('TOTAL_PRODUCT_COUNT', () => {
    it('coincide con la cantidad de claves del enum ProductType', () => {
        expect(TOTAL_PRODUCT_COUNT).toBe(Object.keys(ProductType).length);
    });
});
