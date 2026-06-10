import { Request, Response, NextFunction } from 'express';
import prisma from '../utils/prismaClient';
import moment from 'moment';
import { emitNewOrder, emitOrderCanceled, emitOrderPacked } from '../config/socket';
import 'dotenv/config';
import BaselinkerController from './baselinker.controller';
import logger from '../utils/logger';
import {
    checkDimensions,
    fetchOrderWithProductImages,
    mapCarrierCode,
    setCarrierInBaselinker,
} from '../utils/packingUtils';
import { CarrierCode } from '../constants/carrierMap';

export interface CombinedProductWithAllRequiredData {
    sku: string;
    price: number;
    dimensions: number[];
    weight: number;
    quantity: number;
}

export default class PackingController {
    private static async getRemainingPackageForLocation(packingLocation: string | null) {
        const packingTimeoutThreshold = new Date();
        packingTimeoutThreshold.setHours(packingTimeoutThreshold.getHours() - 6);
        const currentTime = new Date();
        const shouldPrioritizePackages =
            (currentTime.getHours() === 6 && currentTime.getMinutes() >= 30) ||
            (currentTime.getHours() > 6 && currentTime.getHours() < 13);

        const baseWhere = {
            isPacked: false,
            packingLocation,
            OR: [{ startedPacking: null }, { startedPacking: { lt: packingTimeoutThreshold } }],
        };

        const prioritizedByCountry = shouldPrioritizePackages
            ? await prisma.packedOrder.findFirst({
                  where: {
                      ...baseWhere,
                      countryCode: 'RO',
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
              })
            : null;

        const prioritizedByCarrier =
            shouldPrioritizePackages && !prioritizedByCountry
                ? await prisma.packedOrder.findFirst({
                      where: {
                          ...baseWhere,
                          carrierCode: 'orlen-paczka',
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
                  })
                : null;

        const dataPromise =
            prioritizedByCountry ??
            prioritizedByCarrier ??
            prisma.packedOrder.findFirst({
                where: baseWhere,
                select: {
                    baselinkerID: true,
                    createdAt: true,
                    carrierCode: true,
                    packingLocation: true,
                },
                orderBy: {
                    createdAt: 'asc',
                },
            });

        const [remainingPackage, count] = await Promise.all([
            dataPromise,
            prisma.packedOrder.count({
                where: baseWhere,
            }),
        ]);

        if (!remainingPackage) {
            return {
                data: [remainingPackage],
                count,
            };
        }

        const orderDetails = await fetchOrderWithProductImages(remainingPackage.baselinkerID);

        return {
            data: [remainingPackage],
            orderDetails,
            count,
        };
    }

    static async createPackage(req: Request, res: Response, next: NextFunction) {
        try {
            const { login, zamowienie } = req.query;

            if (!login) {
                res.status(422).json({ msg: 'Missing login property!' });
                return;
            }
            if (!zamowienie) {
                res.status(422).json({ msg: 'Missing zamowienie property!' });
                return;
            }

            const existingOrder = await prisma.packedOrder.findFirst({
                where: { baselinkerID: zamowienie as string },
            });

            if (!existingOrder) {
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

            if (login === 'widmo') {
                await prisma.packedOrder.update({
                    where: { id: existingOrder.id },
                    data: { isPacked: true },
                });
            } else {
                await prisma.packedOrder.update({
                    where: {
                        id: existingOrder.id,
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

    static async checkDimensionsForBaselinker(req: Request, res: Response, next: NextFunction) {
        try {
            const baselinkerController = new BaselinkerController();
            const { zamowienie } = req.query;

            const result = await checkDimensions(zamowienie as string);

            if (typeof result === 'string') {
                res.status(406).json({
                    msg: result,
                });

                baselinkerController.updateOrderCarrierData(zamowienie as string, 0, result);
                return;
            }

            res.sendStatus(200);
            return;
        } catch (e) {
            logger.error(e);
            res.status(500).json({
                msg: `There was an error: ${e.message}`,
            });
            return;
        }
    }

    static async createPackageToBeShipped(req: Request, res: Response, next: NextFunction) {
        try {
            const { zamowienie, location } = req.query;

            if (!zamowienie) {
                res.status(422).json({
                    msg: 'Zamowienie property is required!',
                });
                return;
            }

            const existingOrder = await prisma.packedOrder.findFirst({
                where: { baselinkerID: zamowienie as string },
            });

            if (existingOrder) {
                res.status(403).json({ msg: 'This order already exists!' });
                return;
            }

            const carrierCode = req.query.carrier ? (req.query.carrier as string) : '';

            const carrierCodeToDb: CarrierCode | string = mapCarrierCode(carrierCode);

            const orderToBeShipped = await prisma.packedOrder.create({
                data: {
                    baselinkerID: zamowienie as string,
                    isPacked: false,
                    carrierCode: carrierCodeToDb,
                    packingLocation: location ? (location as string) : undefined,
                },
            });

            emitNewOrder(orderToBeShipped);

            try {
                const baselinkerController = new BaselinkerController();

                const order = await baselinkerController.fetchOrder(zamowienie as string);

                await prisma.packedOrder.update({
                    where: {
                        id: orderToBeShipped.id,
                    },
                    data: {
                        countryCode: order.value.delivery_country_code,
                    },
                });

                let products: CombinedProductWithAllRequiredData[] | string = await checkDimensions(
                    zamowienie as string,
                );

                if (typeof products === 'string') {
                    res.sendStatus(406);
                    baselinkerController.updateOrderCarrierData(zamowienie as string, 0, products);
                    return;
                }

                setCarrierInBaselinker(carrierCodeToDb, order, products);

                res.sendStatus(200);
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

    static async updatePriceForRomanianPackage(req: Request, res: Response, next: NextFunction) {
        try {
            const { zamowienie, koszt } = req.query;
            const baselinkerController = new BaselinkerController();

            await baselinkerController.setOrderDeliveryPrice(
                zamowienie as string,
                Number(koszt),
            );

            res.sendStatus(200);
            return;
        } catch (e) {
            logger.error(e);
            res.status(500).json({
                msg: `There was an error: ${e.message}`,
            });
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

    static async cancelPackage(req: Request, res: Response, next: NextFunction) {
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

    static async getStatisticsForWorker(req: Request, res: Response, next: NextFunction) {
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

    static async getStatisticsForAdmin(req: Request, res: Response, next: NextFunction) {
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

    static async getRemainingPackages(req: Request, res: Response, next: NextFunction) {
        try {
            // @ts-expect-error
            const { permissionLevel } = req.user;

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
                const remainingPackage =
                    await PackingController.getRemainingPackageForLocation(null);

                return res.status(200).json(remainingPackage);
            } else if (permissionLevel.includes('shop')) {
                const remainingPackage =
                    await PackingController.getRemainingPackageForLocation('shop');

                return res.status(200).json(remainingPackage);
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
