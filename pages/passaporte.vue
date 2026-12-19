<script setup lang="ts">
import type {
  PassportEarnedBadge,
  PassportMergeConflict,
  PassportMergeSummary,
  PassportProfile,
  PassportStampDetail,
  PassportStats
} from '~/types/megafoto'

interface AccountResponse {
  signedIn: boolean
  account: PassportProfile | null
  stats: PassportStats | null
  stamps: PassportStampDetail[]
  badges: PassportEarnedBadge[]
  unlinkedDeviceCount: number
  conflicts: PassportMergeConflict[]
}

const route = useRoute()
const router = useRouter()
const passport = usePassport()

const loading = ref(true)
const verifyingMagic = ref(false)
const signedIn = ref(false)
const account = ref<PassportProfile | null>(null)
const stats = ref<PassportStats | null>(null)
const stamps = ref<PassportStampDetail[]>([])
const badges = ref<PassportEarnedBadge[]>([])
const conflicts = ref<PassportMergeConflict[]>([])
const unlinkedDeviceCount = ref(0)

const notice = ref('')
const errorMsg = ref('')

// Login state (when signed out)
const magicEmail = ref('')
const magicBusy = ref(false)
const magicFeedback = ref('')
const magicError = ref('')
const codeInput = ref('')
const loginBusy = ref(false)

// Preferences state
const displayNameInput = ref('')
const autoFillInput = ref(true)
const prefBusy = ref(false)
const prefNotice = ref('')
const prefError = ref('')

// Recovery email state
const emailInput = ref('')
const emailBusy = ref(false)
const emailNotice = ref('')
const emailError = ref('')

// Key rotation state
const rotatedKey = ref('')
const revealKey = ref(false)
const copiedKey = ref(false)
const keyBusy = ref(false)

// Inline stamp editing
const editingTagId = ref<string | null>(null)
const editForm = reactive({ name: '', sector: '', comment: '' })
const editBusy = ref(false)
const editError = ref('')
const confirmDeleteTagId = ref<string | null>(null)
const deleteBusyId = ref<string | null>(null)

// Deactivation state
const removePublicPins = ref(false)
const deactivateConfirmText = ref('')
const deactivateBusy = ref(false)
const deactivateError = ref('')

const fileInput = ref<HTMLInputElement>()

function formatMergeNotice(m?: PassportMergeSummary): string {
  if (!m) return ''
  const parts: string[] = []
  if (m.tags > 0) parts.push(`${m.tags} ${m.tags === 1 ? 'jogo' : 'jogos'}`)
  if (m.badges > 0) parts.push(`${m.badges} ${m.badges === 1 ? 'badge' : 'badges'}`)
  if (m.likes > 0) parts.push(`${m.likes} ${m.likes === 1 ? 'like' : 'likes'}`)
  if (!parts.length) return ''
  return `Adicionamos ${parts.join(', ')} desta sessão ao teu Passaporte.`
}

async function fetchAccount() {
  loading.value = true
  errorMsg.value = ''
  try {
    const res = await $fetch<AccountResponse>('/api/passport/account')
    signedIn.value = res.signedIn
    account.value = res.account
    stats.value = res.stats
    stamps.value = res.stamps || []
    badges.value = res.badges || []
    conflicts.value = res.conflicts || []
    unlinkedDeviceCount.value = res.unlinkedDeviceCount || 0
    if (res.account) {
      displayNameInput.value = res.account.displayName || ''
      autoFillInput.value = res.account.autoFillName
    }
    await passport.refreshPassport()
  } catch {
    errorMsg.value = 'Não conseguimos carregar tua conta agora. Tenta atualizar a página.'
  } finally {
    loading.value = false
  }
}

async function verifyMagicFromQuery() {
  const raw = typeof route.query.magic === 'string' ? route.query.magic.trim() : ''
  if (!raw) return
  verifyingMagic.value = true
  errorMsg.value = notice.value = ''
  try {
    const res = await $fetch<{
      ok: boolean
      purpose: 'login' | 'verify_email'
      email: string
      merged?: PassportMergeSummary
    }>('/api/passport/verify-magic', {
      method: 'POST',
      body: { token: raw }
    })
    const mergedText = formatMergeNotice(res.merged)
    notice.value = res.purpose === 'verify_email'
      ? `E-mail ${res.email} confirmado para recuperação por Magic Link.${mergedText ? ' ' + mergedText : ''}`
      : `Acesso confirmado! Tu entrou no teu Passaporte Tricolor.${mergedText ? ' ' + mergedText : ''}`
  } catch (e) {
    const err = e as { statusCode?: number; data?: { message?: string; code?: string } }
    errorMsg.value = err.data?.code === 'ACCOUNT_DEACTIVATED'
      ? 'Esta conta foi desativada e não pode mais fazer login.'
      : (err.data?.message || 'Este link é inválido ou expirou. Pede um novo link.')
  } finally {
    verifyingMagic.value = false
    await router.replace('/passaporte')
  }
}

