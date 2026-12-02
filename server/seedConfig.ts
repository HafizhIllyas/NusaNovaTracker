import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import { ROLES, type Role } from '../shared/types'

export interface SeedUserInput {
  readonly username: string
  readonly password: string
  readonly displayName?: string
  readonly role: Role
}

const seedUserSchema = z.object({
  username: z.string().trim().min(1).max(64),
  password: z.string().min(1).max(128),
  displayName: z.string().trim().min(1).max(64).optional(),
  role: z.enum(ROLES).default('user'),
})

const seedListSchema = z.array(seedUserSchema)

export interface LoadSeedUsersOptions {
  readonly seedUsersJson?: string
  readonly seedFilePath?: string
  readonly adminPassword?: string
}

export function loadSeedUsers(options?: LoadSeedUsersOptions): readonly SeedUserInput[] {
  const rawJson = options?.seedUsersJson ?? process.env.SEED_USERS_JSON
  const filePath =
    options?.seedFilePath ?? path.resolve(process.cwd(), 'seed-users.local.json')
  const adminPassword =
    options?.adminPassword ?? process.env.ADMIN_PASSWORD ?? 'admin'

  let parsedUsers: SeedUserInput[] = []

  if (rawJson && rawJson.trim()) {
    const data = JSON.parse(rawJson) as unknown
    parsedUsers = seedListSchema.parse(data)
  } else if (fs.existsSync(filePath)) {
    const fileText = fs.readFileSync(filePath, 'utf8')
    const data = JSON.parse(fileText) as unknown
    parsedUsers = seedListSchema.parse(data)
  }

  const hasAdmin = parsedUsers.some(
    (u) => u.username.trim().toLowerCase() === 'admin',
  )

  if (!hasAdmin) {
    parsedUsers = [
      ...parsedUsers,
      {
        username: 'admin',
        password: adminPassword,
        displayName: 'Administrator',
        role: 'admin',
      },
    ]
  }

  return parsedUsers
}
