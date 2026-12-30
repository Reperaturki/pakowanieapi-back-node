import { test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { Server } from 'socket.io';

vi.mock('../../src/utils/redis', () => ({ default: {} }));
const db = vi.hoisted(() => ({ packedOrder: {} }));
vi.mock('../../src/utils/prismaClient', () => ({ default: db }));
import packing from '../../src/controllers/packing.controller';
import * as events from '../../src/config/socket';
import { mapCarrierCode } from '../../src/utils/packingUtils';

test('explicit carrier mapping takes precedence over DPD substring', () => {
    assert.equal(mapCarrierCode('Allegro Kurier DPD'), 'gls');
    assert.equal(mapCarrierCode('Allegro Odbiór w Punkcie DPD Pickup pobranie'), 'dpd');
});

for (const [role, location] of [['warehouse', null], ['shop', 'shop']]) {
    test('morning queue for ' + role, async () => {
        const now = new Date(2026, 5, 1, 9);
        vi.useFakeTimers({ toFake: ['Date'], now });
        const queries = [];
        const orders = {
            findFirst(query) { queries.push(query); return Promise.resolve(null); },
            count() { return Promise.resolve(0); },
        };

        db.packedOrder = orders;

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

test('starting a missing order completes the HEAD request with 404', async () => {

    db.packedOrder = { findFirst: async () => null };

    const sendStatus = vi.fn();
    await packing.startPacking({ query: { zamowienie: '42' } }, { sendStatus });
    assert.deepEqual(sendStatus.mock.calls, [[404]]);
});

test('Socket.IO keeps event names and payloads without opening a port', async () => {
    const sent = [];
    vi.spyOn(Server.prototype, 'emit').mockImplementation((...args) => sent.push(args));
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
