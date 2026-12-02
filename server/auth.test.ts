import { describe, expect, it } from 'vitest'
import {
  createAuthRateLimiter,
  hashPassword,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from './auth'

describe('auth security helpers', () => {
  it('hashes passwords with unique per-user salts and verifies correctly', () => {
    const hash1 = hashPassword('24003866')
    const hash2 = hashPassword('24003866')

    expect(hash1).not.toBe('24003866')
    expect(hash1).not.toBe(hash2)
    expect(verifyPassword('24003866', hash1)).toBe(true)
    expect(verifyPassword('24003866', hash2)).toBe(true)
    expect(verifyPassword('wrong-password', hash1)).toBe(false)
    expect(verifyPassword('24003866', 'malformed')).toBe(false)
    expect(verifyPassword('24003866', ':missing')).toBe(false)
    expect(verifyPassword('24003866', 'aa:bb')).toBe(false)
  })

  it('signs and verifies HMAC-SHA256 session tokens and rejects tampered or expired tokens', () => {
    const secret = 'test-session-secret-32-chars-minimum'
    const token = signSessionToken(
      { userId: 'u1', username: 'Hafizh', role: 'user' },
      secret,
      60_000,
    )

    const decoded = verifySessionToken(token, secret)
    expect(decoded).toEqual({
      userId: 'u1',
      username: 'Hafizh',
      role: 'user',
    })

    // Tampered payload
    const [payload, sig] = token.split('.')
    const tamperedPayload = Buffer.from(
      JSON.stringify({ userId: 'u1', username: 'Hafizh', role: 'admin', exp: Date.now() + 60_000 }),
    ).toString('base64url')
    expect(verifySessionToken(`${tamperedPayload}.${sig}`, secret)).toBeNull()
    expect(verifySessionToken(`${payload}.invalidsignature`, secret)).toBeNull()
    expect(verifySessionToken(token, 'wrong-secret')).toBeNull()
    expect(verifySessionToken('', secret)).toBeNull()
    expect(verifySessionToken('invalid-token-format', secret)).toBeNull()

    // Expired token
    const expiredToken = signSessionToken(
      { userId: 'u1', username: 'Hafizh', role: 'user' },
      secret,
      -1000,
    )
    expect(verifySessionToken(expiredToken, secret)).toBeNull()
  })

  it('rate limits repeated auth attempts when enabled', () => {
    const limiter = createAuthRateLimiter({ maxAttempts: 2, windowMs: 10_000 })
    let nextCalls = 0
    let statusCode = 0
    const req = { ip: '127.0.0.1' } as never
    const res = {
      status(code: number) {
        statusCode = code
        return this
      },
      json() {
        return this
      },
    } as never

    limiter(req, res, () => {
      nextCalls += 1
    })
    limiter(req, res, () => {
      nextCalls += 1
    })
    limiter(req, res, () => {
      nextCalls += 1
    })

    expect(nextCalls).toBe(2)
    expect(statusCode).toBe(429)
  })
})
