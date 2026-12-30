import { test, expect, beforeAll, afterAll, vi, afterEach } from 'vitest'
import axios from 'axios'
import { once } from 'node:events'
import { genPassword } from '../../src/utils/password'
const tag = 'lab' + Date.now().toString(36)
let db, redis, cache, server, url
const password = 'Aa1!' + tag
const profile = { login: tag, firstName: 'Test', lastName: 'Lab', password, rePassword: password }
function client() {
    let cookie
    return async (path, status, body, method = body ? 'POST' : 'GET') => {
        const headers = { 'content-type': 'application/json' }
        if (cookie) headers.cookie = cookie
        const res = await fetch(url + path, { method, headers, body: body && JSON.stringify(body), signal: AbortSignal.timeout(6000) })
        const set = res.headers.get('set-cookie')
        if (set) cookie = set.split(';')[0]
        expect(res.status, path.split('?')[0]).toBe(status)
        if (method === 'HEAD' || status === 204) return
        if (res.headers.get('content-type')?.includes('application/json')) return res.json()
        return res.text()
    }
}
const head = (path, code) => client()(path, code, undefined, 'HEAD')
const login = async (role) => {
    const call = client()
    const result = await call('/auth/login', 200, { login: tag + role, password, rememberMe: true })
    expect(result.user.user.login).toBe(tag + role)
    return call
}
beforeAll(async () => {
    db = (await import('../../src/utils/prismaClient')).default
    redis = (await import('../../src/utils/redis')).default
    const RedisController = (await import('../../src/controllers/redis.controller')).default
    cache = new RedisController()
    const { hash, salt } = await genPassword(password)
    for (const role of ['admin', 'warehouse', 'user', 'shop']) {
        await db.user.create({ data: { firstName: 'Ada', lastName: 'Lab', login: tag + role, passwordHash: hash, passwordSalt: salt, permissionLevel: [role] } })
    }
    server = (await import('../../src/app')).default.server
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    url = 'http://127.0.0.1:' + server.address().port
})
afterAll(async () => {
    server?.closeAllConnections()
    server?.close()
    redis?.disconnect()
    await db?.$disconnect()
})
test('I-DB: rejected form leaves no user, successful creation is unique', async () => {
    const call = client()
    await call('/auth/sign-up', 422, { ...profile, rePassword: 'different' })
    expect(await db.user.count({ where: { login: tag } })).toBe(0)
    await call('/auth/sign-up', 201, profile)
    await call('/auth/sign-up', 409, profile)
    expect(await db.user.count({ where: { login: tag } })).toBe(1)
})
test('I-DB: wrong credentials and guest access do not grant a session', async () => {
    const call = client()
    await call('/auth/login', 401, { login: tag + 'user', password: 'invalid' })
    await call('/auth/login', 401, { login: tag + 'missing', password })
    await call('/users/me', 403)
    await call('/packing/remaining', 403)
})
test('I-DB: session exposes role but no hash; logout blocks further reads', async () => {
    const call = await login('warehouse')
    const { currentSession } = await call('/users/me', 200)
    expect(currentSession.user.permissionLevel).toContain('warehouse')
    expect(currentSession.user).not.toHaveProperty('passwordHash')
    await call('/auth/logout', 200, {})
    await call('/users/me', 403)
})
test('I-DB: password change requires confirmation then rejects invalid and repeated values', async () => {
    const call = await login('user')
    await call('/auth/change-password', 409, profile)
    await call('/auth/activate-sudo-mode', 422, {})
    await call('/auth/activate-sudo-mode', 403, { password: 'unmatched' })
    await call('/auth/activate-sudo-mode', 200, { password })
    await call('/auth/change-password', 422, { password, rePassword: '' })
    await call('/auth/change-password', 400, profile)
    const changed = password + '2'
    await call('/auth/change-password', 200, { password: changed, rePassword: changed })
    await client()('/auth/login', 401, { login: tag + 'user', password })
    await client()('/auth/login', 200, { login: tag + 'user', password: changed })
})
test('I-DB: invalid queue operations leave the order count unchanged', async () => {
    const before = await db.packedOrder.count()
    for (const p of ['/', '/?login=worker', '/start', '/cancel', '/create', '/delivered?login=widmo'])
        await head('/packing' + p, 422)
    for (const p of ['/start?', '/cancel?', '/delivered?login=widmo&'])
        await head('/packing' + p + 'zamowienie=' + tag + 'missing', 404)
    expect(await db.packedOrder.count()).toBe(before)
})
test('I-DB: start, duplicate create, deliver and replay preserve one order', async () => {
    const id = tag + 'a'
    const { id: key } = await db.packedOrder.create({ data: { baselinkerID: id, isPacked: false } })
    const current = () => db.packedOrder.findUnique({ where: { id: key } })
    await head('/packing/create?zamowienie=' + id, 403)
    await head('/packing/start?zamowienie=' + id, 200)
    expect((await current()).startedPacking).toBeInstanceOf(Date)
    await head('/packing/delivered?login=other&zamowienie=' + id, 200)
    expect((await current()).isPacked).toBe(false)
    for (let i = 0; i < 2; i++) await head('/packing/delivered?login=widmo&zamowienie=' + id, 200)
    expect((await current()).isPacked).toBe(true)
    expect(await db.packedOrder.count({ where: { baselinkerID: id } })).toBe(1)
})
test('I-DB: cancellation removes only the requested row', async () => {
    const id = tag + 'cancel'
    await db.packedOrder.create({ data: { baselinkerID: id, isPacked: false } })
    await head('/packing/cancel?zamowienie=' + id, 200)
    expect(await db.packedOrder.count({ where: { baselinkerID: id } })).toBe(0)
    await head('/packing/cancel?zamowienie=' + id, 404)
})
test('I-DB: completion links worker and worker statistics stay scoped', async () => {
    const id = tag + 'worker'
    const worker = tag + 'warehouse'
    const path = '/packing/?login=' + worker + '&zamowienie=' + id
    await head(path, 200)
    await head(path, 200)
    const call = await login('warehouse')
    const range = '?startDate=2025-01-01&endDate=2030-01-01'
    const mine = await call('/packing/for-worker' + range, 200)
    expect(mine.packedOrdersFromSelectedRange).toBe(1)
    expect(mine.data[0].baselinkerID).toBe(id)
    const admin = await login('admin')
    const stats = await admin('/packing/for-admin' + range + '&worker=' + worker, 200)
    expect(stats.packedOrdersForSelectedTimePeriodAndWorker).toBe(1)
    expect(stats.data.map(item => item.baselinkerID)).toEqual([id])
})
test('I-DB: admin sees queued work and admin-only logs', async () => {
    const id = tag + 'visible'
    await db.packedOrder.create({ data: { baselinkerID: id, isPacked: false } })
    const admin = await login('admin')
    const queue = await admin('/packing/remaining', 200)
    expect(queue.data.map(item => item.baselinkerID)).toContain(id)
    expect(queue.count).toBe(queue.data.length)
    await admin('/logs/missing.log', 404)
    const warehouse = await login('warehouse')
    await warehouse('/logs', 403)
    await warehouse('/warehouse/all-shortages?page=1', 403)
})
test('I-DB: shortage missing fields, history count and Redis completion', async () => {
    await head('/warehouse/shortage', 422)
    await head('/warehouse/shortage?zamowienie=' + tag, 422)
    const call = await login('admin')
    await db.reportedShortage.create({ data: { worker: tag, productSku: tag, reportedShortages: 2 } })
    const history = await call('/warehouse/all-shortages?page=1', 200)
    expect(history.count).toBeGreaterThan(0)
    expect(history.shortages.some(x => x.productSku === tag)).toBe(true)
    await cache.setKey('shortage.' + tag, { productSku: tag, department: 'Lab' })
    const active = await call('/warehouse/ongoing-shortages', 200)
    expect(active.shortages.some(x => x.key === 'shortage.' + tag)).toBe(true)
    await call('/warehouse/mark-as-done', 422, {})
    await call('/warehouse/mark-as-done', 204, { sku: tag })
    expect(await redis.exists('shortage.' + tag)).toBe(0)
})
test('I-DB: completing an unknown shortage returns 404', async () => {
    const call = await login('admin')
    await call('/warehouse/mark-as-done', 404, { sku: tag + 'missing' })
})
test('I-DB: Redis hash TTL extension and distinct record types', async () => {
    await cache.setKey(tag + '.hash', { sku: tag }, 30)
    await cache.extendTtl(tag + '.hash', 120)
    expect(await redis.ttl(tag + '.hash')).toBeGreaterThan(60)
    await redis.set(tag + '.string', 'x')
    await redis.rpush(tag + '.list', 'a', 'b')
    await redis.sadd(tag + '.set', 'd')
    await redis.zadd(tag + '.zset', 3, 'v')
    const all = await cache.getAll(tag)
    expect(Object.fromEntries(all.map(x => [x.type, x.value]))).toEqual({ hash: { sku: tag }, string: 'x', list: ['a','b'], set: ['d'], zset: ['v','3'] })
})
afterEach(() => vi.restoreAllMocks())
test('I-DB: HTTP retry after printer timeout must dispatch once before reporting success', async () => {
    const Optima = (await import('../../src/controllers/optimaDB.controller')).default
    const gid = Math.floor(Math.random() * 1000000000)
    await db.department.create({ data: { name: tag, gid, sign: 'W' } })
    vi.spyOn(Optima, 'getProductWithWarehouseTreshold').mockResolvedValue([{ TwI_Braki: 3, Twr_IloscMin: 1, Twr_IloscMax: 7, Usr_Column6: gid }])
    const sku = tag + 'printer'
    let up = false
    const printed = []
    vi.spyOn(axios, 'post').mockImplementation(async (_, body) => {
        if (typeof body === 'string') return { data: { orders: [{ products: [{ sku, ean: '0' }] }] } }
        if (!up) throw Error('printer unavailable')
        printed.push(body.sku)
        return { data: 'ok' }
    })
    const path = '/warehouse/shortage?zamowienie=' + tag + '&login=' + tag
    await head(path, 408)
    expect(await redis.hget('shortage.' + sku, 'shortage')).toBe('3')
    up = true
    await head(path, 200)
    expect(await db.reportedShortage.count({ where: { productSku: sku } })).toBe(1)
    expect(printed).toEqual([sku])
})
test('I-DB: HTTP upstream outage must end create before client timeout and allow retry', async () => {
    const Base = (await import('../../src/controllers/baselinker.controller')).default
    vi.spyOn(Base.prototype, 'fetchOrder').mockRejectedValue(Error('upstream unavailable'))
    const id = tag + 'outage'
    const path = url + '/packing/create?zamowienie=' + id + '&location=lab'
    const request = () => fetch(path, { method: 'HEAD', signal: AbortSignal.timeout(2000) })
    const first = await request().then(r => r.status, err => err.name)
    const second = await request()
    expect.soft(first).toEqual(expect.any(Number))
    expect.soft(second.status).not.toBe(403)
})
