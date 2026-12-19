<script setup lang="ts">
import type {
  PassportMergeConflict,
  PassportMergeSummary,
  PassportProfile,
  PassportStats,
  TagsApiResponse
} from '~/types/megafoto'

interface Stamp {
  id: string
  title: string
  slug: string
  date: string | null
  home?: string
  away?: string
  homeScore?: string
  awayScore?: string
  venue?: string
  linked?: boolean
}
interface Collection {
  signedIn: boolean
  code?: string
  cards: Stamp[]
  deviceCards?: Stamp[]
  profile?: PassportProfile
  stats?: PassportStats
  merged?: PassportMergeSummary
  conflicts?: PassportMergeConflict[]
}

const { activeMatch, pendingPoint, isPlacementMode, setTags } = useMegafotoState()
const metrics = useViewAnalytics()
const passport = usePassport()
const engagement = useEngagement()

const panel = ref<HTMLDialogElement>()
const bodyEl = ref<HTMLElement>()
const busy = ref(false)
const error = ref('')
const code = ref('')
const recovery = ref('')
const reveal = ref(false)
const copied = ref(false)
const moving = ref<Stamp>()

const magicEmail = ref('')
const magicBusy = ref(false)
const magicFeedback = ref('')
const magicError = ref('')

const setupEmail = ref('')
const setupEmailBusy = ref(false)
const setupEmailFeedback = ref('')
const setupEmailError = ref('')

const mergeNotice = ref('')
const collection = ref<Collection>({ signedIn: false, cards: [] })

const device = computed(() => collection.value.deviceCards || [])
const conflicts = computed(() => collection.value.conflicts || [])
const conflictPendingIds = computed(() => new Set(conflicts.value.map(c => c.pendingTag.id)))
const stamps = computed(() => [...collection.value.cards, ...device.value]
  .sort((a, b) => (b.date || '').localeCompare(a.date || '')))
const saved = computed(() => collection.value.cards.some(c => c.slug === activeMatch.value?.slug))
const needsAccess = computed(() => device.value.some(c => c.linked))
const hasUnlinkedDevice = computed(() => device.value.some(c => c.linked === false))
const profile = computed(() => collection.value.profile)
const stats = computed(() => collection.value.stats)

const hudDotClass = computed(() => {
  if (passport.summary.value.signedIn) return 'bg-accent'
  if (passport.summary.value.unlinkedDeviceCount > 0) return 'bg-[#F5C542]'
  return 'bg-white/30'
})

function formatMergeNotice(m?: PassportMergeSummary): string {
  if (!m) return ''
  const parts: string[] = []
  if (m.tags > 0) parts.push(`${m.tags} ${m.tags === 1 ? 'jogo' : 'jogos'}`)
  if (m.badges > 0) parts.push(`${m.badges} ${m.badges === 1 ? 'badge' : 'badges'}`)
  if (m.likes > 0) parts.push(`${m.likes} ${m.likes === 1 ? 'like' : 'likes'}`)
  if (!parts.length) return ''
  return `Adicionamos ${parts.join(', ')} desta sessão ao teu Passaporte.`
}

async function syncMatchViewer() {
  const matchId = activeMatch.value?.id
  await passport.refreshPassport()
  if (matchId) {
    try {
      const res = await $fetch<TagsApiResponse>('/api/tags', { query: { matchId, limit: 2000 } })
      setTags(res.tags, res.stats)
    } catch { /* Viewer keeps current tags if refresh fails */ }
  }
  await engagement.refresh()
}

