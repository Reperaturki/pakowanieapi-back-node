import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error('Missing DATABASE_URL');

const params = new URL(connectionString).searchParams;
const schema = params.get('schema') || undefined;
const adapter = new PrismaPg(
    {
        connectionString,
        max: Number(params.get('connection_limit')) || undefined,
        connectionTimeoutMillis: Number(params.get('connect_timeout') ?? 5) * 1000,
    },
    { schema },
);
const prisma = new PrismaClient({ adapter });

export default prisma;
