import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { loadSeedUsers } from './seedConfig'

describe('loadSeedUsers', () => {
  it('loads users from seedUsersJson and ensures admin fallback exists', () => {
    const users = loadSeedUsers({
      seedUsersJson: JSON.stringify([
        { username: 'Alice', password: 'p1', role: 'user' },
      ]),
      adminPassword: 'custom-admin-pass',
    })

    expect(users).toHaveLength(2)
    expect(users[0]).toMatchObject({ username: 'Alice', role: 'user' })
    expect(users[1]).toMatchObject({
      username: 'admin',
      password: 'custom-admin-pass',
      role: 'admin',
    })
  })

  it('loads users from a local JSON file and preserves explicit admin entry', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'seed-cfg-'))
    const filePath = path.join(tmpDir, 'seed.json')
    await fs.writeFile(
      filePath,
      JSON.stringify([
        { username: 'Bob', password: 'p2', role: 'user' },
        { username: 'admin', password: 'explicit-admin', role: 'admin' },
      ]),
      'utf8',
    )

    try {
      const users = loadSeedUsers({ seedFilePath: filePath })
      expect(users).toHaveLength(2)
      expect(users.find((u) => u.username === 'admin')?.password).toBe('explicit-admin')
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true })
    }
  })

  it('falls back to default admin when no JSON or file exists', () => {
    const users = loadSeedUsers({
      seedUsersJson: '',
      seedFilePath: path.join(os.tmpdir(), 'does-not-exist-seed.json'),
      adminPassword: 'fallback-admin',
    })

    expect(users).toEqual([
      {
        username: 'admin',
        password: 'fallback-admin',
        displayName: 'Administrator',
        role: 'admin',
      },
    ])
  })
})
