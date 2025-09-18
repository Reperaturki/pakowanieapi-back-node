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
import OptimaDBController from './optimaDB.controller';
import { calculateParcels } from '../utils/parcelLocker';
import querystring from 'querystring';
import axios from 'axios';
import { calculateParcels as calculateMiniCarrierParcels } from '../utils/miniCarrier';
import { calculateParcels as calculateInPostCarrierParcels } from '../utils/inpostCarrier';
import { calculateParcels as calculateDpdParcels } from '../utils/dpdCarrier';
import { calculateParcels as calculateGlsParcels } from '../utils/glsCarrier';
import { calculateParcels as calculatePacketaParcels } from '../utils/packetaParcelLocker';
import logger from '../utils/logger';

export interface CombinedProductWithAllRequiredData {
    sku: string;
    // height: number;
    // width: number;
    // length: number;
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

            const carrierCode = req.query.carrier
                ? (req.query.carrier as string)
                : undefined;

            const exisingOrder = await prisma.packedOrder.findFirst({
                where: { baselinkerID: zamowienie as string },
            });

            if (exisingOrder) {
                res.status(403).json({ msg: 'This order already exists!' });
                return;
            }

            let carrierCodeToDb: string | undefined;

            if (
                carrierCode === 'Kurier GLS' ||
                carrierCode === 'Przesyłka kurierska' ||
                carrierCode === 'Kurier GLS pobranie' ||
                carrierCode === 'Czechy pobranie' ||
                carrierCode === 'Kurier GLS Pobranie' ||
                carrierCode?.toLowerCase().includes('gls')
            )
                carrierCodeToDb = 'gls';
            else if (
                carrierCode === 'Allegro Kurier DPD' ||
                carrierCode === 'Allegro Kurier DPD Słowacja pobranie' ||
                carrierCode === 'Allegro Kurier DPD Czechy' ||
                carrierCode === 'Allegro Kurier DPD pobranie' ||
                carrierCode === 'Allegro Kurier DPD Czechy pobranie' ||
                carrierCode === 'Kurier DPD Pobranie' ||
                carrierCode === 'Allegro One Box, DPD' ||
                carrierCode === 'Allegro Kurier DPD Słowacja' ||
                carrierCode === 'Allegro Kurier DPD Łotwa' ||
                carrierCode === 'Allegro Kurier DPD Chorwacja' ||
                carrierCode === 'Kurier DPD' ||
                carrierCode === 'Kurier DPD pobranie' ||
                carrierCode ===
                    'Allegro Odbiór w Punkcie DPD Pickup pobranie' ||
                carrierCode?.toLowerCase().includes('dpd')
            )
                carrierCodeToDb = 'dpd';
            else if (
                carrierCode === 'ERLI InPost Paczkomaty 24/7 - 25 kg' ||
                carrierCode === 'Allegro Paczkomaty InPost' ||
                carrierCode === 'Kurier InPost' ||
                carrierCode ===
                    'Allegro International Automaty Paczkowe Czechy' ||
                carrierCode === 'ERLI InPost Kurier - 30 kg' ||
                carrierCode === 'Allegro Paczkomaty InPost pobranie' ||
                carrierCode === 'Allegro miniKurier24 InPost pobranie' ||
                carrierCode === 'Allegro miniKurier24 InPost' ||
                carrierCode === 'Kurier InPost Pobranie' ||
                carrierCode === 'Kurier InPost pobranie' ||
                carrierCode?.toLowerCase().includes('inpost')
            )
                carrierCodeToDb = 'inpost';
            else if (
                carrierCode === 'Allegro Automat DHL BOX 24/7' ||
                carrierCode === 'Allegro Kurier DHL' ||
                carrierCode === 'Allegro Kurier DHL Czechy' ||
                carrierCode === 'Allegro Kurier DHL Czechy pobranie' ||
                carrierCode === 'Allegro Kurier DHL Słowacja pobranie' ||
                carrierCode === 'Allegro Odbiór w Punkcie DHL' ||
                carrierCode?.toLowerCase().includes('dhl')
            )
                carrierCodeToDb = 'dhl';
            else if (
                carrierCode === 'Allegro Automat ORLEN Paczka' ||
                carrierCode === 'Allegro Odbiór w Punkcie ORLEN Paczka' ||
                carrierCode?.toLowerCase().includes('orlen paczka')
            )
                carrierCodeToDb = 'orlen paczka';
            else if (
                carrierCode === 'Allegro One Box, UPS' ||
                carrierCode === 'Allegro Kurier UPS Słowacja pobranie' ||
                carrierCode?.toLowerCase().includes('ups')
            )
                carrierCodeToDb = 'ups';
            else carrierCodeToDb = carrierCode;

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