async function load(
  action: 'login' | 'logout' | 'link' | 'list' | 'recover' | 'move' | 'create' | 'resolve_conflict',
  payload?: string | { matchId: string; pendingTagId: string; keep: 'existing' | 'pending' }
) {
  if (busy.value) return
  busy.value = true
  if (!panel.value?.open) panel.value?.showModal()
  error.value = recovery.value = ''
  mergeNotice.value = ''
  copied.value = reveal.value = false
  moving.value = undefined
  try {
    const body = action === 'login'
      ? { action, code: code.value.trim().toLowerCase() }
      : action === 'link'
        ? { action, id: payload as string }
        : action === 'move'
          ? { action, id: payload as string, confirmed: true }
          : action === 'resolve_conflict'
            ? { action, ...(payload as { matchId: string; pendingTagId: string; keep: 'existing' | 'pending' }) }
            : { action }
    const result = await $fetch<Collection>('/api/passport', { method: 'POST', body })
    if (!panel.value?.open) return
    collection.value = {
      signedIn: result.signedIn,
      cards: result.cards || [],
      deviceCards: result.deviceCards,
      profile: result.profile,
      stats: result.stats,
      conflicts: result.conflicts || []
    }
    if (action === 'link' || action === 'move' || action === 'create') metrics.passport()
    if (action === 'login' || action === 'create') {
      mergeNotice.value = formatMergeNotice(result.merged)
    }
    recovery.value = result.code || ''
    code.value = ''
    if (action !== 'list') {
      void syncMatchViewer()
    }
    if (bodyEl.value) bodyEl.value.scrollTop = 0
  } catch (e) {
    const err = e as { statusCode?: number; data?: { message?: string; code?: string } }
    const status = err.statusCode
    const serverCode = err.data?.code
    if (serverCode === 'ACCOUNT_DEACTIVATED') {
      error.value = 'Esta conta foi desativada e não pode mais fazer login.'
    } else if (serverCode === 'KEY_UNAVAILABLE') {
      error.value = 'Como tu entrou por Magic Link (ou trocou a chave), usa Minha conta para gerar uma nova chave.'
    } else {
      error.value = status === 409 ? 'Esse jogo já foi guardado. Atualiza os carimbos para recuperar o acesso.'
        : status === 429 ? 'Muitas tentativas. Tenta de novo em alguns minutos.'
        : action === 'login' && (status === 400 || status === 403) ? 'Chave inválida ou sem jogos. Confere o arquivo ou o código.'
        : status === 403 ? 'Não conseguimos confirmar teu acesso neste navegador.'
        : 'Não conseguimos conectar. Confere tua conexão e tenta de novo.'
    }
  } finally { busy.value = false }
}

async function rotateKeyFromDrawer() {
  if (busy.value) return
  busy.value = true
  error.value = ''
  copied.value = reveal.value = false
  try {
    const res = await $fetch<{ ok: boolean; code: string }>('/api/passport/rotate-key', { method: 'POST' })
    recovery.value = res.code
    if (collection.value.profile) collection.value.profile.hasDownloadableKey = true
  } catch {
    error.value = 'Não conseguimos gerar uma nova chave agora. Tenta de novo.'
  } finally { busy.value = false }
}

async function requestMagicLink() {
  if (magicBusy.value) return
  magicError.value = magicFeedback.value = ''
  magicBusy.value = true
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
  } finally { magicBusy.value = false }
}

async function linkRecoveryEmail() {
  if (setupEmailBusy.value) return
  setupEmailError.value = setupEmailFeedback.value = ''
  setupEmailBusy.value = true
  try {
    const res = await $fetch<{ ok: boolean; pendingEmail: string; message: string }>('/api/passport/email', {
      method: 'POST',
      body: { email: setupEmail.value.trim() }
    })
    setupEmailFeedback.value = res.message
    if (collection.value.profile) collection.value.profile.pendingEmail = res.pendingEmail
    setupEmail.value = ''
  } catch (e) {
    const err = e as { statusCode?: number; data?: { message?: string } }
    setupEmailError.value = err.data?.message || (err.statusCode === 409
      ? 'Este e-mail já está vinculado a outro Passaporte ativo.'
      : 'Não conseguimos enviar a confirmação agora. Tenta de novo.')
  } finally { setupEmailBusy.value = false }
}

function downloadKey() {
  const url = URL.createObjectURL(new Blob([recovery.value], { type: 'text/plain' }))
  const link = document.createElement('a')
  link.download = 'GREMIO360-passaporte.txt'
  link.href = url
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}

async function importKey(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  try {
    const key = file.size <= 256 ? (await file.text()).trim() : ''
    if (!/^[a-f0-9]{64}$/i.test(key)) throw Error()
    if (!panel.value?.open) return
    code.value = key
    await load('login')
  } catch { error.value = 'Escolhe o arquivo GREMIO360-passaporte.txt que tu baixou.' }
}

