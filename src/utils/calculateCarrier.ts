import { CombinedProductWithAllRequiredData } from 'controllers/packing.controller';
import { CarrierCode } from '../constants/carrierMap';
import {
    carriersDetails,
    CourierCarrierDetails,
    LockerCarrierDetails,
} from '../constants/carriersDetails';
import logger from './logger';
import { LockerDetails } from '../constants/lockersDimensions';

export function validateParcel(
    products: CombinedProductWithAllRequiredData[],
    carrierCode: CarrierCode | string,
): { suggestedCarrier: string; parcelsNeeded: number } {
    if (!(carrierCode in carriersDetails)) {
        carrierCode = 'gls';
    }

    const carrierDetails = carriersDetails[carrierCode as CarrierCode];

    if (products.length === 0) {
        return {
            suggestedCarrier: 'Brak produktów w zamówieniu',
            parcelsNeeded: 0,
        };
    }

    if (carrierDetails.type === 'courier') {
        const packageDetails = calculateCourierParcels(
            products,
            carrierDetails,
        );

        if ('error' in packageDetails) {
            return {
                suggestedCarrier: packageDetails.message,
                parcelsNeeded: 0,
            };
        }

        return {
            suggestedCarrier: packageDetails.suggestedCarrier,
            parcelsNeeded: packageDetails.parcelsNeeded,
        };
    } else {
        const packageDetails = calculateLockerParcels(products, carrierDetails);

        if ('error' in packageDetails) {
            return {
                suggestedCarrier: packageDetails.message,
                parcelsNeeded: 0,
            };
        }

        return {
            suggestedCarrier: packageDetails.suggestedLocker,
            parcelsNeeded: packageDetails.parcelsNeeded,
        };
    }
}

