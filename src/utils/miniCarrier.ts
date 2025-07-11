import { CombinedProductWithAllRequiredData } from '../controllers/packing.controller';
import logger from './logger';

export function canFitInMiniCarrier(product: {
    dimentions: number[];
    sku: string;
    price: number;
}): boolean {
    if (product.sku === '' && product.price <= 0) return true;

    const sortedDimensions = [...product.dimentions].sort((a, b) => b - a);

    const longestSideFits = sortedDimensions[0] <= 80;
    const totalDimensionsSum = sortedDimensions.reduce((a, b) => a + b, 0);

    return longestSideFits && totalDimensionsSum <= 160;
}

export function calculateParcels(
    products: CombinedProductWithAllRequiredData[],
):
    | { suggestedCarrier: string; parcelsNeeded: number }
    | { error: boolean; message: string } {
    if (products.length === 0) {
        return {
            error: true,
            message: 'Brak produktów w zamówieniu',
        };
    }

    const suggestedCarrier = 'Minikurier InPost';
    const productVolumes = [];
    let totalVolume = 0;
    let totalWeight = 0;

    for (const product of products) {
        if (
            !product.dimentions ||
            product.dimentions.length !== 3 ||
            product.dimentions.some((dim) => dim <= 0)
        ) {
            return {
                error: true,
                message: `Produkt ${
                    product.sku
                } ma niepoprawne wymiary: ${JSON.stringify(
                    product.dimentions,
                )}`,
            };
        }

        if (product.weight <= 0) {
            return {
                error: true,
                message: `Produkt ${product.sku} ma niepoprawną wagę: ${product.weight}`,
            };
        }

        if (!canFitInMiniCarrier(product)) {
            return {
                error: true,
                message: `Produkt ${
                    product.sku
                } o wymiarach ${product.dimentions.join(
                    'x',
                )} nie zmieści się do paczki Minikuriera.`,
            };
        }

        totalWeight += product.weight * product.quantity;

        const volume =
            product.dimentions.reduce((a, b) => a * b) * product.quantity;
        productVolumes.push(volume);
        totalVolume += volume;

        logger.info(`Wymiary produktu: ${product.dimentions}`);

        logger.info(
            `Łączna suma boków produktu: ${
                (product.dimentions[0] +
                    product.dimentions[1] +
                    product.dimentions[2]) *
                product.quantity
            }`,
        );
    }

    logger.info(`Łączna objętość produktów: ${totalVolume}`);
    let maxParcelVolume = 160 ** 3 / 6;

    logger.info(`Maksymalna objętość paczki: ${maxParcelVolume}`);
    let parcelsNeeded = Math.ceil(totalVolume / maxParcelVolume);

    logger.info(
        `Liczba wymaganych paczek z objętości produktów: ${parcelsNeeded}`,
    );

    const weightPerParcel = totalWeight / parcelsNeeded;

    if (weightPerParcel > 10) {
        parcelsNeeded = Math.ceil(totalWeight / 10);
    }

    logger.info(
        `Liczba wymaganych paczek bo sprawdzeniu wagi: ${parcelsNeeded}`,
    );

    return { suggestedCarrier, parcelsNeeded };
}
