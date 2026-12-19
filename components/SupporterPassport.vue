<script setup lang="ts">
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
}
const { activeMatch, pendingPoint, isPlacementMode } = useMegafotoState()
const metrics = useViewAnalytics()
const panel = ref<HTMLDialogElement>()
const bodyEl = ref<HTMLElement>()
const busy = ref(false)
const error = ref('')
const code = ref('')
const recovery = ref('')
const reveal = ref(false)
const copied = ref(false)
const moving = ref<Stamp>()
const collection = ref<Collection>({ signedIn: false, cards: [] })
const device = computed(() => collection.value.deviceCards || [])
const stamps = computed(() => [...collection.value.cards, ...device.value]
  .sort((a,b) => (b.date || '').localeCompare(a.date || '')))
const saved = computed(() => collection.value.cards.some(c => c.slug === activeMatch.value?.slug))
const needsAccess = computed(() => device.value.some(c => c.linked))

async function load(action: 'login' | 'logout' | 'link' | 'list' | 'recover' | 'move', id?: string) {
  if (busy.value) return
  busy.value = true
  if (!panel.value?.open) panel.value?.showModal()
  error.value = recovery.value = ''
  copied.value = reveal.value = false
  moving.value = undefined
  try {
    const body = action === 'login' ? { action, code: code.value.trim().toLowerCase() }
      : action === 'link' ? { action, id } : action === 'move' ? { action, id, confirmed: true } : { action }
    const result = await $fetch<Collection>('/api/passport', { method: 'POST', body })
    if (!panel.value?.open) return
    collection.value = { signedIn: result.signedIn, cards: result.cards, deviceCards: result.deviceCards }
    if (action === 'link' || action === 'move') metrics.passport()
    recovery.value = result.code || ''
    code.value = ''
    if (bodyEl.value) bodyEl.value.scrollTop = 0
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode
    error.value = status === 409 ? 'Esse jogo já foi guardado. Atualiza os carimbos para recuperar o acesso.'
      : status === 429 ? 'Muitas tentativas. Tenta de novo em alguns minutos.'
      : action === 'login' && (status === 400 || status === 403) ? 'Chave inválida ou sem jogos. Confere o arquivo ou o código.'
      : status === 403 ? 'Não conseguimos confirmar teu acesso neste navegador.'
      : 'Não conseguimos conectar. Confere tua conexão e tenta de novo.'
  } finally { busy.value = false }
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
function clearPrivateData() {
  sheet.reset()
  recovery.value = code.value = error.value = ''
  moving.value = undefined
  collection.value = { signedIn: false, cards: [] }
}
const sheet = useBottomSheet(() => panel.value?.close())
</script>

<template>
  <div v-if="!pendingPoint && !isPlacementMode" class="pointer-events-none fixed inset-x-3 top-[calc(100px+env(safe-area-inset-top))] z-[45] grid grid-cols-2 gap-2 sm:inset-x-auto sm:left-4 sm:top-[calc(60px+env(safe-area-inset-top))] sm:w-[244px] sm:grid-cols-1 sm:gap-1.5 [&_button]:pointer-events-auto [&_section]:pointer-events-auto [&_dialog]:pointer-events-auto">
    <G3Button class="w-full justify-center whitespace-nowrap sm:!justify-start" aria-haspopup="dialog" @click="load('list')"><G3Icon name="passport" />Passaporte</G3Button>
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
              <section v-if="recovery" class="space-y-2.5 rounded-sm border border-[var(--celeste-light)]/50 bg-[var(--celeste)]/10 p-3.5">
                <h3 class="font-condensed text-lg font-extrabold uppercase text-[var(--ink)]">Leva teu passaporte contigo</h3>
                <p class="text-xs leading-relaxed text-[var(--ink-muted)]">
                  Baixa a chave e guarda em um lugar seguro. Basta abrir o arquivo em outro aparelho para entrar. Quem tiver a chave pode acessar teus jogos.
                </p>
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
                  <G3Button variant="primary" v-if="card.linked === false" class="w-full" @click="load('link', card.id)">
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
                <G3Button v-if="!recovery && collection.cards.length" @click="load('recover')">Salvar acesso</G3Button>
                <G3Button @click="load('logout')">Sair</G3Button>
              </div>

              <section v-if="!collection.signedIn || needsAccess" class="g3-card-section space-y-2.5 p-3.5">
                <h3 class="font-condensed text-lg font-extrabold uppercase">Recuperar meu acesso</h3>
                <p class="text-xs leading-relaxed text-[var(--ink-muted)]">
                  Já tem passaporte? Abre tua chave aqui. Se estiver conectado em outro aparelho, usa “Salvar acesso” lá para baixar o arquivo.
                </p>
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
                    <G3Button>Entrar</G3Button>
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
