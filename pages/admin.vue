<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { DEFAULT_MATCH_SECTORS, DEFAULT_PLATFORM_DICTIONARY, normalizeSlug } from '~/shared/defaults'
import type {
  AdminPassportEntry,
  Challenge,
  AdminOverviewResponse,
  FanTag,
  MatchConfig,
  MatchSector,
  MatchSummary,
  PlatformDictionary,
  PublicLogoItem,
  SubscriberEntry
} from '~/types/megafoto'

type AdminTab = 'tags' | 'matches' | 'subscribers' | 'passports' | 'dictionary' | 'words'

const authenticated = ref(false)
const checkingSession = ref(true)
const password = ref('')
const loginError = ref<string | null>(null)
const isLoggingIn = ref(false)

const activeTab = ref<AdminTab>('tags')
const searchQuery = ref('')
const filterMatchId = ref('')
const isLoadingOverview = ref(false)
const statusToast = ref<string | null>(null)
const deletingTagId = ref<string | null>(null)
const savingTagId = ref<string | null>(null)
const editingTagId = ref<string | null>(null)
const isSavingConfig = ref(false)
const isSavingMatch = ref(false)
const deletingMatchId = ref<string | null>(null)

const tagEditForm = reactive({
  name: '',
  sector: '',
  comment: ''
})

const tagsList = ref<FanTag[]>([])
const matchesList = ref<MatchConfig[]>([])
const matchSummaries = ref<MatchSummary[]>([])
const subscribersList = ref<SubscriberEntry[]>([])
const subscriberSearch = ref('')
const subscriberChannelFilter = ref<'all' | 'email' | 'whatsapp'>('all')
const deletingSubscriber = ref<string | null>(null)
const passportsList = ref<AdminPassportEntry[]>([])
const passportSearch = ref('')
const passportStatusFilter = ref<'all' | 'active' | 'deactivated'>('all')
const updatingPassportId = ref<string | null>(null)
const globalStats = ref({ globalVisitors: 0, globalTags: 0, totalMatches: 0 })
const blockedWords = ref<string[]>([])
const newWordInput = ref('')
const publicLogos = ref<PublicLogoItem[]>([])
const isLoadingLogos = ref(false)

const dictionaryForm = reactive<PlatformDictionary>({
  ...DEFAULT_PLATFORM_DICTIONARY,
  sponsor1: { ...DEFAULT_PLATFORM_DICTIONARY.sponsor1 },
  sponsor2: { ...DEFAULT_PLATFORM_DICTIONARY.sponsor2 }
})

const sponsorSlots = computed(() => [
  { key: 'sponsor1' as const, label: 'PATROCINADOR 1', slot: dictionaryForm.sponsor1 },
  { key: 'sponsor2' as const, label: 'PATROCINADOR 2', slot: dictionaryForm.sponsor2 }
])

const challenges = ref<Challenge[]>([])
const editingMatchId = ref<string | null>(null)
const showMatchForm = ref(false)
const slugManuallyEdited = ref(false)

const matchForm = reactive<{
  slug: string
  title: string
  matchDate: string
  isPublished: boolean
  isFeatured: boolean
  tilesBaseUrl: string
  previewImageUrl: string
  imageWidth: number
  imageHeight: number
  tileSize: number
  wrapHorizontal: boolean
  homeTeam: string
  homeScore: string
  awayTeam: string
  awayScore: string
  matchMinute: string
  venue: string
  competition: string
  splashTitle: string
  headerRightTitle: string
  headerRightSub: string
  posterVenue: string
  seoTitle: string
  seoDescription: string
  sectors: MatchSector[]
}>({
  slug: '',
  title: '',
  matchDate: localMatchTime(new Date()),
  isPublished: true,
  isFeatured: false,
  tilesBaseUrl: '/tiles',
  previewImageUrl: '',
  imageWidth: 16384,
  imageHeight: 6256,
  tileSize: 256,
  wrapHorizontal: false,
  homeTeam: 'GRE',
  homeScore: '0',
  awayTeam: 'ADV',
  awayScore: '0',
  matchMinute: "90'",
  venue: 'ESTÁDIO PRINCIPAL',
  competition: '',
  splashTitle: '',
  headerRightTitle: '',
  headerRightSub: '',
  posterVenue: '',
  seoTitle: '',
  seoDescription: '',
  sectors: DEFAULT_MATCH_SECTORS.map((s) => ({ ...s }))
})

const filteredTags = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  const matchFilter = filterMatchId.value
  return tagsList.value.filter((t) => {
    if (matchFilter && t.match_id !== matchFilter) return false
    if (!q) return true
    return (
      t.name.toLowerCase().includes(q) ||
      t.sector.toLowerCase().includes(q) ||
      t.comment.toLowerCase().includes(q) ||
      (t.match_title ?? '').toLowerCase().includes(q) ||
      (t.match_slug ?? '').toLowerCase().includes(q) ||
      t.id.toLowerCase().includes(q)
    )
  })
})

let toastTimer: ReturnType<typeof setTimeout> | null = null
function notify(msg: string): void {
  statusToast.value = msg
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    statusToast.value = null
  }, 3800)
}

function applyDictionaryToForm(next: PlatformDictionary): void {
  const { sponsor1, sponsor2, ...rest } = next
  Object.assign(dictionaryForm, rest)
  Object.assign(dictionaryForm.sponsor1, sponsor1 ?? { text: '', image: '', link: '' })
  Object.assign(dictionaryForm.sponsor2, sponsor2 ?? { text: '', image: '', link: '' })
}

async function loadPublicLogos(): Promise<void> {
  isLoadingLogos.value = true
  try {
    const res = await $fetch<{ logos: PublicLogoItem[] }>('/api/admin/logos')
    publicLogos.value = Array.isArray(res.logos) ? res.logos : []
  } catch {
    publicLogos.value = []
  } finally {
    isLoadingLogos.value = false
  }
}

async function loadOverview(): Promise<void> {
  isLoadingOverview.value = true
  try {
    const [res] = await Promise.all([
      $fetch<AdminOverviewResponse>('/api/admin/overview', {
        query: {
          q: searchQuery.value.trim() || undefined,
          matchId: filterMatchId.value || undefined
        }
      }),
      loadPublicLogos()
    ])
    tagsList.value = res.tags
    matchesList.value = res.matches
    matchSummaries.value = res.matchSummaries
    subscribersList.value = Array.isArray(res.subscribers) ? res.subscribers : []
    passportsList.value = Array.isArray(res.passports) ? res.passports : []
    globalStats.value = res.stats
    blockedWords.value = [...res.blockedWords]
    applyDictionaryToForm(res.dictionary)
  } finally {
    isLoadingOverview.value = false
  }
}

const filteredPassports = computed(() => {
  const q = passportSearch.value.trim().toLowerCase()
  return passportsList.value.filter((p) => {
    if (passportStatusFilter.value !== 'all' && p.status !== passportStatusFilter.value) return false
    if (!q) return true
    return (
      p.shortId.toLowerCase().includes(q) ||
      p.displayName.toLowerCase().includes(q) ||
      (p.recoveryEmail ?? '').toLowerCase().includes(q)
    )
  })
})

const deactivatedPassportsCount = computed(() =>
  passportsList.value.filter(p => p.status === 'deactivated').length
)

async function setPassportStatus(id: string, status: 'active' | 'deactivated'): Promise<void> {
  if (updatingPassportId.value) return
  updatingPassportId.value = id
  try {
    const res = await $fetch<{ passport: AdminPassportEntry }>(`/api/admin/passports/${id}`, {
      method: 'PATCH',
      body: { status }
    })
    const idx = passportsList.value.findIndex(p => p.id === id)
    if (idx >= 0) passportsList.value[idx] = res.passport
    notify(status === 'active' ? 'Passaporte reativado.' : 'Passaporte desativado.')
  } catch (e) {
    const err = e as { data?: { message?: string } }
    notify(err.data?.message || 'Erro ao atualizar status do Passaporte.')
  } finally {
    updatingPassportId.value = null
  }
}

async function handleLogin(): Promise<void> {
  if (isLoggingIn.value || !password.value) return
  loginError.value = null
  isLoggingIn.value = true
  try {
    await $fetch('/api/admin/login', {
      method: 'POST',
      body: { password: password.value }
    })
    authenticated.value = true
    password.value = ''
    await loadOverview()
  } catch (err: unknown) {
    const e = err as { data?: { statusMessage?: string }; statusMessage?: string }
    loginError.value = e?.data?.statusMessage || e?.statusMessage || 'Senha inválida.'
  } finally {
    isLoggingIn.value = false
  }
}

async function handleLogout(): Promise<void> {
  await $fetch('/api/admin/logout', { method: 'POST' })
  authenticated.value = false
  tagsList.value = []
  matchesList.value = []
  subscribersList.value = []
}

