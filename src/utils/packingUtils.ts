import logger from './logger';
import { CombinedProductWithAllRequiredData } from '../controllers/packing.controller';
import BaselinkerController from '../controllers/baselinker.controller';
import OptimaDBController from '../controllers/optimaDB.controller';
import BaselinkerOrder from '../models/baselinkerOrder';
import { carrierMap, CarrierCode } from '../constants/carrierMap';
import { validateParcel } from './calculateCarrier';
import { carriersDetails } from '../constants/carriersDetails';

export function mapCarrierCode(carrierCode: string): CarrierCode | string {
    const lower = carrierCode.toLowerCase();

    for (const entry of carrierMap) {
        if (entry.patterns.includes(carrierCode)) return entry.key;
    }

    for (const entry of carrierMap) {
        if (entry.includes.some((str) => lower.includes(str))) return entry.key;
    }

    return carrierCode;
}

export async function setCarrierInBaselinker(
    carrierCodeToDb: CarrierCode | string,
    order: BaselinkerOrder,
    products: CombinedProductWithAllRequiredData[],
) {
    const baselinkerController = new BaselinkerController();
    const orderId = String(order.value.order_id);

    const carrierDetails = validateParcel(products, carrierCodeToDb);

    baselinkerController.updateOrderCarrierData(
        orderId,
        carrierDetails.parcelsNeeded,
        carrierDetails.suggestedCarrier,
    );
}

export async function checkDimensions(
    orderId: string,
): Promise<CombinedProductWithAllRequiredData[] | string> {
    const baselinkerController = new BaselinkerController();
    const order = await baselinkerController.fetchOrder(orderId);
    let products: CombinedProductWithAllRequiredData[] = [];
    let errorMessages: string[] = [];

    for (let i = 0; i < order.value.products.length; i++) {
        const innerProduct = order.value.products[i];
        const optimaProduct = await OptimaDBController.getProduct(
            innerProduct.sku,
        );

        logger.info(
            `Produkt SKU: ${innerProduct.sku} EAN: ${innerProduct.ean} ID Baselinker: ${innerProduct.product_id}`,
        );

        if (
            !optimaProduct ||
            optimaProduct.length === 0 ||
            !optimaProduct[0]['Twr_JMWysCm'] ||
            !optimaProduct[0]['Twr_JMSzerCm'] ||
            !optimaProduct[0]['Twr_JMDlugCm']
        ) {
            const baselinkerProduct =
                await baselinkerController.getProductDetailsFromApi(
                    innerProduct.product_id,
                );

            if (
                !baselinkerProduct ||
                !baselinkerProduct.height ||
                !baselinkerProduct.width ||
                !baselinkerProduct.length
            ) {
                errorMessages.push(
                    `[Produkt: ${innerProduct.sku};Niepoprawne wymiary]`,
                );
                continue;
            }

            if (!baselinkerProduct.weight && !innerProduct.weight) {
                errorMessages.push(
                    `[Produkt: ${innerProduct.sku};Niepoprawna waga]`,
                );
                continue;
            }

            logger.info(
                `Produkt baselinker: ${JSON.stringify(baselinkerProduct)}`,
            );

            const product: CombinedProductWithAllRequiredData = {
                sku: innerProduct.sku,
                price: innerProduct.price_brutto,
                dimensions: [
                    baselinkerProduct.height,
                    baselinkerProduct.width,
                    baselinkerProduct.length,
                ].sort((a, b) => b - a),
                quantity: innerProduct.quantity,
                weight: innerProduct.weight
                    ? innerProduct.weight
                    : baselinkerProduct.weight,
            };

            products.push(product);
        } else {
            logger.info(`Produkt optimy: ${JSON.stringify(optimaProduct)}`);

            if (!optimaProduct[0]['Twr_WagaKG'] && !innerProduct.weight) {
                errorMessages.push(`${innerProduct.sku};Niepoprawna waga`);
                continue; // Kontynuuj sprawdzanie innych produktów
            }

            const product: CombinedProductWithAllRequiredData = {
                sku: innerProduct.sku,
                dimensions: [
                    optimaProduct[0]['Twr_JMWysCm'],
                    optimaProduct[0]['Twr_JMSzerCm'],
                    optimaProduct[0]['Twr_JMDlugCm'],
                ].sort((a, b) => b - a),
                weight: optimaProduct[0]['Twr_WagaKG']
                    ? optimaProduct[0]['Twr_WagaKG']
                    : innerProduct.weight,
                quantity: innerProduct.quantity,
                price: innerProduct.price_brutto,
            };

            products.push(product);
        }
    }

    if (errorMessages.length > 0) {
        return errorMessages.join('');
    }

    return products;
}

export async function fetchOrderWithProductImages(baselinkerID: string) {
    try {
        const baselinkerController = new BaselinkerController();
        const order = await baselinkerController.fetchOrder(baselinkerID);

        const productsId = order.value.products.map((p) => p.product_id);

        const productsDetails =
            await baselinkerController.getProducstDetailsFromApi(productsId);

        for (const product of order.value.products) {
            const details = productsDetails[product.product_id];
            if (details?.images) {
                product.images = details.images;
            }
        }

        return order.value;
    } catch (e) {
        return null;
    }
}

export function calculateOrderWeight(
    products: CombinedProductWithAllRequiredData[],
) {
    let weight = 0;
    for (const product of products) {
        weight += product.weight * product.quantity;
    }
    return weight;
}
