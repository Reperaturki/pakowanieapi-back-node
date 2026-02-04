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

const logStream = fs.createWriteStream(path.join(__dirname, 'access.log'), {
    flags: 'a',
});

const app = express();
const { NODE_ENV, SECRET, PORT, SID_COOKIE_DOMAIN, API_URL } = process.env;

const server = createServer(app);
socket(server);

if (!API_URL) {
    throw new Error('API URL is undefined. Did you forget to set it?');
}

const corsOptions: cors.CorsOptions = {
    credentials: true,
    origin: [
        'http://localhost:5173',
        'https://api.baselinker.com',
        'https://pakowanie.reperaturki.pl',
    ],
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
};

if (NODE_ENV !== 'development') {
    app.set('trust proxy', true);

    if (!SECRET) {
        throw new Error(
            'SECRET is not set in production. Did you forget to set it?',
        );
    }

    if (!SID_COOKIE_DOMAIN) {
        throw new Error(
            'SID COOKIE DOMAIN is not set in production. Did you forget to set it?',
        );
    }
}

app.use(morgan('combined', { stream: logStream }));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(cors(corsOptions));
app.use(
    session({
        proxy: NODE_ENV !== 'development',
        name: 'sid',
        cookie: {
            sameSite: NODE_ENV === 'development' ? 'lax' : 'none',
            secure: NODE_ENV !== 'development',
            domain: NODE_ENV === 'development' ? undefined : SID_COOKIE_DOMAIN,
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
