import { CourierCarrierDetails } from '../../constants/carriersDetails';
import { CombinedProductWithAllRequiredData } from '../../controllers/packing.controller';

export function calculateCourierParcels(
    products: CombinedProductWithAllRequiredData[],
    carrierDetails: CourierCarrierDetails,
):
    | { suggestedCarrier: string; parcelsNeeded: number }
    | { error: boolean; message: string } {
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
    }

    let maxParcelVolume = carrierDetails.maxVolume;
    let parcelsNeeded = Math.ceil(totalVolume / maxParcelVolume);

    const weightPerParcel = totalWeight / parcelsNeeded;

    if (weightPerParcel > carrierDetails.maxWeight) {
        parcelsNeeded = Math.ceil(totalWeight / carrierDetails.maxWeight);
    }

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
