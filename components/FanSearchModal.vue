<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useAnalytics } from '~/composables/useAnalytics'
import { getGigapixelBridge, useMegafotoState } from '~/composables/useMegafotoState'
import type { FanTag } from '~/types/megafoto'

const {
  tags,
  matchSectorLabels,
  isSearchOpen,
  setSearchOpen,
  setPlacementMode
} = useMegafotoState()
const { trackEvent } = useAnalytics()

const query = ref('')
const selectedSector = ref<string>('ALL')
const searchInputEl = ref<HTMLInputElement | null>(null)

watch(isSearchOpen, async (open) => {
  if (!open) return
  await nextTick()
  searchInputEl.value?.focus()
})

const sectorLeaderboard = computed(() => {
  const counts = new Map<string, number>()
  for (const label of matchSectorLabels.value) {
    counts.set(label, 0)
  }
  for (const tag of tags.value) {
    counts.set(tag.sector, (counts.get(tag.sector) ?? 0) + 1)
  }
  const rows = Array.from(counts.entries())
    .map(([sector, count]) => ({ sector, count }))
    .sort((a, b) => b.count - a.count)
  const max = Math.max(1, rows[0]?.count ?? 1)
  return rows.map((row) => ({
    ...row,
    pct: Math.round((row.count / max) * 100)
  }))
})

const filteredTags = computed(() => {
  const q = query.value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

  return tags.value
    .filter((tag) => {
      if (selectedSector.value !== 'ALL' && tag.sector !== selectedSector.value) {
        return false
      }
      if (!q) return true
      const haystack = `${tag.name} ${tag.comment} ${tag.sector}`
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
      return haystack.includes(q)
    })
    .slice(0, 60)
})

function selectFan(tag: FanTag): void {
  setSearchOpen(false)
  trackEvent('fan_search_select', {
    tag_sector: tag.sector,
    had_query: Boolean(query.value.trim())
  })
  getGigapixelBridge()?.focusTag(tag, 'search')
}

function startTaggingFromSearch(): void {
  setSearchOpen(false)
  setPlacementMode(true)
}

function clearFilters(): void {
  query.value = ''
  selectedSector.value = 'ALL'
  searchInputEl.value?.focus()
}

function closeSearch(): void {
  sheet.reset()
  setSearchOpen(false)
}
const sheet = useBottomSheet(closeSearch)
</script>

