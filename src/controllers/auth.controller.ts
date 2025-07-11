import { Request, Response, NextFunction } from 'express';
import { genPassword, validPassword } from '../utils/password';
import validator from '../utils/validator';
import UserController from './user.controller';
import prisma from '../utils/prismaClient';
import SessionController from './session.controller';
import moment from 'moment';
import logger from '../utils/logger';

export default class AuthController {
    static async create(req: Request, res: Response, next: NextFunction) {
        try {
            const validate = await validator.validateSignUpForm(req.body);
            if (validate.length > 0) {
                res.status(422).json({
                    msg: validate,
                });
                return;
            }

            const userExists = await UserController.checkIfUserExistsByLogin(
                req.body.login,
            );
            if (userExists) {
                res.status(409).json({
                    msg: `User with login: ${req.body.login} already exists`,
                });
                return;
            }

            const saltHash = await genPassword(req.body.password.trim());
            const passwordHashToSave = saltHash.hash;
            const passwordSaltToSave = saltHash.salt;

            const user = await prisma.user.create({
                data: {
                    firstName: req.body.firstName.trim(),
                    lastName: req.body.lastName.trim(),
                    login: req.body.login.trim(),
                    passwordHash: passwordHashToSave,
                    passwordSalt: passwordSaltToSave,
                },
            });

            const { passwordHash, passwordSalt, ...userInfo } = user;

            res.status(201).json({ msg: 'User created!', userInfo });
            return;
        } catch (e) {
            logger.error(e);
            res.status(500).json({ msg: `There was an error: ${e.message}` });
            return;
        }
    }

    static async login(req: Request, res: Response, next: NextFunction) {
        try {
            if (req.body.rememberMe) {
                req.session.cookie.maxAge = 365 * 24 * 3600 * 1000; // One year
            }
            const updateSession =
                await SessionController.updateByIdWithRequestObject(req);

            const user = await SessionController.getCurrentById(
                updateSession.id,
            );

            res.status(200).json({ msg: 'Login successful', user });
            return;
        } catch (e) {
            logger.error(e);
            res.status(500).json({ msg: `There was an error: ${e.message}` });
            return;
        }
    }

    static async logOut(req: Request, res: Response, next: NextFunction) {
        try {
            const id = req.sessionID;
            req.logout(async function (e) {
                if (e) {
                    res.status(417).json({
                        msg: `There was an error while loggin out: ${e.message}`,
                    });
                    return;
                }
                const sessionExists = await SessionController.getByID(id);

                if (sessionExists) {
                    await SessionController.deleteByID(id);
                }

                res.status(200).json({ msg: 'Logout successful' });
                return;
            });
        } catch (e) {
            logger.error(e);
            res.status(500).json({ msg: `There was an error: ${e.message}` });
            return;
        }
    }

    static async activateSudoMode(
        req: Request,
        res: Response,
        next: NextFunction,
    ) {
        try {
            const { sessionID } = req;
            const { password } = req.body;

            const session = await prisma.session.findUnique({
                where: { id: sessionID },
                include: { user: true },
            });

            if (moment(session!.sudoModeExpires) > moment()) {
                res.status(200).json({
                    msg: 'Sudo mode already activated!',
                    sudoModeExpires: session!.sudoModeExpires,
                });
                return;
            }

            if (!password) {
                res.status(422).json({
                    msg: 'Password is required to activate sudo mode!',
                });
                return;
            }

            const isValidPassword = validPassword(
                password.trim(),
                session!.user!.passwordHash,
                session!.user!.passwordSalt,
            );

            if (!isValidPassword) {
                res.status(403).json({
                    msg: 'Provided password is not valid!',
                });
                return;
            }

            const nowTime = moment().toISOString();
            const expirationTime = moment().add(2, 'hour').toISOString();

            const updatedSession = await prisma.session.update({
                where: { id: sessionID },
                data: {
                    sudoModeActivated: nowTime,
                    sudoModeExpires: expirationTime,
                },
            });

            res.status(200).json({
                msg: 'Sudo mode activated!',
                expirationTime,
            });
            return;
        } catch (e) {
            logger.error(e);
            res.status(500).json({ msg: `There was an error: ${e.message}` });
            return;
        }
    }

    static async changePassword(
        req: Request,
        res: Response,
        next: NextFunction,
    ) {
        try {
            // @ts-expect-error
            const { id } = req.user;
            const { password, rePassword } = req.body;

            const validate = validator.validatePasswords(password, rePassword);

            if (validate instanceof Error) {
                res.status(422).json({ msg: validate.message });
                return;
            }

            const user = await prisma.user.findUnique({
                where: { id },
            });

            const isSameAsOld = validPassword(
                password.trim(),
                user!.passwordHash,
                user!.passwordSalt,
            );

            if (isSameAsOld) {
                res.status(400).json({
                    msg: 'New password cannot be the same as old!',
                });
                return;
            }

            const { hash, salt } = await genPassword(password.trim());

            const updatedUser = await prisma.user.update({
                where: { id },
                data: {
                    passwordHash: hash,
                    passwordSalt: salt,
                },
            });

            await prisma.session.deleteMany({
                where: { user: { id } },
            });

            res.status(200).json({ msg: 'Password has been changed!' });
            return;
        } catch (e) {
            logger.error(e);
            res.status(500).json({ msg: `There was an error:${e.message}` });
            return;
        }
    }
}
