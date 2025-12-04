import BaselinkerOrder, {
    type BaselinkerOrderProps,
} from '../models/baselinkerOrder';
import { BaselinkerProduct } from '../models/baselinkerOrder';
import axios from 'axios';
import queryString from 'querystring';
import 'dotenv/config';
import logger from '../utils/logger';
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
        try {
            const fetchedOrder: BaselinkerOrderProps =
                await this.getOrderFromApi(orderId);

            return new BaselinkerOrder(fetchedOrder);
        } catch (e) {
            logger.error(e);
            throw e;
        }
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
}