async function copyCode() {
  try {
    await navigator.clipboard.writeText(recovery.value)
    copied.value = true
  } catch {
    reveal.value = true
    error.value = 'Seleciona o código e copia manualmente.'
  }
}

async function openAccountPage() {
  panel.value?.close()
  await navigateTo('/passaporte')
}

function clearPrivateData() {
  sheet.reset()
  recovery.value = code.value = error.value = mergeNotice.value = ''
  magicFeedback.value = magicError.value = ''
  setupEmailFeedback.value = setupEmailError.value = ''
  moving.value = undefined
  collection.value = { signedIn: false, cards: [] }
}

const sheet = useBottomSheet(() => panel.value?.close())

onMounted(() => {
  void passport.refreshPassport()
})
watch(() => passport.drawerSignal.value, (val) => {
  if (val > 0) void load('list')
})
</script>

<template>
  <div v-if="!pendingPoint && !isPlacementMode" class="pointer-events-none fixed inset-x-3 top-[calc(100px+env(safe-area-inset-top))] z-[45] grid grid-cols-2 gap-2 sm:inset-x-auto sm:left-4 sm:top-[calc(60px+env(safe-area-inset-top))] sm:w-[244px] sm:grid-cols-1 sm:gap-1.5 [&_button]:pointer-events-auto [&_section]:pointer-events-auto [&_dialog]:pointer-events-auto">
    <G3Button class="w-full justify-center whitespace-nowrap sm:!justify-start" aria-haspopup="dialog" @click="load('list')">
      <G3Icon name="passport" />Passaporte<span
        aria-hidden="true"
        class="ml-0.5 h-2 w-2 shrink-0 rounded-full"
        :class="hudDotClass"
      />
    </G3Button>
    <SupporterStories />
    <Teleport to="body">
      <dialog
        ref="panel"
        aria-label="Passaporte Tricolor"
        class="passport g3-dialog g3-dialog--drawer-left pointer-events-auto"
        @close="clearPrivateData"
        @keydown.stop
        @click.self="panel?.close()"
      >
        <section
          class="g3-drawer-panel flex w-full flex-col text-sm text-[var(--ink)] sm:w-[min(480px,94vw)]"
          :class="{ 'g3-drawer-panel--expanded': sheet.expanded.value }"
          :style="sheet.panelStyle.value"
          @click.stop
        >
          <G3Button
            variant="quiet"
            type="button"
            class="g3-drawer-handle-btn shrink-0"
            :aria-expanded="sheet.expanded.value"
            aria-label="Expandir ou fechar painel"
            @pointerdown="sheet.onPointerDown"
            @pointermove="sheet.onPointerMove"
            @pointerup="sheet.onPointerUp"
            @pointercancel="sheet.onPointerCancel"
            @keydown.enter.prevent="sheet.toggle()"
            @keydown.space.prevent="sheet.toggle()"
          >
            <span class="g3-drawer-handle" aria-hidden="true" />
          </G3Button>
          <header class="g3-drawer-header flex shrink-0 items-center justify-between gap-3 px-4 pt-3 pb-3.5 sm:px-5 sm:pt-4">
            <div class="min-w-0">
              <p class="font-mono text-[10px] tracking-[.25em] text-accent">GREMIO360</p>
              <h2 class="mt-0.5 font-condensed text-2xl font-extrabold uppercase leading-tight sm:text-3xl">
                Passaporte Tricolor
              </h2>
            </div>
            <G3Button class="shrink-0 whitespace-nowrap" @click="panel?.close()">Fechar</G3Button>
          </header>

          <div ref="bodyEl" class="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:px-5">
            <div v-if="error" role="alert" class="g3-card-section space-y-2 border-amber-300/40 p-3.5 text-amber-200">
              <p>{{ error }}</p>
              <G3Button @click="load('list')">Atualizar</G3Button>
            </div>
            <p v-if="busy" role="status" class="py-6 text-center font-mono text-xs uppercase tracking-wider text-[var(--ink-muted)]">
              Carregando carimbos…
            </p>
            <div v-else class="space-y-4">
              <!-- Faixa explícita de status da sessão -->
              <section
                v-if="collection.signedIn"
                class="g3-card-section space-y-2.5 border-[var(--celeste)]/50 bg-[var(--celeste)]/10 p-3.5"
              >
                <div class="flex items-center justify-between gap-2">
                  <span class="g3-status-pill text-accent">● Passaporte ativo</span>
                  <span v-if="profile?.displayName" class="truncate font-condensed text-sm font-bold uppercase text-[var(--ink)]">
                    {{ profile.displayName }}
                  </span>
                </div>
                <div v-if="stats" class="grid grid-cols-3 gap-2 pt-0.5 text-center">
                  <div class="rounded-sm border border-[var(--line)] bg-[var(--bg)]/70 px-2 py-1.5">
                    <strong class="block font-condensed text-xl leading-none text-[#F5C542]">{{ stats.totalMatches }}</strong>
                    <span class="mt-0.5 block font-mono text-[10px] uppercase text-[var(--ink-muted)]">Jogos</span>
                  </div>
                  <div class="rounded-sm border border-[var(--line)] bg-[var(--bg)]/70 px-2 py-1.5">
                    <strong class="block font-condensed text-xl leading-none text-accent">{{ stats.totalBadges }}</strong>
                    <span class="mt-0.5 block font-mono text-[10px] uppercase text-[var(--ink-muted)]">Badges</span>
                  </div>
                  <div class="rounded-sm border border-[var(--line)] bg-[var(--bg)]/70 px-2 py-1.5">
                    <strong class="block font-condensed text-xl leading-none text-rose-300">{{ stats.totalLikesReceived }}</strong>
                    <span class="mt-0.5 block font-mono text-[10px] uppercase text-[var(--ink-muted)]">Likes</span>
                  </div>
                </div>
                <p v-if="profile && !profile.recoveryEmail" class="text-xs leading-relaxed text-amber-200">
                  Sem e-mail de recuperação ainda. Adiciona um em <strong>Minha conta</strong> para entrar por Magic Link se perder a chave.
                </p>
              </section>
              <section
                v-else
                class="g3-card-section space-y-2 border-amber-300/35 bg-amber-400/5 p-3.5"
              >
                <span class="g3-status-pill text-[#F5C542]">Sessão não logada</span>
                <p class="text-xs leading-relaxed text-[var(--ink-muted)]">
                  O Passaporte Tricolor é o teu <strong>sistema de login</strong> no Grêmio 360°. Tu pode se marcar na foto sem entrar, mas só com a chave ativa teus <strong>jogos, badges de desafios e likes</strong> acumulam na tua conta.
                </p>
                <p v-if="hasUnlinkedDevice" class="text-xs leading-relaxed text-[var(--ink)]">
                  Tu tem marcação neste navegador fora de uma conta. Cria um Passaporte abaixo ou entra no teu para juntar com jogos anteriores.
                </p>
                <G3Button
                  v-if="!stamps.length"
                  variant="primary"
                  class="w-full"
                  @click="load('create')"
                >
                  Criar Passaporte agora
                </G3Button>
              </section>

              <p
                v-if="mergeNotice"
                role="status"
                class="g3-card-section border-emerald-400/40 bg-emerald-500/10 p-3 text-xs text-emerald-200"
              >
                {{ mergeNotice }}
              </p>

              <!-- Resolução de conflito quando o mesmo jogo existe na conta e no navegador -->
              <section
                v-for="conflict in conflicts"
                :key="conflict.pendingTag.id"
                class="g3-card-section space-y-2.5 border-amber-300/55 bg-amber-500/10 p-3.5"
              >
                <p class="font-mono text-[10px] uppercase tracking-wider text-[#F5C542]">
                  Duas marcações em {{ conflict.matchTitle }}
                </p>
                <p class="text-xs leading-relaxed text-[var(--ink-muted)]">
                  Tu já tinha uma marcação neste jogo no Passaporte e fez outra neste navegador. Qual tu quer manter?
                </p>
                <div class="grid gap-2 text-xs">
                  <div class="rounded-sm border border-[var(--line)] bg-[var(--bg)]/70 p-2.5">
                    <p class="font-mono text-[10px] uppercase text-accent">No Passaporte</p>
                    <p class="font-condensed text-base font-bold uppercase">{{ conflict.existingTag.name }} · {{ conflict.existingTag.sector }}</p>
                    <p v-if="conflict.existingTag.comment" class="italic text-[var(--ink-muted)]">“{{ conflict.existingTag.comment }}”</p>
                  </div>
                  <div class="rounded-sm border border-[var(--line)] bg-[var(--bg)]/70 p-2.5">
                    <p class="font-mono text-[10px] uppercase text-[#F5C542]">Nova neste navegador</p>
                    <p class="font-condensed text-base font-bold uppercase">{{ conflict.pendingTag.name }} · {{ conflict.pendingTag.sector }}</p>
                    <p v-if="conflict.pendingTag.comment" class="italic text-[var(--ink-muted)]">“{{ conflict.pendingTag.comment }}”</p>
                  </div>
                </div>
                <div class="grid grid-cols-2 gap-2">
                  <G3Button
                    @click="load('resolve_conflict', { matchId: conflict.matchId, pendingTagId: conflict.pendingTag.id, keep: 'existing' })"
                  >
                    Manter anterior
                  </G3Button>
                  <G3Button
                    variant="primary"
                    @click="load('resolve_conflict', { matchId: conflict.matchId, pendingTagId: conflict.pendingTag.id, keep: 'pending' })"
                  >
                    Usar a nova
                  </G3Button>
                </div>
              </section>

              <section v-if="recovery" class="space-y-3 rounded-sm border border-[var(--celeste-light)]/50 bg-[var(--celeste)]/10 p-3.5">
                <div class="space-y-1">
                  <h3 class="font-condensed text-lg font-extrabold uppercase text-[var(--ink)]">Leva teu passaporte contigo</h3>
                  <p class="text-xs leading-relaxed text-[var(--ink-muted)]">
                    Baixa a chave e guarda em um lugar seguro. Basta abrir o arquivo em outro aparelho para entrar. Quem tiver a chave pode acessar teus jogos.
                  </p>
                </div>
                <div class="flex flex-wrap gap-2">
                  <G3Button variant="primary" @click="downloadKey">Baixar chave</G3Button>
                  <G3Button @click="copyCode">{{ copied ? 'Copiado' : 'Copiar código' }}</G3Button>
                  <G3Button @click="reveal = !reveal">{{ reveal ? 'Ocultar código' : 'Mostrar código' }}</G3Button>
                </div>
                <input
                  v-if="reveal"
                  aria-label="Código de recuperação"
                  readonly
                  class="w-full select-text px-3 py-2.5 font-mono text-xs text-[var(--ink)]"
                  :value="recovery"
                  @focus="($event.target as HTMLInputElement).select()"
                />
                <div v-if="profile && !profile.recoveryEmail" class="space-y-2 border-t border-[var(--celeste)]/30 pt-3">
                  <p class="font-mono text-[10px] uppercase tracking-wider text-accent">
                    Recuperação opcional por e-mail (Magic Link)
                  </p>
                  <p class="text-xs text-[var(--ink-muted)]">
                    Se tu perder a chave, recebe um link pessoal no teu e-mail para recuperar o acesso.
                  </p>
                  <form class="flex gap-2" @submit.prevent="linkRecoveryEmail">
                    <input
                      v-model="setupEmail"
                      type="email"
                      required
                      aria-label="E-mail de recuperação"
                      placeholder="teu@email.com"
                      class="min-w-0 flex-1 px-3 py-2 text-sm text-[var(--ink)]"
                    />
                    <G3Button type="submit" :loading="setupEmailBusy">Salvar e-mail</G3Button>
                  </form>
                  <p v-if="setupEmailFeedback" role="status" class="text-xs text-emerald-300">{{ setupEmailFeedback }}</p>
                  <p v-if="setupEmailError" role="alert" class="text-xs text-[#ffabae]">{{ setupEmailError }}</p>
                </div>
              </section>

              <section class="g3-card-section space-y-2 p-3.5">
                <div class="flex items-center justify-between gap-2">
                  <h3 class="font-condensed text-lg font-extrabold uppercase text-[#F5C542]">
                    {{ stamps.length }} {{ stamps.length === 1 ? 'carimbo' : 'carimbos' }}
                    <span v-if="stamps.length === 1"> · Primeiro jogo</span>
                    <span v-else-if="stamps.length >= 5"> · Cinco jogos</span>
                  </h3>
                  <span v-if="stamps.length > 0 && stamps.length < 5" class="font-mono text-[11px] tabular-nums text-[var(--ink-muted)]">
                    {{ stamps.length }}/5
                  </span>
                </div>
                <div v-if="stamps.length > 0 && stamps.length < 5" class="h-1.5 w-full overflow-hidden rounded-sm bg-[var(--surface-raised)]" aria-hidden="true">
                  <div class="h-full bg-[#F5C542]" :style="{ width: `${Math.min(100, stamps.length * 20)}%` }" />
                </div>
                <p v-if="!stamps.length" class="text-xs leading-relaxed text-[var(--ink-muted)]">
                  Marca tua presença numa foto para ganhar teu primeiro carimbo.
                </p>
                <p v-else class="text-xs leading-relaxed text-[var(--ink-muted)]">
                  Toca num carimbo para abrir tua marcação na foto daquele jogo.
                </p>
                <p v-if="saved" class="font-mono text-xs text-accent" role="status">Jogo guardado no teu passaporte.</p>
                <p v-if="device.length" class="text-xs text-[var(--ink-dim)]">
                  Os carimbos deste navegador ficam visíveis aqui mesmo depois de sair.
                </p>
              </section>

              <div class="grid gap-3">
                <div v-for="card in stamps" :key="card.id" class="space-y-2">
                  <a class="stamp flex items-center gap-3 rounded-sm p-3 transition-colors" :href="'/' + card.slug + '?tag=' + card.id">
                    <span class="seal font-condensed">
                      <span class="text-[10px] tracking-wider">GRÊMIO</span>
                      <strong class="border-y border-current py-0.5 text-sm">{{ card.date?.slice(5, 10).split('-').reverse().join('/') || '360°' }}</strong>
                      <span class="text-xs">{{ card.date?.slice(0, 4) || 'PRESENTE' }}</span>
                    </span>
                    <span class="min-w-0 flex-1">
                      <span class="block font-mono text-[10px] uppercase tracking-wider text-accent">
                        {{ card.linked === undefined ? 'Guardado' : 'Neste dispositivo' }}
                      </span>
                      <strong class="block font-condensed text-lg uppercase leading-tight text-[var(--ink)]">{{ card.title }}</strong>
                      <span v-if="card.home && card.away" class="block font-mono text-xs text-[var(--ink-muted)]">
                        {{ card.home }} {{ card.homeScore }} × {{ card.awayScore }} {{ card.away }}
                      </span>
                      <span v-if="card.venue" class="block text-xs text-[var(--ink-muted)]">{{ card.venue }}</span>
                      <span class="mt-1 block font-condensed text-sm font-bold uppercase text-accent">Abrir foto ↗</span>
                    </span>
                  </a>
                  <G3Button
                    v-if="card.linked === false && !conflictPendingIds.has(card.id)"
                    variant="primary"
                    class="w-full"
                    @click="load('link', card.id)"
                  >
                    {{ collection.signedIn ? 'Guardar este jogo' : 'Criar passaporte e guardar' }}
                  </G3Button>
                  <template v-if="card.linked">
                    <G3Button v-if="moving?.id !== card.id" class="w-full" @click="moving = card">Recuperar este carimbo</G3Button>
                    <div v-else class="g3-card-section space-y-2.5 border-amber-300/50 p-3">
                      <p class="text-xs leading-relaxed text-[var(--ink-muted)]">
                        Este jogo já está salvo. Se tu ainda tem a chave, usa “Recuperar meu acesso” para abrir todos os jogos.
                      </p>
                      <p class="text-xs leading-relaxed text-[var(--ink-muted)]">
                        Mover retira só este carimbo do passaporte anterior e coloca {{ collection.signedIn ? 'no atual' : 'em um novo' }}. Se era o último, a chave antiga deixa de funcionar.
                      </p>
                      <div class="flex flex-wrap gap-2">
                        <G3Button @click="moving = undefined">Cancelar</G3Button>
                        <G3Button variant="primary" class="flex-1" @click="load('move', card.id)">Mover carimbo</G3Button>
                      </div>
                    </div>
                  </template>
                </div>
              </div>

              <div v-if="collection.signedIn" class="flex flex-wrap gap-2 border-t border-[var(--line)] pt-3">
                <G3Button variant="primary" @click="openAccountPage">Minha conta</G3Button>
                <G3Button
                  v-if="!recovery && collection.cards.length && profile?.hasDownloadableKey !== false"
                  @click="load('recover')"
                >
                  Salvar acesso
                </G3Button>
                <G3Button
                  v-else-if="!recovery && profile?.hasDownloadableKey === false"
                  @click="rotateKeyFromDrawer"
                >
                  Gerar nova chave
                </G3Button>
                <G3Button @click="load('logout')">Sair</G3Button>
              </div>

              <section v-if="!collection.signedIn || needsAccess" class="g3-card-section space-y-3 p-3.5">
                <div class="space-y-1">
                  <h3 class="font-condensed text-lg font-extrabold uppercase">Recuperar meu acesso</h3>
                  <p class="text-xs leading-relaxed text-[var(--ink-muted)]">
                    Já tem passaporte? Entra com Magic Link por e-mail, arquivo da chave ou código. Jogos e badges deste navegador entram juntos na conta.
                  </p>
                </div>

                <form class="space-y-2 border-b border-[var(--line)] pb-3" @submit.prevent="requestMagicLink">
                  <p class="font-mono text-[10px] uppercase tracking-wider text-accent">Magic Link por e-mail</p>
                  <div class="flex gap-2">
                    <input
                      v-model="magicEmail"
                      type="email"
                      required
                      aria-label="E-mail do passaporte"
                      placeholder="teu@email.com"
                      class="min-w-0 flex-1 px-3 py-2 text-sm text-[var(--ink)]"
                    />
                    <G3Button type="submit" variant="secondary" :loading="magicBusy">Enviar link</G3Button>
                  </div>
                  <p v-if="magicFeedback" role="status" class="text-xs text-emerald-300">{{ magicFeedback }}</p>
                  <p v-if="magicError" role="alert" class="text-xs text-[#ffabae]">{{ magicError }}</p>
                </form>

                <G3Button class="w-full" @click="($refs.file as HTMLInputElement).click()">Abrir arquivo da chave</G3Button>
                <input ref="file" type="file" accept=".txt,text/plain" hidden @change="importKey" />
                <details>
                  <summary class="cursor-pointer py-2 font-mono text-xs uppercase tracking-wider text-accent">
                    Entrar com código antigo
                  </summary>
                  <form class="mt-2 flex gap-2" @submit.prevent="load('login')">
                    <input
                      v-model="code"
                      type="password"
                      required
                      aria-label="Código privado"
                      placeholder="Cola teu código"
                      class="min-w-0 flex-1 px-3 py-2 text-sm text-[var(--ink)]"
                    />
                    <G3Button type="submit">Entrar</G3Button>
                  </form>
                </details>
              </section>
            </div>
          </div>
        </section>
      </dialog>
    </Teleport>
  </div>
</template>

<style scoped>
.passport::backdrop { background: rgb(0 0 0 / 70%); backdrop-filter: blur(5px); }
.stamp {
  border: 1px solid #33c6ff55;
  background: linear-gradient(120deg, #003858, #101b25 72%);
  box-shadow: inset 0 1px #ffffff18;
}
.stamp:hover, .stamp:focus-visible { border-color: #33c6ff; }
.seal {
  display: grid;
  place-content: center;
  flex: none;
  width: 76px;
  height: 76px;
  border: 4px double currentColor;
  border-radius: 50%;
  color: #82dbff;
  text-align: center;
  font-weight: 900;
  transform: rotate(-8deg);
}
</style>
