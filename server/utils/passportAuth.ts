import type { H3Event } from 'h3'
import { digest } from './invitations'
import {
  findOrMigratePassportByKey,
  findPassportBySession,
  touchPassportLastSeen,
  type ActivePassport
} from './passportStore'

export const PASSPORT_KEY_COOKIE = 'mf_passport'
export const PASSPORT_SESSION_COOKIE = 'mf_passport_session'
const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365

function isValidHex64(raw: string | undefined): raw is string {
  return Boolean(raw && /^[a-f0-9]{64}$/.test(raw))
}

export function getPassportKeyCookie(event: H3Event): string | undefined {
  const raw = getCookie(event, PASSPORT_KEY_COOKIE)
  return isValidHex64(raw) ? raw : undefined
}

export function getPassportSessionCookie(event: H3Event): string | undefined {
  const raw = getCookie(event, PASSPORT_SESSION_COOKIE)
  return isValidHex64(raw) ? raw : undefined
}

export function setPassportSessionCookie(event: H3Event, sessionToken: string): void {
  setCookie(event, PASSPORT_SESSION_COOKIE, sessionToken, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: ONE_YEAR_SECONDS,
    secure: getRequestProtocol(event) === 'https'
  })
}

export function setPassportKeyCookie(event: H3Event, rawKey: string): void {
  setCookie(event, PASSPORT_KEY_COOKIE, rawKey, {
    httpOnly: true,
    sameSite: 'strict',
    path: '/',
    maxAge: ONE_YEAR_SECONDS,
    secure: getRequestProtocol(event) === 'https'
  })
}

export function clearPassportCookies(event: H3Event): void {
  deleteCookie(event, PASSPORT_SESSION_COOKIE, { path: '/' })
  deleteCookie(event, PASSPORT_KEY_COOKIE, { path: '/' })
}

export function hasMatchingDownloadableKey(event: H3Event, passport: ActivePassport): boolean {
  const rawKey = getPassportKeyCookie(event)
  return Boolean(rawKey && digest(rawKey) === passport.keyDigest)
}

export async function resolveActivePassport(event: H3Event): Promise<ActivePassport | null> {
  const sessionToken = getPassportSessionCookie(event)
  if (sessionToken) {
    const found = await findPassportBySession(sessionToken)
    if (found) {
      if (found.status === 'deactivated') {
        clearPassportCookies(event)
        return null
      }
      await touchPassportLastSeen(found.passport)
      return found.passport
    }
  }

  const rawKey = getPassportKeyCookie(event)
  if (rawKey) {
    const found = await findOrMigratePassportByKey(rawKey)
    if (found) {
      if (found.status === 'deactivated') {
        clearPassportCookies(event)
        return null
      }
      await touchPassportLastSeen(found.passport)
      return found.passport
    }
  }

  return null
}

export async function requireActivePassport(event: H3Event): Promise<ActivePassport> {
  const passport = await resolveActivePassport(event)
  if (!passport) {
    throw createError({
      statusCode: 401,
      message: 'Entra no teu Passaporte Tricolor para acessar esta função.'
    })
  }
  return passport
}

export function isTagOwnedByCaller(
  tag: { owner_token?: string | null; passport_id?: string | null; passportId?: string | null; passport?: string | null },
  ownerToken: string | null,
  activePassport: ActivePassport | null
): boolean {
  const pId = tag.passport_id ?? tag.passportId ?? null
  if (activePassport) {
    if (pId === activePassport.id) return true
    if (tag.passport && tag.passport === activePassport.keyDigest) return true
  }
  if (ownerToken && tag.owner_token && tag.owner_token === ownerToken) {
    if (!pId && !tag.passport) return true
    if (activePassport && pId === activePassport.id) return true
    if (activePassport && tag.passport === activePassport.keyDigest) return true
  }
  return false
}
