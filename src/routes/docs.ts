import { Router } from 'express';
import DocsController from '../controllers/docs.controller';

const docsRouter = Router();

docsRouter.head('/olza-shipment-list', DocsController.setShippingLabelOlza);
docsRouter.head('/dynamic-gls-shipment-list', DocsController.setDynamicGlsShipingLabel);

export default docsRouter;
