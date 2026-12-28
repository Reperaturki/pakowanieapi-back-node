import { CombinedProductWithAllRequiredData } from '../../controllers/packing.controller';
import { CarrierCode } from '../../constants/carrierMap';
import { carriersDetails } from '../../constants/carriersDetails';
import { calculateLockerParcels } from './lockerCalculator';
import { calculateCourierParcels } from './carrierCalculator';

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