async function requestMagicLink() {
  if (magicBusy.value) return
  magicBusy.value = true
  magicFeedback.value = magicError.value = ''
  try {
    const res = await $fetch<{ ok: boolean; message: string }>('/api/passport/magic-link', {
      method: 'POST',
      body: { email: magicEmail.value.trim() }
    })
    magicFeedback.value = res.message
    magicEmail.value = ''
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode
    magicError.value = status === 429
      ? 'Muitas tentativas. Tenta de novo em alguns minutos.'
      : 'Confere o e-mail informado e tenta de novo.'
  } finally {
    magicBusy.value = false
  }
}

async function loginWithCode(rawCode?: string) {
  const value = (rawCode ?? codeInput.value).trim().toLowerCase()
  if (!/^[a-f0-9]{64}$/.test(value)) {
    errorMsg.value = 'Chave inválida. Confere o arquivo ou o código de 64 caracteres.'
    return
  }
  loginBusy.value = true
  errorMsg.value = notice.value = ''
  try {
    const res = await $fetch<{ merged?: PassportMergeSummary }>('/api/passport', {
      method: 'POST',
      body: { action: 'login', code: value }
    })
    codeInput.value = ''
    notice.value = formatMergeNotice(res.merged) || 'Tu entrou no teu Passaporte Tricolor.'
    await fetchAccount()
  } catch (e) {
    const err = e as { data?: { message?: string; code?: string } }
    errorMsg.value = err.data?.code === 'ACCOUNT_DEACTIVATED'
      ? 'Esta conta foi desativada e não pode mais fazer login.'
      : (err.data?.message || 'Chave inválida ou sem jogos. Confere o arquivo ou o código.')
  } finally {
    loginBusy.value = false
  }
}

async function createAccount() {
  loginBusy.value = true
  errorMsg.value = notice.value = ''
  try {
    const res = await $fetch<{ code?: string; merged?: PassportMergeSummary }>('/api/passport', {
      method: 'POST',
      body: { action: 'create' }
    })
    rotatedKey.value = res.code || ''
    revealKey.value = false
    notice.value = formatMergeNotice(res.merged) || 'Passaporte Tricolor criado! Salva tua chave e cadastra teu e-mail abaixo.'
    await fetchAccount()
  } catch {
    errorMsg.value = 'Não conseguimos criar o Passaporte agora. Tenta de novo.'
  } finally {
    loginBusy.value = false
  }
}

async function importKeyFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  try {
    const text = file.size <= 256 ? (await file.text()).trim() : ''
    if (!/^[a-f0-9]{64}$/i.test(text)) throw Error()
    await loginWithCode(text)
  } catch {
    errorMsg.value = 'Escolhe o arquivo GREMIO360-passaporte.txt que tu baixou.'
  }
}

async function savePreferences() {
  if (prefBusy.value) return
  prefBusy.value = true
  prefNotice.value = prefError.value = ''
  try {
    const res = await $fetch<{ displayName: string; autoFillName: boolean }>('/api/passport/account', {
      method: 'PATCH',
      body: {
        displayName: displayNameInput.value.trim(),
        autoFillName: autoFillInput.value
      }
    })
    if (account.value) {
      account.value.displayName = res.displayName
      account.value.autoFillName = res.autoFillName
    }
    prefNotice.value = 'Preferências salvas! Nas próximas marcações logado teu nome já entra preenchido.'
    await passport.refreshPassport()
  } catch (e) {
    const err = e as { data?: { message?: string } }
    prefError.value = err.data?.message || 'Não conseguimos salvar agora.'
  } finally {
    prefBusy.value = false
  }
}

async function updateRecoveryEmail() {
  if (emailBusy.value) return
  emailBusy.value = true
  emailNotice.value = emailError.value = ''
  try {
    const res = await $fetch<{ pendingEmail: string; message: string }>('/api/passport/email', {
      method: 'POST',
      body: { email: emailInput.value.trim() }
    })
    if (account.value) account.value.pendingEmail = res.pendingEmail
    emailNotice.value = res.message
    emailInput.value = ''
  } catch (e) {
    const err = e as { statusCode?: number; data?: { message?: string } }
    emailError.value = err.data?.message || (err.statusCode === 409
      ? 'Este e-mail já está vinculado a outro Passaporte ativo.'
      : 'Não conseguimos enviar o link de confirmação agora.')
  } finally {
    emailBusy.value = false
  }
}

