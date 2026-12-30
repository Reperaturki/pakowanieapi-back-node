import { test, expect, beforeAll, afterAll } from 'vitest'
import { randomUUID } from 'node:crypto'
import db from '../../src/utils/prismaClient'
import redis from '../../src/utils/redis'
import Packing from '../../src/controllers/packing.controller'
import Sessions from '../../src/controllers/session.controller'
import { genPassword } from '../../src/utils/password'

const tag = 'wed' + randomUUID().slice(0, 8)
let alice, bob
const hours = ['2026-03-28T22:59:59.999Z', '2026-03-28T23:00:00.000Z', '2026-03-29T21:59:59.999Z', '2026-03-29T22:00:00.000Z']
const day = { startDate: '2026-03-29', endDate: '2026-03-29' }
const id = index => tag + '-' + index

beforeAll(async () => {
    const { hash, salt } = await genPassword('Synthetic1!' + tag)
    const user = login => db.user.create({ data: { firstName: 'Lab', lastName: 'Test', login: tag + login, permissionLevel: ['user'], passwordHash: hash, passwordSalt: salt } })
    alice = await user('A')
    bob = await user('B')
    const rows = hours.map((updatedAt, i) => ({ userId: alice.id, baselinkerID: id(i), updatedAt: new Date(updatedAt), isPacked: true }))
    rows.push({ ...rows[1], isPacked: false, baselinkerID: id(4) }, { ...rows[2], userId: bob.id, baselinkerID: id(5) })
    await db.packedOrder.createMany({ data: rows })
})
afterAll(async () => {
    redis.disconnect()
    await db.$disconnect()
})
async function report(handler, query, user) {
    const result = {
        status(code) { this.code = code; return this },
        json(data) { this.body = data },
    }
    await handler({ query, user }, result)
    expect(result.code).toBe(200)
    return result.body
}
test('I-DB: doba skrócona do 23 godzin zawiera oba końce dnia w Warszawie', async () => {
    const result = await report(Packing.getStatisticsForWorker, day, alice)
    expect(result.packedOrdersFromSelectedRange).toBe(2)
    expect(result.packedOrdersAtAllTimes).toBe(4)
    expect(result.data.map(x => x.baselinkerID)).toEqual([id(1), id(2)])
})
test('I-DB: parametr worker nie zmienia tożsamości raportu pracownika', async () => {
    const result = await report(Packing.getStatisticsForWorker, { ...day, worker: alice.login }, bob)
    expect(result.data.map(x => x.baselinkerID)).toEqual([id(5)])
    const [order] = result.data
    expect(order.user.login).toBe(bob.login)
    expect(Object.keys(order.user).sort()).toEqual(['firstName', 'lastName', 'login'])
})
test('I-DB: raport administratora odróżnia licznik za dobę, pracownika i całą bazę', async () => {
    const result = await report(Packing.getStatisticsForAdmin, { ...day, worker: alice.login }, {})
    const all = await db.packedOrder.count({ where: { isPacked: true } })
    expect(result).toMatchObject({
        packedOrdersForSelectedTimePeriodAndWorker: 2,
        packedOrdersAtAllTimesForSelectedWorker: 4,
        packedOrdersAtAllTimes: all,
    })
    expect(result.data.map(x => x.baselinkerID)).toEqual([id(1), id(2)])
})
test('I-DB: brak pasującego pracownika daje pusty zbiór, a nie wszystkie rekordy', async () => {
    const result = await report(Packing.getStatisticsForAdmin, { ...day, worker: tag + 'missing' }, {})
    expect(result.data).toEqual([])
    expect(result.packedOrdersAtAllTimesForSelectedWorker).toBe(0)
})
test('I-DB: sesja przechowuje termin i metadane bez udostępniania materiału uwierzytelniającego', async () => {
    const key = randomUUID()
    const expires = new Date('2030-10-28T14:00:00Z')
    const initial = await db.session.create({ data: { id: key, sid: key, data: '{}', expiresAt: new Date() } })
    await Sessions.updateByIdWithRequestObject({
        user: { id: alice.id }, sessionID: key, session: { cookie: { expires } }, ip: '127.0.0.1', headers: { 'user-agent': 'Lab' },
    })
    const current = await Sessions.getCurrentById(key)
    expect(current).toMatchObject({ sessionId: initial.sessionId, expiresAt: expires, signInUserAgent: 'Lab', lastUserAgent: 'Lab', user: { id: alice.id } })
    for (const field of ['passwordHash', 'passwordSalt']) expect(current.user).not.toHaveProperty(field)
    expect(current).not.toHaveProperty('data')
    expect(await Sessions.getByID(key)).not.toHaveProperty('user')
    await Sessions.deleteByID(key)
    expect(await Sessions.getCurrentById(key)).toBeNull()
})
test('I-DB: brak czasu wygaśnięcia daje jeden dzień kalendarzowy, brak rekordu nie tworzy sesji', async () => {
    const key = randomUUID()
    const input = { user: { id: bob.id }, sessionID: key, session: { cookie: {} }, ip: '127.0.0.1', headers: {} }
    await expect(Sessions.updateByIdWithRequestObject(input)).rejects.toBeDefined()
    expect(await Sessions.getByID(key)).toBeNull()
    await db.session.create({ data: { id: key, sid: key, data: '{}', expiresAt: new Date() } })
    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)
    await Sessions.updateByIdWithRequestObject(input)
    const stored = await Sessions.getByID(key)
    expect(Math.abs(stored.expiresAt.getTime() - tomorrow.getTime())).toBeLessThan(5000)
    await Sessions.deleteByID(key)
})