                let products: CombinedProductWithAllRequiredData[] = [];

                for (let i = 0; i < order.value.products.length; i++) {
                    const innerProduct = order.value.products[i];
                    const optimaProduct = await OptimaDBController.getProduct(
                        innerProduct.sku,
                    );

                    logger.info(
                        `Produkt SKU: ${innerProduct.sku} EAN: ${innerProduct.ean} ID Baselinker: ${innerProduct.product_id}`,
                    );

                    if (
                        !optimaProduct ||
                        optimaProduct.length === 0 ||
                        !optimaProduct[0]['Twr_JMWysCm'] ||
                        !optimaProduct[0]['Twr_JMSzerCm'] ||
                        !optimaProduct[0]['Twr_JMDlugCm']
                    ) {
                        const baselinkerProduct =
                            await baselinkerController.getProductDetailsFromApi(
                                innerProduct.product_id,
                            );

                        logger.info(
                            `Produkt baselinker: ${JSON.stringify(
                                baselinkerProduct,
                            )}`,
                        );

                        if (
                            !baselinkerProduct ||
                            !baselinkerProduct.height ||
                            !baselinkerProduct.width ||
                            !baselinkerProduct.length ||
                            !baselinkerProduct.weight
                        ) {
                            const { BASELINKER_API_TOKEN } = process.env;

                            let baselinkerCustomFieldsToSend = {
                                '77989': 0,
                                '77990': 'BŁĄD WYMIARÓW',
                            };

                            const config = {
                                headers: {
                                    'Content-Type':
                                        'application/x-www-form-urlencoded',
                                    'X-BLToken': BASELINKER_API_TOKEN,
                                },
                            };

                            const requestData = {
                                method: 'setOrderFields',
                                parameters: JSON.stringify({
                                    order_id: zamowienie,
                                    custom_extra_fields: {
                                        77989: baselinkerCustomFieldsToSend[
                                            '77989'
                                        ],
                                        77990: baselinkerCustomFieldsToSend[
                                            '77990'
                                        ],
                                    },
                                }),
                            };

                            const encodedData =
                                querystring.stringify(requestData);

                            const response = await axios.post(
                                'https://api.baselinker.com/connector.php',
                                encodedData,
                                config,
                            );

                            logger.info(JSON.stringify(response.data));

                            return;
                        }

                        const product: CombinedProductWithAllRequiredData = {
                            sku: innerProduct.sku,
                            price: innerProduct.price_brutto,
                            dimentions: [
                                baselinkerProduct.height,
                                baselinkerProduct.width,
                                baselinkerProduct.length,
                            ].sort((a, b) => b - a),
                            quantity: innerProduct.quantity,
                            weight: innerProduct.weight
                                ? innerProduct.weight
                                : baselinkerProduct.weight,
                        };

                        products.push(product);
                        // if (!baselinkerProduct) {
                        //     throw new Error(
                        //         'Nie odnaleziono w optimie ani w baselinkerze odpowiadającego produktu',
                        //     );
                        // }
                    } else {
                        logger.info(
                            `Produkt optimy: ${JSON.stringify(optimaProduct)}`,
                        );

                        const product: CombinedProductWithAllRequiredData = {
                            sku: innerProduct.sku,
                            dimentions: [
                                optimaProduct[0]['Twr_JMWysCm'],
                                optimaProduct[0]['Twr_JMSzerCm'],
                                optimaProduct[0]['Twr_JMDlugCm'],
                            ].sort((a, b) => b - a),
                            weight: optimaProduct[0]['Twr_WagaKG']
                                ? optimaProduct[0]['Twr_WagaKG']
                                : innerProduct.weight,
                            quantity: innerProduct.quantity,
                            price: innerProduct.price_brutto,
                        };

                        products.push(product);
                    }
                }

