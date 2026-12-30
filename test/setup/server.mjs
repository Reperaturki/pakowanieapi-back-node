import { createRequire } from 'node:module'
import { writeFile } from 'node:fs/promises'

if (process.env.TEST_ISOLATED !== '1' || process.env.REDIS_URL !== 'redis://127.0.0.1:6379' || process.env.DATABASE_URL !== 'postgresql://tester@127.0.0.1:5432/wed') throw Error('Disposable database required')
if (!/^\d+$/.test(process.env.RUN_ID ?? '')) throw Error('Missing numeric test run ID')
const require = createRequire(import.meta.url)
const prisma = require('../../dist/utils/prismaClient.js').default
const { genPassword } = require('../../dist/utils/password.js')
const suffix = process.env.RUN_ID
const password = 'Test!' + suffix + 'A1'
const fixture = { password }

const { salt, hash } = await genPassword(password)
for (const role of ['warehouse', 'user', 'admin']) {
    const login = role + suffix
    const user = await prisma.user.create({ data: { login, firstName: 'Test', lastName: 'Lab', passwordSalt: salt, passwordHash: hash, permissionLevel: [role] } })
    fixture[role] = user.login
}
fixture.order = suffix
await prisma.packedOrder.create({ data: { baselinkerID: suffix, isPacked: false } })
const { server } = require('../../dist/app.js').default
server.listen(4000, '127.0.0.1', async () => {
    await writeFile(process.env.TEST_SESSION_FILE ?? '/tmp/vitest-session.json', JSON.stringify(fixture), { mode: 0o600, flag: 'wx' })
})
