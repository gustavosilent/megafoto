import { neon } from '@neondatabase/serverless'
import { drizzle, type NeonHttpDatabase } from 'drizzle-orm/neon-http'
import * as schema from '../database/schema'

export type MegafotoDatabase = NeonHttpDatabase<typeof schema>

let cachedDb: MegafotoDatabase | null = null
let cachedUrl: string | null = null

function resolveDatabaseUrl(explicitUrl?: string): string {
  const candidate = explicitUrl?.trim() || process.env.DATABASE_URL?.trim() || ''
  if (!candidate || candidate.includes('ep-example.us-east-2.aws.neon.tech')) {
    return ''
  }
  return candidate
}

export function isDatabaseConfigured(explicitUrl?: string): boolean {
  return resolveDatabaseUrl(explicitUrl).length > 0
}

export function getDb(explicitUrl?: string): MegafotoDatabase | null {
  const url = resolveDatabaseUrl(explicitUrl)
  if (!url) {
    return null
  }

  if (cachedDb && cachedUrl === url) {
    return cachedDb
  }

  const sql = neon(url)
  cachedDb = drizzle(sql, { schema })
  cachedUrl = url
  return cachedDb
}

export { schema }
