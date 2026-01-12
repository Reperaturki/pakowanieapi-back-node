import { CombinedProductWithAllRequiredData } from '../controllers/packing.controller';
import logger from './logger';

export function canFitInDpdCarrier(product: {
    dimensions: number[];
    sku: string;
    price: number;
}): boolean {
    if (product.sku === '' && product.price <= 0) return true;

    const sortedProductDimentions = [...product.dimensions].sort(
        (a, b) => b - a,
    );

    const longestSideFits = sortedProductDimentions[0] <= 200;

    if (!longestSideFits) return false;

    return (
        sortedProductDimentions[0] +
            sortedProductDimentions[1] +
            sortedProductDimentions[2] <=
        300
    );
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

    const suggestedCarrier = 'Kurier GLS';
    const productVolumes = [];
    let totalVolume = 0;
    let totalWeight = 0;

    for (const product of products) {
        if (
            !product.dimensions ||
            product.dimensions.length !== 3 ||
            product.dimensions.some((dim) => dim <= 0)
        ) {
            return {
                error: true,
                message: `Produkt ${
                    product.sku
                } ma niepoprawne wymiary: ${JSON.stringify(
                    product.dimensions,
                )}`,
            };
        }

        if (product.weight <= 0) {
            return {
                error: true,
                message: `Produkt ${product.sku} ma niepoprawną wagę: ${product.weight}`,
            };
        }

        if (!canFitInDpdCarrier(product)) {
            return {
                error: true,
                message: `Produkt ${
                    product.sku
                } o wymiarach ${product.dimensions.join(
                    'x',
                )} nie zmieści się do paczki kuriera GLS.`,
            };
        }

        totalWeight += product.weight * product.quantity;

        const volume =
            product.dimensions.reduce((a, b) => a * b) * product.quantity;
        productVolumes.push(volume);
        totalVolume += volume;

        logger.info(`Wymiary produktu: ${product.dimensions}`);

        logger.info(
            `Łączna suma boków produktu: ${
                (product.dimensions[0] +
                    product.dimensions[1] +
                    product.dimensions[2]) *
                product.quantity
            }`,
        );
    }

    logger.info(`Łączna objętość produktów: ${totalVolume}`);
    let maxParcelVolume = 300 ** 3 / 6;

    logger.info(`Maksymalna objętość paczki: ${maxParcelVolume}`);
    let parcelsNeeded = Math.ceil(totalVolume / maxParcelVolume);

    logger.info(
        `Liczba wymaganych paczek z objętości produktów: ${parcelsNeeded}`,
    );

    const weightPerParcel = totalWeight / parcelsNeeded;

    if (weightPerParcel > 31) {
        parcelsNeeded = Math.ceil(totalWeight / 31);
    }

    logger.info(
        `Liczba wymaganych paczek bo sprawdzeniu wagi: ${parcelsNeeded}`,
    );

    return { suggestedCarrier, parcelsNeeded };
}
