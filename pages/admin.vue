<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import type { AdminOverviewResponse, FanTag, SiteTextsConfig } from '~/types/megafoto'

type AdminTab = 'tags' | 'words' | 'texts'

const authenticated = ref(false)
const checkingSession = ref(true)
const password = ref('')
const loginError = ref<string | null>(null)
const isLoggingIn = ref(false)

const activeTab = ref<AdminTab>('tags')
const searchQuery = ref('')
const isLoadingOverview = ref(false)
const statusToast = ref<string | null>(null)
const deletingId = ref<string | null>(null)
const isSavingConfig = ref(false)

const tagsList = ref<FanTag[]>([])
const totalTags = ref(0)
const visitors = ref(0)
const blockedWords = ref<string[]>([])
const newWordInput = ref('')

const textsForm = reactive<SiteTextsConfig>({
  splashTitle: 'GRÊMIO',
  headerBrand: 'DALEVUELTA',
  headerSub: '360° MEGAFOTOPRO',
  headerRightTitle: 'ARENA DO GRÊMIO',
  headerRightSub: 'DUCKER',
  homeTeam: 'GRE',
  homeScore: '3',
  awayTeam: 'MIR',
  awayScore: '0',
  matchMinute: "84'",
  posterBrand: 'MEGAFOTO // DALEVUELTA // DUCKER',
  posterVenue: 'ARENA DO GRÊMIO'
})

const filteredTags = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return tagsList.value
  return tagsList.value.filter(
    (t) =>
      t.name.toLowerCase().includes(q) ||
      t.sector.toLowerCase().includes(q) ||
      t.comment.toLowerCase().includes(q)
  )
})

let toastTimer: ReturnType<typeof setTimeout> | null = null
function notify(msg: string): void {
  statusToast.value = msg
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    statusToast.value = null
  }, 3500)
}

