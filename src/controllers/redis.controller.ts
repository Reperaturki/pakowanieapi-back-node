import redis from '../utils/redis';

export default class RedisController {
    public async getKey(key: string) {
        return await redis.hgetall(key);
    }

    public async setKey(
        key: string,
        data: Record<string, string>,
        ttl: number = 86400,
    ) {
        await redis.hmset(key, data);
        await redis.expire(key, ttl);
    }

    public async extendTtl(key: string, ttl: number = 86400) {
        await redis.expire(key, ttl);
    }

    public async getAll(keyStartsWith: string) {
        // return await redis.hgetall('*');
        const keys = await redis.keys(keyStartsWith + '.*');

        const records = await Promise.all(
            keys.map(async (key) => {
                const type = await redis.type(key);

                let value;
                switch (type) {
                    case 'string':
                        value = await redis.get(key);
                        break;
                    case 'hash':
                        value = await redis.hgetall(key);
                        break;
                    case 'list':
                        value = await redis.lrange(key, 0, -1);
                        break;
                    case 'set':
                        value = await redis.smembers(key);
                        break;
                    case 'zset':
                        value = await redis.zrange(key, 0, -1, 'WITHSCORES');
                        break;
                    default:
                        value = null;
                }

                return { key, type, value };
            }),
        );

        return records;
    }

    public async removeKey(key: string) {
        return redis.del(key);
    }
}
