import express from 'express';
import fs from 'fs';
import path from 'path';
import 'dotenv/config';
import cors from 'cors';
import morgan from 'morgan';
import session from 'express-session';
import { PrismaSessionStore } from '@quixo3/prisma-session-store';
import apiRouter from './routes/router';
import prisma from './utils/prismaClient';
import passport from 'passport';
import './config/passport';
import { createServer } from 'node:http';
import { socket } from './config/socket';
import promBundle from 'express-prom-bundle';

const logStream = fs.createWriteStream(path.join(__dirname, '../src/access.log'), {
    flags: 'a',
});

const app = express();
const { NODE_ENV, SECRET, PORT, DEV_FRONTEND_URL, PROD_FRONTEND_URL } = process.env;

const server = createServer(app);
const allowedOrigins = [
    'https://api.baselinker.com',
    'http://localhost:5173',
    'https://pakowanie.reperaturki.pl',
    NODE_ENV === 'production' ? PROD_FRONTEND_URL : DEV_FRONTEND_URL,
].filter((origin): origin is string => typeof origin === 'string');
socket(server);

if (NODE_ENV === 'production' && !SECRET) throw new Error('Missing SECRET');

app.set('query parser', 'extended');
app.set('trust proxy', true);
app.use(morgan('combined', { stream: logStream }));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use((req, _res, next) => {
    req.body ??= {};
    next();
});

const metricsMiddleware = promBundle({
    includeMethod: true,
    includePath: true,
    includeStatusCode: true,
    metricsPath: '/metrics',
    promClient: {
        collectDefaultMetrics: {},
    },
});

app.use(metricsMiddleware);

app.use(
    cors({
        credentials: true,
        origin: allowedOrigins,
        methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
        preflightContinue: false,
        optionsSuccessStatus: 200,
    }),
);
app.use(
    session({
        name: 'sid',
        cookie: {
            secure: NODE_ENV === 'production',
            httpOnly: true,
            maxAge: 24 * 60 * 60 * 1000,
            sameSite: NODE_ENV === 'production' ? 'none' : 'lax',
            domain: NODE_ENV === 'production' ? '.reperaturki.pl' : undefined,
            path: '/',
        },
        secret: SECRET ? SECRET : 'secret',
        resave: true,
        rolling: true,
        saveUninitialized: false,
        store: new PrismaSessionStore(prisma, {
            dbRecordIdIsSessionId: true,
            dbRecordIdFunction: undefined,
        }),
    }),
);
app.use(passport.initialize());
app.use(passport.session());
app.use('/', apiRouter);

export default {
    server,
    PORT,
};