async function loadOverview(): Promise<void> {
  isLoadingOverview.value = true
  try {
    const res = await $fetch<AdminOverviewResponse>('/api/admin/overview')
    tagsList.value = res.tags
    totalTags.value = res.totalTags
    visitors.value = res.visitors
    blockedWords.value = [...res.blockedWords]
    Object.assign(textsForm, res.texts)
  } finally {
    isLoadingOverview.value = false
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
}

async function deleteTag(id: string): Promise<void> {
  if (deletingId.value) return
  deletingId.value = id
  try {
    await $fetch(`/api/admin/tags/${id}`, { method: 'DELETE' })
    tagsList.value = tagsList.value.filter((t) => t.id !== id)
    totalTags.value = Math.max(0, totalTags.value - 1)
    notify('Marcação excluída permanentemente.')
  } catch {
    notify('Não foi possível excluir a marcação.')
  } finally {
    deletingId.value = null
  }
}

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

async function saveSiteTexts(): Promise<void> {
  if (isSavingConfig.value) return
  isSavingConfig.value = true
  try {
    const res = await $fetch<{ texts: SiteTextsConfig }>('/api/admin/config', {
      method: 'PUT',
      body: { texts: { ...textsForm } }
    })
    Object.assign(textsForm, res.texts)
    notify('Textos do site atualizados com sucesso.')
  } catch {
    notify('Erro ao salvar textos do site.')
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
  <div class="h-[100dvh] w-screen overflow-y-auto bg-[#050505] font-ui text-[#F8F9FA]">
    <!-- Top bar -->
    <header class="sticky top-0 z-30 border-b border-white/10 bg-black/80 backdrop-blur-xl">
      <div class="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
        <div class="flex items-center gap-3">
          <span class="h-2.5 w-2.5 rounded-full bg-[#009FE3] shadow-[0_0_10px_rgba(0,159,227,0.9)]" />
          <div>
            <p class="font-mono text-[10px] uppercase tracking-widest text-[#009FE3]">
              MEGAFOTO DALEVUELTA
            </p>
            <h1 class="font-condensed text-2xl font-extrabold uppercase leading-none text-white">
              PAINEL ADMIN
            </h1>
          </div>
        </div>

        <div class="flex items-center gap-2">
          <NuxtLink
            to="/"
            class="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-white/80 transition-colors hover:border-[#009FE3] hover:text-white"
          >
            VER SITE ↗
          </NuxtLink>
          <button
            v-if="authenticated"
            type="button"
            class="rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-red-300 transition-colors hover:bg-red-500/25 hover:text-white"
            @click="handleLogout"
          >
            SAIR
          </button>
        </div>
      </div>
    </header>

    <!-- Toast -->
    <div
      v-if="statusToast"
      class="fixed bottom-5 right-5 z-50 rounded-xl border border-[#009FE3]/40 bg-black/90 px-4 py-3 font-mono text-xs uppercase tracking-wider text-[#009FE3] shadow-2xl backdrop-blur-xl"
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
        class="mx-auto mt-12 max-w-sm rounded-2xl border border-white/15 bg-white/[0.04] p-6 shadow-2xl backdrop-blur-xl"
      >
        <p class="font-mono text-[10px] uppercase tracking-widest text-[#009FE3]">ACESSO RESTRITO</p>
        <h2 class="mt-1 font-condensed text-3xl font-extrabold uppercase text-white">
          ENTRAR NO ADMIN
        </h2>

        <form class="mt-5 space-y-4" @submit.prevent="handleLogin">
          <label class="block">
            <span class="mb-1 block font-mono text-[10px] uppercase tracking-wider text-white/60">
              Senha de Administrador
            </span>
            <input
              v-model="password"
              type="password"
              required
              autocomplete="current-password"
              placeholder="••••••••"
              class="w-full rounded-lg border border-white/15 bg-black/50 px-3 py-2.5 text-sm text-white placeholder-white/30 focus:border-[#009FE3] focus:outline-none"
            />
          </label>

          <p v-if="loginError" class="font-mono text-xs uppercase text-red-300">
            {{ loginError }}
          </p>

          <button
            type="submit"
            :disabled="isLoggingIn"
            class="w-full rounded-lg bg-[#009FE3] py-3 font-condensed text-lg font-bold uppercase tracking-wide text-black transition-colors hover:bg-white disabled:opacity-50"
          >
            {{ isLoggingIn ? 'ENTRANDO...' : 'ACESSAR PAINEL' }}
          </button>
        </form>
      </section>

      <!-- Dashboard -->
      <div v-else class="space-y-6">
        <!-- Métricas reais -->
        <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div class="rounded-xl border border-white/10 bg-white/[0.04] p-4">
            <p class="font-mono text-[10px] uppercase tracking-wider text-white/50">VISITORS (REAL)</p>
            <p class="mt-1 font-condensed text-3xl font-extrabold tabular-nums text-white">
              {{ visitors.toLocaleString('pt-BR') }}
            </p>
          </div>
          <div class="rounded-xl border border-white/10 bg-white/[0.04] p-4">
            <p class="font-mono text-[10px] uppercase tracking-wider text-white/50">ACTIVE TAGS</p>
            <p class="mt-1 font-condensed text-3xl font-extrabold tabular-nums text-[#009FE3]">
              {{ totalTags.toLocaleString('pt-BR') }}
            </p>
          </div>
          <div class="col-span-2 rounded-xl border border-white/10 bg-white/[0.04] p-4 sm:col-span-1">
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
          <button
            type="button"
            class="rounded-lg px-4 py-2 font-mono text-xs uppercase tracking-wider transition-colors"
            :class="
              activeTab === 'tags'
                ? 'bg-[#009FE3] font-semibold text-black'
                : 'border border-white/15 bg-white/5 text-white/75 hover:text-white'
            "
            @click="activeTab = 'tags'"
          >
            MARCAÇÕES ({{ totalTags }})
          </button>
          <button
            type="button"
            class="rounded-lg px-4 py-2 font-mono text-xs uppercase tracking-wider transition-colors"
            :class="
              activeTab === 'words'
                ? 'bg-[#009FE3] font-semibold text-black'
                : 'border border-white/15 bg-white/5 text-white/75 hover:text-white'
            "
            @click="activeTab = 'words'"
          >
            PALAVRAS BLOQUEADAS ({{ blockedWords.length }})
          </button>
          <button
            type="button"
            class="rounded-lg px-4 py-2 font-mono text-xs uppercase tracking-wider transition-colors"
            :class="
              activeTab === 'texts'
                ? 'bg-[#009FE3] font-semibold text-black'
                : 'border border-white/15 bg-white/5 text-white/75 hover:text-white'
            "
            @click="activeTab = 'texts'"
          >
            TEXTOS DO SITE
          </button>
        </div>

        <!-- Aba 1: Moderação de Marcações -->
        <section v-if="activeTab === 'tags'" class="space-y-4">
          <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <input
              v-model="searchQuery"
              type="search"
              placeholder="Buscar por nome, setor ou recado..."
              class="w-full rounded-xl border border-white/15 bg-black/50 px-4 py-2.5 text-sm text-white placeholder-white/35 focus:border-[#009FE3] focus:outline-none sm:max-w-md"
            />
            <button
              type="button"
              class="rounded-lg border border-white/15 bg-white/5 px-3.5 py-2 font-mono text-[11px] uppercase tracking-wider text-white/80 hover:border-[#009FE3] hover:text-white"
              @click="loadOverview"
            >
              ATUALIZAR LISTA
            </button>
          </div>

          <div
            v-if="isLoadingOverview"
            class="py-12 text-center font-mono text-xs uppercase text-white/50"
          >
            CARREGANDO MARCAÇÕES...
          </div>

          <div v-else class="divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
            <div
              v-for="tag in filteredTags"
              :key="tag.id"
              class="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="font-condensed text-xl font-extrabold uppercase text-white">
                    {{ tag.name }}
                  </span>
                  <span class="rounded bg-[#009FE3]/15 px-2 py-0.5 font-mono text-[10px] uppercase text-[#009FE3]">
                    {{ tag.sector }}
                  </span>
                </div>
                <p class="mt-1 text-sm italic text-white/75">“{{ tag.comment }}”</p>
                <p class="mt-1 font-mono text-[10px] uppercase text-white/40">
                  XY ({{ tag.x.toFixed(3) }}, {{ tag.y.toFixed(3) }}) • {{ new Date(tag.created_at).toLocaleString('pt-BR') }}
                </p>
              </div>

              <button
                type="button"
                :disabled="deletingId === tag.id"
                class="shrink-0 rounded-lg border border-red-400/30 bg-red-500/10 px-4 py-2 font-mono text-[11px] uppercase tracking-wider text-red-300 transition-colors hover:bg-red-500 hover:text-white disabled:opacity-50"
                @click="deleteTag(tag.id)"
              >
                {{ deletingId === tag.id ? 'EXCLUINDO...' : 'EXCLUIR' }}
              </button>
            </div>

            <p
              v-if="!filteredTags.length"
              class="p-8 text-center font-mono text-xs uppercase text-white/45"
            >
              Nenhuma marcação encontrada.
            </p>
          </div>
        </section>

        <!-- Aba 2: Palavras Bloqueadas -->
        <section
          v-else-if="activeTab === 'words'"
          class="space-y-5 rounded-2xl border border-white/10 bg-white/[0.03] p-5"
        >
          <div>
            <h2 class="font-condensed text-2xl font-extrabold uppercase text-white">
              FILTRO DE PALAVRAS BLOQUEADAS
            </h2>
            <p class="mt-1 text-sm text-white/60">
              Qualquer marcação ou edição que contenha uma dessas palavras no nome ou recado será
              automaticamente bloqueada.
            </p>
          </div>

          <form class="flex flex-col gap-2 sm:flex-row" @submit.prevent="addBlockedWordsFromInput">
            <input
              v-model="newWordInput"
              type="text"
              placeholder="Digite uma ou mais palavras separadas por vírgula..."
              class="flex-1 rounded-xl border border-white/15 bg-black/50 px-4 py-2.5 text-sm text-white placeholder-white/35 focus:border-[#009FE3] focus:outline-none"
            />
            <button
              type="submit"
              class="rounded-xl border border-[#009FE3]/40 bg-[#009FE3]/15 px-5 py-2.5 font-mono text-xs uppercase tracking-wider text-[#009FE3] transition-colors hover:bg-[#009FE3] hover:text-black"
            >
              + ADICIONAR
            </button>
          </form>

          <div class="flex flex-wrap gap-2">
            <span
              v-for="word in blockedWords"
              :key="word"
              class="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/60 px-3 py-1.5 font-mono text-xs uppercase text-white/85"
            >
              {{ word }}
              <button
                type="button"
                aria-label="Remover palavra"
                class="text-white/45 transition-colors hover:text-red-400"
                @click="removeBlockedWord(word)"
              >
                ×
              </button>
            </span>
            <p v-if="!blockedWords.length" class="font-mono text-xs uppercase text-white/40">
              Nenhuma palavra bloqueada cadastrada.
            </p>
          </div>

          <div class="pt-2">
            <button
              type="button"
              :disabled="isSavingConfig"
              class="rounded-xl bg-[#009FE3] px-6 py-3 font-condensed text-lg font-bold uppercase tracking-wide text-black transition-colors hover:bg-white disabled:opacity-50"
              @click="saveBlockedWords"
            >
              {{ isSavingConfig ? 'SALVANDO...' : 'SALVAR PALAVRAS BLOQUEADAS' }}
            </button>
          </div>
        </section>

        <!-- Aba 3: Textos do Site -->
        <section
          v-else-if="activeTab === 'texts'"
          class="space-y-5 rounded-2xl border border-white/10 bg-white/[0.03] p-5"
        >
          <div>
            <h2 class="font-condensed text-2xl font-extrabold uppercase text-white">
              TEXTOS E PLACAR DO SITE
            </h2>
            <p class="mt-1 text-sm text-white/60">
              As alterações refletem imediatamente no splash, barra superior, placar e pôster
              compartilhável.
            </p>
          </div>

          <form class="grid grid-cols-1 gap-4 sm:grid-cols-2" @submit.prevent="saveSiteTexts">
            <label class="block">
              <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">Splash (Palavra Colossal)</span>
              <input v-model="textsForm.splashTitle" type="text" required class="w-full rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-sm text-white focus:border-[#009FE3] focus:outline-none" />
            </label>

            <label class="block">
              <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">Minuto do Jogo</span>
              <input v-model="textsForm.matchMinute" type="text" required class="w-full rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-sm text-white focus:border-[#009FE3] focus:outline-none" />
            </label>

            <label class="block">
              <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">Header Esquerda — Marca</span>
              <input v-model="textsForm.headerBrand" type="text" required class="w-full rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-sm text-white focus:border-[#009FE3] focus:outline-none" />
            </label>

            <label class="block">
              <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">Header Esquerda — Subtítulo</span>
              <input v-model="textsForm.headerSub" type="text" required class="w-full rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-sm text-white focus:border-[#009FE3] focus:outline-none" />
            </label>

            <label class="block">
              <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">Header Direita — Título</span>
              <input v-model="textsForm.headerRightTitle" type="text" required class="w-full rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-sm text-white focus:border-[#009FE3] focus:outline-none" />
            </label>

            <label class="block">
              <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">Header Direita — Subtítulo</span>
              <input v-model="textsForm.headerRightSub" type="text" required class="w-full rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-sm text-white focus:border-[#009FE3] focus:outline-none" />
            </label>

            <div class="grid grid-cols-2 gap-3">
              <label class="block">
                <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">Time Casa</span>
                <input v-model="textsForm.homeTeam" type="text" required class="w-full rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-sm text-white focus:border-[#009FE3] focus:outline-none" />
              </label>
              <label class="block">
                <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">Placar Casa</span>
                <input v-model="textsForm.homeScore" type="text" required class="w-full rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-sm text-white focus:border-[#009FE3] focus:outline-none" />
              </label>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <label class="block">
                <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">Time Visitante</span>
                <input v-model="textsForm.awayTeam" type="text" required class="w-full rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-sm text-white focus:border-[#009FE3] focus:outline-none" />
              </label>
              <label class="block">
                <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">Placar Visitante</span>
                <input v-model="textsForm.awayScore" type="text" required class="w-full rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-sm text-white focus:border-[#009FE3] focus:outline-none" />
              </label>
            </div>

            <label class="block">
              <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">Rodapé Pôster — Esquerda</span>
              <input v-model="textsForm.posterBrand" type="text" required class="w-full rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-sm text-white focus:border-[#009FE3] focus:outline-none" />
            </label>

            <label class="block">
              <span class="mb-1 block font-mono text-[10px] uppercase text-white/55">Rodapé Pôster — Direita</span>
              <input v-model="textsForm.posterVenue" type="text" required class="w-full rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-sm text-white focus:border-[#009FE3] focus:outline-none" />
            </label>

            <div class="pt-2 sm:col-span-2">
              <button
                type="submit"
                :disabled="isSavingConfig"
                class="rounded-xl bg-[#009FE3] px-6 py-3 font-condensed text-lg font-bold uppercase tracking-wide text-black transition-colors hover:bg-white disabled:opacity-50"
              >
                {{ isSavingConfig ? 'SALVANDO...' : 'SALVAR TEXTOS' }}
              </button>
            </div>
          </form>
        </section>
      </div>
    </main>
  </div>
</template>
