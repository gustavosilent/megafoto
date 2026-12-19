import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { isDatabaseConfigured } from './db'

const DEV_OUTBOX_PATH = resolve(process.cwd(), '.data/dev-mail-outbox.json')
const MAX_OUTBOX_ENTRIES = 50

export interface DevMailOutboxEntry {
  to: string
  url: string
  purpose: 'login' | 'verify_email'
  createdAt: string
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function writeDevOutbox(entry: DevMailOutboxEntry): void {
  try {
    mkdirSync(dirname(DEV_OUTBOX_PATH), { recursive: true })
    let current: DevMailOutboxEntry[] = []
    if (existsSync(DEV_OUTBOX_PATH)) {
      try {
        const parsed = JSON.parse(readFileSync(DEV_OUTBOX_PATH, 'utf8'))
        if (Array.isArray(parsed)) current = parsed
      } catch {
        current = []
      }
    }
    const next = [entry, ...current].slice(0, MAX_OUTBOX_ENTRIES)
    const tmpPath = `${DEV_OUTBOX_PATH}.tmp`
    writeFileSync(tmpPath, JSON.stringify(next, null, 2), 'utf8')
    renameSync(tmpPath, DEV_OUTBOX_PATH)
  } catch {
    // Ignore read-only environments
  }
}

export async function sendPassportMagicLinkEmail(opts: {
  to: string
  url: string
  purpose: 'login' | 'verify_email'
  displayName?: string
}): Promise<{ delivered: 'resend' | 'local' }> {
  const config = useRuntimeConfig()
  const cleanEnv = (value: unknown) =>
    String(value ?? '').trim().replace(/^["']|["']$/g, '')
  const apiKey = cleanEnv(process.env.RESEND_API_KEY || process.env.NUXT_RESEND_API_KEY || config.resendApiKey)
  const from = cleanEnv(process.env.RESEND_FROM_EMAIL || process.env.NUXT_RESEND_FROM_EMAIL || config.resendFromEmail)
  const disabledExternal = process.env.G360_DISABLE_EXTERNAL_EMAIL === '1'

  if (!apiKey || !from || disabledExternal) {
    if (!isDatabaseConfigured() || disabledExternal) {
      writeDevOutbox({
        to: opts.to,
        url: opts.url,
        purpose: opts.purpose,
        createdAt: new Date().toISOString()
      })
      return { delivered: 'local' }
    }
    console.error('[mailer:resend] missing env', {
      hasApiKey: Boolean(apiKey),
      hasFrom: Boolean(from)
    })
    throw createError({
      statusCode: 503,
      message: !apiKey
        ? 'RESEND_API_KEY não configurada no servidor.'
        : 'RESEND_FROM_EMAIL não configurado no servidor.'
    })
  }

  const greeting = opts.displayName?.trim()
    ? `Bah, ${escapeHtml(opts.displayName.trim())}!`
    : 'Bah, torcedor!'

  const isVerify = opts.purpose === 'verify_email'
  const subject = isVerify
    ? 'Confirma teu e-mail no Passaporte Tricolor · GREMIO360'
    : 'Teu link de acesso ao Passaporte Tricolor · GREMIO360'

  const lead = isVerify
    ? 'Tu pediu para vincular este e-mail de recuperação ao teu Passaporte Tricolor.'
    : 'Tu pediu um link pessoal para entrar no teu Passaporte Tricolor.'

  const cta = isVerify ? 'Confirmar e-mail e ativar' : 'Entrar no Passaporte Tricolor'
  const safeUrl = escapeHtml(opts.url)

  const html = `<!doctype html>
<html lang="pt-BR">
  <body style="margin:0;padding:24px;background:#0a0e12;color:#f3f6f8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
    <div style="max-width:520px;margin:0 auto;border:1px solid #1e313d;border-top:3px solid #009fe3;background:#0f161c;padding:28px;border-radius:4px;">
      <p style="margin:0 0 6px;font-size:11px;letter-spacing:0.22em;color:#55c2f0;text-transform:uppercase;">GREMIO360 · PASSAPORTE TRICOLOR</p>
      <h1 style="margin:0 0 14px;font-size:22px;line-height:1.25;color:#ffffff;">${greeting}</h1>
      <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#c7d4dc;">${lead}</p>
      <p style="margin:0 0 22px;">
        <a href="${safeUrl}" style="display:inline-block;padding:12px 22px;background:#009fe3;color:#05080b;font-weight:700;text-decoration:none;border-radius:3px;font-size:14px;">${cta}</a>
      </p>
      <p style="margin:0 0 12px;font-size:12px;line-height:1.55;color:#93a6b2;">
        Este link é pessoal, de uso único e expira em <strong>15 minutos</strong>. Não compartilhe com ninguém.
      </p>
      <p style="margin:0 0 16px;font-size:12px;line-height:1.55;color:#93a6b2;">
        Se não foi tu quem pediu, pode ignorar este e-mail com tranquilidade.
      </p>
      <p style="margin:0;padding-top:14px;border-top:1px solid #1e313d;font-size:11px;color:#6f8491;word-break:break-all;">
        Caso o botão não funcione, copia e cola este endereço no navegador:<br>${safeUrl}
      </p>
    </div>
  </body>
</html>`

  const text = [
    opts.displayName?.trim() ? `Bah, ${opts.displayName.trim()}!` : 'Bah, torcedor!',
    '',
    lead,
    '',
    `${cta}: ${opts.url}`,
    '',
    'Este link é pessoal, de uso único e expira em 15 minutos. Não compartilhe com ninguém.',
    'Se não foi tu quem pediu, pode ignorar este e-mail.'
  ].join('\n')

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from,
        to: [opts.to],
        subject,
        html,
        text
      })
    })
    if (!response.ok) {
      let errBody: { name?: string; message?: string } | null = null
      try {
        errBody = await response.json() as { name?: string; message?: string }
      } catch {
        errBody = null
      }
      const errMsg = String(errBody?.message || '')
      console.error('[mailer:resend] api error', {
        status: response.status,
        name: errBody?.name,
        message: errMsg,
        from
      })
      let userMessage = 'Não conseguimos enviar o e-mail agora. Tenta de novo em alguns instantes.'
      if (response.status === 401) {
        userMessage = 'Chave RESEND_API_KEY inválida ou revogada. Confere a configuração no servidor.'
      } else if (
        response.status === 403 ||
        /domain is not verified|testing emails|verify a domain/i.test(errMsg)
      ) {
        userMessage = 'Domínio de envio ainda não verificado na Resend (ou chave em modo de teste restrito ao e-mail da conta).'
      } else if (response.status === 422) {
        userMessage = 'Remetente RESEND_FROM_EMAIL ou destinatário inválido na Resend.'
      }
      throw createError({
        statusCode: 502,
        message: userMessage
      })
    }
    return { delivered: 'resend' }
  } catch (err) {
    if ((err as { statusCode?: number }).statusCode === 502) throw err
    console.error('[mailer:resend] network error', (err as Error)?.message)
    throw createError({
      statusCode: 502,
      message: 'Não conseguimos enviar o e-mail agora. Tenta de novo em alguns instantes.'
    })
  }
}
