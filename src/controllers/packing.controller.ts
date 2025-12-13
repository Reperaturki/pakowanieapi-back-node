import { Request, Response, NextFunction } from 'express';
import prisma from '../utils/prismaClient';
import moment from 'moment';
import {
    emitNewOrder,
    emitOrderCanceled,
    emitOrderPacked,
} from '../config/socket';
import 'dotenv/config';
import BaselinkerController from './baselinker.controller';
import logger from '../utils/logger';
import {
    checkDimensions,
    fetchOrderWithProductImages,
    mapCarrierCode,
    setCarrierInBaselinker,
} from '../utils/packingUtils';
import { BaselinkerProduct } from '../models/baselinkerOrder';

export interface CombinedProductWithAllRequiredData {
    sku: string;
    price: number;
    dimentions: number[];
    weight: number;
    quantity: number;
}

export default class PackingController {
    static async createPackage(
        req: Request,
        res: Response,
        next: NextFunction,
    ) {
        try {
            const { login, zamowienie, location } = req.query;

            if (!login) {
                res.status(422).json({ msg: 'Missing login property!' });
                return;
            }
            if (!zamowienie) {
                res.status(422).json({ msg: 'Missing zamowienie property!' });
                return;
            }

            const exisingOrder = await prisma.packedOrder.findFirst({
                where: { baselinkerID: zamowienie as string },
            });

            if (!exisingOrder) {
                await prisma.packedOrder.create({
                    data: {
                        baselinkerID: zamowienie as string,
                        user: {
                            connect: {
                                login: login as string,
                            },
                        },
                    },
                });

                res.sendStatus(200);
                return;
            }

            // if (exisingOrder.isPacked) {
            //     res.status(403).json({ msg: `This order is already packed!` });
            //     return;
            // }

            if (login === 'widmo') {
                await prisma.packedOrder.update({
                    where: { id: exisingOrder.id },
                    data: { isPacked: true },
                });
            } else {
                await prisma.packedOrder.update({
                    where: {
                        id: exisingOrder.id,
                    },
                    data: {
                        isPacked: true,
                        user: {
                            connect: {
                                login: login as string,
                            },
                        },
                    },
                });
            }

            emitOrderPacked();

            res.sendStatus(200);
            return;
        } catch (e) {
            logger.error(e);
            res.status(500).json({ msg: `There was an error: ${e.message}` });
            return;
        }
    }

    static async checkDimensionsForBaselinker(
        req: Request,
        res: Response,
        next: NextFunction,
    ) {
        try {
            const baselinkerController = new BaselinkerController();
            const { zamowienie } = req.query;

            let products: CombinedProductWithAllRequiredData[] =
                await checkDimensions(zamowienie as string);

            if (!products || products.length === 0) {
                res.status(406).json({
                    msg: 'Dimensions error',
                });

                baselinkerController.updateOrderCarrierData(
                    zamowienie as string,
                    0,
                    'Dimsensions error!',
                );

                return;
            } else {
                res.sendStatus(200);
                return;
            }
        } catch (e) {
            logger.error(e);
            res.status(500).json({
                msg: `There was an error: ${e.message}`,
            });
            return;
        }
    }

    static async createPackageToBeShipped(
        req: Request,
        res: Response,
        next: NextFunction,
    ) {
        try {
            const { zamowienie, location } = req.query;

            if (!zamowienie) {
                res.status(422).json({
                    msg: 'Zamowienie property is required!',
                });
                return;
            }

            const exisingOrder = await prisma.packedOrder.findFirst({
                where: { baselinkerID: zamowienie as string },
            });

            if (exisingOrder) {
                res.status(403).json({ msg: 'This order already exists!' });
                return;
            }

            const carrierCode = req.query.carrier
                ? (req.query.carrier as string)
                : '';

            const carrierCodeToDb: string | undefined =
                mapCarrierCode(carrierCode);

            const orderToBeShipped = await prisma.packedOrder.create({
                data: {
                    baselinkerID: zamowienie as string,
                    isPacked: false,
                    carrierCode: carrierCodeToDb,
                    packingLocation: location
                        ? (location as string)
                        : undefined,
                },
            });

            emitNewOrder(orderToBeShipped);

            res.sendStatus(200);

            try {
                const baselinkerController = new BaselinkerController();

                const order = await baselinkerController.fetchOrder(
                    zamowienie as string,
                );

                let products: CombinedProductWithAllRequiredData[] =
                    await checkDimensions(zamowienie as string);

                if (!products || products.length === 0) {
                    res.status(406).json({
                        error: 'Invalid product dimensions',
                    });
                    return;
                }

                setCarrierInBaselinker(carrierCodeToDb, order, products);

                return;
            } catch (e) {
                logger.error(e);
            }
        } catch (e) {
            logger.error(e);
            res.status(500).json({ msg: `There was an error: ${e.message}` });
            return;
        }
    }

