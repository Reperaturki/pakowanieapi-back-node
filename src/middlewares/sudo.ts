import { Request, Response, NextFunction } from 'express';
import prisma from '../utils/prismaClient';
import moment from 'moment';
import logger from '../utils/logger';

export default async function sudo(
    req: Request,
    res: Response,
    next: NextFunction,
) {
    const { sessionID } = req;
    try {
        const session = await prisma.session.findUnique({
            where: { id: sessionID },
        });

        if (
            moment(session!.sudoModeExpires) < moment() ||
            !session!.sudoModeExpires
        ) {
            res.status(409).json({ msg: 'Sudo mode not activated!' });
            return;
        }
    } catch (e) {
        logger.error(e);
        res.status(500).json({ msg: `There was an error:${e.message}` });
        return;
    }

    next();
}