async function rotateKey() {
  if (keyBusy.value) return
  keyBusy.value = true
  copiedKey.value = revealKey.value = false
  errorMsg.value = ''
  try {
    const res = await $fetch<{ code: string }>('/api/passport/rotate-key', { method: 'POST' })
    rotatedKey.value = res.code
    if (account.value) account.value.hasDownloadableKey = true
    notice.value = 'Nova chave gerada! A chave antiga deixou de funcionar. Baixa e guarda o arquivo novo.'
  } catch {
    errorMsg.value = 'Não conseguimos gerar uma nova chave agora.'
  } finally {
    keyBusy.value = false
  }
}

function downloadRotatedKey() {
  if (!rotatedKey.value) return
  const url = URL.createObjectURL(new Blob([rotatedKey.value], { type: 'text/plain' }))
  const link = document.createElement('a')
  link.download = 'GREMIO360-passaporte.txt'
  link.href = url
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}

async function copyRotatedKey() {
  try {
    await navigator.clipboard.writeText(rotatedKey.value)
    copiedKey.value = true
  } catch {
    revealKey.value = true
  }
}

function startEditStamp(stamp: PassportStampDetail) {
  editingTagId.value = stamp.id
  editForm.name = stamp.name
  editForm.sector = stamp.sector
  editForm.comment = stamp.comment
  editError.value = ''
}

async function saveEditStamp(id: string) {
  if (editBusy.value) return
  editBusy.value = true
  editError.value = ''
  try {
    await $fetch(`/api/tags/${id}`, {
      method: 'PATCH',
      body: {
        name: editForm.name.trim(),
        sector: editForm.sector.trim(),
        comment: editForm.comment.trim()
      }
    })
    editingTagId.value = null
    notice.value = 'Marcação atualizada!'
    await fetchAccount()
  } catch (e) {
    const err = e as { data?: { message?: string } }
    editError.value = err.data?.message || 'Não conseguimos salvar a edição.'
  } finally {
    editBusy.value = false
  }
}

async function deleteStamp(id: string) {
  if (deleteBusyId.value) return
  deleteBusyId.value = id
  errorMsg.value = ''
  try {
    await $fetch(`/api/tags/${id}`, { method: 'DELETE' })
    confirmDeleteTagId.value = null
    notice.value = 'Marcação excluída da foto e do teu Passaporte.'
    await fetchAccount()
  } catch {
    errorMsg.value = 'Não conseguimos excluir esta marcação.'
  } finally {
    deleteBusyId.value = null
  }
}

async function resolveConflict(conflict: PassportMergeConflict, keep: 'existing' | 'pending') {
  errorMsg.value = ''
  try {
    await $fetch('/api/passport', {
      method: 'POST',
      body: {
        action: 'resolve_conflict',
        matchId: conflict.matchId,
        pendingTagId: conflict.pendingTag.id,
        keep
      }
    })
    notice.value = keep === 'existing' ? 'Mantivemos tua marcação anterior.' : 'Atualizamos com a nova marcação.'
    await fetchAccount()
  } catch {
    errorMsg.value = 'Não conseguimos resolver o conflito agora.'
  }
}

async function logout() {
  await $fetch('/api/passport', { method: 'POST', body: { action: 'logout' } })
  rotatedKey.value = ''
  notice.value = 'Tu saiu do teu Passaporte Tricolor.'
  await fetchAccount()
}

async function deactivateAccount() {
  if (deactivateBusy.value || deactivateConfirmText.value.trim().toUpperCase() !== 'DESATIVAR') return
  deactivateBusy.value = true
  deactivateError.value = ''
  try {
    await $fetch('/api/passport/deactivate', {
      method: 'POST',
      body: {
        confirmation: 'DESATIVAR',
        removePublicPins: removePublicPins.value
      }
    })
    rotatedKey.value = ''
    deactivateConfirmText.value = ''
    notice.value = removePublicPins.value
      ? 'Tua conta foi desativada e tuas marcações públicas foram removidas.'
      : 'Tua conta foi desativada. Teu login não funciona mais.'
    await fetchAccount()
  } catch (e) {
    const err = e as { data?: { message?: string } }
    deactivateError.value = err.data?.message || 'Não conseguimos desativar a conta agora.'
  } finally {
    deactivateBusy.value = false
  }
}