                const { BASELINKER_API_TOKEN } = process.env;

                const config = {
                    headers: {
                        'Content-Type': 'application/x-www-form-urlencoded',
                        'X-BLToken': BASELINKER_API_TOKEN,
                    },
                };

                let baselinkerCustomFieldsToSend = {
                    '77989': 0,
                    '77990': '',
                };

                let wentForGls = false;

                if (carrierCode?.toLowerCase().includes('paczkomat')) {
                    const result = calculateParcels(products, 25);

                    if ('error' in result) {
                        baselinkerCustomFieldsToSend['77989'] = 0;
                        baselinkerCustomFieldsToSend['77990'] = result.message;
                    } else {
                        baselinkerCustomFieldsToSend['77989'] = Number(
                            result.parcelsNeeded,
                        );
                        baselinkerCustomFieldsToSend['77990'] =
                            'Paczkomat: ' + result.suggestedLocker;
                    }
                } else if (carrierCode?.toLowerCase().includes('minikurier')) {
                    const result = calculateMiniCarrierParcels(products);

                    if ('error' in result) {
                        baselinkerCustomFieldsToSend['77989'] = 0;
                        baselinkerCustomFieldsToSend['77990'] = result.message;
                    } else {
                        baselinkerCustomFieldsToSend['77989'] = Number(
                            result.parcelsNeeded,
                        );
                        baselinkerCustomFieldsToSend['77990'] =
                            result.suggestedCarrier;
                    }
                } else if (
                    carrierCode?.toLowerCase().includes('kurier') &&
                    carrierCode?.toLowerCase().includes('inpost')
                ) {
                    const result = calculateInPostCarrierParcels(products);

                    if ('error' in result) {
                        baselinkerCustomFieldsToSend['77989'] = 0;
                        baselinkerCustomFieldsToSend['77990'] = result.message;
                    } else {
                        baselinkerCustomFieldsToSend['77989'] = Number(
                            result.parcelsNeeded,
                        );
                        baselinkerCustomFieldsToSend['77990'] =
                            result.suggestedCarrier;
                    }
                } else if (
                    carrierCode?.toLowerCase().includes('allegro') &&
                    carrierCode?.toLowerCase().includes('one') &&
                    carrierCode?.toLowerCase().includes('box')
                ) {
                    const result = calculateParcels(products);

                    if ('error' in result) {
                        baselinkerCustomFieldsToSend['77989'] = 0;
                        baselinkerCustomFieldsToSend['77990'] = result.message;
                    } else {
                        baselinkerCustomFieldsToSend['77989'] = Number(
                            result.parcelsNeeded,
                        );
                        baselinkerCustomFieldsToSend['77990'] =
                            'Allegro One Box: ' + result.suggestedLocker;
                    }

                    // Tutaj można by było rozdzielać na statusy w zależności czy one box czy one kurier tylko z includes wyrzucić box i warunek dodać później w środku
                } else if (carrierCode?.toLowerCase().includes('orlen')) {
                    const result = calculateParcels(products);

                    if ('error' in result) {
                        baselinkerCustomFieldsToSend['77989'] = 0;
                        baselinkerCustomFieldsToSend['77990'] = result.message;
                    } else {
                        baselinkerCustomFieldsToSend['77989'] = Number(
                            result.parcelsNeeded,
                        );
                        baselinkerCustomFieldsToSend['77990'] =
                            'Orlen Paczka: ' + result.suggestedLocker;
                    }
                } else if (
                    (carrierCode?.toLowerCase().includes('dpd') &&
                        carrierCode?.toLowerCase().includes('kurier')) ||
                    carrierCode?.toLowerCase().includes('dpd pobranie')
                ) {
                    const result = calculateDpdParcels(products);

                    if ('error' in result) {
                        baselinkerCustomFieldsToSend['77989'] = 0;
                        baselinkerCustomFieldsToSend['77990'] = result.message;
                    } else {
                        baselinkerCustomFieldsToSend['77989'] = Number(
                            result.parcelsNeeded,
                        );
                        baselinkerCustomFieldsToSend['77990'] =
                            result.suggestedCarrier;
                    }
                } else if (
                    (carrierCode?.toLowerCase().includes('gls') &&
                        carrierCode?.toLowerCase().includes('kurier')) ||
                    (order.value.payment_method_cod === '0' &&
                        order.value.delivery_country_code !== 'PL') ||
                    carrierCode?.toLowerCase() === 'przesyłka kurierska'
                ) {
                    const result = calculateGlsParcels(products);
                    wentForGls = true;

                    if ('error' in result) {
                        baselinkerCustomFieldsToSend['77989'] = 0;
                        baselinkerCustomFieldsToSend['77990'] = result.message;
                    } else {
                        baselinkerCustomFieldsToSend['77989'] = Number(
                            result.parcelsNeeded,
                        );
                        baselinkerCustomFieldsToSend['77990'] =
                            result.suggestedCarrier;
                    }
                } else if (
                    carrierCode?.toLowerCase().includes('poczta') &&
                    carrierCode?.toLowerCase().includes('polska')
                ) {
                    const result = calculatePacketaParcels(products);
                    if ('error' in result) {
                        baselinkerCustomFieldsToSend['77989'] = 0;
                        baselinkerCustomFieldsToSend['77990'] = result.message;
                    } else {
                        baselinkerCustomFieldsToSend['77989'] = Number(
                            result.parcelsNeeded,
                        );
                        baselinkerCustomFieldsToSend['77990'] =
                            'Packeta ' + result.suggestedLocker;
                    }
                } else {
                    if (
                        order.value.delivery_country_code !== 'PL' &&
                        order.value.payment_method_cod === '1'
                    ) {
                        const result = calculateGlsParcels(products);

                        wentForGls = true;

                        if ('error' in result) {
                            baselinkerCustomFieldsToSend['77989'] = 0;
                            baselinkerCustomFieldsToSend['77990'] =
                                result.message;
                        } else {
                            baselinkerCustomFieldsToSend['77989'] = Number(
                                result.parcelsNeeded,
                            );
                            baselinkerCustomFieldsToSend['77990'] =
                                'Olza Logistics';
                        }
                    } else {
                        const result = calculateGlsParcels(products);

                        wentForGls = true;

                        if ('error' in result) {
                            baselinkerCustomFieldsToSend['77989'] = 0;
                            baselinkerCustomFieldsToSend['77990'] =
                                result.message;
                        } else {
                            baselinkerCustomFieldsToSend['77989'] = Number(
                                result.parcelsNeeded,
                            );
                            baselinkerCustomFieldsToSend['77990'] =
                                result.suggestedCarrier;
                        }
                    }
                }