    static async delivered(req: Request, res: Response, next: NextFunction) {
        try {
            const { zamowienie, login } = req.query;

            if (login !== 'widmo') {
                res.sendStatus(200);
                return;
            }

            if (!zamowienie) {
                res.status(422).json({
                    msg: 'Zamowienie property is required!',
                });
                return;
            }

            const order = await prisma.packedOrder.findFirst({
                where: { baselinkerID: zamowienie as string },
            });

            if (!order) {
                res.status(404).json({ msg: 'Order not found!' });
                return;
            }

            if (order.isPacked) {
                res.sendStatus(200);
                return;
            }

            await prisma.packedOrder.update({
                where: { id: order.id },
                data: {
                    isPacked: true,
                },
            });

            emitOrderPacked();

            logger.info('Order should be updated');

            res.sendStatus(200);
            return;
        } catch (e) {
            logger.error(e);
            res.status(500).json({ msg: 'There was an error!' });
            return;
        }
    }

    static async cancelPackage(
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

            const order = await prisma.packedOrder.findFirst({
                where: {
                    baselinkerID: zamowienie as string,
                },
            });

            if (!order) {
                res.status(404).json({ msg: 'No order was found!' });
                return;
            }

            await prisma.packedOrder.delete({
                where: {
                    id: order.id,
                },
            });

            emitOrderCanceled();

            res.sendStatus(200);
            return;
        } catch (e) {
            logger.error(e);
            res.status(500).json({ msg: 'There was an error!' });
            return;
        }
    }

    static async getStatisticsForWorker(
        req: Request,
        res: Response,
        next: NextFunction,
    ) {
        try {
            let startDate: any, endDate: any;

            // @ts-expect-error
            const userId = req.user.id;

            if (req.query.startDate) {
                startDate = moment(req.query.startDate as string)
                    .startOf('day')
                    .toISOString();
            }

            if (req.query.endDate) {
                endDate = moment(req.query.endDate as string)
                    .endOf('day')
                    .toISOString();
            }

            const [data, packedOrdersAtAllTimes] = await Promise.all([
                prisma.packedOrder.findMany({
                    where: {
                        userId,
                        updatedAt: {
                            gte: startDate,
                            lte: endDate,
                        },
                        isPacked: true,
                    },
                    select: {
                        baselinkerID: true,
                        createdAt: true,
                        updatedAt: true,
                        user: {
                            select: {
                                firstName: true,
                                lastName: true,
                                login: true,
                            },
                        },
                    },
                    orderBy: {
                        updatedAt: 'asc',
                    },
                }),
                prisma.packedOrder.count({
                    where: {
                        userId,
                        isPacked: true,
                    },
                }),
            ]);

            const packedOrdersFromSelectedRange = data.length;

            res.status(200).json({
                packedOrdersFromSelectedRange,
                packedOrdersAtAllTimes,
                data,
            });
            return;
        } catch (e) {
            logger.error(e);
            res.status(500).json({ msg: `There was an error: ${e.message}` });
            return;
        }
    }

    static async getStatisticsForAdmin(
        req: Request,
        res: Response,
        next: NextFunction,
    ) {
        try {
            let startDate: any, endDate: any, worker: any;

            if (req.query.startDate) {
                startDate = moment(req.query.startDate as string)
                    .startOf('day')
                    .toISOString();
            }

            if (req.query.endDate) {
                endDate = moment(req.query.endDate as string)
                    .endOf('day')
                    .toISOString();
            }

            if (req.query.worker) {
                worker = req.query.worker as string;
            }

            const [
                data,
                packedOrdersAtAllTimes,
                packedOrdersAtAllTimesForSelectedWorker,
                packedOrdersForSelectedTimePeriodAndWorker,
            ] = await Promise.all([
                prisma.packedOrder.findMany({
                    where: {
                        user: { login: worker },
                        updatedAt: {
                            gte: startDate,
                            lte: endDate,
                        },
                        isPacked: true,
                    },
                    select: {
                        baselinkerID: true,
                        createdAt: true,
                        updatedAt: true,
                        user: {
                            select: {
                                firstName: true,
                                lastName: true,
                                login: true,
                            },
                        },
                    },
                    orderBy: {
                        updatedAt: 'asc',
                    },
                }),
                prisma.packedOrder.count({ where: { isPacked: true } }),
                prisma.packedOrder.count({
                    where: {
                        user: { login: worker },
                        isPacked: true,
                    },
                }),
                prisma.packedOrder.count({
                    where: {
                        user: { login: worker },
                        updatedAt: {
                            gte: startDate,
                            lte: endDate,
                        },
                        isPacked: true,
                    },
                }),
            ]);

            res.status(200).json({
                packedOrdersForSelectedTimePeriodAndWorker,
                packedOrdersAtAllTimesForSelectedWorker,
                packedOrdersAtAllTimes,
                data,
            });
            return;
        } catch (e) {
            logger.error(e);
            res.status(500).json({ msg: `There was an error: ${e.message}` });
            return;
        }
    }

    static async getRemainingPackages(
        req: Request,
        res: Response,
        next: NextFunction,
    ) {
        try {
            // @ts-expect-error
            const { permissionLevel } = req.user;
            const baselinkerController = new BaselinkerController();

            if (permissionLevel.includes('admin')) {
                const [dataAdmin, countAdmin] = await Promise.all([
                    prisma.packedOrder.findMany({
                        where: { isPacked: false },
                        select: {
                            baselinkerID: true,
                            createdAt: true,
                            carrierCode: true,
                            packingLocation: true,
                        },
                    }),
                    prisma.packedOrder.count({
                        where: { isPacked: false },
                    }),
                ]);

                res.status(200).json({
                    data: dataAdmin,
                    count: countAdmin,
                });
                return;
            } else if (permissionLevel.includes('warehouse')) {
                const fourHoursAgo = new Date();
                fourHoursAgo.setHours(fourHoursAgo.getHours() - 6);

                const [dataWarehouse, countWarehouse] = await Promise.all([
                    prisma.packedOrder.findFirst({
                        where: {
                            isPacked: false,
                            packingLocation: null,
                            OR: [
                                { startedPacking: null },
                                { startedPacking: { lt: fourHoursAgo } },
                            ],
                        },
                        select: {
                            baselinkerID: true,
                            createdAt: true,
                            carrierCode: true,
                            packingLocation: true,
                        },
                        orderBy: {
                            createdAt: 'asc',
                        },
                    }),
                    prisma.packedOrder.count({
                        where: {
                            isPacked: false,
                            packingLocation: null,
                            OR: [
                                { startedPacking: null },
                                { startedPacking: { lt: fourHoursAgo } },
                            ],
                        },
                    }),
                ]);

                if (dataWarehouse) {
                    const orderDetails = await fetchOrderWithProductImages(
                        dataWarehouse.baselinkerID,
                    );

                    return res.status(200).json({
                        data: [dataWarehouse],
                        orderDetails,
                        count: countWarehouse,
                    });
                }

                return res.status(200).json({
                    data: [dataWarehouse],
                    count: countWarehouse,
                });
            } else if (permissionLevel.includes('shop')) {
                const fourHoursAgo = new Date();
                fourHoursAgo.setHours(fourHoursAgo.getHours() - 6);
                const [dataShop, countShop] = await Promise.all([
                    prisma.packedOrder.findFirst({
                        where: {
                            isPacked: false,
                            packingLocation: 'shop',
                            OR: [
                                { startedPacking: null },
                                { startedPacking: { lt: fourHoursAgo } },
                            ],
                        },
                        select: {
                            baselinkerID: true,
                            createdAt: true,
                            carrierCode: true,
                            packingLocation: true,
                        },
                        orderBy: {
                            createdAt: 'asc',
                        },
                    }),
                    prisma.packedOrder.count({
                        where: {
                            isPacked: false,
                            packingLocation: 'shop',
                            OR: [
                                { startedPacking: null },
                                { startedPacking: { lt: fourHoursAgo } },
                            ],
                        },
                    }),
                ]);

                if (dataShop) {
                    const orderDetails = await fetchOrderWithProductImages(
                        dataShop.baselinkerID,
                    );

                    return res.status(200).json({
                        data: [dataShop],
                        orderDetails,
                        count: countShop,
                    });
                }

                return res.status(200).json({
                    data: [dataShop],
                    count: countShop,
                });
            } else {
                res.status(400).json({ msg: 'Something went wrong' });
                return;
            }
        } catch (e) {
            logger.error(e);
            res.status(500).json({ msg: `There was an error: ${e.message}` });
            return;
        }
    }

    static async startPacking(req: Request, res: Response, next: NextFunction) {
        try {
            const { zamowienie } = req.query;

            if (!zamowienie) {
                res.status(422).json({ msg: 'Missing zamowienie property' });
                return;
            }

            const existingOrder = await prisma.packedOrder.findFirst({
                where: { baselinkerID: zamowienie as string },
            });

            if (!existingOrder) {
                res.status(404);
                return;
            }

            await prisma.packedOrder.update({
                where: { id: existingOrder.id },
                data: {
                    startedPacking: new Date(),
                },
            });

            emitOrderPacked();

            res.sendStatus(200);
            return;
        } catch (e) {
            logger.error(e);
            res.status(500).json({ msg: `There was an error: ${e.message}` });
            return;
        }
    }
}