// ---- Inscritos / Leads (Filtro, Exportar CSV, Copiar, Remover) ----
const filteredSubscribers = computed(() => {
  const q = subscriberSearch.value.trim().toLowerCase()
  return subscribersList.value.filter((item) => {
    if (subscriberChannelFilter.value !== 'all' && item.channel !== subscriberChannelFilter.value) {
      return false
    }
    if (!q) return true
    return (
      item.contact.toLowerCase().includes(q) ||
      item.matchSlug.toLowerCase().includes(q) ||
      item.source.toLowerCase().includes(q)
    )
  })
})

const emailSubscribersCount = computed(
  () => subscribersList.value.filter((s) => s.channel === 'email').length
)
const whatsappSubscribersCount = computed(
  () => subscribersList.value.filter((s) => s.channel === 'whatsapp').length
)

function exportSubscribersCsv(): void {
  if (!import.meta.client || !filteredSubscribers.value.length) return
  const escapeCsv = (val: string) => `"${String(val).replace(/"/g, '""')}"`
  const header = ['contato', 'canal', 'jogo', 'origem', 'data_cadastro'].join(',')
  const rows = filteredSubscribers.value.map((s) =>
    [s.contact, s.channel, s.matchSlug, s.source, s.createdAt].map(escapeCsv).join(',')
  )
  const csv = `\uFEFF${[header, ...rows].join('\n')}`
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `gremio360-inscritos-${new Date().toISOString().slice(0, 10)}.csv`
  link.click()
  URL.revokeObjectURL(url)
  notify(`CSV exportado (${filteredSubscribers.value.length} inscritos).`)
}

async function copyFilteredSubscribers(): Promise<void> {
  if (!import.meta.client || !filteredSubscribers.value.length) return
  try {
    const text = filteredSubscribers.value.map((s) => s.contact).join('\n')
    await navigator.clipboard.writeText(text)
    notify(`${filteredSubscribers.value.length} contatos copiados para a área de transferência.`)
  } catch {
    notify('Não foi possível copiar os contatos.')
  }
}

async function deleteSubscriber(contact: string): Promise<void> {
  if (deletingSubscriber.value) return
  deletingSubscriber.value = contact
  try {
    await $fetch('/api/admin/subscribers/delete', {
      method: 'POST',
      body: { contact }
    })
    subscribersList.value = subscribersList.value.filter((s) => s.contact !== contact)
    notify('Inscrito removido.')
  } catch {
    notify('Não foi possível remover o inscrito.')
  } finally {
    deletingSubscriber.value = null
  }
}

function formatSubscriberDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    })
  } catch {
    return iso
  }
}

// ---- Tag Moderation (Search, Filter, Inline Edit, Delete) ----
async function dismissReport(tag: FanTag) {
  try {
    await $fetch('/api/admin/tags/' + tag.id + '/report', { method: 'DELETE' })
    tag.reported = false
    notify('Denúncia ignorada. A marcação foi mantida.')
  } catch {
    notify('Não foi possível ignorar a denúncia.')
  }
}

async function moderateStory(tag: FanTag, category: string) {
  try {
    await $fetch('/api/stories', { method: 'POST', body: { id: tag.id, action: category ? 'approve' : 'reject', category: category || undefined } })
    tag.story = category || null
    notify('História atualizada.')
  } catch { notify('Não foi possível atualizar a história.') }
}

function startEditTag(tag: FanTag): void {
  editingTagId.value = tag.id
  tagEditForm.name = tag.name
  tagEditForm.sector = tag.sector
  tagEditForm.comment = tag.comment
}

function cancelEditTag(): void {
  editingTagId.value = null
}

async function saveAdminTagEdit(id: string): Promise<void> {
  if (savingTagId.value) return
  savingTagId.value = id
  try {
    const res = await $fetch<{ tag: FanTag }>(`/api/admin/tags/${id}`, {
      method: 'PATCH',
      body: {
        name: tagEditForm.name.trim(),
        sector: tagEditForm.sector.trim(),
        comment: tagEditForm.comment.trim()
      }
    })
    tagsList.value = tagsList.value.map((t) => (t.id === id ? res.tag : t))
    editingTagId.value = null
    notify('Marcação atualizada.')
  } catch {
    notify('Erro ao atualizar marcação.')
  } finally {
    savingTagId.value = null
  }
}

async function deleteTag(id: string): Promise<void> {
  if (deletingTagId.value) return
  deletingTagId.value = id
  try {
    await $fetch(`/api/admin/tags/${id}`, { method: 'DELETE' })
    tagsList.value = tagsList.value.filter((t) => t.id !== id)
    globalStats.value.globalTags = Math.max(0, globalStats.value.globalTags - 1)
    notify('Marcação excluída permanentemente.')
  } catch {
    notify('Não foi possível excluir a marcação.')
  } finally {
    deletingTagId.value = null
  }
}

// ---- Match CRUD (Multi-Match + R2 URL + Dimensions in DB + Per-Match Texts) ----
function resetMatchFormForNew(): void {
  challenges.value = []
  editingMatchId.value = null
  slugManuallyEdited.value = false
  Object.assign(matchForm, {
    slug: '',
    title: '',
    matchDate: localMatchTime(new Date()),
    isPublished: true,
    isFeatured: false,
    tilesBaseUrl: 'https://',
    previewImageUrl: '',
    imageWidth: 16384,
    imageHeight: 6256,
    tileSize: 256,
    wrapHorizontal: false,
    homeTeam: 'GRE',
    homeScore: '0',
    awayTeam: 'ADV',
    awayScore: '0',
    matchMinute: "90'",
    venue: 'ARENA DO GRÊMIO',
    competition: '',
    splashTitle: '',
    headerRightTitle: '',
    headerRightSub: '',
    posterVenue: '',
    seoTitle: '',
    seoDescription: '',
    sectors: DEFAULT_MATCH_SECTORS.map((s) => ({ ...s }))
  })
  showMatchForm.value = true
}

