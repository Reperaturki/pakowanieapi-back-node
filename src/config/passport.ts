import passport from 'passport';
import passportLocal from 'passport-local';
import { validPassword } from '../utils/password';
import prisma from '../utils/prismaClient';

declare global {
    namespace Express {
        interface User {
            id: string;
            login: string;
            permissionLevel: string[];
            departmentId: string | null;
        }
    }
}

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

passport.serializeUser<string>((user, done) => {
    done(null, user.id);
});

passport.deserializeUser<string>((userId, done) => {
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
