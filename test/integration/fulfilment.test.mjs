import { test, expect, vi, beforeEach, afterAll, afterEach } from 'vitest'
import axios from 'axios'
import db from '../../src/utils/prismaClient'
import Optima from '../../src/controllers/optimaDB.controller'
import Packing from '../../src/controllers/packing.controller'
import Docs from '../../src/controllers/docs.controller'
import Base from '../../src/controllers/baselinker.controller'
import { checkDimensions } from '../../src/utils/packingUtils'

vi.mock('../../src/config/socket', () => ({ emitNewOrder: vi.fn(), emitOrderCanceled: vi.fn(), emitOrderPacked: vi.fn() }))
const soap = vi.hoisted(() => ({
    adeLoginAsync: vi.fn(async () => [{ return: { session: 'fixture' } }]),
    adePreparingBox_InsertAsync: vi.fn(async () => [{ return: { id: 'box' } }]),
    adePreparingBox_GetConsignLabelsAsync: vi.fn(async () => [{ return: { labels: 'VEVTVA==' } }]),
    adeLogoutAsync: vi.fn(),
}))
vi.mock('soap', () => ({ createClientAsync: async () => soap }))
const scope = 'w' + Date.now().toString(36)
let sku, item, order, calls, details, optima
let index = 0
const query = { zamowienie: '42' }
const run = async (handler, params = query) => {
    const res = {
        status(code) { this.code = code; return this },
        sendStatus(code) { this.code = code },
        json(data) { this.body = data },
    }
    await handler({ query: params }, res)
    return res
}
beforeEach(() => {
    vi.clearAllMocks()
    sku = scope + '-' + ++index
    item = { product_id: 'p', sku, ean: ' 12 ', quantity: 2, price_brutto: 21, weight: 2, name: 'Lab' }
    order = { order_id: 42, products: [item], delivery_country_code: 'RO', phone: '0' }
    calls = []
    details = { p: { height: 7, length: 11, width: 4, weight: 9, images: { 1: 'fixture.png' } } }
    vi.spyOn(axios, 'post').mockImplementation(async (_, body) => {
        const form = new URLSearchParams(body)
        const method = form.get('method')
        calls.push({ method, ...JSON.parse(form.get('parameters')) })
        return { data: { status: 'SUCCESS', orders: [order], products: details } }
    })
    optima = vi.spyOn(Optima, 'getProduct').mockResolvedValue([])
})
afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
})
afterAll(async () => {
    await db.$disconnect()
})
test('I-DB: dimensions from ERP are sorted, cached and used with current quantity', async () => {
    optima.mockResolvedValue([{ Twr_JMWysCm: 8, Twr_JMSzerCm: 6, Twr_JMDlugCm: 12, Twr_WagaKG: 3 }])
    const [first] = await checkDimensions('42')
    expect(first).toMatchObject({ dimensions: [12, 8, 6], weight: 3, price: 21, quantity: 2 })
    item.quantity = 9
    expect(await checkDimensions('42')).toEqual([{ ...first, quantity: 9 }])
    expect(optima).toHaveBeenCalledTimes(1)
    expect(calls.some(c => c.method === 'getInventoryProductsData')).toBe(false)
})
test('I-DB: missing ERP uses inventory but preserves line weight and caches it', async () => {
    expect(await checkDimensions('42')).toEqual([{ sku, dimensions: [11, 7, 4], weight: 2, quantity: 2, price: 21 }])
    expect(calls[1].products).toEqual(['p'])
    expect((await run(Packing.checkDimensionsForBaselinker)).code).toBe(200)
    expect(optima).toHaveBeenCalledTimes(1)
})
test('I-DB: missing dimensions and weight report both SKUs with no cache pollution', async () => {
    item.weight = details.p.weight = 0
    order.products.push({ ...item, sku: sku + '-x', product_id: 'x' })
    const res = await run(Packing.checkDimensionsForBaselinker)
    expect(res.code).toBe(406)
    expect(res.body.msg).toContain('waga')
    expect(res.body.msg).toContain('wymiary')
    expect(calls.at(-1).custom_extra_fields['77989']).toBe(0)
    expect(await db.productDimensionsCache.count({ where: { productSku: { startsWith: sku } } })).toBe(0)
})
test('I-DB: adding a shipment persists country, carrier, location and notifies Base', async () => {
    const res = await run(Packing.createPackageToBeShipped, { zamowienie: sku, location: scope, carrier: 'orlen-paczka' })
    expect(res.code).toBe(200)
    expect(await db.packedOrder.findFirst({ where: { baselinkerID: sku } })).toMatchObject({ countryCode: 'RO', packingLocation: scope, isPacked: false, carrierCode: 'orlen-paczka' })
    expect(calls.at(-1).custom_extra_fields['77989']).toBeGreaterThan(0)
})
test('I-DB: upstream error while creating a shipment terminates the client request', async () => {
    vi.spyOn(Base.prototype, 'fetchOrder').mockRejectedValue(Error('upstream unavailable'))
    const res = await run(Packing.createPackageToBeShipped, { zamowienie: sku, location: scope })
    expect(res.code).toBeGreaterThanOrEqual(400)
})
test('I-DB: queue orders by RO then Orlen during morning and FIFO after 13, skips active locks', async () => {
    const loc = sku
    vi.useFakeTimers({ toFake: ['Date'] })
    const clock = t => vi.setSystemTime(new Date('2026-07-07T' + t + ':00+02:00'))
    clock('06:30')
    const add = (code, minute, data) => db.packedOrder.create({ data: {
        packingLocation: loc, isPacked: false, baselinkerID: sku + code,
        createdAt: new Date('2026-07-06T09:0' + minute + ':00Z'), ...data,
    } })
    await add('locked', 0, { startedPacking: new Date() })
    await add('fifo', 1, { startedPacking: new Date(Date.now() - 7 * 3600000) })
    await add('orlen', 2, { carrierCode: 'orlen-paczka' })
    const ro = await add('ro', 3, { countryCode: 'RO' })
    const next = () => Packing.getRemainingPackageForLocation(loc)
    expect(await next()).toMatchObject({ count: 3, data: [{ baselinkerID: sku + 'ro' }] })
    await db.packedOrder.update({ where: { id: ro.id }, data: { isPacked: true } })
    expect((await next()).data[0].baselinkerID).toBe(sku + 'orlen')
    clock('13:00')
    expect((await next()).data[0].baselinkerID).toBe(sku + 'locked')
    clock('06:29')
    expect((await next()).data[0].baselinkerID).toBe(sku + 'fifo')
})
test('I-DB: computed shipment mass is capped at 30 kg and label sent before logout', async () => {
    item.weight = 16
    expect((await run(Docs.setShippingLabelOlza)).code).toBe(200)
    expect(soap.adePreparingBox_InsertAsync.mock.calls[0][0].consign_prep_data.weight).toBe(30)
    expect(calls.at(-1).custom_extra_fields['79845'].file).toBe('data:VEVTVA==')
    expect(soap.adeLogoutAsync).toHaveBeenCalledOnce()
})
const target = { ...query, waga: '3.5', nazwa_odbiorcy: 'Test', kod_kraju: 'PL', kod_pocztowy: '00-000', miasto: 'Lab', ulica: 'A', telefon: '0', referencje: 'test' }
test('I-DB: dynamic label maps delivery address, mass and reference', async () => {
    expect((await run(Docs.setDynamicGlsShipingLabel, target)).code).toBe(200)
    expect(soap.adePreparingBox_InsertAsync.mock.calls[0][0].consign_prep_data).toMatchObject({ rcity: 'Lab', weight: 3.5, references: 'test' })
    expect(soap.adePreparingBox_GetConsignLabelsAsync.mock.calls[0][0]).toMatchObject({ session: 'fixture', id: 'box' })
})
test('I-DB: incomplete dimensions block printing and carrier login', async () => {
    details = {}
    expect((await run(Docs.setDynamicGlsShipingLabel, target)).code).toBe(406)
    expect((await run(Docs.setShippingLabelOlza)).code).toBe(406)
    expect(soap.adeLoginAsync).not.toHaveBeenCalled()
})
test('I-DB: shipping label error releases carrier session', async () => {
    soap.adePreparingBox_GetConsignLabelsAsync.mockRejectedValueOnce(Error('GLS timeout'))
    expect((await run(Docs.setDynamicGlsShipingLabel, target)).code).toBe(500)
    expect(soap.adeLogoutAsync).toHaveBeenCalledOnce()
})
test('I-DB: failed Olza label upload releases carrier session', async () => {
    vi.spyOn(Base.prototype, 'setOrderShippingLabel').mockRejectedValueOnce(Error('upload failed'))
    expect((await run(Docs.setShippingLabelOlza)).code).toBe(500)
    expect(soap.adeLogoutAsync).toHaveBeenCalledOnce()
    expect(soap.adeLogoutAsync).toHaveBeenCalledWith({ session: 'fixture' })
})
