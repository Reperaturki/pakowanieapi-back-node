import { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import logger, { logDir } from '../utils/logger';

export default class LogsController {
    static async getLogs(req: Request, res: Response, next: NextFunction) {
        try {
            const files = fs.readdirSync(logDir);

            res.status(200).json({ logs: files });
            return;
        } catch (e) {
            logger.error(
                `Wystąpił błąd podczas pobierania listy logów: ${JSON.stringify(e)}`,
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
            const { filename } = req.params;
            if (typeof filename !== 'string' || /[\\/]/.test(filename) || filename === '..' || filename === '.') {
                res.sendStatus(404);
                return;
            }
            const filePath = path.join(logDir, filename);

            if (!fs.existsSync(filePath)) {
                res.status(404).json({ msg: 'Nie znaleziono logów' });
                return;
            }

            fs.readFile(filePath, 'utf8', (err, data) => {
                if (err) {
                    res.status(400).json({ msg: 'Błąd odczytu pliku', e: err });
                    return;
                }

                res.status(200).json({ logs: data });
                return;
            });
        } catch (e) {
            logger.error(
                `Wystąpił błąd podczas odczytu pliku z logami: ${JSON.stringify(e)}`,
            );
            res.status(400).json({ msg: `There was an error: ${e.message}` });
            return;
        }
    }
}
