import { test, expect, vi, beforeEach } from 'vitest'
import Optima from '../../src/controllers/optimaDB.controller'

const m = vi.hoisted(() => ({ error: vi.fn(), query: vi.fn(), connect: vi.fn() }))
vi.mock('../../src/utils/logger', () => ({ default: { error: m.error } }))
vi.mock('../../src/models/optimaDB', () => ({ default: { getConnection: m.connect } }))
beforeEach(() => {
    vi.resetAllMocks()
    m.connect.mockResolvedValue({ query: m.query })
})

test('J: zapytanie o SKU przekazuje identyfikator jako parametr i zwraca rekordy ERP', async () => {
    const sku = 'LAB-001'
    const rows = [{ Twr_Kod: sku, Twr_WagaKG: 3 }]
    m.query.mockResolvedValue({ recordset: rows })
    expect(await Optima.getProduct(sku)).toEqual(rows)
    const [template, ...values] = m.query.mock.calls[0]
    expect(template.join('')).not.toContain(sku)
    expect(values).toContain(sku)
})

test('J: brak pozycji ERP zwraca pustą kolekcję bez sztucznego stanu magazynowego', async () => {
    m.query.mockResolvedValue({ recordset: [] })
    expect(await Optima.getProduct('LAB-002')).toEqual([])
    expect(m.query).toHaveBeenCalledOnce()
})

test('J: błąd otwarcia bazy nie uruchamia zapytania', async () => {
    m.connect.mockRejectedValueOnce(Error('no connection'))
    await expect(Optima.getProduct('LAB-003')).rejects.toThrow('no connection')
    expect(m.query).not.toHaveBeenCalled()
})
