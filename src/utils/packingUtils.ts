import logger from './logger';
import { CombinedProductWithAllRequiredData } from '../controllers/packing.controller';
import BaselinkerController from '../controllers/baselinker.controller';
import OptimaDBController from '../controllers/optimaDB.controller';
import BaselinkerOrder from '../models/baselinkerOrder';
import { calculateParcels } from '../utils/parcelLocker';
import { calculateParcels as calculateMiniCarrierParcels } from '../utils/miniCarrier';
import { calculateParcels as calculateInPostCarrierParcels } from '../utils/inpostCarrier';
import { calculateParcels as calculateDpdParcels } from '../utils/dpdCarrier';
import { calculateParcels as calculateGlsParcels } from '../utils/glsCarrier';

const carrierMap = [
    {
        key: 'gls',
        patterns: [
            'Kurier GLS',
            'Przesyłka kurierska',
            'Kurier GLS pobranie',
            'Kurier GLS Pobranie',
            'Allegro Kurier DPD',
            'Allegro Kurier DPD Czechy',
            'Allegro Kurier DPD pobranie',
            'Kurier DPD Pobranie',
            'Allegro Kurier DPD Słowacja',
            'Allegro Kurier DPD Łotwa',
            'Allegro Kurier DPD Chorwacja',
            'Allegro Kurier DPD Węgry',
            'Kurier DPD',
            'Kurier DPD pobranie',
            'Allegro Kurier DHL',
            'Allegro Kurier DHL Czechy',
            'Allegro Kurier DPD (AD)',
            'Allegro Kurier DPD pobranie (AD)',
            'Allegro Automaty Paczkowe DPD (AD)',
            'Allegro One Punkt, DPD',
            'DPD Pobranie',
            'ERLI DPD Kurier - 10 kg',
            'DPD',
            'Allegro Kurier DHL (AD)',
            'Allegro Kurier DHL Słowacja',
            'Allegro Kurier DHL Węgry',
            'Allegro Odbiór w Punkcie DHL',
            'Allegro Automaty Paczkowe DHL Słowacja',
            'Allegro International Automaty Paczkowe Czechy',
            'Allegro Odbiór w Punkcie DHL Słowacja',
        ],
        includes: ['gls'],
    },

    {
        key: 'dpd',
        patterns: ['Allegro Odbiór w Punkcie DPD Pickup pobranie'],
        includes: ['dpd'],
    },

    {
        key: 'inpost-kurier',
        patterns: [
            'Kurier InPost',
            'ERLI InPost Kurier - 30 kg',
            'Kurier InPost Pobranie',
            'Kurier InPost pobranie',
        ],
        includes: ['inpost'],
    },

    {
        key: 'inpost-minikurier',
        patterns: [
            'Allegro miniKurier24 InPost pobranie',
            'Allegro miniKurier24 InPost',
        ],
        includes: ['minikurier'],
    },

    {
        key: 'inpost-paczkomat',
        patterns: [
            'ERLI InPost Paczkomaty 24/7 - 25 kg',
            'Allegro Paczkomaty InPost',
            'Allegro Paczkomaty InPost pobranie',
            'Paczkomaty InPost',
            'Paczkomaty InPost pobranie',
        ],
        includes: ['paczkomat'],
    },

    {
        key: 'allegro-one-box',
        patterns: [
            'Allegro One Box, DPD',
            'Allegro One Box, UPS',
            'Allegro Automat DHL BOX 24/7',
            'Allegro Automat DHL BOX 24/7 (AD)',
        ],
        includes: ['allegro one box'],
    },

    {
        key: 'orlen-paczka',
        patterns: [
            'Allegro Automat ORLEN Paczka',
            'Allegro Odbiór w Punkcie ORLEN Paczka',
        ],
        includes: ['orlen paczka'],
    },

    {
        key: 'olza-logistics',
        patterns: [
            'Czechy pobranie (allegro.cz)',
            'Allegro Kurier DHL Czechy pobranie (allegro.cz) (PLN)',
            'Allegro International Kurier Czechy pobranie, InPost (allegro.cz) (CZK)',
            'Allegro Kurier DPD Czechy pobranie (allegro.cz) (EUR)',
            'Allegro Kurier DPD Słowacja pobranie (allegro.sk) (CZK)',
            'Allegro Kurier DHL Słowacja pobranie (allegro.sk) (PLN)',
            'Allegro International Kurier Słowacja pobranie (allegro.sk) (EUR)',
            'Allegro Kurier DPD Czechy pobranie (allegro.cz) (PLN)',
            'Allegro Kurier DPD Słowacja pobranie (allegro.sk) (PLN)',
            'Allegro Kurier DPD Czechy pobranie (allegro.cz) (HUF)',
            'Allegro Kurier DPD Słowacja pobranie (allegro.sk) (HUF)',
            'Czechy pobranie',
            'Węgry pobranie',
            'Słowacja pobranie',
            'Allegro Kurier UPS Słowacja pobranie',
            'Allegro Kurier UPS Węgry pobranie',
            'Allegro Kurier UPS Czechy pobranie',
            'Allegro Kurier DHL Węgry pobranie',
            'Allegro Kurier DHL Słowacja pobranie',
            'Allegro Kurier DHL Czechy pobranie',
            'Allegro Kurier DPD Słowacja pobranie',
            'Allegro Kurier DPD Czechy pobranie',
            'Allegro Kurier DPD Węgry pobranie',
            'Courier COD',
            'Courier',
        ],
        includes: ['olza'],
    },
];

