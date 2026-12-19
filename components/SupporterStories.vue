<script setup lang="ts">
const { activeMatch, setSearchOpen } = useMegafotoState()
const metrics = useViewAnalytics()
const { trackEvent } = useAnalytics()
const { data: engagement, refresh } = useEngagement()
const { targets } = useHunt()
const open = ref(false)
const loading = ref(false)
const failed = ref(false)
const stories = ref<{ id: string, name: string, category: string, comment: string }[]>([])

function closeStories() {
  open.value = false
  sheet.reset()
}
const sheet = useBottomSheet(closeStories)

function storyBadges(id: string) {
  const ids = engagement.value.badges[id]
  return ids ? targets.value.filter(t => ids.includes(t.id)) : []
}
async function load() {
  if (loading.value) return
  open.value = true
  loading.value = true
  failed.value = false
  try {
    const result = await $fetch<{ stories: typeof stories.value }>('/api/stories', {
      method: 'POST', body: { action: 'list', matchId: activeMatch.value?.id }
    })
    stories.value = result.stories
    await refresh()
  } catch {
    stories.value = []
    failed.value = true
  } finally {
    loading.value = false
  }
}
function search() {
  closeStories()
  setSearchOpen(true)
  trackEvent('fan_search_open')
}
</script>

<template>
  <G3Button class="w-full justify-center whitespace-nowrap sm:!justify-start" aria-haspopup="dialog" @click="load">
    <G3Icon name="stories" />Histórias<span class="max-sm:sr-only"> da arquibancada</span>
  </G3Button>
  <Teleport to="body">
    <G3Dialog
      v-if="open"
      layout="drawer-left"
      aria-labelledby="stories-title"
      @cancel.prevent="closeStories"
      @click.self="closeStories"
    >
      <section
        class="g3-drawer-panel flex w-full flex-col text-sm sm:w-[min(420px,92vw)]"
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
        <header class="g3-drawer-header shrink-0 space-y-2.5 px-4 pt-3 pb-3.5 sm:px-5 sm:pt-4">
          <div>
            <p class="font-mono text-[10px] uppercase tracking-widest text-accent">
              ARQUIBANCADA<template v-if="!loading && !failed && stories.length"> • {{ stories.length }} {{ stories.length === 1 ? 'HISTÓRIA' : 'HISTÓRIAS' }}</template>
            </p>
            <h2 id="stories-title" class="mt-0.5 font-condensed text-2xl font-extrabold uppercase leading-tight text-[var(--ink)]">
              Histórias da arquibancada
            </h2>
          </div>
          <div class="flex shrink-0 items-center gap-2">
            <G3Button class="flex-1" aria-label="Buscar torcedor na foto" @click="search">
              <G3Icon name="search" />Buscar torcedor
            </G3Button>
            <G3Button variant="quiet" class="g3-close" aria-label="Fechar histórias" @click="closeStories">×</G3Button>
          </div>
        </header>

        <div class="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-4 sm:px-5">
          <p v-if="loading" role="status" class="py-6 text-center font-mono text-xs uppercase tracking-wider text-[var(--ink-muted)]">
            Carregando histórias…
          </p>
          <div v-else-if="failed" role="alert" class="g3-card-section space-y-3 p-4">
            <p class="text-[var(--ink)]">Não conseguimos carregar as histórias.</p>
            <G3Button type="button" @click="load">Tentar novamente</G3Button>
          </div>
          <div v-else-if="!stories.length" class="g3-card-section space-y-2 p-4 text-[var(--ink-muted)]">
            <p class="font-semibold text-[var(--ink)]">Ainda não há histórias neste jogo.</p>
            <p class="text-xs leading-relaxed">
              Marca tua presença com um recado e autoriza a publicação no teu cartão para aparecer aqui.
            </p>
          </div>
          <article
            v-for="story in stories"
            :key="story.id"
            class="g3-card-section space-y-2.5 p-3.5 transition-colors hover:border-[var(--line-strong)]"
          >
            <header class="flex items-baseline justify-between gap-3">
              <h3 class="min-w-0 font-condensed text-lg font-extrabold uppercase leading-tight text-[var(--ink)]">
                {{ story.name }}
              </h3>
              <span class="shrink-0 font-mono text-[11px] uppercase tracking-wider text-accent">
                [ {{ story.category }} ]
              </span>
            </header>
            <p class="break-words text-sm leading-relaxed text-[var(--ink)]/90">{{ story.comment }}</p>
            <div class="flex items-center justify-between gap-2 border-t border-[var(--line)] pt-2">
              <a
                class="inline-flex min-h-11 items-center gap-1.5 px-1 font-condensed text-sm font-bold uppercase tracking-wide text-accent hover:underline"
                :href="'/' + activeMatch?.slug + '?tag=' + story.id"
                @click="metrics.story"
              >
                Ver na foto <span aria-hidden="true">↗</span>
              </a>
              <div class="flex items-center gap-2">
                <span
                  v-if="targets.length || storyBadges(story.id).length"
                  class="inline-flex min-h-11 items-center gap-1.5 rounded-sm border px-2.5 font-mono text-xs tabular-nums"
                  :class="
                    storyBadges(story.id).length
                      ? 'border-[#F5C542]/45 bg-[#F5C542]/10 text-[#F5C542]'
                      : 'border-[var(--line)] bg-[var(--surface)] text-[var(--ink-dim)]'
                  "
                  :title="storyBadges(story.id).length ? 'Desafios: ' + storyBadges(story.id).map(b => b.title || b.clue).join(', ') : 'Nenhum troféu de desafio ainda'"
                  :aria-label="storyBadges(story.id).length + (storyBadges(story.id).length === 1 ? ' troféu de desafio' : ' troféus de desafio')"
                >
                  <G3Icon name="trophy" class="h-4 w-4 shrink-0" />
                  <span>{{ storyBadges(story.id).length }}</span>
                </span>
                <StoryHeart :id="story.id" />
              </div>
            </div>
          </article>
        </div>
      </section>
    </G3Dialog>
  </Teleport>
</template>
