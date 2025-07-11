import { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import logger from '../utils/logger';

const LOGS_PATH = path.join(__dirname, '../logs');

export default class LogsController {
    static async getLogs(req: Request, res: Response, next: NextFunction) {
        try {
            const files = fs.readdirSync(LOGS_PATH);

            res.status(200).json({ logs: files });
            return;
        } catch (e) {
            logger.error(
                `Wystąpił błąd podczas pobierania braków: ${JSON.stringify(e)}`,
            );
            res.status(400).json({ msg: `There was an error: ${e.message}` });
            return;
        }
    }

    static async getLogsFromFile(
        req: Request,
        res: Response,
        next: NextFunction,
    ) {
        try {
            const filePath = path.join(LOGS_PATH, req.params.filename);

            console.log(filePath);

            if (!fs.existsSync(filePath)) {
                res.status(404).json({ msg: 'Nie znaleziono logów' });
                return;
            }

            fs.readFile(filePath, 'utf8', (err, data) => {
                if (err) {
                    res.status(400).json({ msg: 'Błąd odczytu pliku', e: err });
                    return;
                }

                console.log(data);

                res.status(200).json({ logs: data });
                return;
            });
        } catch (e) {
            logger.error(
                `Wystąpił błąd podczas pobierania braków: ${JSON.stringify(e)}`,
            );
            res.status(400).json({ msg: `There was an error: ${e.message}` });
            return;
        }
    }
}
