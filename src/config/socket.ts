import { Server, Socket } from 'socket.io';
import logger from '../utils/logger';
import prisma from '../utils/prismaClient';

let io: Server;

export const socket = (server: any) => {
    io = new Server(server, {
        cors: {
            origin: [
                'http://localhost:5173',
                'https://api.baselinker.com',
                'https://pakowanie.reperaturki.pl',
            ],
        },
    });

    io.on('connection', (socket: Socket) => {
        logger.info('Socket client connected');

        io.on('disconnect', () => {
            logger.info('Socket client disconnected');
        });
    });

    io.engine.on('connection_error', (err) => {
        logger.error(JSON.stringify(err));
    });
};

export const emitNewOrder = (order: any) => {
    io.emit('newOrder', order);
};

export const emitOrderPacked = () => {
    io.emit('orderPacked');
};

export const emitOrderCanceled = () => {
    io.emit('orderCanceled');
};

export const emitShortageReported = async (department: string | undefined) => {
    io.emit('shortageReported', department);
};
