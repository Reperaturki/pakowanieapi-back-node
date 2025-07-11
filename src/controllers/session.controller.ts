import { Request, Response, NextFunction } from 'express';
import prisma from '../utils/prismaClient';
import logger from '../utils/logger';

export default class SessionController {
    static async updateByIdWithRequestObject(req: Request) {
        try {
            const sessionExpires =
                req.session.cookie.expires ||
                new Date(new Date().setDate(new Date().getDate() + 1));

            return await prisma.session.update({
                where: { id: req.sessionID },
                data: {
                    expiresAt: sessionExpires,
                    signInIpAddress: req.ip,
                    lastIpAddress: req.ip,
                    signInUserAgent: req.headers['user-agent'],
                    lastUserAgent: req.headers['user-agent'],
                    user: {
                        connect: {
                            // @ts-expect-error
                            id: req.user.id,
                        },
                    },
                },
            });
        } catch (e) {
            logger.error(e);
            throw e;
        }
    }

    static async getCurrentById(id: string) {
        try {
            return await prisma.session.findUnique({
                where: { id },
                select: {
                    sessionId: true,
                    expiresAt: true,
                    signInIpAddress: true,
                    signInUserAgent: true,
                    lastUserAgent: true,
                    firstAccessed: true,
                    lastAccessed: true,
                    sudoModeActivated: true,
                    sudoModeExpires: true,
                    user: {
                        select: {
                            id: true,
                            firstName: true,
                            lastName: true,
                            login: true,
                            permissionLevel: true,
                            department: true,
                        },
                    },
                },
            });
        } catch (e) {
            logger.error(e);
            throw e;
        }
    }

    static async getByID(id: string) {
        try {
            return await prisma.session.findUnique({
                where: { id },
                select: {
                    sessionId: true,
                    expiresAt: true,
                    signInIpAddress: true,
                    signInUserAgent: true,
                    lastUserAgent: true,
                    firstAccessed: true,
                    lastAccessed: true,
                    sudoModeActivated: true,
                    sudoModeExpires: true,
                },
            });
        } catch (e) {
            logger.error(e);
            throw e;
        }
    }

    static async deleteByID(id: string) {
        try {
            return await prisma.session.delete({ where: { id } });
        } catch (e) {
            logger.error(e);
            throw e;
        }
    }
}
