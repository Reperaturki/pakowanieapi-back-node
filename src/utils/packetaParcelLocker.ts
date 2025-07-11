import { CombinedProductWithAllRequiredData } from '../controllers/packing.controller';

export function canFitInPacketaParcelLocker(
    product: { dimentions: number[]; sku: string; price: number },
    locker: { dimensions: number[] },
): boolean {
    if (product.sku === '' && product.price <= 0) return true;

    const sortedProductDimensions = [...product.dimentions].sort(
        (a, b) => b - a,
    );
    const sortedLockerDimensions = [...locker.dimensions].sort((a, b) => b - a);

    return sortedProductDimensions.every(
        (dim, index) => dim <= sortedLockerDimensions[index],
    );
}

export function calculateParcels(
    products: CombinedProductWithAllRequiredData[],
    maxWeight: number = 15,
):
    | { suggestedLocker: string; parcelsNeeded: number }
    | { error: boolean; message: string } {
    if (products.length === 0) {
        return {
            error: true,
            message: 'Brak produktów w zamówieniu',
        };
    }

    const parcelLockerSizes = [
        {
            name: 'A',
            dimensions: [36, 45, 61],
            maxWeight,
            maxVolume: 36 * 45 * 61,
        },
    ];

    let totalVolume = 0;
    let totalWeight = 0;
    const productVolumes = [];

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
            product.dimentions.reduce((a, b) => a * b) * product.quantity;
        totalVolume += productVolume;
        totalWeight += product.weight * product.quantity;

        const fitsInAnyLocker = parcelLockerSizes.some((locker) =>
            canFitInPacketaParcelLocker(product, locker),
        );

        if (!fitsInAnyLocker) {
            return {
                error: true,
                message: `Produkt ${
                    product.sku
                } o wymiarach ${product.dimentions.join(
                    'x',
                )} nie zmieści się do automatu paczkowego`,
            };
        }

        productVolumes.push({
            volume: productVolume,
            quantity: product.quantity,
        });
    }

    let parcelsNeeded = 0;

    for (const locker of parcelLockerSizes) {
        const lockerCapacity = locker.maxVolume * 0.75;
        parcelsNeeded = Math.ceil(totalVolume / lockerCapacity);

        if (
            parcelsNeeded > 0 &&
            parcelsNeeded * lockerCapacity >= totalVolume &&
            products.every((product) =>
                canFitInPacketaParcelLocker(product, locker),
            )
        ) {
            break;
        }
    }

    const largestLocker = parcelLockerSizes[parcelLockerSizes.length - 1];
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
        parcelLockerSizes.find(
            (locker) =>
                locker.maxVolume * 0.75 >= totalVolume / parcelsNeeded &&
                products.every((product) =>
                    canFitInPacketaParcelLocker(product, locker),
                ),
        )?.name || largestLocker.name;

    parcelsNeeded = Math.max(1, parcelsNeeded);

    return { suggestedLocker, parcelsNeeded };
}
