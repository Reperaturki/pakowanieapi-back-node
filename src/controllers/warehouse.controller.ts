import { Request, Response, NextFunction } from 'express';
import BaselinkerController from './baselinker.controller';
import OptimaDBController from './optimaDB.controller';
import axios from 'axios';
import 'dotenv/config';
import logger from '../utils/logger';
import RedisController from './redis.controller';
import prisma from '../utils/prismaClient';
import { emitShortageReported } from '../config/socket';

export interface ProductsWithShortages {
    sku: string;
    shortage: number;
    minQuantity: number;
    maxQuantity: number;
    lowProductionTreshold: number;
    highProductionTreshold: number;
    name: string;
    phone: string;
    department: string | undefined;
    departmentSign: string | undefined;
}

const { SHORTAGES_REPORTER_SERVER, SHORTAGES_REPORTER_PORT } = process.env;

export default class WarehouseController {
    static async reportShortages(
        req: Request,
        res: Response,
        next: NextFunction,
    ) {
        try {
            const { zamowienie, login } = req.query;

            if (!zamowienie) {
                res.sendStatus(422);
                logger.error('Nie podano numeru zamówienia');
                return;
            }

            if (!login) {
                res.sendStatus(422);
                logger.error('Nie podano danych pracownika zgłaszającego brak');
                return;
            }

            const redisController = new RedisController();

            logger.info(`Zgłoszono brak dla zamówienia numer: ${zamowienie}`);

            const baselinkerController = new BaselinkerController();

            const order = await baselinkerController.fetchOrder(
                zamowienie as string,
            );

            logger.info(`Zamówienie baselinker: ${JSON.stringify(order)}`);

            const departments = await prisma.department.findMany();

            let products: ProductsWithShortages[] = []; // Probably should contain only those which have shortages

            for (let i = 0; i < order.value.products.length; i++) {
                const innerProduct = order.value.products[i];
                const optimaProduct =
                    await OptimaDBController.getProductWithWarehouseTreshold(
                        innerProduct.sku.trim(),
                        innerProduct.ean.trim(),
                    );

                logger.info(
                    `Produkt o sku ${innerProduct.sku}: ${JSON.stringify(
                        optimaProduct[0],
                    )}`,
                );

                if (!optimaProduct[0]) {
                    res.sendStatus(404);
                    logger.error(
                        `Nie znaleziono produktu dla sku: ${innerProduct.sku}`,
                    );
                    return;
                }

                if (parseInt(optimaProduct[0]['TwI_Braki']) > 0) {
                    console.log(departments);
                    console.log(
                        departments.find(
                            (department) =>
                                department.gid ===
                                optimaProduct[0]['Usr_Column6'],
                        )!.name,
                    );
                    const product: ProductsWithShortages = {
                        sku: innerProduct.sku,
                        shortage: optimaProduct[0]['TwI_Braki'],
                        minQuantity: optimaProduct[0]['Twr_IloscMin'],
                        maxQuantity: optimaProduct[0]['Twr_IloscMax'],
                        lowProductionTreshold:
                            optimaProduct[0]['TwI_Braki'] +
                            optimaProduct[0]['Twr_IloscMin'],
                        highProductionTreshold:
                            optimaProduct[0]['TwI_Braki'] +
                            optimaProduct[0]['Twr_IloscMax'],
                        name: innerProduct.name,
                        phone: order.value.phone,
                        department: departments.find(
                            (department) =>
                                department.gid ===
                                optimaProduct[0]['Usr_Column6'],
                        )!.name,
                        departmentSign: departments.find(
                            (department) =>
                                department.gid ===
                                optimaProduct[0]['Usr_Column6'],
                        )!.sign,
                    };

                    products.push(product);
                }
            }

            logger.info('-------------------');
            logger.info('### Produkty dla których zostaną zgłoszone braki ###');
            logger.info(JSON.stringify(products));
            logger.info('-------------------');

            if (products.length < 1) {
                res.sendStatus(403);
                logger.info('Brak produktów dla których można zgłosić brak');
                return;
            }

            try {
                for (let i = 0; i < products.length; i++) {
                    const currentProduct = products[i];

                    logger.info(
                        `Sprawdzam czy dla produktu: ${currentProduct.sku} jest już zgłoszony brak.`,
                    );

                    const alreadyReportedShortage =
                        await redisController.getKey(
                            'shortage.' + currentProduct.sku,
                        );

                    logger.info(JSON.stringify(alreadyReportedShortage));

                    if (
                        !!alreadyReportedShortage &&
                        Object.keys(alreadyReportedShortage).length > 0
                    ) {
                        logger.info(
                            `Dla produktu: ${currentProduct.sku} jest już zgłoszony brak, sprawdzam czy wyprodukowana zostanie odpowiednia ilość.`,
                        );

                        const oldShortages = parseInt(
                            alreadyReportedShortage.shortage,
                            10,
                        );
                        const minQuantity = parseInt(
                            alreadyReportedShortage.minQuantity,
                            10,
                        );
                        const currentShortages = currentProduct.shortage;

                        if (currentShortages <= minQuantity + oldShortages) {
                            logger.info(
                                `Poprzednie zgłoszenie braku powinno pokryć obecne zapotrzebowanie dla produktu: ${currentProduct.sku}. Nie zgłaszam braku.`,
                            );

                            await redisController.extendTtl(
                                'shortage.' + currentProduct.sku,
                            );

                            logger.info(
                                `Wydłużono czas życia zgłoszonego braku dla produktu: ${currentProduct.sku}`,
                            );

                            continue;
                        } else {
                            logger.info(
                                `Poprzednie zgłoszenie braku nie pokryje obecnego zapotrzebowania na produkt: ${currentProduct.sku}. Zgłaszam dodatkowy brak pomniejszony o ilość poprzedniego zgłoszenia.`,
                            );

                            await redisController.setKey(
                                'shortage.' + currentProduct.sku,
                                {
                                    shortage: `${currentProduct.shortage}`,
                                    minQuantity: `${currentProduct.minQuantity}`,
                                    departmentSign: `${currentProduct.departmentSign}`,
                                    department: `${currentProduct.department}`,
                                },
                            );

                            emitShortageReported(currentProduct.department!);

                            logger.info(
                                `Zaktualizowano dane zgłoszenia braków w pamięci tymczasowej dla produktu: ${currentProduct.sku}`,
                            );

                            currentProduct.shortage =
                                currentProduct.shortage - oldShortages;

                            logger.info(
                                `Dostosowano ilość zgłoszenia brakujących sztuk dla produktu: ${currentProduct.sku}`,
                            );
                        }
                    } else {
                        logger.info(
                            `Brak aktywnego zgłoszenia braku dla produktu: ${currentProduct.sku}. Zgłaszam brak.`,
                        );

                        await redisController.setKey(
                            'shortage.' + currentProduct.sku,
                            {
                                shortage: `${currentProduct.shortage}`,
                                minQuantity: `${currentProduct.minQuantity}`,
                                departmentSign: `${currentProduct.departmentSign}`,
                                department: `${currentProduct.department}`,
                            },
                        );

                        emitShortageReported(currentProduct.department!);

                        logger.info(
                            `Zapisano dane zgłoszenia braków w pamięcie tymczasowej dla produktu: ${currentProduct.sku}`,
                        );
                    }

                    logger.info(
                        `Obecny produkt dla którego zgłaszany jest brak: ${JSON.stringify(
                            currentProduct,
                        )}`,
                    );

                    await prisma.reportedShortage.create({
                        data: {
                            productSku: currentProduct.sku,
                            worker: login as string,
                            reportedShortages: currentProduct.shortage,
                            department: currentProduct.department,
                            departmentSign: currentProduct.departmentSign,
                        },
                    });

                    logger.info(
                        `Zapisano do bazy danych dane odnośnie zgłoszenia braku dla produktu: ${currentProduct.sku}`,
                    );

                    const response = await axios.post(
                        `http://${SHORTAGES_REPORTER_SERVER}:${SHORTAGES_REPORTER_PORT}`,
                        currentProduct,
                    );

                    logger.info(
                        `Odpowiedź z serwera odnośnie wydruku zgłoszenia: ${JSON.stringify(
                            response.data,
                        )}`,
                    );
                }
            } catch (e) {
                logger.error(`Błąd przy wydruku zgłoszenia: ${e}`);

                res.sendStatus(408); // Send 408 if something is wrong with HTTP Listener on ThinkCentre
                return;
            }

            logger.info(
                `Zakończono zgłaszanie braków dla zamówienia: ${zamowienie}`,
            );

            res.sendStatus(200);
            return;
        } catch (e) {
            logger.error(`Wystąpił błąd podczas zgłaszania braków: ${e}`);
            res.status(400).json({ msg: `There was an error: ${e.message}` });
            return;
        }
    }