                if (
                    baselinkerCustomFieldsToSend['77989'] === 0 &&
                    !wentForGls
                ) {
                    const result = calculateGlsParcels(products);

                    if ('error' in result) {
                        baselinkerCustomFieldsToSend['77989'] = 0;
                        baselinkerCustomFieldsToSend['77990'] = result.message;
                    } else {
                        baselinkerCustomFieldsToSend['77989'] = Number(
                            result.parcelsNeeded,
                        );
                        baselinkerCustomFieldsToSend['77990'] =
                            result.suggestedCarrier;
                    }
                }

                const requestData = {
                    method: 'setOrderFields',
                    parameters: JSON.stringify({
                        order_id: zamowienie,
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

            let page = req.query.page as string;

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
                    take: 100,
                    skip: page ? (parseInt(page, 10) - 1) * 100 : 0,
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
                fourHoursAgo.setHours(fourHoursAgo.getHours() - 4);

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

                res.status(200).json({
                    data: [dataWarehouse],
                    count: countWarehouse,
                });
                return;
            } else if (permissionLevel.includes('shop')) {
                const fourHoursAgo = new Date();
                fourHoursAgo.setHours(fourHoursAgo.getHours() - 4);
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

                res.status(200).json({ data: [dataShop], count: countShop });
                return;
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
