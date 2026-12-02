import { randomUUID } from 'node:crypto'
import type { H3Event } from 'h3'

export const OWNER_COOKIE_NAME = 'megafoto_owner'
const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365

function normalizeToken(raw: string | undefined | null): string | null {
  if (!raw) return null
  const trimmed = raw.trim()
  if (trimmed.length < 16 || trimmed.length > 128) return null
  if (!/^[a-zA-Z0-9_-]+$/.test(trimmed)) return null
  return trimmed
}

export function getOwnerToken(event: H3Event): string | null {
  const fromCookie = normalizeToken(getCookie(event, OWNER_COOKIE_NAME))
  if (fromCookie) return fromCookie
  const fromHeader = normalizeToken(getHeader(event, 'x-megafoto-owner'))
  return fromHeader
}

export function getOrCreateOwnerToken(event: H3Event): string {
  const existing = getOwnerToken(event)
  if (existing) return existing

  const token = randomUUID()
  setCookie(event, OWNER_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: ONE_YEAR_SECONDS,
    secure: process.env.NODE_ENV === 'production' && getRequestProtocol(event) === 'https'
  })
  return token
}