    static async getOngoingShortages(
        req: Request,
        res: Response,
        next: NextFunction,
    ) {
        try {
            logger.info('Pobieranie wszystkich obecnie zgłoszonych braków');

            const redisController = new RedisController();

            let allOngoinShortages = await redisController.getAll('shortage');

            // @ts-expect-error
            console.log(req.user.departmentId);

            // @ts-expect-error
            if (req.user.departmentId) {
                const department = await prisma.department.findFirst({
                    where: {
                        // @ts-expect-error
                        id: req.user.departmentId,
                    },
                });

                const filtered = allOngoinShortages.filter(
                    (record) =>
                        // @ts-expect-error
                        record.value.departmentSign === department!.sign ||
                        // @ts-expect-error
                        !record.value.departmentSign,
                );

                allOngoinShortages = filtered;
                //@ts-expect-error
            } else if (req.user.permissionLevel.includes('shop')) {
                const excludedDepartments = ['P', 'B', 'S', 'R', 'O'];

                const filtered = allOngoinShortages.filter((record) => {
                    // @ts-expect-error
                    const departmentSign = record.value.departmentSign;

                    return (
                        !excludedDepartments.includes(departmentSign) ||
                        // @ts-expect-error
                        !record.value.departmentSign
                    );
                });

                allOngoinShortages = filtered;
                // @ts-expect-error
            } else if (req.user.login === 'spiegza') {
                const excludedDepartments = ['BOLL', 'APP', 'WURTH', 'ROSCH'];

                const filtered = allOngoinShortages.filter((record) => {
                    // @ts-expect-error
                    const departmentSign = record.value.departmentSign;

                    return (
                        !excludedDepartments.includes(departmentSign) ||
                        // @ts-expect-error
                        !record.value.departmentSign
                    );
                });

                allOngoinShortages = filtered;
            }

            res.status(200).json({ shortages: allOngoinShortages });
            return;
        } catch (e) {
            logger.error(
                `Wystąpił błąd podczas pobierania obecnie zgłoszonych braków: ${JSON.stringify(
                    e,
                )}`,
            );
            res.status(400).json({ msg: `There was an error: ${e.message}` });
            return;
        }
    }

