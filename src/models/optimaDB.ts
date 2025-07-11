import 'dotenv/config';
import sql, { ConnectionPool } from 'mssql';
import logger from '../utils/logger';

const {
    DATABASE_ADDRESS,
    DATABASE_USERNAME,
    DATABASE_NAME,
    DATABASE_PASSWORD,
    DATABASE_PORT,
} = process.env;

export default class OptimaDB {
    private static connection: ConnectionPool | null = null;

    // Statyczna metoda, która zwraca połączenie, jeśli już istnieje, a jeśli nie, to je tworzy
    public static async getConnection(): Promise<ConnectionPool> {
        if (!OptimaDB.connection) {
            try {
                const dbConfig = {
                    user: DATABASE_USERNAME!,
                    password: DATABASE_PASSWORD!,
                    server: DATABASE_ADDRESS!,
                    database: DATABASE_NAME!,
                    port: parseInt(DATABASE_PORT!),
                    options: {
                        encrypt: false,
                    },
                };

                OptimaDB.connection = await sql.connect(dbConfig);
                logger.info('Database connection established');
            } catch (e) {
                logger.error(`Failed to connect to the database: ${e}`);
                throw e;
            }
        }
        return OptimaDB.connection!;
    }
}
