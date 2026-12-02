import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from './app'

// Minimal valid 1x1 PNG buffer
const VALID_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex',
)

const TEST_USER_PASS = 'test-pass-123'
const TEST_ADMIN_PASS = 'test-admin-123'

describe('Express API integration', () => {
  let tmpDir: string
  let app: Awaited<ReturnType<typeof createApp>>

  beforeAll(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'claimproof-test-'))
    app = await createApp({
      dataDir: tmpDir,
      seedUsers: [
        { username: 'Hafizh', password: TEST_USER_PASS, displayName: 'Hafizh', role: 'user' },
        { username: 'admin', password: TEST_ADMIN_PASS, displayName: 'Administrator', role: 'admin' },
      ],
      sessionSecret: 'integration-test-secret-key-minimum-32',
      disableRateLimit: true,
    })
  })

  afterAll(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true })
  })

  it('sets security headers and rejects unauthenticated requests', async () => {
    const healthRes = await request(app).get('/api/health')
    expect(healthRes.status).toBe(200)
    expect(healthRes.headers['x-content-type-options']).toBe('nosniff')
    expect(healthRes.headers['x-frame-options']).toBe('DENY')
    expect(healthRes.headers['referrer-policy']).toBe('same-origin')

    const claimsRes = await request(app).get('/api/claims')
    expect(claimsRes.status).toBe(401)

    const overviewRes = await request(app).get('/api/overview')
    expect(overviewRes.status).toBe(401)
  })

  it('logs in seeded Hafizh account, rejects wrong password, and exposes /api/auth/me without passwordHash', async () => {
    const badRes = await request(app)
      .post('/api/auth/login')
      .send({ username: 'Hafizh', password: 'wrong' })
    expect(badRes.status).toBe(401)

    const agent = request.agent(app)
    const loginRes = await agent
      .post('/api/auth/login')
      .send({ username: 'Hafizh', password: TEST_USER_PASS })

    expect(loginRes.status).toBe(200)
    expect(loginRes.body.success).toBe(true)
    expect(loginRes.body.data.user.username).toBe('Hafizh')
    expect(loginRes.body.data.user.role).toBe('user')
    expect(loginRes.body.data.user.passwordHash).toBeUndefined()

    const cookies = loginRes.headers['set-cookie'] as unknown as string[]
    expect(cookies.some((c) => c.includes('HttpOnly'))).toBe(true)

    const meRes = await agent.get('/api/auth/me')
    expect(meRes.status).toBe(200)
    expect(meRes.body.data.user.username).toBe('Hafizh')
    expect(meRes.body.data.user.passwordHash).toBeUndefined()
  })

  it('locks down public /api/auth/register (403) and restricts member creation to admin /api/users', async () => {
    const pubReg = await request(app)
      .post('/api/auth/register')
      .send({ username: 'Stranger', password: 'secret123' })
    expect(pubReg.status).toBe(403)

    const hafizhAgent = request.agent(app)
    await hafizhAgent
      .post('/api/auth/login')
      .send({ username: 'Hafizh', password: TEST_USER_PASS })

    const nonAdminCreate = await hafizhAgent
      .post('/api/users')
      .send({ username: 'Aisha', password: 'secret123' })
    expect(nonAdminCreate.status).toBe(403)

    const nonAdminOverview = await hafizhAgent.get('/api/overview')
    expect(nonAdminOverview.status).toBe(403)

    const adminAgent = request.agent(app)
    await adminAgent
      .post('/api/auth/login')
      .send({ username: 'admin', password: TEST_ADMIN_PASS })

    const badUserRes = await adminAgent
      .post('/api/users')
      .send({ username: 'x', password: '12' })
    expect(badUserRes.status).toBe(400)

    const createRes = await adminAgent
      .post('/api/users')
      .send({ username: 'Aisha', password: 'secret123', displayName: 'Aisha Rahman' })
    expect(createRes.status).toBe(201)
    expect(createRes.body.data.user.role).toBe('user')

    const dupRes = await adminAgent
      .post('/api/users')
      .send({ username: 'aisha', password: 'anotherpassword' })
    expect(dupRes.status).toBe(409)
  })

  it('handles receipt upload, OCR metadata, tally updates, isolation between users, and admin approval/reimbursement flow', async () => {
    const hafizhAgent = request.agent(app)
    await hafizhAgent
      .post('/api/auth/login')
      .send({ username: 'Hafizh', password: TEST_USER_PASS })

    // Spoofed file should be rejected with 400
    const badFileRes = await hafizhAgent
      .post('/api/claims')
      .field('amount', '25.00')
      .field('currency', 'RM')
      .field('merchant', 'Fake File Cafe')
      .field('category', 'Meals')
      .attach('receipt', Buffer.from('not a real image'), {
        filename: 'fake.png',
        contentType: 'image/png',
      })
    expect(badFileRes.status).toBe(400)

    // Valid PNG receipt upload
    const createRes = await hafizhAgent
      .post('/api/claims')
      .field('amount', '42.50')
      .field('currency', 'RM')
      .field('merchant', 'Kopi & Co. Cafe')
      .field('receiptDate', '2026-12-01')
      .field('category', 'Meals')
      .field('notes', 'Client lunch')
      .field('ocrRawText', 'GRAND TOTAL RM 42.50')
      .field('ocrDetectedAmount', '42.50')
      .attach('receipt', VALID_PNG, {
        filename: 'receipt.png',
        contentType: 'image/png',
      })

    expect(createRes.status).toBe(201)
    const claimId = createRes.body.data.claim.id as string
    expect(createRes.body.data.claim.amount).toBe(42.5)
    expect(createRes.body.data.claim.status).toBe('pending')

    // Hafizh can retrieve receipt image
    const receiptImgRes = await hafizhAgent.get(`/api/claims/${claimId}/receipt`)
    expect(receiptImgRes.status).toBe(200)
    expect(receiptImgRes.headers['content-type']).toContain('image/png')

    // Hafizh's tally shows 42.50 owed
    const hafizhClaimsRes = await hafizhAgent.get('/api/claims')
    expect(hafizhClaimsRes.status).toBe(200)
    expect(hafizhClaimsRes.body.data.tally.owedTotal).toBe(42.5)

    // Another user (Aisha) cannot view Hafizh's receipt or update its status
    const aishaAgent = request.agent(app)
    await aishaAgent
      .post('/api/auth/login')
      .send({ username: 'Aisha', password: 'secret123' })

    const forbiddenReceipt = await aishaAgent.get(`/api/claims/${claimId}/receipt`)
    expect(forbiddenReceipt.status).toBe(403)

    const forbiddenPatch = await aishaAgent
      .patch(`/api/claims/${claimId}/status`)
      .send({ status: 'approved' })
    expect(forbiddenPatch.status).toBe(403)

    // Admin logs in, inspects overview, approves, and marks reimbursed
    const adminAgent = request.agent(app)
    const adminLogin = await adminAgent
      .post('/api/auth/login')
      .send({ username: 'admin', password: TEST_ADMIN_PASS })
    expect(adminLogin.status).toBe(200)
    expect(adminLogin.body.data.user.role).toBe('admin')

    const overviewBefore = await adminAgent.get('/api/overview')
    expect(overviewBefore.status).toBe(200)
    expect(overviewBefore.body.data.globalOwedTotal).toBe(42.5)
    const hafizhRowBefore = overviewBefore.body.data.users.find(
      (u: { username: string }) => u.username === 'Hafizh',
    )
    expect(hafizhRowBefore.owedTotal).toBe(42.5)

    const approveRes = await adminAgent
      .patch(`/api/claims/${claimId}/status`)
      .send({ status: 'approved', adminNote: 'Verified receipt' })
    expect(approveRes.status).toBe(200)
    expect(approveRes.body.data.claim.status).toBe('approved')

    // User cannot delete an approved claim
    const delApprovedRes = await hafizhAgent.delete(`/api/claims/${claimId}`)
    expect(delApprovedRes.status).toBe(409)

    // Admin marks claim reimbursed
    const reimburseRes = await adminAgent
      .patch(`/api/claims/${claimId}/status`)
      .send({ status: 'reimbursed', adminNote: 'Bank transfer sent' })
    expect(reimburseRes.status).toBe(200)
    expect(reimburseRes.body.data.claim.status).toBe('reimbursed')

    // Overview now shows owedTotal = 0 and reimbursedTotal = 42.5
    const overviewAfter = await adminAgent.get('/api/overview')
    expect(overviewAfter.body.data.globalOwedTotal).toBe(0)
    expect(overviewAfter.body.data.globalReimbursedTotal).toBe(42.5)

    // User can create and delete a pending claim
    const tempClaimRes = await hafizhAgent
      .post('/api/claims')
      .field('amount', '12.00')
      .field('currency', 'RM')
      .field('merchant', 'Grab')
      .field('category', 'Transport')
      .attach('receipt', VALID_PNG, { filename: 'grab.png', contentType: 'image/png' })
    expect(tempClaimRes.status).toBe(201)

    const tempId = tempClaimRes.body.data.claim.id as string
    const delPendingRes = await hafizhAgent.delete(`/api/claims/${tempId}`)
    expect(delPendingRes.status).toBe(200)

    // Logout clears cookie
    const logoutRes = await hafizhAgent.post('/api/auth/logout')
    expect(logoutRes.status).toBe(200)
    const afterLogout = await hafizhAgent.get('/api/auth/me')
    expect(afterLogout.status).toBe(401)
  })

  it('validates edge cases, filters, and 404/400/403 responses across routes', async () => {
    const badLogin = await request(app).post('/api/auth/login').send({ username: '' })
    expect(badLogin.status).toBe(400)

    const hafizhAgent = request.agent(app)
    const hafizhLogin = await hafizhAgent
      .post('/api/auth/login')
      .send({ username: 'Hafizh', password: TEST_USER_PASS })
    const hafizhUserId = hafizhLogin.body.data.user.id as string

    const noFileRes = await hafizhAgent
      .post('/api/claims')
      .field('amount', '10')
      .field('merchant', 'Test')
    expect(noFileRes.status).toBe(400)

    const badPayloadRes = await hafizhAgent
      .post('/api/claims')
      .field('amount', '-5')
      .field('merchant', '')
      .attach('receipt', VALID_PNG, { filename: 'r.png', contentType: 'image/png' })
    expect(badPayloadRes.status).toBe(400)

    const missingReceipt = await hafizhAgent.get('/api/claims/non-existent/receipt')
    expect(missingReceipt.status).toBe(404)

    const missingDelete = await hafizhAgent.delete('/api/claims/non-existent')
    expect(missingDelete.status).toBe(404)

    const filteredUserClaims = await hafizhAgent.get('/api/claims?status=reimbursed')
    expect(filteredUserClaims.status).toBe(200)
    expect(filteredUserClaims.body.data.claims.length).toBeGreaterThanOrEqual(1)

    const claimRes = await hafizhAgent
      .post('/api/claims')
      .field('amount', '18.00')
      .field('currency', 'RM')
      .field('merchant', 'Stationery Shop')
      .field('category', 'Supplies')
      .attach('receipt', VALID_PNG, { filename: 'shop.png', contentType: 'image/png' })
    const newId = claimRes.body.data.claim.id as string

    const aishaAgent = request.agent(app)
    await aishaAgent.post('/api/auth/login').send({ username: 'Aisha', password: 'secret123' })
    const forbiddenDelete = await aishaAgent.delete(`/api/claims/${newId}`)
    expect(forbiddenDelete.status).toBe(403)

    const adminAgent = request.agent(app)
    await adminAgent.post('/api/auth/login').send({ username: 'admin', password: TEST_ADMIN_PASS })

    const badStatusRes = await adminAgent
      .patch(`/api/claims/${newId}/status`)
      .send({ status: 'bogus' })
    expect(badStatusRes.status).toBe(400)

    const notFoundStatusRes = await adminAgent
      .patch('/api/claims/non-existent/status')
      .send({ status: 'approved' })
    expect(notFoundStatusRes.status).toBe(404)

    const adminFiltered = await adminAgent.get(
      `/api/claims?userId=${encodeURIComponent(hafizhUserId)}&status=pending`,
    )
    expect(adminFiltered.status).toBe(200)
    expect(adminFiltered.body.data.claims.some((c: { id: string }) => c.id === newId)).toBe(true)

    const adminDelete = await adminAgent.delete(`/api/claims/${newId}`)
    expect(adminDelete.status).toBe(200)
  })
})
