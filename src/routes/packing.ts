import { Router } from 'express';
import PackingController from '../controllers/packing.controller';
import auth from '../middlewares/auth';
import warehouseOrShopOrAdmin from '../middlewares/warehouseOrShopOrAdmin';

const packingRouter = Router();

packingRouter.head('/', PackingController.createPackage);
packingRouter.head('/start', PackingController.startPacking);
packingRouter.head('/dimensions', PackingController.checkDimensionsForBaselinker);
packingRouter.head('/create', PackingController.createPackageToBeShipped);
packingRouter.head('/delivered', PackingController.delivered);
packingRouter.head('/cancel', PackingController.cancelPackage);
packingRouter.get('/for-worker', auth, PackingController.getStatisticsForWorker);
packingRouter.get(
    '/for-admin',
    auth,
    warehouseOrShopOrAdmin,
    PackingController.getStatisticsForAdmin,
);
packingRouter.get(
    '/remaining',
    auth,
    warehouseOrShopOrAdmin,
    PackingController.getRemainingPackages,
);

packingRouter.head('/romania/update-price', PackingController.updatePriceForRomanianPackage);

export default packingRouter;
