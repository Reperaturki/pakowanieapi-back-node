import { Request, Response, NextFunction } from 'express';
import prisma from '../utils/prismaClient';
import logger from '../utils/logger';

export default class UserController {
    static async getOneBySessionId(sessionId: string) {
        try {
            return await prisma.user.findFirst({
                where: { sessions: { some: { sessionId } } },
                include: { sessions: true },
            });
        } catch (e) {
            logger.error(e);
            throw e;
        }
    }
    static async checkIfUserExistsByLogin(login: string): Promise<boolean> {
        try {
            const user = await prisma.user.findUnique({ where: { login } });

            return !!user;
        } catch (e) {
            logger.error(e);
            throw e;
        }
    }

    static async me(req: Request, res: Response, next: NextFunction) {
        try {
            const { sessionID } = req;

            const currentSession = await prisma.session.findUnique({
                where: { id: sessionID },
                select: {
                    sessionId: true,
                    expiresAt: true,
                    signInIpAddress: true,
                    lastIpAddress: true,
                    signInUserAgent: true,
                    lastUserAgent: true,
                    firstAccessed: true,
                    lastAccessed: true,
                    sudoModeActivated: true,
                    sudoModeExpires: true,
                    user: {
                        select: {
                            id: true,
                            login: true,
                            firstName: true,
                            lastName: true,
                            permissionLevel: true,
                            createdAt: true,
                            updatedAt: true,
                        },
                    },
                },
            });

            res.status(200).json({ currentSession });
            return;
        } catch (e) {
            logger.error(e);
            res.status(500).json({ msg: `There was an error: ${e.message}` });
            return;
        }
    }
}