export function mapCarrierCode(carrierCode: string): string {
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
    carrierCodeToDb: string,
    order: BaselinkerOrder,
    products: CombinedProductWithAllRequiredData[],
) {
    const baselinkerController = new BaselinkerController();
    const orderId = String(order.value.order_id);

    switch (carrierCodeToDb) {
        case 'inpost-paczkomat': {
            const result = calculateParcels(products, 25);
            return baselinkerController.updateOrderCarrierData(
                orderId,
                'error' in result ? 0 : result.parcelsNeeded,
                'error' in result
                    ? result.message
                    : `Paczkomat: ${result.suggestedLocker}`,
            );
        }

        case 'inpost-minikurier': {
            const result = calculateMiniCarrierParcels(products);
            return baselinkerController.updateOrderCarrierData(
                orderId,
                'error' in result ? 0 : result.parcelsNeeded,
                'error' in result ? result.message : result.suggestedCarrier,
            );
        }

        case 'inpost-kurier': {
            const result = calculateInPostCarrierParcels(products);
            return baselinkerController.updateOrderCarrierData(
                orderId,
                'error' in result ? 0 : result.parcelsNeeded,
                'error' in result ? result.message : result.suggestedCarrier,
            );
        }

        case 'allegro-one-box': {
            const result = calculateParcels(products);
            return baselinkerController.updateOrderCarrierData(
                orderId,
                'error' in result ? 0 : result.parcelsNeeded,
                'error' in result
                    ? result.message
                    : `Allegro One Box: ${result.suggestedLocker}`,
            );
        }

        case 'orlen-paczka': {
            const result = calculateParcels(products);
            return baselinkerController.updateOrderCarrierData(
                orderId,
                'error' in result ? 0 : result.parcelsNeeded,
                'error' in result
                    ? result.message
                    : `Orlen Paczka: ${result.suggestedLocker}`,
            );
        }

        case 'dpd': {
            const result = calculateDpdParcels(products);
            return baselinkerController.updateOrderCarrierData(
                orderId,
                'error' in result ? 0 : result.parcelsNeeded,
                'error' in result ? result.message : result.suggestedCarrier,
            );
        }

        case 'olza-logistics': {
            const result = calculateGlsParcels(products);
            return baselinkerController.updateOrderCarrierData(
                orderId,
                'error' in result ? 0 : result.parcelsNeeded,
                'error' in result ? result.message : 'Olza Logistic',
            );
        }

        default: {
            const result = calculateGlsParcels(products);
            return baselinkerController.updateOrderCarrierData(
                orderId,
                'error' in result ? 0 : result.parcelsNeeded,
                'error' in result ? result.message : result.suggestedCarrier,
            );
        }
    }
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

export function calculateOrderWeight(products: CombinedProductWithAllRequiredData[]) {
    let weight = 0;
    for (const product of products) {
        weight += product.weight * product.quantity;
    }
    return weight;
}
