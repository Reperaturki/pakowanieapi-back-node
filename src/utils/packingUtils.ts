import logger from './logger';
import { CombinedProductWithAllRequiredData } from '../controllers/packing.controller';
import BaselinkerController from '../controllers/baselinker.controller';
import OptimaDBController from '../controllers/optimaDB.controller';
import BaselinkerOrder from '../models/baselinkerOrder';
import { carrierMap, CarrierCode } from '../constants/carrierMap';
import { validateParcel } from './packing/validateParcel';
import prisma from '../utils/prismaClient';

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

    const products: CombinedProductWithAllRequiredData[] = [];
    const errorMessages: string[] = [];

    for (const innerProduct of order.value.products) {
        // CACHE
        const cachedDimensions = await prisma.productDimensionsCache.findFirst({
            where: {
                productSku: innerProduct.sku,
            },
        });

        if (cachedDimensions) {
            logger.info(`Produkt z cache: ${innerProduct.sku}`);

            products.push({
                sku: innerProduct.sku,
                dimensions: [
                    Number(cachedDimensions.height),
                    Number(cachedDimensions.width),
                    Number(cachedDimensions.length),
                ].sort((a, b) => b - a),
                weight: Number(cachedDimensions.weight),
                quantity: innerProduct.quantity,
                price: innerProduct.price_brutto,
            });

            continue;
        }

        // OPTIMA
        const optimaProduct = await OptimaDBController.getProduct(innerProduct.sku);

        if (optimaProduct && optimaProduct.length !== 0) {
            const optimaHeight = optimaProduct[0]['Twr_JMWysCm'];
            const optimaWidth = optimaProduct[0]['Twr_JMSzerCm'];
            const optimaLength = optimaProduct[0]['Twr_JMDlugCm'];
            const optimaWeight = optimaProduct[0]['Twr_WagaKG'] || innerProduct.weight;

            if (optimaHeight && optimaWidth && optimaLength && optimaWeight) {
                logger.info(`Produkt z optimy: ${innerProduct.sku}`);

                products.push({
                    sku: innerProduct.sku,
                    dimensions: [optimaHeight, optimaWidth, optimaLength].sort((a, b) => b - a),
                    weight: optimaWeight,
                    quantity: innerProduct.quantity,
                    price: innerProduct.price_brutto,
                });

                await prisma.productDimensionsCache.create({
                    data: {
                        productSku: innerProduct.sku,
                        height: optimaHeight,
                        width: optimaWidth,
                        length: optimaLength,
                        weight: optimaWeight,
                    },
                });

                continue;
            }
        }

        // BASELINKER
        const baselinkerProduct = await baselinkerController.getProductDetailsFromApi(
            innerProduct.product_id,
        );

        if (
            !baselinkerProduct ||
            !baselinkerProduct.height ||
            !baselinkerProduct.width ||
            !baselinkerProduct.length
        ) {
            errorMessages.push(`[Produkt: ${innerProduct.sku};Niepoprawne wymiary]`);
            continue;
        }

        const baselinkerWeight = innerProduct.weight || baselinkerProduct.weight;

        if (!baselinkerWeight) {
            errorMessages.push(`[Produkt: ${innerProduct.sku};Niepoprawna waga]`);
            continue;
        }

        logger.info(`Produkt z baselinkera: ${innerProduct.sku}`);

        products.push({
            sku: innerProduct.sku,
            price: innerProduct.price_brutto,
            dimensions: [
                baselinkerProduct.height,
                baselinkerProduct.width,
                baselinkerProduct.length,
            ].sort((a, b) => b - a),
            quantity: innerProduct.quantity,
            weight: baselinkerWeight,
        });

        await prisma.productDimensionsCache.create({
            data: {
                productSku: innerProduct.sku,
                height: baselinkerProduct.height,
                width: baselinkerProduct.width,
                length: baselinkerProduct.length,
                weight: baselinkerWeight,
            },
        });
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

        const productsDetails = await baselinkerController.getProducstDetailsFromApi(productsId);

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

export function calculateOrderWeight(products: CombinedProductWithAllRequiredData[]) {
    let weight = 0;
    for (const product of products) {
        weight += product.weight * product.quantity;
    }
    return weight;
}
