import { Request, Response, NextFunction } from 'express';
import BaselinkerController from './baselinker.controller';
import { calculateOrderWeight, checkDimensions } from '../utils/packingUtils';
import { CombinedProductWithAllRequiredData } from './packing.controller';
import logger from '../utils/logger';
import GLSController from './gls.controller';
import type { adePreparingBox_Insert_Request } from '../models/glsWSDL';

export default class DocsController {
    private static async createGlsShippingLabel(
        baselinkerController: BaselinkerController,
        orderId: number,
        consignData: adePreparingBox_Insert_Request['consign_prep_data'],
    ) {
        const glsController = new GLSController();
        const sessionId = await glsController.loginUser();

        try {
            const parcelId = await glsController.insertPreparingBox({
                session: sessionId,
                consign_prep_data: consignData,
            });
            const parcelLabel = await glsController.getConsignLabel(
                sessionId,
                parcelId,
            );
            await baselinkerController.setOrderShippingLabel(parcelLabel, orderId);
        } finally {
            await glsController.logoutUser(sessionId);
        }
    }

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

            const orderWeight = calculateOrderWeight(products);
            await DocsController.createGlsShippingLabel(
                baselinkerController,
                order.value.order_id,
                {
                    rname1: 'Olza Logistic - Reperaturki.pl',
                    rcountry: 'PL',
                    rzipcode: '43-419',
                    rcity: 'HAZLACH',
                    rstreet: 'Cieszyńska 11',
                    rphone: '+48334457030',
                    references: order.value.invoice_fullname,
                    quantity: 1,
                    weight: orderWeight > 30 ? 30 : orderWeight,
                },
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

    static async setDynamicGlsShipingLabel(
        req: Request,
        res: Response,
        next: NextFunction,
    ) {
        try {
            const { 
                zamowienie,
                waga, 
                nazwa_odbiorcy,
                kod_kraju,
                kod_pocztowy,
                miasto,
                ulica,
                telefon,
                referencje,
             } = req.query;

            if (!zamowienie || !waga || !nazwa_odbiorcy || !kod_kraju || !kod_pocztowy || !miasto || !ulica || !telefon || !referencje) {
                res.status(422).json({
                    msg: 'One or more required properties are missing!',
                });
                return;
            }

            const baselinkerController = new BaselinkerController();
            const order = await baselinkerController.fetchOrder(zamowienie as string);
            let products: CombinedProductWithAllRequiredData[] | string = await checkDimensions(zamowienie as string);
            if (typeof products === 'string') {
                res.status(406).json({
                    error: 'Invalid product dimensions',
                });
                return;
            }

            await DocsController.createGlsShippingLabel(
                baselinkerController,
                order.value.order_id,
                {
                    rname1: nazwa_odbiorcy as string,
                    rcountry: kod_kraju as string,
                    rzipcode: kod_pocztowy as string,
                    rcity: miasto as string,
                    rstreet: ulica as string,
                    rphone: telefon as string,
                    references: referencje as string,
                    quantity: 1,
                    weight: Number(waga) > 30 ? 30 : Number(waga),
                },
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
