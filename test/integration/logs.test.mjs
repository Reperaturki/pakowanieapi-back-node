import { test, expect, vi, beforeEach, afterAll } from 'vitest'
import { mkdtempSync, writeFileSync, unlinkSync, rmdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import Logs from '../../src/controllers/logs.controller'

const m = vi.hoisted(() => ({ dir: '', error: vi.fn() }))
vi.mock('../../src/utils/logger', () => ({ get logDir() { return m.dir }, default: { error: m.error } }))

// Wyłącznie własny katalog i dane syntetyczne. Bez dostępu do plików działającej aplikacji.
const directory = mkdtempSync(join(tmpdir(), 'wed-report-'))
const name = 'zmiana-Łódź.log'
const message = 'Test ąęść\nDruga linia\n'
writeFileSync(join(directory, name), message)
beforeEach(() => {
    vi.resetAllMocks()
    m.dir = directory
})
afterAll(() => {
    unlinkSync(join(directory, name))
    rmdirSync(directory)
})

function call(handler, filename) {
    return new Promise((resolve, reject) => {
        let code
        const response = {
            status(value) { code = value; return this },
            json(body) { resolve({ code, body }) },
            sendStatus(status) { resolve({ code: status }) },
        }
        handler({ params: { filename } }, response, reject).catch(reject)
    })
}
test('I-FS: lista plików i szczegóły zachowują kodowanie nazwy oraz znaki nowej linii', async () => {
    expect(await call(Logs.getLogs)).toEqual({ code: 200, body: { logs: [name] } })
    expect(await call(Logs.getLogsFromFile, name)).toEqual({ code: 200, body: { logs: message } })
})
test('I-FS: brak pliku po rotacji daje 404, lista pozostaje dostępna', async () => {
    const result = await call(Logs.getLogsFromFile, 'rotated.log')
    expect(result.code).toBe(404)
    expect(result.body).not.toHaveProperty('logs')
    expect((await call(Logs.getLogs)).code).toBe(200)
})
test('I-FS: brak katalogu dzienników sygnalizuje problem odczytu', async () => {
    m.dir = join(directory, 'missing')
    const result = await call(Logs.getLogs)
    expect(result.code).toBe(400)
    expect(m.error).toHaveBeenCalledOnce()
})
