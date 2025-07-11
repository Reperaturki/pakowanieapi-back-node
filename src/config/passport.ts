import passport from 'passport';
import passportLocal from 'passport-local';
import { User } from '@prisma/client';
import { validPassword } from '../utils/password';
import prisma from '../utils/prismaClient';

const customFields = {
    usernameField: 'login',
};

const verifyCallback: passportLocal.VerifyFunction = (
    login: string,
    password: string,
    done,
) => {
    prisma.user
        .findUnique({ where: { login: login.trim() } })
        .then((user) => {
            if (!user) {
                return done(null, false);
            }

            const isValid = validPassword(
                password.trim(),
                user.passwordHash,
                user.passwordSalt,
            );

            if (isValid) {
                const { passwordHash, passwordSalt, ...userInfo } = user;
                return done(null, userInfo);
            }

            return done(null, false);
        })
        .catch((e) => {
            done(e);
        });
};

const LocalStrategy = passportLocal.Strategy;

const strategy = new LocalStrategy(customFields, verifyCallback);

passport.use(strategy);

passport.serializeUser((user: User, done: any) => {
    done(null, user.id);
});

passport.deserializeUser((userId: string, done: any) => {
    prisma.user
        .findUnique({
            where: { id: userId },
            include: { sessions: true },
        })
        .then((user) => {
            done(null, user);
        })
        .catch((e) => {
            done(e);
        });
});