<template>
  <Teleport to="body">
    <G3Dialog
      v-if="isSearchOpen"
      layout="drawer-left"
      aria-label="Encontrar torcedor"
      @cancel.prevent="closeSearch"
      @click.self="closeSearch"
    >
      <section
        class="g3-drawer-panel flex w-full flex-col overflow-hidden font-ui sm:w-[min(420px,92vw)]"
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
        <!-- Header -->
        <header class="g3-drawer-header flex shrink-0 items-center justify-between gap-2 px-4 pt-3 pb-3.5 sm:px-5 sm:pt-4">
          <div class="min-w-0">
            <p class="font-mono text-[10px] uppercase tracking-widest text-accent">
              TORCIDA NA FOTO • {{ tags.length }} MARCAÇÕES
            </p>
            <h3 class="mt-0.5 font-condensed text-2xl font-extrabold uppercase leading-tight tracking-normal text-[var(--ink)]">
              ENCONTRAR TORCEDOR
            </h3>
          </div>
          <G3Button
            variant="quiet"
            type="button"
            aria-label="Fechar busca"
            class="g3-close"
            @click="closeSearch"
          >
            ×
          </G3Button>
        </header>

        <!-- Search input + Sector filter strip -->
        <div class="shrink-0 space-y-2.5 border-b border-[var(--line)] px-4 py-3 sm:px-5">
          <div class="relative">
            <G3Icon
              name="search"
              class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]"
            />
            <input
              ref="searchInputEl"
              v-model="query"
              type="search"
              placeholder="Buscar por nome ou recado..."
              class="w-full py-2.5 pl-9 pr-3 text-sm text-[var(--ink)] placeholder-white/35"
            />
          </div>

          <!-- Horizontal scrollable sector strip -->
          <div class="g3-chip-strip flex items-center gap-1.5 pb-0.5" role="group" aria-label="Filtrar por setor">
            <G3Button
              variant="quiet"
              type="button"
              class="min-h-9 shrink-0 whitespace-nowrap rounded-sm border px-2.5 py-1.5 font-mono text-[11px] uppercase tracking-wider transition-colors"
              :class="
                selectedSector === 'ALL'
                  ? 'border-[var(--celeste)] bg-[var(--celeste)] font-bold text-[var(--on-celeste)]'
                  : 'border-[var(--line-strong)] bg-[var(--surface-raised)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
              "
              @click="selectedSector = 'ALL'"
            >
              TODOS ({{ tags.length }})
            </G3Button>
            <G3Button
              v-for="row in sectorLeaderboard"
              :key="row.sector"
              variant="quiet"
              type="button"
              class="relative min-h-9 shrink-0 overflow-hidden whitespace-nowrap rounded-sm border px-2.5 py-1.5 font-mono text-[11px] uppercase tracking-wider transition-colors"
              :class="
                selectedSector === row.sector
                  ? 'border-[var(--celeste)] bg-[var(--celeste)] font-bold text-[var(--on-celeste)]'
                  : 'border-[var(--line-strong)] bg-[var(--surface-raised)] text-[var(--ink-muted)] hover:border-[var(--ink-muted)] hover:text-[var(--ink)]'
              "
              @click="selectedSector = row.sector"
            >
              <span
                v-if="selectedSector !== row.sector && row.count > 0"
                class="pointer-events-none absolute inset-y-0 left-0 bg-[var(--celeste)]/15"
                :style="{ width: `${row.pct}%` }"
              />
              <span class="relative">{{ row.sector.replace(/^SETOR\s+/i, '') }} ({{ row.count }})</span>
            </G3Button>
          </div>

          <div
            v-if="query.trim() || selectedSector !== 'ALL'"
            class="flex items-center justify-between gap-2 font-mono text-[11px] uppercase tracking-wider text-[var(--ink-muted)]"
          >
            <span>{{ filteredTags.length }} {{ filteredTags.length === 1 ? 'resultado' : 'resultados' }}</span>
            <G3Button
              variant="quiet"
              type="button"
              class="px-2 py-1 text-[11px] uppercase text-accent hover:underline"
              @click="clearFilters"
            >
              Limpar filtros
            </G3Button>
          </div>
        </div>

        <!-- Results list -->
        <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 sm:p-4">
          <div v-if="filteredTags.length === 0" class="g3-card-section py-8 px-4 text-center">
            <p class="font-mono text-xs uppercase tracking-wider text-[var(--ink-muted)]">
              Nenhum torcedor encontrado.
            </p>
            <G3Button
              variant="primary"
              type="button"
              class="mt-4"
              @click="startTaggingFromSearch"
            >
              MARCAR MINHA PRESENÇA
            </G3Button>
          </div>

          <ul v-else class="space-y-2">
            <li v-for="tag in filteredTags" :key="tag.id">
              <G3Button
                variant="quiet"
                type="button"
                class="flex min-h-11 w-full items-start justify-between gap-3 rounded-sm border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5 text-left transition-colors hover:border-[var(--celeste-light)] hover:bg-[var(--surface-raised)]"
                @click="selectFan(tag)"
              >
                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-2">
                    <span
                      class="inline-block h-2 w-2 shrink-0 rounded-full"
                      :class="tag.is_owner ? 'bg-[#F5C542]' : 'bg-[var(--celeste-light)]'"
                    />
                    <span class="truncate font-condensed text-base font-bold uppercase tracking-normal text-[var(--ink)]">
                      {{ tag.name }}
                    </span>
                    <span
                      v-if="tag.is_owner"
                      class="shrink-0 font-mono text-[10px] uppercase tracking-wider text-[#F5C542]"
                    >
                      SUA
                    </span>
                  </div>
                  <p v-if="tag.comment" class="mt-0.5 line-clamp-1 text-xs italic text-[var(--ink-muted)]">
                    “{{ tag.comment }}”
                  </p>
                </div>
                <span class="shrink-0 rounded-sm border border-[var(--line)] bg-[var(--surface)] px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-accent">
                  [ {{ tag.sector.replace(/^SETOR\s+/i, '') }} ]
                </span>
              </G3Button>
            </li>
          </ul>
        </div>
      </section>
    </G3Dialog>
  </Teleport>
</template>