useHead({ title: 'Minha conta · Passaporte Tricolor · GREMIO360' })

onMounted(async () => {
  await verifyMagicFromQuery()
  await fetchAccount()
})
</script>

<template>
  <div class="h-[100dvh] w-full overflow-y-auto overscroll-contain bg-[var(--bg)] pb-[env(safe-area-inset-bottom)] text-[var(--ink)]">
    <header class="sticky top-0 z-30 border-b border-[var(--line)] bg-[var(--bg)]/95 backdrop-blur-md">
      <div class="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
        <div class="min-w-0">
          <p class="font-mono text-[10px] uppercase tracking-[.24em] text-accent">
            GREMIO360 · PASSAPORTE TRICOLOR
          </p>
          <h1 class="truncate font-condensed text-2xl font-extrabold uppercase leading-tight sm:text-3xl">
            Minha conta
          </h1>
        </div>
        <div class="flex shrink-0 items-center gap-2">
          <G3Button @click="navigateTo('/')">← Voltar à foto</G3Button>
          <G3Button v-if="signedIn" variant="danger" @click="logout">Sair</G3Button>
        </div>
      </div>
    </header>

    <main class="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <p
        v-if="notice"
        role="status"
        class="g3-card-section border-emerald-400/45 bg-emerald-500/10 p-4 text-sm text-emerald-200"
      >
        {{ notice }}
      </p>
      <p
        v-if="errorMsg"
        role="alert"
        class="g3-card-section border-[#ffabae]/45 bg-red-500/10 p-4 text-sm text-[#ffabae]"
      >
        {{ errorMsg }}
      </p>

      <div v-if="loading || verifyingMagic" class="py-16 text-center font-mono text-xs uppercase tracking-wider text-[var(--ink-muted)]">
        {{ verifyingMagic ? 'Validando teu link de acesso…' : 'Carregando tua conta…' }}
      </div>

      <!-- Estado deslogado: Explicação clara + login + criação -->
      <div v-else-if="!signedIn" class="space-y-5">
        <section class="g3-card-section space-y-3 border-[var(--celeste)]/45 bg-[var(--celeste)]/10 p-5">
          <span class="g3-status-pill text-[#F5C542]">Sessão não logada</span>
          <h2 class="font-condensed text-2xl font-extrabold uppercase sm:text-3xl">
            Entra no teu Passaporte Tricolor
          </h2>
          <p class="text-sm leading-relaxed text-[var(--ink-muted)]">
            O Passaporte Tricolor é o teu login no Grêmio 360°. Só com a conta ativa teus <strong>carimbos de jogos, badges de desafios e likes</strong> acumulam e ficam disponíveis para editar em qualquer aparelho.
          </p>
          <p v-if="unlinkedDeviceCount > 0" class="text-sm font-medium text-accent">
            Encontramos {{ unlinkedDeviceCount }} {{ unlinkedDeviceCount === 1 ? 'marcação' : 'marcações' }} neste navegador pronta(s) para entrar na tua conta assim que tu fizer login ou criar um Passaporte.
          </p>
        </section>

        <div class="grid gap-4 md:grid-cols-2">
          <section class="g3-card-section space-y-3 p-5">
            <h3 class="font-condensed text-xl font-extrabold uppercase">Magic Link por e-mail</h3>
            <p class="text-xs leading-relaxed text-[var(--ink-muted)]">
              Enviamos um link pessoal de uso único para o e-mail vinculado ao teu Passaporte. Vale por 15 minutos.
            </p>
            <form class="space-y-3" @submit.prevent="requestMagicLink">
              <input
                v-model="magicEmail"
                type="email"
                required
                aria-label="E-mail do Passaporte"
                placeholder="teu@email.com"
                class="w-full px-3 py-2.5 text-sm text-[var(--ink)]"
              />
              <G3Button type="submit" variant="primary" class="w-full" :loading="magicBusy">
                Enviar Magic Link
              </G3Button>
            </form>
            <p v-if="magicFeedback" role="status" class="text-xs text-emerald-300">{{ magicFeedback }}</p>
            <p v-if="magicError" role="alert" class="text-xs text-[#ffabae]">{{ magicError }}</p>
          </section>

          <section class="g3-card-section space-y-3 p-5">
            <h3 class="font-condensed text-xl font-extrabold uppercase">Chave em arquivo ou código</h3>
            <p class="text-xs leading-relaxed text-[var(--ink-muted)]">
              Usa o arquivo <code>GREMIO360-passaporte.txt</code> que tu baixou ou cola teu código privado.
            </p>
            <G3Button class="w-full" :loading="loginBusy" @click="fileInput?.click()">
              Abrir arquivo da chave
            </G3Button>
            <input ref="fileInput" type="file" accept=".txt,text/plain" hidden @change="importKeyFile" />
            <form class="flex gap-2 pt-1" @submit.prevent="loginWithCode()">
              <input
                v-model="codeInput"
                type="password"
                required
                aria-label="Código privado do Passaporte"
                placeholder="Cola teu código de 64 caracteres"
                class="min-w-0 flex-1 px-3 py-2 text-sm text-[var(--ink)]"
              />
              <G3Button type="submit" :loading="loginBusy">Entrar</G3Button>
            </form>
          </section>
        </div>

        <section class="g3-card-section flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 class="font-condensed text-xl font-extrabold uppercase">Ainda não tem Passaporte?</h3>
            <p class="text-xs text-[var(--ink-muted)]">
              Cria agora e já vincula tudo o que tu fez nesta sessão.
            </p>
          </div>
          <G3Button variant="primary" :loading="loginBusy" @click="createAccount">
            Criar Passaporte agora
          </G3Button>
        </section>
      </div>

      <!-- Estado logado: Painel completo do torcedor -->
      <div v-else-if="account && stats" class="space-y-6">
        <!-- Status + KPIs -->
        <section class="space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-2">
              <span class="g3-status-pill text-accent">● Passaporte ativo</span>
              <span v-if="account.displayName" class="font-condensed text-lg font-bold uppercase">
                {{ account.displayName }}
              </span>
            </div>
            <span class="font-mono text-[11px] uppercase text-[var(--ink-dim)]">
              ID {{ account.id.slice(0, 8).toUpperCase() }}
            </span>
          </div>

          <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div class="g3-card-section p-4">
              <p class="font-mono text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">Jogos marcados</p>
              <p class="mt-1 font-condensed text-3xl font-extrabold tabular-nums text-[#F5C542]">
                {{ stats.totalMatches }}
              </p>
            </div>
            <div class="g3-card-section p-4">
              <p class="font-mono text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">Badges de desafios</p>
              <p class="mt-1 font-condensed text-3xl font-extrabold tabular-nums text-accent">
                {{ stats.totalBadges }}
              </p>
            </div>
            <div class="g3-card-section p-4">
              <p class="font-mono text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">Likes recebidos</p>
              <p class="mt-1 font-condensed text-3xl font-extrabold tabular-nums text-rose-300">
                {{ stats.totalLikesReceived }}
              </p>
            </div>
            <div class="g3-card-section p-4">
              <p class="font-mono text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">Likes dados</p>
              <p class="mt-1 font-condensed text-3xl font-extrabold tabular-nums text-[var(--ink)]">
                {{ stats.totalLikesGiven }}
              </p>
            </div>
          </div>
        </section>

        <!-- Conflitos pendentes -->
        <section
          v-for="conflict in conflicts"
          :key="conflict.pendingTag.id"
          class="g3-card-section space-y-3 border-amber-300/55 bg-amber-500/10 p-5"
        >
          <h2 class="font-condensed text-xl font-extrabold uppercase text-[#F5C542]">
            Duas marcações em {{ conflict.matchTitle }}
          </h2>
          <p class="text-xs leading-relaxed text-[var(--ink-muted)]">
            Tu já tinha uma marcação neste jogo no Passaporte e criou outra antes de entrar. Escolhe qual manter:
          </p>
          <div class="grid gap-3 sm:grid-cols-2">
            <div class="rounded-sm border border-[var(--line)] bg-[var(--bg)]/70 p-3 text-sm">
              <p class="font-mono text-[10px] uppercase text-accent">No Passaporte</p>
              <p class="font-condensed text-lg font-bold uppercase">{{ conflict.existingTag.name }}</p>
              <p class="text-xs text-[var(--ink-muted)]">{{ conflict.existingTag.sector }}</p>
              <p v-if="conflict.existingTag.comment" class="mt-1 text-xs italic">“{{ conflict.existingTag.comment }}”</p>
              <G3Button class="mt-3 w-full" @click="resolveConflict(conflict, 'existing')">
                Manter anterior
              </G3Button>
            </div>
            <div class="rounded-sm border border-[var(--line)] bg-[var(--bg)]/70 p-3 text-sm">
              <p class="font-mono text-[10px] uppercase text-[#F5C542]">Nova neste navegador</p>
              <p class="font-condensed text-lg font-bold uppercase">{{ conflict.pendingTag.name }}</p>
              <p class="text-xs text-[var(--ink-muted)]">{{ conflict.pendingTag.sector }}</p>
              <p v-if="conflict.pendingTag.comment" class="mt-1 text-xs italic">“{{ conflict.pendingTag.comment }}”</p>
              <G3Button variant="primary" class="mt-3 w-full" @click="resolveConflict(conflict, 'pending')">
                Usar a nova
              </G3Button>
            </div>
          </div>
        </section>

        <!-- Chave recém-criada ou rotacionada -->
        <section
          v-if="rotatedKey"
          class="g3-card-section space-y-3 border-[var(--celeste-light)]/55 bg-[var(--celeste)]/10 p-5"
        >
          <h2 class="font-condensed text-xl font-extrabold uppercase">Guarda tua nova chave de acesso</h2>
          <p class="text-xs leading-relaxed text-[var(--ink-muted)]">
            Por segurança, esta chave não fica salva em texto puro no servidor. Baixa o arquivo <code>GREMIO360-passaporte.txt</code> agora e guarda em local seguro.
          </p>
          <div class="flex flex-wrap gap-2">
            <G3Button variant="primary" @click="downloadRotatedKey">Baixar chave (.txt)</G3Button>
            <G3Button @click="copyRotatedKey">{{ copiedKey ? 'Copiado ✓' : 'Copiar código' }}</G3Button>
            <G3Button @click="revealKey = !revealKey">{{ revealKey ? 'Ocultar código' : 'Mostrar código' }}</G3Button>
          </div>
          <input
            v-if="revealKey"
            readonly
            aria-label="Nova chave de recuperação"
            class="w-full select-text px-3 py-2.5 font-mono text-xs text-[var(--ink)]"
            :value="rotatedKey"
            @focus="($event.target as HTMLInputElement).select()"
          />
        </section>

        <!-- Preferências de marcação & Recuperação -->
        <div class="grid gap-5 md:grid-cols-2">
          <section class="g3-card-section space-y-3 p-5">
            <h2 class="font-condensed text-xl font-extrabold uppercase">Nome para marcação automática</h2>
            <p class="text-xs leading-relaxed text-[var(--ink-muted)]">
              Quando tu estiver logado, este nome já aparece preenchido na hora de marcar tua presença.
            </p>
            <form class="space-y-3" @submit.prevent="savePreferences">
              <input
                v-model="displayNameInput"
                type="text"
                maxlength="80"
                aria-label="Nome padrão para pin automático"
                placeholder="Teu nome ou apelido"
                class="w-full px-3 py-2.5 font-condensed text-lg font-bold uppercase text-[var(--ink)]"
              />
              <label class="flex cursor-pointer items-center gap-2 text-xs text-[var(--ink-muted)]">
                <input v-model="autoFillInput" type="checkbox" class="h-4 w-4 accent-[#009fe3]" />
                <span>Preencher meu nome automaticamente quando eu estiver logado</span>
              </label>
              <G3Button type="submit" variant="primary" :loading="prefBusy">
                Salvar nome padrão
              </G3Button>
            </form>
            <p v-if="prefNotice" role="status" class="text-xs text-emerald-300">{{ prefNotice }}</p>
            <p v-if="prefError" role="alert" class="text-xs text-[#ffabae]">{{ prefError }}</p>
          </section>

          <section class="g3-card-section space-y-3 p-5">
            <h2 class="font-condensed text-xl font-extrabold uppercase">E-mail de Magic Link e chave</h2>
            <div class="rounded-sm border border-[var(--line)] bg-[var(--bg)]/60 p-3 text-xs">
              <p class="font-mono text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">E-mail atual</p>
              <p v-if="account.recoveryEmail" class="mt-0.5 flex flex-wrap items-center gap-2 text-sm text-[var(--ink)]">
                <span>{{ account.recoveryEmail }}</span>
                <span v-if="account.emailVerified" class="g3-status-pill text-emerald-300">Verificado</span>
              </p>
              <p v-else class="mt-0.5 text-amber-200">Nenhum e-mail vinculado ainda.</p>
              <p v-if="account.pendingEmail" class="mt-1 text-accent">
                Aguardando confirmação em: {{ account.pendingEmail }}
              </p>
            </div>
            <form class="space-y-2.5" @submit.prevent="updateRecoveryEmail">
              <input
                v-model="emailInput"
                type="email"
                required
                aria-label="Novo e-mail para Magic Link"
                placeholder="teu@email.com"
                class="w-full px-3 py-2 text-sm text-[var(--ink)]"
              />
              <G3Button type="submit" variant="secondary" class="w-full" :loading="emailBusy">
                {{ account.recoveryEmail ? 'Alterar e-mail (enviar confirmação)' : 'Vincular e-mail (Magic Link)' }}
              </G3Button>
            </form>
            <p v-if="emailNotice" role="status" class="text-xs text-emerald-300">{{ emailNotice }}</p>
            <p v-if="emailError" role="alert" class="text-xs text-[#ffabae]">{{ emailError }}</p>

            <div class="border-t border-[var(--line)] pt-3">
              <p class="mb-2 text-xs text-[var(--ink-muted)]">
                Perdeu o arquivo da chave? Gera uma nova abaixo (a antiga deixa de funcionar sem perder teus jogos).
              </p>
              <G3Button class="w-full" :loading="keyBusy" @click="rotateKey">
                Gerar nova chave de acesso
              </G3Button>
            </div>
          </section>
        </div>

        <!-- Meus jogos marcados -->
        <section class="g3-card-section space-y-4 p-5">
          <div class="flex items-center justify-between gap-2">
            <h2 class="font-condensed text-2xl font-extrabold uppercase">
              Meus jogos marcados ({{ stamps.length }})
            </h2>
          </div>

          <p v-if="!stamps.length" class="text-sm text-[var(--ink-muted)]">
            Tu ainda não tem jogos carimbados. Vai na foto de uma partida e marca tua presença!
          </p>

          <div v-else class="space-y-3">
            <article
              v-for="stamp in stamps"
              :key="stamp.id"
              class="rounded-sm border border-[var(--line)] bg-[var(--bg)]/60 p-4"
            >
              <form v-if="editingTagId === stamp.id" class="space-y-3" @submit.prevent="saveEditStamp(stamp.id)">
                <p class="font-mono text-[10px] uppercase tracking-wider text-accent">
                  Editando · {{ stamp.title }}
                </p>
                <div class="grid gap-2 sm:grid-cols-2">
                  <input
                    v-model="editForm.name"
                    type="text"
                    required
                    maxlength="80"
                    aria-label="Nome na marcação"
                    class="w-full px-3 py-2 text-sm uppercase text-[var(--ink)]"
                  />
                  <input
                    v-model="editForm.sector"
                    type="text"
                    required
                    maxlength="80"
                    aria-label="Setor na marcação"
                    class="w-full px-3 py-2 text-sm uppercase text-accent"
                  />
                </div>
                <textarea
                  v-model="editForm.comment"
                  rows="2"
                  maxlength="240"
                  aria-label="Recado na marcação"
                  class="w-full px-3 py-2 text-sm text-[var(--ink)]"
                />
                <p v-if="editError" role="alert" class="text-xs text-[#ffabae]">{{ editError }}</p>
                <div class="flex flex-wrap gap-2">
                  <G3Button type="submit" variant="primary" :loading="editBusy">Salvar alterações</G3Button>
                  <G3Button @click="editingTagId = null">Cancelar</G3Button>
                </div>
              </form>

              <div v-else class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div class="min-w-0 space-y-1">
                  <div class="flex flex-wrap items-center gap-2">
                    <h3 class="font-condensed text-xl font-extrabold uppercase text-[var(--ink)]">
                      {{ stamp.title }}
                    </h3>
                    <span v-if="stamp.home && stamp.away" class="font-mono text-xs text-[var(--ink-muted)]">
                      {{ stamp.home }} {{ stamp.homeScore }} × {{ stamp.awayScore }} {{ stamp.away }}
                    </span>
                  </div>
                  <p class="font-mono text-[11px] text-[var(--ink-dim)]">
                    {{ stamp.date ? stamp.date.slice(0, 10).split('-').reverse().join('/') : 'Data não informada' }}
                    <span v-if="stamp.venue"> · {{ stamp.venue }}</span>
                  </p>
                  <p class="text-sm">
                    <strong class="uppercase">{{ stamp.name }}</strong>
                    <span class="text-[var(--ink-muted)]"> · {{ stamp.sector }}</span>
                  </p>
                  <p v-if="stamp.comment" class="text-sm italic text-[var(--ink)]/90">“{{ stamp.comment }}”</p>
                  <div class="flex flex-wrap items-center gap-2 pt-1 font-mono text-[11px]">
                    <span class="inline-flex items-center gap-1 text-rose-300">
                      <G3Icon name="heart" class="h-3.5 w-3.5 fill-current" />
                      {{ stamp.likesCount }} {{ stamp.likesCount === 1 ? 'like' : 'likes' }}
                    </span>
                    <span
                      v-for="b in stamp.badges"
                      :key="b.id"
                      class="inline-flex items-center gap-1 rounded-sm border border-[#F5C542]/40 bg-[#F5C542]/10 px-2 py-0.5 text-[#F5C542]"
                    >
                      <G3Icon name="trophy" class="h-3 w-3" />
                      {{ b.title }}
                    </span>
                  </div>
                </div>

                <div class="flex shrink-0 flex-wrap gap-2">
                  <G3Button @click="navigateTo('/' + stamp.slug + '?tag=' + stamp.id)">
                    Abrir foto ↗
                  </G3Button>
                  <G3Button @click="startEditStamp(stamp)">Editar</G3Button>
                  <template v-if="confirmDeleteTagId !== stamp.id">
                    <G3Button variant="danger" @click="confirmDeleteTagId = stamp.id">Excluir</G3Button>
                  </template>
                  <template v-else>
                    <G3Button variant="danger" :loading="deleteBusyId === stamp.id" @click="deleteStamp(stamp.id)">
                      Confirmar exclusão
                    </G3Button>
                    <G3Button @click="confirmDeleteTagId = null">Cancelar</G3Button>
                  </template>
                </div>
              </div>
            </article>
          </div>
        </section>

        <!-- Meus badges de desafios -->
        <section class="g3-card-section space-y-3 p-5">
          <h2 class="font-condensed text-2xl font-extrabold uppercase">
            Meus badges de desafios ({{ badges.length }})
          </h2>
          <p v-if="!badges.length" class="text-sm text-[var(--ink-muted)]">
            Tu ainda não conquistou badges de desafios. Abre uma foto e entra no Desafio Tricolor!
          </p>
          <div v-else class="grid gap-2.5 sm:grid-cols-2">
            <div
              v-for="badge in badges"
              :key="badge.matchId + ':' + badge.challengeId"
              class="flex items-center gap-3 rounded-sm border border-[#F5C542]/35 bg-[#F5C542]/10 p-3"
            >
              <G3Icon name="trophy" class="h-5 w-5 shrink-0 text-[#F5C542]" />
              <div class="min-w-0">
                <p class="truncate font-condensed text-base font-bold uppercase text-[var(--ink)]">
                  {{ badge.title }}
                </p>
                <p class="truncate font-mono text-[10px] uppercase text-[var(--ink-muted)]">
                  {{ badge.matchTitle }}
                </p>
              </div>
            </div>
          </div>
        </section>

        <!-- Zona de perigo: Desativar conta -->
        <section class="g3-card-section space-y-3 border-red-500/45 bg-red-950/20 p-5">
          <h2 class="font-condensed text-2xl font-extrabold uppercase text-[#ffabae]">
            Desativar conta
          </h2>
          <p class="text-sm leading-relaxed text-[var(--ink-muted)]">
            <strong class="text-[#ffabae]">Atenção: esta ação pode ser irreversível.</strong>
            Ao desativar teu Passaporte Tricolor, teu perfil não é apagado imediatamente — ele fica registrado como <strong>usuário desativado</strong> no sistema administrativo, e teu login (chave, arquivo e Magic Link) deixa de funcionar.
          </p>
          <label class="flex cursor-pointer items-start gap-2.5 rounded-sm border border-[var(--line)] bg-[var(--bg)]/60 p-3 text-xs text-[var(--ink)]">
            <input v-model="removePublicPins" type="checkbox" class="mt-0.5 h-4 w-4 accent-red-500" />
            <span>Também remover minhas marcações públicas das fotos dos jogos.</span>
          </label>
          <div class="flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              v-model="deactivateConfirmText"
              type="text"
              aria-label="Digite DESATIVAR para confirmar"
              placeholder="Digite DESATIVAR para confirmar"
              class="min-w-0 flex-1 px-3 py-2.5 font-mono text-sm uppercase text-[var(--ink)]"
            />
            <G3Button
              variant="danger"
              :disabled="deactivateConfirmText.trim().toUpperCase() !== 'DESATIVAR'"
              :loading="deactivateBusy"
              @click="deactivateAccount"
            >
              Desativar meu Passaporte
            </G3Button>
          </div>
          <p v-if="deactivateError" role="alert" class="text-xs text-[#ffabae]">{{ deactivateError }}</p>
        </section>
      </div>
    </main>
  </div>
</template>
