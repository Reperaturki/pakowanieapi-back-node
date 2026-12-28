const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { Server } = require('socket.io');

process.env.DOTENV_CONFIG_PATH = '.env.example';
process.env.DATABASE_URL = 'postgresql://test:test@127.0.0.1:1/test?schema=public';
const prisma = require('../dist/utils/prismaClient').default;
const packing = require('../dist/controllers/packing.controller').default;
const events = require('../dist/config/socket');
const { mapCarrierCode } = require('../dist/utils/packingUtils');

test('explicit carrier mapping takes precedence over DPD substring', () => {
    assert.equal(mapCarrierCode('Allegro Kurier DPD'), 'gls');
    assert.equal(mapCarrierCode('Allegro Odbiór w Punkcie DPD Pickup pobranie'), 'dpd');
});

for (const [role, location] of [['warehouse', null], ['shop', 'shop']]) {
    test('morning queue for ' + role, async (t) => {
        const now = new Date(2026, 5, 1, 9);
        t.mock.timers.enable({ apis: ['Date'], now });
        const queries = [];
        const orders = {
            findFirst(query) { queries.push(query); return Promise.resolve(null); },
            count() { return Promise.resolve(0); },
        };
        const db = require('../dist/utils/prismaClient');
        db.default = { packedOrder: orders };
        t.after(() => { db.default = prisma; });
        let body;
        const res = {
            status(code) { assert.equal(code, 200); return this; },
            json(data) { body = data; },
        };
        await packing.getRemainingPackages({ user: { permissionLevel: [role] } }, res);
        assert.deepEqual(body, { data: [null], count: 0 });
        assert.equal(queries.length, 3);
        assert.equal(queries[0].where.countryCode, 'RO');
        assert.equal(queries[1].where.carrierCode, 'orlen-paczka');
        for (const { where, orderBy } of queries) {
            assert.equal(where.isPacked, false);
            assert.equal(where.packingLocation, location);
            assert.equal(orderBy.createdAt, 'asc');
            assert.deepEqual(where.OR, [
                { startedPacking: null },
                { startedPacking: { lt: new Date(now.getTime() - 6 * 3600000) } },
            ]);
        }
    });
}

test('starting a missing order completes the HEAD request with 404', async (t) => {
    const db = require('../dist/utils/prismaClient');
    db.default = { packedOrder: { findFirst: async () => null } };
    t.after(() => { db.default = prisma; });
    const sendStatus = t.mock.fn();
    await packing.startPacking({ query: { zamowienie: '42' } }, { sendStatus });
    assert.deepEqual(sendStatus.mock.calls.map(call => call.arguments), [[404]]);
});

test('Socket.IO keeps event names and payloads without opening a port', async (t) => {
    const sent = [];
    t.mock.method(Server.prototype, 'emit', (...args) => sent.push(args));
    events.socket(createServer());
    events.emitNewOrder({ baselinkerID: '42' });
    events.emitOrderPacked();
    events.emitOrderCanceled();
    await events.emitShortageReported('B');
    assert.deepEqual(sent, [
        ['newOrder', { baselinkerID: '42' }],
        ['orderPacked'],
        ['orderCanceled'],
        ['shortageReported', 'B'],
    ]);
});
