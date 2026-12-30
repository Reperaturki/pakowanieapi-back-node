import { test, expect, vi, beforeEach, afterEach } from 'vitest'
import axios from 'axios'
import Packing from '../../src/controllers/packing.controller'
import Docs from '../../src/controllers/docs.controller'
import Base from '../../src/controllers/baselinker.controller'
import { fetchOrderWithProductImages } from '../../src/utils/packingUtils'

vi.mock('../../src/config/socket', () => ({ emitNewOrder: vi.fn(), emitOrderCanceled: vi.fn(), emitOrderPacked: vi.fn(), emitShortageReported: vi.fn() }))
const soap = vi.hoisted(() => ({
    adeLoginAsync: vi.fn(async () => [{ return: { session: 'fixture' } }]),
    adePreparingBox_InsertAsync: vi.fn(async () => [{ return: { id: 'box' } }]),
    adePreparingBox_GetConsignLabelsAsync: vi.fn(async () => [{ return: { labels: 'VEVTVA==' } }]),
    adeLogoutAsync: vi.fn(),
}))
vi.mock('soap', () => ({ createClientAsync: async () => soap }))
vi.mock('../../src/utils/prismaClient', () => ({ default: {} }))
vi.mock('../../src/utils/redis', () => ({ default: {} }))
const base = new Base()
const scope = 'w' + Date.now().toString(36)
let sku, item, order, calls, details, prints, post
let index = 0
const query = { zamowienie: '42', login: scope }
const run = async (handler, params = query, user = {}) => {
    const res = {
        status(code) { this.code = code; return this },
        sendStatus(code) { this.code = code },
        json(data) { this.body = data },
    }
    await handler({ query: params, user }, res)
    return res
}
beforeEach(() => {
    vi.clearAllMocks()
    sku = scope + '-' + ++index
    item = { product_id: 'p', sku, ean: ' 12 ', quantity: 2, price_brutto: 21, weight: 2, name: 'Lab' }
    order = { order_id: 42, products: [item], delivery_country_code: 'RO', phone: '0' }
    calls = []
    prints = []
    details = { p: { height: 7, length: 11, width: 4, weight: 9, images: { 1: 'fixture.png' } } }
    post = vi.spyOn(axios, 'post').mockImplementation(async (_, body) => {
        if (typeof body !== 'string') {
            prints.push(structuredClone(body))
            return { data: 'ok' }
        }
        const form = new URLSearchParams(body)
        const method = form.get('method')
        calls.push({ method, ...JSON.parse(form.get('parameters')) })
        return { data: { status: 'SUCCESS', orders: [order], products: details } }
    })
})
afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
})

test('J: Base retries an empty answer and missing products before a valid order', async () => {
    post.mockResolvedValueOnce({ data: { orders: [] } }).mockResolvedValueOnce({ data: { orders: [{ products: [] }] } })
    expect((await base.fetchOrder('42')).value.products[0].sku).toBe(sku)
    expect(post).toHaveBeenCalledTimes(3)
    expect(calls[0]).toMatchObject({ method: 'getOrders', order_id: '42', include_custom_extra_fields: true })
})

test('J: Base gives up on network errors after three attempts', async () => {
    post.mockRejectedValue(Error('fixture timeout'))
    await expect(base.fetchOrder('42')).rejects.toThrow('fixture timeout')
    expect(post).toHaveBeenCalledTimes(3)
})

test('J: receipt selection checks presence and matches order id numerically', async () => {
    const reply = receipts => ({ data: { receipts } })
    post.mockResolvedValueOnce(reply([])).mockResolvedValueOnce(reply([{ order_id: 1 }]))
        .mockResolvedValueOnce(reply([{ order_id: 1 }, { order_id: 42, receipt_id: 10 }]))
    await expect(base.getNewestReceipt('42')).rejects.toThrow(/Empty/)
    await expect(base.getNewestReceipt('42')).rejects.toThrow(/not found/)
    expect(await base.getNewestReceipt('42')).toBe(10)
})

test('J: rejected uploads propagate errors to document caller', async () => {
    post.mockResolvedValue({ data: { status: 'ERROR' } })
    await expect(base.setOrderReceipt('2')).rejects.toThrow(/receipt/)
    await expect(base.setOrderShippingLabel('abc', 42)).rejects.toThrow(/label/)
})

test('J: cost and receipt are encoded with correct numeric fields', async () => {
    await base.setOrderReceipt('2')
    const res = await run(Packing.updatePriceForRomanianPackage, { ...query, koszt: '24.57' })
    expect(res.code).toBe(200)
    expect(calls[0]).toMatchObject({ receipt_id: '2', date: expect.any(Number) })
    expect(calls[1]).toMatchObject({ order_id: '42', delivery_price: 24.57 })
})

test('J: product images map by id, missing entries do not inherit neighbors', async () => {
    order.products.push({ product_id: 'q' })
    const enriched = await fetchOrderWithProductImages('42')
    expect(enriched.products[0].images).toEqual(details.p.images)
    expect(enriched.products[1].images).toBeUndefined()
    expect(calls[1].products).toEqual(['p', 'q'])
})

test('J: label requests without identifiers are rejected before contacting carrier', async () => {
    expect((await run(Docs.setShippingLabelOlza, {})).code).toBe(422)
    expect((await run(Docs.setDynamicGlsShipingLabel, query)).code).toBe(422)
    expect(post).not.toHaveBeenCalled()
})
