import logger from './logger';
import { CombinedProductWithAllRequiredData } from 'controllers/packing.controller';
import BaselinkerController from 'controllers/baselinker.controller';
import OptimaDBController from 'controllers/optimaDB.controller';

export async function checkDimensions(orderId: string) {
    const baselinkerController = new BaselinkerController();
    const order = await baselinkerController.fetchOrder(orderId);
    let products: CombinedProductWithAllRequiredData[] = [];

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

            logger.info(
                `Produkt baselinker: ${JSON.stringify(baselinkerProduct)}`,
            );

            if (
                !baselinkerProduct ||
                !baselinkerProduct.height ||
                !baselinkerProduct.width ||
                !baselinkerProduct.length ||
                !baselinkerProduct.weight
            ) {
                return [];
            }

            const product: CombinedProductWithAllRequiredData = {
                sku: innerProduct.sku,
                price: innerProduct.price_brutto,
                dimentions: [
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

            const product: CombinedProductWithAllRequiredData = {
                sku: innerProduct.sku,
                dimentions: [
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

    return products;
}