function calculateLockerParcels(
    products: CombinedProductWithAllRequiredData[],
    carrierDetails: LockerCarrierDetails,
):
    | { suggestedLocker: string; parcelsNeeded: number }
    | { error: boolean; message: string } {
    if (products.length === 0) {
        return {
            error: true,
            message: 'Brak produktów w zamówieniu',
        };
    }

    let totalVolume = 0;
    let totalWeight = 0;
    const productVolumes = [];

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
                } nie ma podanych wymaganych wymiarów: ${JSON.stringify(
                    product,
                )}`,
            };
        }

        if (product.weight === 0) {
            return {
                error: true,
                message: `Produkt ${product.sku} nie ma podanej wagi`,
            };
        }

        const productVolume =
            product.dimensions.reduce((a, b) => a * b) * product.quantity;
        totalVolume += productVolume;
        totalWeight += product.weight * product.quantity;

        const fitsInAnyLocker = carrierDetails.lockerDetails.some((locker) =>
            canFitInLocker(product, locker),
        );
        if (!fitsInAnyLocker) {
            return {
                error: true,
                message: `Produkt ${
                    product.sku
                } o wymiarach ${product.dimensions.join(
                    'x',
                )} nie zmieści się do automatu paczkowego.`,
            };
        }

        productVolumes.push({
            volume: productVolume,
            quantity: product.quantity,
        });
    }

    let parcelsNeeded = 0;

    const lockerOptions = carrierDetails.lockerDetails
        .map((locker) => {
            const lockerCapacity = locker.maxVolume * 0.75;

            const fitsAll = products.every((p) => canFitInLocker(p, locker));
            if (!fitsAll) {
                return null;
            }

            const needed = Math.ceil(totalVolume / lockerCapacity);

            return {
                lockerName: locker.name,
                locker,
                parcelsNeeded: needed,
                lockerCapacity,
            };
        })
        .filter(Boolean);

    if (lockerOptions.length !== 0) {
        const minParcels = Math.min(
            ...lockerOptions.map((o) => o!.parcelsNeeded),
        );

        const bestOption = lockerOptions
            .filter((o) => o!.parcelsNeeded === minParcels)
            .sort((a, b) => a!.locker.maxVolume - b!.locker.maxVolume)[0];

        parcelsNeeded = bestOption!.parcelsNeeded;
    }

    const largestLocker =
        carrierDetails.lockerDetails[carrierDetails.lockerDetails.length - 1];
    const largestLockerCapacity = largestLocker.maxVolume * 0.75;
    if (
        parcelsNeeded === 0 ||
        parcelsNeeded * largestLockerCapacity < totalVolume
    ) {
        parcelsNeeded = Math.ceil(totalVolume / largestLockerCapacity);
    }

    const maxWeightPerParcel = largestLocker.maxWeight;
    if (totalWeight / parcelsNeeded > maxWeightPerParcel) {
        parcelsNeeded = Math.ceil(totalWeight / maxWeightPerParcel);
    }

    const suggestedLocker =
        carrierDetails.lockerDetails.find(
            (locker) =>
                locker.maxVolume * 0.75 >= totalVolume / parcelsNeeded &&
                products.every((product) => canFitInLocker(product, locker)),
        )?.name || largestLocker.name;

    parcelsNeeded = Math.max(1, parcelsNeeded);

    return {
        suggestedLocker: carrierDetails.nameForBaselinker + suggestedLocker,
        parcelsNeeded,
    };
}

function canFitInLocker(
    product: { dimensions: number[]; sku: string; price: number },
    locker: LockerDetails,
): boolean {
    if (product.sku === '' && product.price <= 0) return true;

    const sortedProductDimensions = [...product.dimensions].sort(
        (a, b) => b - a,
    );
    const sortedLockerDimensions = [...locker.dimensions].sort((a, b) => b - a);

    return sortedProductDimensions.every(
        (dim, index) => dim <= sortedLockerDimensions[index],
    );
}

function calculateCourierParcels(
    products: CombinedProductWithAllRequiredData[],
    carrierDetails: CourierCarrierDetails,
):
    | { suggestedCarrier: string; parcelsNeeded: number }
    | { error: boolean; message: string } {
    if (products.length === 0) {
        return {
            error: true,
            message: 'Brak produktów w zamówieniu',
        };
    }

    const suggestedCarrier = carrierDetails.nameForBaselinker;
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

        if (!canFitInParcel(product, carrierDetails)) {
            return {
                error: true,
                message: `Produkt ${
                    product.sku
                } o wymiarach ${product.dimensions.join(
                    'x',
                )} nie zmieści się do paczki ${suggestedCarrier}.`,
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
    let maxParcelVolume = carrierDetails.maxVolume;

    logger.info(`Maksymalna objętość paczki: ${maxParcelVolume}`);
    let parcelsNeeded = Math.ceil(totalVolume / maxParcelVolume);

    logger.info(
        `Liczba wymaganych paczek z objętości produktów: ${parcelsNeeded}`,
    );

    const weightPerParcel = totalWeight / parcelsNeeded;

    if (weightPerParcel > carrierDetails.maxWeight) {
        parcelsNeeded = Math.ceil(totalWeight / carrierDetails.maxWeight);
    }

    logger.info(
        `Liczba wymaganych paczek po sprawdzeniu wagi: ${parcelsNeeded}`,
    );

    return { suggestedCarrier, parcelsNeeded };
}

function canFitInParcel(
    product: {
        dimensions: number[];
        sku: string;
        price: number;
    },
    carrierDetails: CourierCarrierDetails,
): boolean {
    if (product.sku === '' && product.price <= 0) return true;

    const sortedProductDimentions = [...product.dimensions].sort(
        (a, b) => b - a,
    );

    const longestSideFits =
        sortedProductDimentions[0] <= carrierDetails.maxLongestSide;

    if (!longestSideFits) return false;

    return (
        sortedProductDimentions[0] +
            sortedProductDimentions[1] +
            sortedProductDimentions[2] <=
        carrierDetails.maxTotalDimensionsSum
    );
}
