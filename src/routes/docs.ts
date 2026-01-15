import { Router } from 'express';
import DocsController from '../controllers/docs.controller';

const docsRouter = Router();

docsRouter.head('/olza-shipment-list', DocsController.setShippingLabelOlza);

export default docsRouter;
