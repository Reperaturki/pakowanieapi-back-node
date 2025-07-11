import { Router } from 'express';
import WarehouseController from '../controllers/warehouse.controller';
import auth from '../middlewares/auth';
import admin from '../middlewares/admin';

const warehouseRouter = Router();

warehouseRouter.head('/shortage', WarehouseController.reportShortages);
warehouseRouter.get(
    '/ongoing-shortages',
    auth,
    WarehouseController.getOngoingShortages,
);
warehouseRouter.get(
    '/all-shortages',
    auth,
    admin,
    WarehouseController.getShortagesFromAllTime,
);
warehouseRouter.post('/mark-as-done', WarehouseController.markShortageDone);

export default warehouseRouter;