function localMatchTime(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

async function editChallenges(match: MatchConfig) {
  openEditMatch(match)
  await nextTick()
  document.getElementById('match-challenges')?.focus()
}

function openEditMatch(match: MatchConfig): void {
  challenges.value = match.sectors.flatMap(s => [
    ...(s.challenge ? [s.challenge] : []), ...(s.challenges || [])
  ]).map(t => ({ ...t, published: t.published !== false }))
  editingMatchId.value = match.id
  slugManuallyEdited.value = true
  Object.assign(matchForm, {
    slug: match.slug,
    title: match.title,
    matchDate: match.matchDate ? localMatchTime(new Date(match.matchDate)) : '',
    isPublished: match.isPublished,
    isFeatured: match.isFeatured,
    tilesBaseUrl: match.tilesBaseUrl,
    previewImageUrl: match.previewImageUrl || '',
    imageWidth: match.imageWidth,
    imageHeight: match.imageHeight,
    tileSize: match.tileSize,
    wrapHorizontal: match.wrapHorizontal,
    homeTeam: match.homeTeam,
    homeScore: match.homeScore,
    awayTeam: match.awayTeam,
    awayScore: match.awayScore,
    matchMinute: match.matchMinute,
    venue: match.venue,
    competition: match.competition,
    splashTitle: match.splashTitle || '',
    headerRightTitle: match.headerRightTitle || '',
    headerRightSub: match.headerRightSub || '',
    posterVenue: match.posterVenue || '',
    seoTitle: match.seoTitle || '',
    seoDescription: match.seoDescription || '',
    sectors: match.sectors.map((s) => ({ ...s }))
  })
  showMatchForm.value = true
}

function onMatchTitleInput(): void {
  if (!editingMatchId.value && !slugManuallyEdited.value) {
    matchForm.slug = normalizeSlug(matchForm.title)
  }
}

function addSectorRow(): void {
  matchForm.sectors.push({
    id: `sector-${matchForm.sectors.length + 1}`,
    label: 'NOVO SETOR',
    shortLabel: 'SETOR',
    x: 0.5,
    y: 0.3,
    zoom: 2.5
  })
}

function removeSectorRow(idx: number): void {
  if (matchForm.sectors.length <= 1) return
  matchForm.sectors.splice(idx, 1)
}

async function saveMatch(): Promise<void> {
  if (isSavingMatch.value) return
  isSavingMatch.value = true
  try {
    const originalDate = matchesList.value.find(m => m.id === editingMatchId.value)?.matchDate
    const unchangedDate = originalDate && localMatchTime(new Date(originalDate)) === matchForm.matchDate
    const body = {
      slug: normalizeSlug(matchForm.slug || matchForm.title),
      title: matchForm.title.trim(),
      matchDate: unchangedDate ? originalDate : matchForm.matchDate ? new Date(matchForm.matchDate).toISOString() : null,
      isPublished: matchForm.isPublished,
      isFeatured: matchForm.isFeatured,
      tilesBaseUrl: matchForm.tilesBaseUrl.trim(),
      previewImageUrl: matchForm.previewImageUrl.trim() || null,
      imageWidth: Number(matchForm.imageWidth),
      imageHeight: Number(matchForm.imageHeight),
      tileSize: Number(matchForm.tileSize),
      wrapHorizontal: matchForm.wrapHorizontal,
      homeTeam: matchForm.homeTeam.trim(),
      homeScore: matchForm.homeScore.trim(),
      awayTeam: matchForm.awayTeam.trim(),
      awayScore: matchForm.awayScore.trim(),
      matchMinute: matchForm.matchMinute.trim(),
      venue: matchForm.venue.trim(),
      competition: matchForm.competition.trim(),
      splashTitle: matchForm.splashTitle.trim() || null,
      headerRightTitle: matchForm.headerRightTitle.trim() || null,
      headerRightSub: matchForm.headerRightSub.trim() || null,
      posterVenue: matchForm.posterVenue.trim() || null,
      seoTitle: matchForm.seoTitle.trim() || null,
      seoDescription: matchForm.seoDescription.trim() || null,
      sectors: matchForm.sectors.map((s, index) => ({
        challenges: index === 0 ? challenges.value : undefined,
        region: s.region,
        id: s.id.trim() || normalizeSlug(s.label),
        label: s.label.trim(),
        shortLabel: s.shortLabel.trim() || s.label.trim(),
        x: Number(s.x),
        y: Number(s.y),
        zoom: Number(s.zoom)
      }))
    }

    if (editingMatchId.value) {
      await $fetch(`/api/admin/matches/${editingMatchId.value}`, {
        method: 'PUT',
        body
      })
      notify('Jogo atualizado com sucesso.')
    } else {
      await $fetch('/api/admin/matches', {
        method: 'POST',
        body
      })
      notify('Novo jogo cadastrado e publicado!')
    }

    showMatchForm.value = false
    await loadOverview()
  } catch (err: unknown) {
    const e = err as { data?: { statusMessage?: string }; statusMessage?: string }
    notify(e?.data?.statusMessage || e?.statusMessage || 'Erro ao salvar jogo.')
  } finally {
    isSavingMatch.value = false
  }
}

async function setFeaturedMatch(id: string): Promise<void> {
  try {
    await $fetch(`/api/admin/matches/${id}`, {
      method: 'PUT',
      body: { isFeatured: true, isPublished: true }
    })
    await loadOverview()
    notify('Jogo definido como capa principal (/).')
  } catch {
    notify('Erro ao definir jogo principal.')
  }
}

async function removeMatch(id: string): Promise<void> {
  if (deletingMatchId.value) return
  deletingMatchId.value = id
  try {
    await $fetch(`/api/admin/matches/${id}`, { method: 'DELETE' })
    await loadOverview()
    notify('Jogo removido do catálogo.')
  } catch (err: unknown) {
    const e = err as { data?: { statusMessage?: string }; statusMessage?: string }
    notify(e?.data?.statusMessage || e?.statusMessage || 'Erro ao remover jogo.')
  } finally {
    deletingMatchId.value = null
  }
}

// ---- Blocked Words & Dictionary ----
function addBlockedWordsFromInput(): void {
  const incoming = newWordInput.value
    .split(/[,;\n]+/)
    .map((w) => w.trim().toLowerCase())
    .filter((w) => w.length > 0 && w.length <= 60)

  if (!incoming.length) return
  blockedWords.value = Array.from(new Set([...blockedWords.value, ...incoming]))
  newWordInput.value = ''
}

function removeBlockedWord(word: string): void {
  blockedWords.value = blockedWords.value.filter((w) => w !== word)
}

async function saveBlockedWords(): Promise<void> {
  if (isSavingConfig.value) return
  addBlockedWordsFromInput()
  isSavingConfig.value = true
  try {
    const res = await $fetch<{ blockedWords: string[] }>('/api/admin/config', {
      method: 'PUT',
      body: { blockedWords: blockedWords.value }
    })
    blockedWords.value = res.blockedWords
    notify('Lista de palavras bloqueadas salva.')
  } catch {
    notify('Erro ao salvar palavras bloqueadas.')
  } finally {
    isSavingConfig.value = false
  }
}

async function saveDictionary(): Promise<void> {
  if (isSavingConfig.value) return
  isSavingConfig.value = true
  try {
    const { sponsor1, sponsor2, ...scalars } = dictionaryForm
    const res = await $fetch<{ dictionary: PlatformDictionary }>('/api/admin/config', {
      method: 'PUT',
      body: {
        dictionary: {
          ...scalars,
          sponsor1: { ...sponsor1 },
          sponsor2: { ...sponsor2 }
        }
      }
    })
    applyDictionaryToForm(res.dictionary)
    notify('Dicionário global atualizado com sucesso.')
  } catch (err: unknown) {
    const e = err as { data?: { statusMessage?: string }; statusMessage?: string }
    notify(e?.data?.statusMessage || e?.statusMessage || 'Erro ao salvar dicionário global.')
  } finally {
    isSavingConfig.value = false
  }
}

onMounted(async () => {
  try {
    const session = await $fetch<{ authenticated: boolean }>('/api/admin/session')
    authenticated.value = session.authenticated
    if (session.authenticated) {
      await loadOverview()
    }
  } finally {
    checkingSession.value = false
  }
})
</script>

<template>
  <div class="g3-admin h-[100dvh] w-screen overflow-y-auto bg-[#050505] font-ui text-[#F8F9FA]">
    <header class="sticky top-0 z-30 border-b border-white/10 bg-black/80 backdrop-blur-xl">
      <div class="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
        <div class="flex items-center gap-3">
          <span class="h-2.5 w-2.5 rounded-full bg-gremio shadow-[0_0_10px_rgba(0,159,227,0.9)]" />
          <div>
            <p class="font-mono text-[10px] uppercase tracking-widest text-accent">
              {{ dictionaryForm.adminBrand }}
            </p>
            <h1 class="font-condensed text-2xl font-extrabold uppercase leading-none text-white">
              PAINEL ADMIN
            </h1>
          </div>
        </div>

        <div class="flex items-center gap-2">
          <NuxtLink
            to="/"
            class="rounded-sm border border-white/15 bg-white/5 px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-white/80 transition-colors hover:border-gremio hover:text-white"
          >
            VER SITE ↗
          </NuxtLink>
          <G3Button variant="danger"
            v-if="authenticated"
            type="button"
            @click="handleLogout"
          >
            SAIR
          </G3Button>
        </div>
      </div>
    </header>

    <div
      v-if="statusToast"
      class="fixed bottom-5 right-5 z-50 rounded-sm border border-gremio/40 bg-black/90 px-4 py-3 font-mono text-xs uppercase tracking-wider text-accent shadow-2xl backdrop-blur-xl"
    >
      {{ statusToast }}
    </div>

    <main class="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <div v-if="checkingSession" class="py-20 text-center font-mono text-xs uppercase text-white/50">
        VERIFICANDO SESSÃO...
      </div>

      <!-- Login -->
      <section
        v-else-if="!authenticated"
        class="mx-auto mt-12 max-w-sm rounded-sm border border-white/15 bg-white/[0.04] p-6 shadow-2xl backdrop-blur-xl"
      >
        <p class="font-mono text-[10px] uppercase tracking-widest text-accent">ACESSO RESTRITO</p>
        <h2 class="mt-1 font-condensed text-3xl font-extrabold uppercase text-white">
          ENTRAR NO ADMIN
        </h2>

        <form class="mt-5 space-y-4" @submit.prevent="handleLogin">
          <G3Field class="block">
            <span class="mb-1 block font-mono text-[10px] uppercase tracking-wider text-white/60">
              Senha de Administrador
            </span>
            <input
              v-model="password"
              type="password"
              required
              autocomplete="current-password"
              placeholder="••••••••"
              class="w-full rounded-sm border border-white/15 bg-black/50 px-3 py-2.5 text-sm text-white placeholder-white/30 focus:border-gremio focus:outline-none"
            />
          </G3Field>

          <p v-if="loginError" class="font-mono text-xs uppercase text-red-300">
            {{ loginError }}
          </p>

          <G3Button variant="primary"
            type="submit"
            :disabled="isLoggingIn" class="w-full"
          >
            {{ isLoggingIn ? 'ENTRANDO...' : 'ACESSAR PAINEL' }}
          </G3Button>
        </form>
      </section>

      <!-- Dashboard -->
      <div v-else class="space-y-6">
        <div class="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div class="rounded-sm border border-white/10 bg-white/[0.04] p-4">
            <p class="font-mono text-[10px] uppercase tracking-wider text-white/50">VISITAS GLOBAIS</p>
            <p class="mt-1 font-condensed text-3xl font-extrabold tabular-nums text-white">
              {{ globalStats.globalVisitors.toLocaleString('pt-BR') }}
            </p>
          </div>
          <div class="rounded-sm border border-white/10 bg-white/[0.04] p-4">
            <p class="font-mono text-[10px] uppercase tracking-wider text-white/50">TAGS GLOBAIS</p>
            <p class="mt-1 font-condensed text-3xl font-extrabold tabular-nums text-accent">
              {{ globalStats.globalTags.toLocaleString('pt-BR') }}
            </p>
          </div>
          <div class="rounded-sm border border-white/10 bg-white/[0.04] p-4">
            <p class="font-mono text-[10px] uppercase tracking-wider text-white/50">INSCRITOS</p>
            <p class="mt-1 font-condensed text-3xl font-extrabold tabular-nums text-emerald-400">
              {{ subscribersList.length.toLocaleString('pt-BR') }}
            </p>
          </div>
          <div class="rounded-sm border border-white/10 bg-white/[0.04] p-4">
            <p class="font-mono text-[10px] uppercase tracking-wider text-white/50">JOGOS / FOTOS</p>
            <p class="mt-1 font-condensed text-3xl font-extrabold tabular-nums text-white">
              {{ globalStats.totalMatches }}
            </p>
          </div>
          <div class="rounded-sm border border-white/10 bg-white/[0.04] p-4">
            <p class="font-mono text-[10px] uppercase tracking-wider text-white/50">
              PALAVRAS BLOQUEADAS
            </p>
            <p class="mt-1 font-condensed text-3xl font-extrabold tabular-nums text-[#F5C542]">
              {{ blockedWords.length }}
            </p>
          </div>
        </div>

        <!-- Abas -->
        <div class="flex flex-wrap gap-2 border-b border-white/10 pb-3">
          <G3Button variant="quiet"
            type="button"
            class="rounded-sm px-4 py-2 font-mono text-xs uppercase tracking-wider transition-colors"
            :class="
              activeTab === 'tags'
                ? 'bg-gremio font-semibold text-black'
                : 'border border-white/15 bg-white/5 text-white/75 hover:text-white'
            "
            @click="activeTab = 'tags'"
          >
            MARCAÇÕES ({{ globalStats.globalTags }})
          </G3Button>
          <G3Button variant="quiet"
            type="button"
            class="rounded-sm px-4 py-2 font-mono text-xs uppercase tracking-wider transition-colors"
            :class="
              activeTab === 'matches'
                ? 'bg-gremio font-semibold text-black'
                : 'border border-white/15 bg-white/5 text-white/75 hover:text-white'
            "
            @click="activeTab = 'matches'"
          >
            JOGOS / FOTOS ({{ matchesList.length }})
          </G3Button>
          <G3Button variant="quiet"
            type="button"
            class="rounded-sm px-4 py-2 font-mono text-xs uppercase tracking-wider transition-colors"
            :class="
              activeTab === 'subscribers'
                ? 'bg-gremio font-semibold text-black'
                : 'border border-white/15 bg-white/5 text-white/75 hover:text-white'
            "
            @click="activeTab = 'subscribers'"
          >
            INSCRITOS ({{ subscribersList.length }})
          </G3Button>
          <G3Button variant="quiet"
            type="button"
            class="rounded-sm px-4 py-2 font-mono text-xs uppercase tracking-wider transition-colors"
            :class="
              activeTab === 'passports'
                ? 'bg-gremio font-semibold text-black'
                : 'border border-white/15 bg-white/5 text-white/75 hover:text-white'
            "
            @click="activeTab = 'passports'"
          >
            PASSAPORTES ({{ passportsList.length }})
          </G3Button>
          <G3Button variant="quiet"
            type="button"
            class="rounded-sm px-4 py-2 font-mono text-xs uppercase tracking-wider transition-colors"
            :class="
              activeTab === 'dictionary'
                ? 'bg-gremio font-semibold text-black'
                : 'border border-white/15 bg-white/5 text-white/75 hover:text-white'
            "
            @click="activeTab = 'dictionary'"
          >
            DICIONÁRIO GLOBAL
          </G3Button>
          <G3Button variant="quiet"
            type="button"
            class="rounded-sm px-4 py-2 font-mono text-xs uppercase tracking-wider transition-colors"
            :class="
              activeTab === 'words'
                ? 'bg-gremio font-semibold text-black'
                : 'border border-white/15 bg-white/5 text-white/75 hover:text-white'
            "
            @click="activeTab = 'words'"
          >
            PALAVRAS BLOQUEADAS ({{ blockedWords.length }})
          </G3Button>
        </div>

        <!-- Aba 1: Moderação de Marcações (Busca + Filtro por Jogo + Editar + Excluir) -->
        <section v-if="activeTab === 'tags'" class="space-y-4">
          <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div class="flex flex-1 flex-col gap-2 sm:flex-row">
              <input
                v-model="searchQuery"
                type="search"
                placeholder="Buscar por nome, jogo, setor, recado ou ID..."
                class="w-full rounded-sm border border-white/15 bg-black/50 px-4 py-2.5 text-sm text-white placeholder-white/35 focus:border-gremio focus:outline-none sm:max-w-md"
              />
              <select
                v-model="filterMatchId"
                class="rounded-sm border border-white/15 bg-[#141518] px-3.5 py-2.5 font-mono text-xs uppercase text-white focus:border-gremio focus:outline-none"
                @change="loadOverview"
              >
                <option value="">TODOS OS JOGOS</option>
                <option v-for="m in matchSummaries" :key="m.id" :value="m.id">
                  {{ m.title }} (/{{ m.slug }})
                </option>
              </select>
            </div>
            <G3Button variant="quiet"
              type="button"
              class="rounded-sm border border-white/15 bg-white/5 px-3.5 py-2 font-mono text-[11px] uppercase tracking-wider text-white/80 hover:border-gremio hover:text-white"
              @click="loadOverview"
            >
              ATUALIZAR LISTA
            </G3Button>
          </div>

          <div
            v-if="isLoadingOverview"
            class="py-12 text-center font-mono text-xs uppercase text-white/50"
          >
            CARREGANDO MARCAÇÕES...
          </div>

          <div v-else class="divide-y divide-white/10 overflow-hidden rounded-sm border border-white/10 bg-white/[0.03]">
            <div
              v-for="tag in filteredTags"
              :key="tag.id"
              class="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between"
            >
              <div v-if="editingTagId === tag.id" class="flex-1 space-y-2">
                <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    v-model="tagEditForm.name"
                    type="text"
                    class="rounded-sm border border-white/20 bg-black/60 px-3 py-1.5 text-sm uppercase text-white focus:border-gremio focus:outline-none"
                  />
                  <input
                    v-model="tagEditForm.sector"
                    type="text"
                    class="rounded-sm border border-white/20 bg-black/60 px-3 py-1.5 text-sm uppercase text-accent focus:border-gremio focus:outline-none"
                  />
                </div>
                <textarea
                  v-model="tagEditForm.comment"
                  rows="2"
                  class="w-full rounded-sm border border-white/20 bg-black/60 px-3 py-1.5 text-sm text-white focus:border-gremio focus:outline-none"
                />
                <div class="flex gap-2">
                  <G3Button variant="primary"
                    type="button"
                    :disabled="savingTagId === tag.id"
                    @click="saveAdminTagEdit(tag.id)"
                  >
                    {{ savingTagId === tag.id ? 'SALVANDO...' : 'SALVAR' }}
                  </G3Button>
                  <G3Button variant="quiet"
                    type="button"
                    class="rounded-sm border border-white/15 bg-white/5 px-4 py-1.5 font-mono text-[11px] uppercase text-white/75"
                    @click="cancelEditTag"
                  >
                    CANCELAR
                  </G3Button>
                </div>
              </div>

              <div v-else class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="font-condensed text-xl font-extrabold uppercase text-white">
                    <span v-if="tag.reported" class="text-amber-300">Denunciada · </span>{{ tag.name }}
                  </span>
                  <span class="rounded bg-gremio/15 px-2 py-0.5 font-mono text-[10px] uppercase text-accent">
                    {{ tag.sector }}
                  </span>
                  <NuxtLink
                    v-if="tag.match_title"
                    :to="tag.match_slug ? `/${tag.match_slug}` : '/'"
                    class="rounded border border-white/15 bg-white/5 px-2 py-0.5 font-mono text-[10px] uppercase text-white/80 hover:border-gremio hover:text-white"
                  >
                    {{ tag.match_title }} ({{ tag.match_slug }}) ↗
                  </NuxtLink>
                </div>
                <p class="mt-1 text-sm italic text-white/75">“{{ tag.comment }}”</p>
                <G3Button v-if="tag.reported" type="button" class="mt-2" @click="dismissReport(tag)">
                  Ignorar denúncia
                </G3Button>
                <div v-if="tag.story" class="mt-2 flex flex-wrap gap-3 text-xs">
                  <span>{{ tag.story === 'pending' ? 'Aguardando revisão' : tag.story }}</span>
                  <template v-if="tag.story === 'pending' && !tag.reported">
                    <G3Button variant="quiet" v-for="category in ['Viagem', 'Família', 'Torcida']" :key="category"
                      class="underline" @click="moderateStory(tag, category)">Aprovar · {{ category }}</G3Button>
                  </template>
                  <G3Button variant="quiet" class="underline" @click="moderateStory(tag, '')">Retirar história</G3Button>
                </div>
                <p class="mt-1 font-mono text-[10px] uppercase text-white/40">
                  ID {{ tag.id.slice(0, 8) }} • XY ({{ tag.x.toFixed(3) }}, {{ tag.y.toFixed(3) }}) •
                  {{ new Date(tag.created_at).toLocaleString('pt-BR') }}
                </p>
              </div>

              <div class="flex shrink-0 gap-2">
                <G3Button variant="quiet"
                  v-if="editingTagId !== tag.id"
                  type="button"
                  class="rounded-sm border border-white/15 bg-white/5 px-3.5 py-2 font-mono text-[11px] uppercase tracking-wider text-white/80 hover:border-gremio hover:text-white"
                  @click="startEditTag(tag)"
                >
                  EDITAR
                </G3Button>
                <G3Button variant="danger"
                  type="button"
                  :disabled="deletingTagId === tag.id"
                  @click="deleteTag(tag.id)"
                >
                  {{ deletingTagId === tag.id ? 'EXCLUINDO...' : 'EXCLUIR' }}
                </G3Button>
              </div>
            </div>

            <p
              v-if="!filteredTags.length"
              class="p-8 text-center font-mono text-xs uppercase text-white/45"
            >
              Nenhuma marcação encontrada.
            </p>
          </div>
        </section>

        <!-- Aba 2: Jogos / Fotos Gigapixel (R2 + Dimensões + SEO + Textos por Jogo) -->
        <section v-else-if="activeTab === 'matches'" class="space-y-5">
          <div class="flex items-center justify-between">
            <div>
              <h2 class="font-condensed text-2xl font-extrabold uppercase text-white">
                CATÁLOGO DE JOGOS E FOTOS
              </h2>
              <p class="text-sm text-white/60">
                Cada foto armazena sua URL R2, dimensões exatas, rota SEO <code>/[match]</code> e
                textos próprios no banco.
              </p>
            </div>
            <G3Button variant="primary"
              type="button"
              @click="resetMatchFormForNew"
            >
              + NOVO JOGO / FOTO
            </G3Button>
          </div>

          <!-- Lista de jogos -->
          <div class="space-y-3">
            <article
              v-for="m in matchesList"
              :key="m.id"
              class="flex flex-col gap-3 rounded-sm border border-white/10 bg-white/[0.03] p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div class="min-w-0 flex-1 space-y-1">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="font-condensed text-2xl font-extrabold uppercase text-white">
                    {{ m.title }}
                  </span>
                  <span
                    v-if="m.isFeatured"
                    class="rounded bg-[#F5C542]/20 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#F5C542]"
                  >
                    CAPA PRINCIPAL (/)
                  </span>
                  <span
                    class="rounded px-2 py-0.5 font-mono text-[10px] uppercase"
                    :class="
                      m.isPublished
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-white/10 text-white/55'
                    "
                  >
                    {{ m.isPublished ? 'PUBLICADO' : 'RASCUNHO' }}
                  </span>
                </div>
                <p class="font-mono text-xs text-accent">
                  {{ m.homeTeam }} {{ m.homeScore }} × {{ m.awayScore }} {{ m.awayTeam }} [{{ m.matchMinute }}] •
                  {{ m.venue }} • /{{ m.slug }}
                </p>
                <p class="truncate font-mono text-[10px] text-white/50">
                  TILES: {{ m.tilesBaseUrl }} • {{ m.imageWidth }}×{{ m.imageHeight }}px (tile {{ m.tileSize }}px) •
                  {{ m.visitors }} VISITAS •
                  {{ matchSummaries.find((s) => s.id === m.id)?.matchTags ?? 0 }} TAGS
                </p>
              </div>

              <div class="flex flex-wrap gap-2">
                <G3Button type="button" @click="editChallenges(m)">
                  <G3Icon name="trophy" />Desafios
                </G3Button>
                <NuxtLink
                  :to="m.isFeatured ? '/' : `/${m.slug}`"
                  class="rounded-sm border border-white/15 bg-white/5 px-3 py-2 font-mono text-[10px] uppercase text-white/80 hover:border-gremio hover:text-white"
                >
                  ABRIR ↗
                </NuxtLink>
                <G3Button variant="quiet"
                  v-if="!m.isFeatured"
                  type="button"
                  class="rounded-sm border border-[#F5C542]/35 bg-[#F5C542]/10 px-3 py-2 font-mono text-[10px] uppercase text-[#F5C542] hover:bg-[#F5C542] hover:text-black"
                  @click="setFeaturedMatch(m.id)"
                >
                  DEFINIR PRINCIPAL
                </G3Button>
                <G3Button variant="quiet"
                  type="button"
                  class="rounded-sm border border-white/15 bg-white/5 px-3 py-2 font-mono text-[10px] uppercase text-white/80 hover:border-gremio hover:text-white"
                  @click="openEditMatch(m)"
                >
                  EDITAR
                </G3Button>
                <G3Button variant="danger"
                  type="button"
                  :disabled="deletingMatchId === m.id"
                  @click="removeMatch(m.id)"
                >
                  EXCLUIR
                </G3Button>
              </div>
            </article>
          </div>

          <!-- Formulário Criar / Editar Jogo -->
          <form
            v-if="showMatchForm"
            class="space-y-4 rounded-sm border border-gremio/40 bg-white/[0.04] p-5"
            @submit.prevent="saveMatch"
          >
            <div class="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 class="font-condensed text-2xl font-extrabold uppercase text-white">
                {{ editingMatchId ? 'EDITAR JOGO' : 'CADASTRAR NOVO JOGO' }}
              </h3>
              <G3Button variant="quiet"
                type="button"
                class="font-mono text-xs uppercase text-white/60 hover:text-white"
                @click="showMatchForm = false"
              >
                FECHAR [×]
              </G3Button>
            </div>

            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <G3Field class="block">
                <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">Título do Jogo</span>
                <input v-model="matchForm.title" type="text" required placeholder="GRÊMIO × INTERNACIONAL" class="w-full rounded-sm border border-white/15 bg-black/50 px-3 py-2 text-sm text-white focus:border-gremio focus:outline-none" @input="onMatchTitleInput" />
              </G3Field>

              <G3Field class="block">
                <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">Slug da URL (/[match])</span>
                <input v-model="matchForm.slug" type="text" required placeholder="gre-nal-445" class="w-full rounded-sm border border-white/15 bg-black/50 px-3 py-2 font-mono text-sm text-accent focus:border-gremio focus:outline-none" @input="slugManuallyEdited = true" />
              </G3Field>

              <G3Field class="block sm:col-span-2">
                <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">URL Base dos Tiles (Cloudflare R2 ou /tiles)</span>
                <input v-model="matchForm.tilesBaseUrl" type="text" required placeholder="https://tiles.seudominio.com/gre-nal-445" class="w-full rounded-sm border border-white/15 bg-black/50 px-3 py-2 font-mono text-sm text-white focus:border-gremio focus:outline-none" />
              </G3Field>

              <G3Field class="block sm:col-span-2">
                <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">URL de Preview / OpenGraph (Opcional)</span>
                <input v-model="matchForm.previewImageUrl" type="text" placeholder="https://..." class="w-full rounded-sm border border-white/15 bg-black/50 px-3 py-2 font-mono text-sm text-white focus:border-gremio focus:outline-none" />
              </G3Field>

              <div class="grid grid-cols-3 gap-2 sm:col-span-2">
                <G3Field class="block">
                  <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">Largura (px)</span>
                  <input v-model.number="matchForm.imageWidth" type="number" min="256" required class="w-full rounded-sm border border-white/15 bg-black/50 px-3 py-2 font-mono text-sm text-white" />
                </G3Field>
                <G3Field class="block">
                  <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">Altura (px)</span>
                  <input v-model.number="matchForm.imageHeight" type="number" min="256" required class="w-full rounded-sm border border-white/15 bg-black/50 px-3 py-2 font-mono text-sm text-white" />
                </G3Field>
                <G3Field class="block">
                  <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">Tile Size (px)</span>
                  <input v-model.number="matchForm.tileSize" type="number" min="64" required class="w-full rounded-sm border border-white/15 bg-black/50 px-3 py-2 font-mono text-sm text-white" />
                </G3Field>
              </div>

              <div class="grid grid-cols-2 gap-2">
                <G3Field class="block">
                  <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">Time Casa</span>
                  <input v-model="matchForm.homeTeam" type="text" required class="w-full rounded-sm border border-white/15 bg-black/50 px-3 py-2 text-sm text-white" />
                </G3Field>
                <G3Field class="block">
                  <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">Placar Casa</span>
                  <input v-model="matchForm.homeScore" type="text" required class="w-full rounded-sm border border-white/15 bg-black/50 px-3 py-2 text-sm text-white" />
                </G3Field>
              </div>

              <div class="grid grid-cols-2 gap-2">
                <G3Field class="block">
                  <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">Time Visitante</span>
                  <input v-model="matchForm.awayTeam" type="text" required class="w-full rounded-sm border border-white/15 bg-black/50 px-3 py-2 text-sm text-white" />
                </G3Field>
                <G3Field class="block">
                  <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">Placar Visitante</span>
                  <input v-model="matchForm.awayScore" type="text" required class="w-full rounded-sm border border-white/15 bg-black/50 px-3 py-2 text-sm text-white" />
                </G3Field>
              </div>

              <G3Field class="block">
                <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">Minuto / Status Placar</span>
                <input v-model="matchForm.matchMinute" type="text" required class="w-full rounded-sm border border-white/15 bg-black/50 px-3 py-2 text-sm text-white" />
              </G3Field>

              <G3Field class="block">
                <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">Estádio (Venue)</span>
                <input v-model="matchForm.venue" type="text" required class="w-full rounded-sm border border-white/15 bg-black/50 px-3 py-2 text-sm text-white" />
              </G3Field>

              <G3Field class="block">
                <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">Competição / Subtítulo</span>
                <input v-model="matchForm.competition" type="text" class="w-full rounded-sm border border-white/15 bg-black/50 px-3 py-2 text-sm text-white" />
              </G3Field>

              <G3Field class="block">
                <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">Data do Jogo</span>
                <input v-model="matchForm.matchDate" type="datetime-local" class="w-full rounded-sm border border-white/15 bg-black/50 px-3 py-2 text-sm text-white" />
              </G3Field>

              <G3Field class="block">
                <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">Splash (Override opcional)</span>
                <input v-model="matchForm.splashTitle" type="text" placeholder="Herdar do dicionário" class="w-full rounded-sm border border-white/15 bg-black/50 px-3 py-2 text-sm text-white" />
              </G3Field>

              <G3Field class="block">
                <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">Título SEO (Opcional)</span>
                <input v-model="matchForm.seoTitle" type="text" placeholder="Gerado automaticamente se vazio" class="w-full rounded-sm border border-white/15 bg-black/50 px-3 py-2 text-sm text-white" />
              </G3Field>

              <G3Field class="block sm:col-span-2">
                <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">Descrição SEO (Opcional)</span>
                <input v-model="matchForm.seoDescription" type="text" class="w-full rounded-sm border border-white/15 bg-black/50 px-3 py-2 text-sm text-white" />
              </G3Field>
            </div>

            <div class="flex flex-wrap gap-6 pt-1 font-mono text-xs uppercase">
              <G3Field class="flex items-center gap-2">
                <input v-model="matchForm.isPublished" type="checkbox" class="accent-[var(--celeste)]" />
                Publicado
              </G3Field>
              <G3Field class="flex items-center gap-2">
                <input v-model="matchForm.isFeatured" type="checkbox" class="accent-[var(--celeste)]" />
                Capa Principal (/)
              </G3Field>
              <G3Field class="flex items-center gap-2">
                <input v-model="matchForm.wrapHorizontal" type="checkbox" class="accent-[var(--celeste)]" />
                Loop Horizontal Cilíndrico
              </G3Field>
            </div>

            <ChallengeEditor id="match-challenges" tabindex="-1" :key="editingMatchId || 'new'" v-model="challenges" :match="matchForm" />

            <!-- Editor de Setores da Foto -->
            <div class="space-y-2 border-t border-white/10 pt-3">
              <div class="flex items-center justify-between">
                <span class="font-mono text-[10px] uppercase tracking-wider text-accent">
                  SETORES NAVEGÁVEIS DESTA FOTO
                </span>
                <G3Button variant="quiet"
                  type="button"
                  class="rounded border border-white/15 bg-white/5 px-2.5 py-1 font-mono text-[10px] uppercase text-white hover:border-gremio"
                  @click="addSectorRow"
                >
                  + SETOR
                </G3Button>
              </div>
              <div
                v-for="(sec, idx) in matchForm.sectors"
                :key="idx"
                class="grid grid-cols-2 gap-2 sm:grid-cols-6"
              >
                <input v-model="sec.label" type="text" placeholder="Nome completo" class="rounded border border-white/15 bg-black/50 px-2 py-1 text-xs text-white sm:col-span-2" />
                <input v-model="sec.shortLabel" type="text" placeholder="Curto" class="rounded border border-white/15 bg-black/50 px-2 py-1 text-xs text-white" />
                <input v-model.number="sec.x" type="number" step="any" min="0" max="1" placeholder="X" class="rounded border border-white/15 bg-black/50 px-2 py-1 font-mono text-xs text-white" />
                <input v-model.number="sec.y" type="number" step="any" min="0" max="2" placeholder="Y" class="rounded border border-white/15 bg-black/50 px-2 py-1 font-mono text-xs text-white" />
                <div class="flex gap-1">
                  <input v-model.number="sec.zoom" type="number" step="any" min="0.5" max="32" placeholder="Zoom" class="w-full rounded border border-white/15 bg-black/50 px-2 py-1 font-mono text-xs text-white" />
                  <G3Button variant="danger"
                    type="button"
                    @click="removeSectorRow(idx)"
                  >
                    ×
                  </G3Button>
                </div>
              </div>
            </div>

            <div class="flex gap-3 pt-2">
              <G3Button variant="primary"
                type="submit"
                :disabled="isSavingMatch"

              >
                {{ isSavingMatch ? 'SALVANDO...' : 'SALVAR JOGO NO BANCO' }}
              </G3Button>
            </div>
          </form>
        </section>

        <!-- Aba 3: Dicionário Genérico da Plataforma -->
        <section
          v-else-if="activeTab === 'dictionary'"
          class="space-y-5 rounded-sm border border-white/10 bg-white/[0.03] p-5"
        >
          <div>
            <h2 class="font-condensed text-2xl font-extrabold uppercase text-white">
              DICIONÁRIO GENÉRICO DA PLATAFORMA
            </h2>
            <p class="mt-1 text-sm text-white/60">
              Textos globais padrão aplicados em toda a plataforma (podem ser sobrescritos por jogo
              na aba Jogos / Fotos).
            </p>
          </div>

          <form class="grid grid-cols-1 gap-4 sm:grid-cols-2" @submit.prevent="saveDictionary">
            <G3Field class="block">
              <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">Título Global do Site</span>
              <input v-model="dictionaryForm.siteTitle" type="text" required class="w-full rounded-sm border border-white/15 bg-black/50 px-3 py-2 text-sm text-white" />
            </G3Field>
            <G3Field class="block">
              <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">Marca do Admin</span>
              <input v-model="dictionaryForm.adminBrand" type="text" required class="w-full rounded-sm border border-white/15 bg-black/50 px-3 py-2 text-sm text-white" />
            </G3Field>
            <G3Field class="block sm:col-span-2">
              <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">Descrição SEO Padrão</span>
              <input v-model="dictionaryForm.siteDescription" type="text" required class="w-full rounded-sm border border-white/15 bg-black/50 px-3 py-2 text-sm text-white" />
            </G3Field>
            <G3Field class="block">
              <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">Splash Padrão</span>
              <input v-model="dictionaryForm.splashTitle" type="text" required class="w-full rounded-sm border border-white/15 bg-black/50 px-3 py-2 text-sm text-white" />
            </G3Field>
            <G3Field class="block">
              <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">Badge Live HUD</span>
              <input v-model="dictionaryForm.liveBadge" type="text" required class="w-full rounded-sm border border-white/15 bg-black/50 px-3 py-2 text-sm text-white" />
            </G3Field>
            <G3Field class="block">
              <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">Header Esquerda — Marca</span>
              <input v-model="dictionaryForm.headerBrand" type="text" required class="w-full rounded-sm border border-white/15 bg-black/50 px-3 py-2 text-sm text-white" />
            </G3Field>
            <G3Field class="block">
              <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">Header Direita — Subtítulo Padrão</span>
              <input v-model="dictionaryForm.headerRightSub" type="text" required class="w-full rounded-sm border border-white/15 bg-black/50 px-3 py-2 text-sm text-white" />
            </G3Field>

            <!-- Patrocinadores (Header Esquerda + Poster Snapshot) -->
            <div class="space-y-3 rounded-sm border border-white/10 bg-black/35 p-4 sm:col-span-2">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 class="font-mono text-xs font-semibold uppercase tracking-wider text-accent">
                    PATROCINADORES DO HEADER E POSTER SNAPSHOT
                  </h3>
                  <p class="text-xs text-white/55">
                    Exibidos ao lado da marca no topo e na barra publicitária do pôster PNG gerado.
                  </p>
                </div>
                <G3Button variant="quiet"
                  type="button"
                  :disabled="isLoadingLogos"
                  class="rounded-sm border border-white/15 bg-white/5 px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-white/80 hover:border-gremio hover:text-white disabled:opacity-50"
                  @click="loadPublicLogos"
                >
                  {{ isLoadingLogos ? 'ATUALIZANDO...' : '↻ ATUALIZAR LOGOS DE PUBLIC/' }}
                </G3Button>
              </div>

              <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div
                  v-for="item in sponsorSlots"
                  :key="item.key"
                  class="space-y-3 rounded-sm border border-white/10 bg-white/[0.03] p-4"
                >
                  <p class="font-mono text-[11px] font-semibold uppercase tracking-wider text-white">
                    {{ item.label }}
                  </p>

                  <G3Field class="block">
                    <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">
                      Texto (Opcional)
                    </span>
                    <input
                      v-model="item.slot.text"
                      type="text"
                      maxlength="60"
                      placeholder="Ex.: OFERECIMENTO..."
                      class="w-full rounded-sm border border-white/15 bg-black/50 px-3 py-2 text-sm text-white placeholder-white/30 focus:border-gremio focus:outline-none"
                    />
                  </G3Field>

                  <G3Field class="block">
                    <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">
                      Link de Destino (Opcional)
                    </span>
                    <input
                      v-model="item.slot.link"
                      type="text"
                      maxlength="500"
                      placeholder="https://patrocinador.com.br"
                      class="w-full rounded-sm border border-white/15 bg-black/50 px-3 py-2 font-mono text-xs text-white placeholder-white/30 focus:border-gremio focus:outline-none"
                    />
                  </G3Field>

                  <G3Field class="block">
                    <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">
                      Escolher Logo em public/ ({{ publicLogos.length }} disponíveis)
                    </span>
                    <select
                      :value="publicLogos.some((l) => l.url === item.slot.image) ? item.slot.image : ''"
                      class="w-full rounded-sm border border-white/15 bg-[#141518] px-3 py-2 font-mono text-xs text-white focus:border-gremio focus:outline-none"
                      @change="
                        item.slot.image =
                          ($event.target as HTMLSelectElement).value || item.slot.image
                      "
                    >
                      <option value="">
                        {{
                          publicLogos.length
                            ? '-- Selecione um arquivo de public/ --'
                            : '-- Nenhuma imagem encontrada em public/ --'
                        }}
                      </option>
                      <option v-for="logo in publicLogos" :key="logo.url" :value="logo.url">
                        {{ logo.label }} ({{ logo.url }})
                      </option>
                    </select>
                  </G3Field>

                  <G3Field class="block">
                    <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">
                      URL da Logo (ou caminho /...)
                    </span>
                    <div class="flex gap-2">
                      <input
                        v-model="item.slot.image"
                        type="text"
                        maxlength="500"
                        placeholder="/ducker-logo.png ou https://..."
                        class="flex-1 rounded-sm border border-white/15 bg-black/50 px-3 py-2 font-mono text-xs text-white placeholder-white/30 focus:border-gremio focus:outline-none"
                      />
                      <G3Button variant="danger"
                        v-if="item.slot.image"
                        type="button"
                        @click="item.slot.image = ''"
                      >
                        LIMPAR
                      </G3Button>
                    </div>
                  </G3Field>

                  <div
                    v-if="item.slot.image || item.slot.text"
                    class="flex items-center gap-2 rounded-sm border border-white/10 bg-black/75 px-3 py-2"
                  >
                    <span class="font-mono text-[9px] uppercase text-white/40">PREVIEW:</span>
                    <img
                      v-if="item.slot.image"
                      :src="item.slot.image"
                      :alt="item.slot.text || item.label"
                      class="h-6 w-auto max-w-[140px] object-contain"
                    />
                    <span v-if="item.slot.text" class="truncate font-mono text-[11px] text-white/80">
                      {{ item.slot.text }}
                    </span>
                  </div>
                </div>
              </div>
            </div>
            <G3Field class="block">
              <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">Marca do Pôster</span>
              <input v-model="dictionaryForm.posterBrand" type="text" required class="w-full rounded-sm border border-white/15 bg-black/50 px-3 py-2 text-sm text-white" />
            </G3Field>
            <G3Field class="block">
              <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">Rótulo Visitas do Jogo</span>
              <input v-model="dictionaryForm.matchVisitorsLabel" type="text" required class="w-full rounded-sm border border-white/15 bg-black/50 px-3 py-2 text-sm text-white" />
            </G3Field>
            <G3Field class="block">
              <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">Rótulo Visitas Globais</span>
              <input v-model="dictionaryForm.globalVisitorsLabel" type="text" required class="w-full rounded-sm border border-white/15 bg-black/50 px-3 py-2 text-sm text-white" />
            </G3Field>
            <G3Field class="block">
              <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">Rótulo Tags do Jogo</span>
              <input v-model="dictionaryForm.matchTagsLabel" type="text" required class="w-full rounded-sm border border-white/15 bg-black/50 px-3 py-2 text-sm text-white" />
            </G3Field>
            <G3Field class="block">
              <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">Rótulo Tags Globais</span>
              <input v-model="dictionaryForm.globalTagsLabel" type="text" required class="w-full rounded-sm border border-white/15 bg-black/50 px-3 py-2 text-sm text-white" />
            </G3Field>
            <G3Field class="block">
              <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">Botão Nova Marcação</span>
              <input v-model="dictionaryForm.newTagSubmit" type="text" required class="w-full rounded-sm border border-white/15 bg-black/50 px-3 py-2 text-sm text-white" />
            </G3Field>
            <G3Field class="block">
              <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">Botão Compartilhar</span>
              <input v-model="dictionaryForm.shareButtonLabel" type="text" required class="w-full rounded-sm border border-white/15 bg-black/50 px-3 py-2 text-sm text-white" />
            </G3Field>

            <div class="pt-2 sm:col-span-2">
              <G3Button variant="primary"
                type="submit"
                :disabled="isSavingConfig"

              >
                {{ isSavingConfig ? 'SALVANDO...' : 'SALVAR DICIONÁRIO GLOBAL' }}
              </G3Button>
            </div>
          </form>
        </section>

        <!-- Aba 3.5: Inscritos / Leads -->
        <section
          v-else-if="activeTab === 'subscribers'"
          class="space-y-5 rounded-sm border border-white/10 bg-white/[0.03] p-5"
        >
          <div class="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 class="font-condensed text-2xl font-extrabold uppercase text-white">
                INSCRITOS PARA AS PRÓXIMAS FOTOS DO GREMIO360
              </h2>
              <p class="mt-1 text-sm text-white/60">
                E-mails ({{ emailSubscribersCount }}) e WhatsApps ({{ whatsappSubscribersCount }})
                capturados no modal de compartilhamento.
              </p>
            </div>
            <div class="flex flex-wrap gap-2">
              <G3Button variant="quiet"
                type="button"
                :disabled="!filteredSubscribers.length"
                class="rounded-sm border border-white/15 bg-white/5 px-4 py-2 font-mono text-xs uppercase tracking-wider text-white/85 transition-colors hover:border-gremio hover:text-white disabled:opacity-40"
                @click="copyFilteredSubscribers"
              >
                COPIAR LISTA
              </G3Button>
              <G3Button variant="primary"
                type="button"
                :disabled="!filteredSubscribers.length"
                @click="exportSubscribersCsv"
              >
                EXPORTAR CSV ({{ filteredSubscribers.length }})
              </G3Button>
            </div>
          </div>

          <div class="flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              v-model="subscriberSearch"
              type="search"
              placeholder="Buscar por e-mail, WhatsApp ou slug do jogo..."
              class="flex-1 rounded-sm border border-white/15 bg-black/50 px-4 py-2.5 text-sm text-white placeholder-white/35 focus:border-gremio focus:outline-none"
            />
            <div class="flex gap-1.5 font-mono text-[10px] uppercase tracking-wider">
              <G3Button variant="quiet"
                type="button"
                class="rounded-sm border px-3 py-2 transition-colors"
                :class="
                  subscriberChannelFilter === 'all'
                    ? 'border-gremio bg-gremio font-bold text-black'
                    : 'border-white/15 bg-white/5 text-white/70 hover:text-white'
                "
                @click="subscriberChannelFilter = 'all'"
              >
                TODOS ({{ subscribersList.length }})
              </G3Button>
              <G3Button variant="quiet"
                type="button"
                class="rounded-sm border px-3 py-2 transition-colors"
                :class="
                  subscriberChannelFilter === 'email'
                    ? 'border-gremio bg-gremio font-bold text-black'
                    : 'border-white/15 bg-white/5 text-white/70 hover:text-white'
                "
                @click="subscriberChannelFilter = 'email'"
              >
                E-MAIL ({{ emailSubscribersCount }})
              </G3Button>
              <G3Button variant="quiet"
                type="button"
                class="rounded-sm border px-3 py-2 transition-colors"
                :class="
                  subscriberChannelFilter === 'whatsapp'
                    ? 'border-gremio bg-gremio font-bold text-black'
                    : 'border-white/15 bg-white/5 text-white/70 hover:text-white'
                "
                @click="subscriberChannelFilter = 'whatsapp'"
              >
                WHATSAPP ({{ whatsappSubscribersCount }})
              </G3Button>
            </div>
          </div>

          <div
            v-if="!filteredSubscribers.length"
            class="rounded-sm border border-white/10 bg-black/40 py-10 text-center font-mono text-xs uppercase tracking-wider text-white/45"
          >
            Nenhum inscrito encontrado.
          </div>

          <div v-else class="overflow-x-auto rounded-sm border border-white/10">
            <table class="w-full text-left text-sm">
              <thead class="border-b border-white/10 bg-black/60 font-mono text-[10px] uppercase tracking-wider text-white/55">
                <tr>
                  <th class="px-4 py-3">Contato</th>
                  <th class="px-4 py-3">Canal</th>
                  <th class="px-4 py-3">Jogo</th>
                  <th class="px-4 py-3">Cadastro</th>
                  <th class="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-white/10 bg-black/30">
                <tr
                  v-for="sub in filteredSubscribers"
                  :key="sub.contact"
                  class="transition-colors hover:bg-white/[0.03]"
                >
                  <td class="px-4 py-3 font-mono text-xs text-white">{{ sub.contact }}</td>
                  <td class="px-4 py-3">
                    <span
                      class="rounded-full border px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider"
                      :class="
                        sub.channel === 'whatsapp'
                          ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                          : 'border-gremio/40 bg-gremio/15 text-accent'
                      "
                    >
                      {{ sub.channel === 'whatsapp' ? 'WHATSAPP' : 'E-MAIL' }}
                    </span>
                  </td>
                  <td class="px-4 py-3 font-mono text-xs text-white/65">{{ sub.matchSlug }}</td>
                  <td class="px-4 py-3 font-mono text-xs tabular-nums text-white/55">
                    {{ formatSubscriberDate(sub.createdAt) }}
                  </td>
                  <td class="px-4 py-3 text-right">
                    <G3Button variant="danger"
                      type="button"
                      :disabled="deletingSubscriber === sub.contact"
                      @click="deleteSubscriber(sub.contact)"
                    >
                      {{ deletingSubscriber === sub.contact ? '...' : 'REMOVER' }}
                    </G3Button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <!-- Aba Passaportes Tricolor (ativos e desativados) -->
        <section v-else-if="activeTab === 'passports'" class="space-y-4">
          <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div class="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
              <input
                v-model="passportSearch"
                type="search"
                placeholder="Buscar por nome, e-mail ou ID..."
                class="w-full rounded-sm border border-white/15 bg-black/50 px-4 py-2.5 text-sm text-white placeholder-white/35 focus:border-gremio focus:outline-none sm:max-w-md"
              />
              <div class="flex gap-1.5">
                <G3Button
                  variant="quiet"
                  type="button"
                  class="rounded-sm px-3 py-2 font-mono text-[11px] uppercase tracking-wider"
                  :class="passportStatusFilter === 'all' ? 'bg-gremio font-semibold text-black' : 'border border-white/15 bg-white/5 text-white/75'"
                  @click="passportStatusFilter = 'all'"
                >
                  TODOS ({{ passportsList.length }})
                </G3Button>
                <G3Button
                  variant="quiet"
                  type="button"
                  class="rounded-sm px-3 py-2 font-mono text-[11px] uppercase tracking-wider"
                  :class="passportStatusFilter === 'active' ? 'bg-gremio font-semibold text-black' : 'border border-white/15 bg-white/5 text-white/75'"
                  @click="passportStatusFilter = 'active'"
                >
                  ATIVOS
                </G3Button>
                <G3Button
                  variant="quiet"
                  type="button"
                  class="rounded-sm px-3 py-2 font-mono text-[11px] uppercase tracking-wider"
                  :class="passportStatusFilter === 'deactivated' ? 'bg-amber-400 font-semibold text-black' : 'border border-white/15 bg-white/5 text-amber-200'"
                  @click="passportStatusFilter = 'deactivated'"
                >
                  DESATIVADOS ({{ deactivatedPassportsCount }})
                </G3Button>
              </div>
            </div>
            <G3Button
              variant="quiet"
              type="button"
              class="rounded-sm border border-white/15 bg-white/5 px-3.5 py-2 font-mono text-[11px] uppercase tracking-wider text-white/80 hover:border-gremio hover:text-white"
              @click="loadOverview"
            >
              ATUALIZAR LISTA
            </G3Button>
          </div>

          <div
            v-if="!filteredPassports.length"
            class="rounded-sm border border-white/10 bg-white/[0.03] px-5 py-10 text-center font-mono text-xs uppercase text-white/45"
          >
            Nenhum passaporte encontrado para este filtro.
          </div>

          <div v-else class="overflow-x-auto rounded-sm border border-white/10 bg-white/[0.03]">
            <table class="w-full min-w-[720px] border-collapse text-left text-sm">
              <thead>
                <tr class="border-b border-white/10 font-mono text-[10px] uppercase tracking-wider text-white/50">
                  <th class="px-4 py-3">ID / Nome</th>
                  <th class="px-4 py-3">E-mail</th>
                  <th class="px-4 py-3">Status</th>
                  <th class="px-4 py-3">Jogos · Badges · Likes</th>
                  <th class="px-4 py-3">Desativado em</th>
                  <th class="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-white/10 bg-black/30">
                <tr
                  v-for="p in filteredPassports"
                  :key="p.id"
                  class="transition-colors hover:bg-white/[0.03]"
                >
                  <td class="px-4 py-3">
                    <p class="font-mono text-[10px] uppercase text-white/50">{{ p.shortId }}</p>
                    <p class="font-condensed text-base font-bold uppercase text-white">
                      {{ p.displayName || 'SEM NOME' }}
                    </p>
                  </td>
                  <td class="px-4 py-3 font-mono text-xs text-white/80">
                    <span v-if="p.recoveryEmail">
                      {{ p.recoveryEmail }}
                      <span v-if="p.emailVerified" class="ml-1 text-emerald-300">✓</span>
                    </span>
                    <span v-else class="text-white/35">—</span>
                  </td>
                  <td class="px-4 py-3">
                    <span
                      class="rounded-full border px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider"
                      :class="
                        p.status === 'active'
                          ? 'border-gremio/40 bg-gremio/15 text-accent'
                          : 'border-red-400/40 bg-red-500/15 text-red-300'
                      "
                    >
                      {{ p.status === 'active' ? 'ATIVO' : 'DESATIVADO' }}
                    </span>
                  </td>
                  <td class="px-4 py-3 font-mono text-xs tabular-nums text-white/75">
                    {{ p.matchesCount }} jogos · {{ p.badgesCount }} badges · {{ p.likesReceived }} likes
                  </td>
                  <td class="px-4 py-3 font-mono text-xs tabular-nums text-white/55">
                    {{ p.deactivatedAt ? formatSubscriberDate(p.deactivatedAt) : '—' }}
                  </td>
                  <td class="px-4 py-3 text-right">
                    <G3Button
                      v-if="p.status === 'deactivated'"
                      variant="primary"
                      type="button"
                      :disabled="updatingPassportId === p.id"
                      @click="setPassportStatus(p.id, 'active')"
                    >
                      {{ updatingPassportId === p.id ? '...' : 'REATIVAR CONTA' }}
                    </G3Button>
                    <G3Button
                      v-else
                      variant="danger"
                      type="button"
                      :disabled="updatingPassportId === p.id"
                      @click="setPassportStatus(p.id, 'deactivated')"
                    >
                      {{ updatingPassportId === p.id ? '...' : 'DESATIVAR' }}
                    </G3Button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <!-- Aba 4: Palavras Bloqueadas -->
        <section
          v-else-if="activeTab === 'words'"
          class="space-y-5 rounded-sm border border-white/10 bg-white/[0.03] p-5"
        >
          <div>
            <h2 class="font-condensed text-2xl font-extrabold uppercase text-white">
              FILTRO DE PALAVRAS BLOQUEADAS
            </h2>
            <p class="mt-1 text-sm text-white/60">
              Qualquer marcação ou edição com variações/l33t destas palavras é bloqueada antes de
              persistir no banco.
            </p>
          </div>

          <form class="flex flex-col gap-2 sm:flex-row" @submit.prevent="addBlockedWordsFromInput">
            <input
              v-model="newWordInput"
              type="text"
              placeholder="Digite palavras separadas por vírgula..."
              class="flex-1 rounded-sm border border-white/15 bg-black/50 px-4 py-2.5 text-sm text-white placeholder-white/35 focus:border-gremio focus:outline-none"
            />
            <G3Button variant="quiet"
              type="submit"
              class="rounded-sm border border-gremio/40 bg-gremio/15 px-5 py-2.5 font-mono text-xs uppercase tracking-wider text-accent transition-colors hover:bg-gremio hover:text-black"
            >
              + ADICIONAR
            </G3Button>
          </form>

          <div class="flex flex-wrap gap-2">
            <span
              v-for="word in blockedWords"
              :key="word"
              class="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/60 px-3 py-1.5 font-mono text-xs uppercase text-white/85"
            >
              {{ word }}
              <G3Button variant="danger"
                type="button"
                aria-label="Remover palavra"
                @click="removeBlockedWord(word)"
              >
                ×
              </G3Button>
            </span>
            <p v-if="!blockedWords.length" class="font-mono text-xs uppercase text-white/40">
              Nenhuma palavra bloqueada cadastrada.
            </p>
          </div>

          <div class="pt-2">
            <G3Button variant="primary"
              type="button"
              :disabled="isSavingConfig"

              @click="saveBlockedWords"
            >
              {{ isSavingConfig ? 'SALVANDO...' : 'SALVAR PALAVRAS BLOQUEADAS' }}
            </G3Button>
          </div>
        </section>
      </div>
    </main>
  </div>
</template>
