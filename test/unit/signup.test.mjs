import { test, expect } from 'vitest'
import validator from '../../src/utils/validator'
const tag = 'fixture123'
const password = 'Aa1!' + tag
const profile = { login: tag, firstName: 'Test', lastName: 'Lab', password, rePassword: password }

test('J: signup collects all missing fields before registration', async () => {
    expect(await validator.validateSignUpForm({})).toHaveLength(4)
    expect(await validator.validateSignUpForm(profile)).toEqual([])
})

test('J: password acceptance requires length, case, digit, symbol and repetition', () => {
    for (const text of ['Aa1!', 'AAAAAAA1!', 'aaaaaaa1!', 'Aaabcdef!', 'Aaabcdef1'])
        expect(validator.validatePasswords(text, text)).toBeInstanceOf(Error)
    expect(validator.validatePasswords(password, '')).toBeInstanceOf(Error)
    expect(validator.validatePasswords(password, 'different')).toBeInstanceOf(Error)
    expect(validator.validatePasswords(password, password)).toBeUndefined()
})
