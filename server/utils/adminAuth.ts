import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import type { H3Event } from 'h3'

export const ADMIN_COOKIE_NAME = 'megafoto_admin'
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 12 // 12 horas
const DEV_FALLBACK_SECRET = 'megafoto-dev-admin-local'

let warnedMissingSecret = false

function resolveAdminSecret(event: H3Event): string | null {
  const cfg = useRuntimeConfig(event)
  const configured = String(
    cfg.adminPassword || process.env.ADMIN_PASSWORD || process.env.NUXT_ADMIN_PASSWORD || ''
  ).trim()
  if (configured) return configured

  if (process.env.NODE_ENV === 'production') {
    return null
  }

  if (!warnedMissingSecret) {
    warnedMissingSecret = true
    console.warn('[adminAuth] ADMIN_PASSWORD não definida; usando segredo apenas para desenvolvimento local.')
  }
  return DEV_FALLBACK_SECRET
}

export function isAdminConfigured(event: H3Event): boolean {
  return resolveAdminSecret(event) !== null
}

function hmacSign(secret: string, payload: string): string {
  return createHmac('sha256', secret).update(payload).digest('hex')
}

export function verifyAdminPassword(event: H3Event, candidate: string): boolean {
  const expected = resolveAdminSecret(event)
  if (!expected) return false
  const a = Buffer.from(candidate)
  const b = Buffer.from(expected)
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

export function isAdminAuthenticated(event: H3Event): boolean {
  const secret = resolveAdminSecret(event)
  if (!secret) return false

  const cookieVal = getCookie(event, ADMIN_COOKIE_NAME)
  if (!cookieVal) return false

  const parts = cookieVal.split('.')
  if (parts.length !== 3) return false

  const [issuedAtRaw, nonce, signature] = parts
  if (!issuedAtRaw || !nonce || !signature) return false

  const issuedAtMs = Number(issuedAtRaw)
  if (!Number.isFinite(issuedAtMs)) return false
  if (Date.now() - issuedAtMs > SESSION_MAX_AGE_SECONDS * 1000 || issuedAtMs > Date.now() + 60_000) {
    return false
  }

  const expectedSig = hmacSign(secret, `${issuedAtRaw}.${nonce}`)
  const a = Buffer.from(signature)
  const b = Buffer.from(expectedSig)
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

export function setAdminSessionCookie(event: H3Event): void {
  const secret = resolveAdminSecret(event)
  if (!secret) {
    throw createError({
      statusCode: 503,
      statusMessage: 'ADMIN_PASSWORD não configurada no servidor.'
    })
  }

  const payload = `${Date.now()}.${randomBytes(16).toString('hex')}`
  const token = `${payload}.${hmacSign(secret, payload)}`

  setCookie(event, ADMIN_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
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
