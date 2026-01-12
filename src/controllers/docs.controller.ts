import { Request, Response, NextFunction } from 'express';
import BaselinkerController from './baselinker.controller';
import { checkDimensions } from '../utils/packingUtils';
import { CombinedProductWithAllRequiredData } from './packing.controller';
import logger from '../utils/logger';

export default class DocsController {
    static async setShippingLabelOlza(
        req: Request,
        res: Response,
        next: NextFunction,
    ) {
        try {
            const { zamowienie } = req.query;

            if (!zamowienie) {
                res.status(422).json({
                    msg: 'Zamowienie property is required!',
                });
                return;
            }

            const baselinkerController = new BaselinkerController();

            const newestReceiptId = await baselinkerController.getNewestReceipt(
                zamowienie as string,
            );

            //await baselinkerController.setOrderReceipt(newestReceiptId);

            const order = await baselinkerController.fetchOrder(
                zamowienie as string,
            );
            let products: CombinedProductWithAllRequiredData[] | string =
                await checkDimensions(zamowienie as string);

            if (typeof products === 'string') {
                res.status(406).json({
                    error: 'Invalid product dimensions',
                });
                return;
            }

            await baselinkerController.setOrderShippingLabel(
                order,
                products,
                newestReceiptId,
            );

            res.status(200).json({
                message: 'Shipping label created',
            });
        } catch (e) {
            logger.error(e);
            res.status(500).json({ msg: `There was an error: ${e}` });
            return;
        }
    }
}
