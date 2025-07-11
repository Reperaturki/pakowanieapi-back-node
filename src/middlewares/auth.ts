import { Request, Response, NextFunction } from 'express';
import prisma from '../utils/prismaClient';
import logger from '../utils/logger';

export default async function auth(
    req: Request,
    res: Response,
    next: NextFunction,
) {
    if (!req.isAuthenticated()) {
        res.status(403).json({ msg: 'You are not authenticated!' });
        return;
    }
    try {
        await prisma.session.update({
            where: { id: req.sessionID },
            data: {
                lastIpAddress: req.ip,
                lastUserAgent: req.headers['user-agent'],
            },
        });
    } catch (e) {
        logger.error(e);
        res.status(500).json({ msg: `There was an error: ${e.message}` });
        return;
    }

    next();
}
