import { createHmac, timingSafeEqual } from 'node:crypto'
import type { H3Event } from 'h3'

export const ADMIN_COOKIE_NAME = 'megafoto_admin'
const SESSION_MAX_AGE = 60 * 60 * 12 // 12 horas

function getAdminSecret(event: H3Event): string {
  const cfg = useRuntimeConfig(event)
  return String(cfg.adminPassword || 'gremio1903')
}

function signSession(secret: string): string {
  return createHmac('sha256', secret).update('megafoto-admin-session-v1').digest('hex')
}

export function verifyAdminPassword(event: H3Event, candidate: string): boolean {
  const expected = getAdminSecret(event)
  const a = Buffer.from(candidate)
  const b = Buffer.from(expected)
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

export function isAdminAuthenticated(event: H3Event): boolean {
  const cookieVal = getCookie(event, ADMIN_COOKIE_NAME)
  if (!cookieVal) return false
  const expected = signSession(getAdminSecret(event))
  const a = Buffer.from(cookieVal)
  const b = Buffer.from(expected)
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

export function setAdminSessionCookie(event: H3Event): void {
  const signature = signSession(getAdminSecret(event))
  setCookie(event, ADMIN_COOKIE_NAME, signature, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_MAX_AGE,
    secure: process.env.NODE_ENV === 'production' && getRequestProtocol(event) === 'https'
  })
}

export function clearAdminSessionCookie(event: H3Event): void {
  deleteCookie(event, ADMIN_COOKIE_NAME, { path: '/' })
}

export function requireAdmin(event: H3Event): void {
  if (!isAdminAuthenticated(event)) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Acesso restrito ao administrador.'
    })
  }
}
