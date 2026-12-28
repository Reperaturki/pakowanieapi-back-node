import path from 'path';
import { format, createLogger, transports } from 'winston';
import DailyRotateFile from 'winston-daily-rotate-file';

export const logDir = path.join(__dirname, '../../src/logs');

const transport = new DailyRotateFile({
    dirname: logDir,
    filename: '%DATE%.log',
    datePattern: 'YYYY-MM-DD',
    zippedArchive: false,
    maxSize: '20m',
    maxFiles: '14d',
    level: 'silly',
});

const logger = createLogger({
    format: format.combine(
        format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
        format.printf(
            (info) =>
                `${info.timestamp} ${info.level.toUpperCase()}: ${
                    info.message
                }`,
        ),
    ),
    transports: [transport, new transports.Console()],
});

export default logger;