    static async getShortagesFromAllTime(
        req: Request,
        res: Response,
        next: NextFunction,
    ) {
        try {
            logger.info('Pobieranie wszystkich zgłoszeń braków');

            let page = req.query.page as string;

            const [data, count] = await Promise.all([
                prisma.reportedShortage.findMany({
                    orderBy: {
                        createdAt: 'desc',
                    },
                    take: 100,
                    skip: page ? (parseInt(page, 10) - 1) * 100 : 0,
                }),
                prisma.reportedShortage.count(),
            ]);

            res.status(200).json({ shortages: data, count });
            return;
        } catch (e) {
            logger.error(
                `Wystąpił błąd podczas pobierania braków: ${JSON.stringify(e)}`,
            );
            res.status(400).json({ msg: `There was an error: ${e.message}` });
            return;
        }
    }

    static async markShortageDone(
        req: Request,
        res: Response,
        next: NextFunction,
    ) {
        try {
            if (!req.body.sku) {
                res.status(422).json({ msg: 'Sku produktu jest wymagane' });
                return;
            }

            const { sku } = req.body;

            const redisController = new RedisController();

            const shortage = await redisController.getKey('shortage.' + sku);

            if (!shortage) {
                res.status(404).json({
                    msg: 'Shortage for provided SKU does not exist',
                });
                return;
            }

            await redisController.removeKey('shortage.' + sku);

            res.sendStatus(204);
            return;
        } catch (e) {
            logger.error(
                `Wystąpił błąd podczas pobierania braków: ${JSON.stringify(e)}`,
            );
            res.status(400).json({ msg: `There was an error: ${e.message}` });
            return;
        }
    }
}
