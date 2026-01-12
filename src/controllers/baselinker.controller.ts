import BaselinkerOrder, {
    GetNewReceiptsResponse,
    type BaselinkerOrderProps,
} from '../models/baselinkerOrder';
import { BaselinkerProduct } from '../models/baselinkerOrder';
import axios from 'axios';
import queryString from 'querystring';
import 'dotenv/config';
import logger from '../utils/logger';
import querystring from 'querystring';
import GLSController from './gls.controller';
import { CombinedProductWithAllRequiredData } from './packing.controller';

const { BASELINKER_API_TOKEN, BASELINKER_INVENTORY_ID } = process.env;

const config = {
    headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'X-BLToken': BASELINKER_API_TOKEN,
    },
};
interface RequestData {
    [key: string]: string;
}

export default class BaselinkerController {
    public async fetchOrder(orderId: string): Promise<BaselinkerOrder> {
        const MAX_RETRIES = 3;
        const RETRY_DELAY = 250;

        for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
            try {
                const fetchedOrder = await this.getOrderFromApi(orderId);

                if (!fetchedOrder) {
                    logger.warn(
                        `fetchOrder(): BL returned an empty response (attempt ${attempt}).`,
                    );
                } else if (
                    !fetchedOrder.products ||
                    fetchedOrder.products.length === 0
                ) {
                    logger.warn(
                        `fetchOrder(): BL returned order without products (attempt ${attempt}).`,
                    );
                } else {
                    return new BaselinkerOrder(fetchedOrder);
                }

                if (attempt < MAX_RETRIES) {
                    await new Promise((r) => setTimeout(r, RETRY_DELAY));
                    continue;
                }

                throw new Error(
                    `Baselinker did not return valid order data after ${MAX_RETRIES} attempts.`,
                );
            } catch (e) {
                logger.error(`fetchOrder() error attempt ${attempt}:`, e);

                if (attempt === MAX_RETRIES) {
                    throw e;
                }

                await new Promise((r) => setTimeout(r, RETRY_DELAY));
            }
        }

        throw new Error('Unexpected error in fetchOrder()');
    }

    private async getOrderFromApi(
        orderId: string,
    ): Promise<BaselinkerOrderProps> {
        try {
            const requestData: RequestData = {
                method: 'getOrders',
                parameters: JSON.stringify({
                    order_id: orderId,
                    include_custom_extra_fields: true,
                }),
            };

            const encodedData = queryString.encode(requestData);

            const response = await axios.post(
                'https://api.baselinker.com/connector.php',
                encodedData,
                config,
            );

            return response.data.orders[0] as unknown as BaselinkerOrderProps;
        } catch (e) {
            logger.error(e);
            throw e;
        }
    }

    public async getProductDetailsFromApi(
        productId: string,
    ): Promise<BaselinkerProduct> {
        try {
            const requestData: RequestData = {
                method: 'getInventoryProductsData',
                parameters: JSON.stringify({
                    inventory_id: BASELINKER_INVENTORY_ID,
                    products: [productId],
                }),
            };

            const encodedData = queryString.encode(requestData);

            const response = await axios.post(
                'https://api.baselinker.com/connector.php',
                encodedData,
                config,
            );

            return response.data.products[
                productId
            ] as unknown as BaselinkerProduct;
        } catch (e) {
            logger.error(e);
            throw e;
        }
    }

    public async getProducstDetailsFromApi(
        productsId: string[],
    ): Promise<Record<string, BaselinkerProduct>> {
        try {
            const requestData: RequestData = {
                method: 'getInventoryProductsData',
                parameters: JSON.stringify({
                    inventory_id: BASELINKER_INVENTORY_ID,
                    products: productsId,
                }),
            };

            const encodedData = queryString.encode(requestData);

            const response = await axios.post(
                'https://api.baselinker.com/connector.php',
                encodedData,
                config,
            );

            return response.data.products;
        } catch (e) {
            logger.error(e);
            throw e;
        }
    }

    public async updateOrderCarrierData(
        orderId: string,
        parcelsAmount: number,
        carrierName: string,
    ) {
        try {
            let baselinkerCustomFieldsToSend = {
                '77989': parcelsAmount,
                '77990': carrierName,
            };

            const requestData = {
                method: 'setOrderFields',
                parameters: JSON.stringify({
                    order_id: orderId,
                    custom_extra_fields: {
                        77989: baselinkerCustomFieldsToSend['77989'],
                        77990: baselinkerCustomFieldsToSend['77990'],
                    },
                }),
            };

            const encodedData = querystring.stringify(requestData);

            const response = await axios.post(
                'https://api.baselinker.com/connector.php',
                encodedData,
                config,
            );

            logger.info(JSON.stringify(response.data));
        } catch (e) {
            logger.error(e);
            throw e;
        }
    }

    public async getNewestReceipt(orderId: string) {
        const requestData: RequestData = {
            method: 'getReceipts',
            parameters: JSON.stringify({
                series_id: 0,
                id_from: 1,
            }),
        };

        const encodedData = queryString.encode(requestData);

        const response = await axios.post(
            'https://api.baselinker.com/connector.php',
            encodedData,
            config,
        );

        const data = response.data as GetNewReceiptsResponse;

        if (!data.receipts || data.receipts.length < 1) {
            throw new Error('Empty list of receipts');
        }

        const receipt = data.receipts.find(
            (o) => o.order_id === Number(orderId),
        );

        if (!receipt) {
            throw new Error('Receipt with provided order_id not found');
        }

        return receipt.receipt_id as unknown as string;
    }

    public async setOrderReceipt(receiptId: string) {
        const unixTime = Math.floor(Date.now() / 1000);

        const requestData: RequestData = {
            method: 'setOrderReceipt',
            parameters: JSON.stringify({
                receipt_id: receiptId,
                date: unixTime,
            }),
        };

        const encodedData = queryString.encode(requestData);

        const response = await axios.post(
            'https://api.baselinker.com/connector.php',
            encodedData,
            config,
        );

        if (response.data.status !== 'SUCCESS') {
            throw new Error('Setting order receipt failed');
        }
    }

    public async setOrderShippingLabel(
        orderDetails: BaselinkerOrder,
        orderProducts: CombinedProductWithAllRequiredData[],
    ) {
        try {
            let parcelWeight: number = 0;
            orderProducts.forEach((product) => {
                parcelWeight += product.weight * product.quantity;
            });
            const GLS_Controller = new GLSController();
            const sessionId = await GLS_Controller.loginUser();
            const parcelId = await GLS_Controller.insertPreparingBox(
                sessionId,
                orderDetails.value.invoice_fullname,
                parcelWeight,
            );
            const parcelLabel = await GLS_Controller.getConsignLabel(
                sessionId,
                parcelId,
            );

            const requestData: RequestData = {
                method: 'setOrderFields',
                parameters: JSON.stringify({
                    order_id: orderDetails.value.order_id,
                    custom_extra_fields: {
                        79845: {
                            title: 'List przewozowy - Cieszyn',
                            file: `data:${parcelLabel}`,
                        },
                    },
                }),
            };

            const encodedData = queryString.encode(requestData);

            const response = await axios.post(
                'https://api.baselinker.com/connector.php',
                encodedData,
                config,
            );

            if (response.data.status !== 'SUCCESS') {
                throw new Error(
                    'Baselinker error while uploading the shipping label',
                );
            }
        } catch (e) {
            throw new Error(
                `Error occurred while setting parcel shipping label: ${e}`,
            );
        }
    }
}
