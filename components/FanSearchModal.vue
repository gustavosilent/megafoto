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

function closeSearch(): void {
  setSearchOpen(false)
}
</script>

<template>
  <div
    v-if="isSearchOpen"
    class="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-3 backdrop-blur-md sm:p-4"
    @click="closeSearch"
  >
    <section
      class="flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-white/15 bg-[rgba(18,20,24,0.96)] font-ui shadow-2xl backdrop-blur-2xl"
      @click.stop
    >
      <!-- Header -->
      <div class="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3.5 sm:px-5">
        <div>
          <p class="font-mono text-[10px] uppercase tracking-widest text-[#009FE3]">
            TORCIDA NA FOTO • {{ tags.length }} MARCAÇÕES
          </p>
          <h3 class="font-condensed text-2xl font-extrabold uppercase leading-tight tracking-normal text-white">
            ENCONTRAR TORCEDOR
          </h3>
        </div>
        <button
          type="button"
          aria-label="Fechar busca"
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/5 text-lg text-white/70 transition-colors hover:bg-white/15 hover:text-white"
          @click="closeSearch"
        >
          ×
        </button>
      </div>

      <!-- Search input + Sector filter -->
      <div class="space-y-3 border-b border-white/10 px-4 py-3 sm:px-5">
        <div class="relative">
          <svg
            class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/45"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            aria-hidden="true"
          >
            <circle cx="9" cy="9" r="6" />
            <path d="M14 14l4 4" stroke-linecap="round" />
          </svg>
          <input
            ref="searchInputEl"
            v-model="query"
            type="search"
            placeholder="Buscar por nome ou recado..."
            class="w-full rounded-xl border border-white/15 bg-black/55 py-2.5 pl-9 pr-3 text-sm text-white placeholder-white/35 focus:border-[#009FE3] focus:outline-none"
          />
        </div>

        <!-- Compact Sector Leaderboard / Filter chips -->
        <div class="flex flex-wrap gap-1.5">
          <button
            type="button"
            class="rounded-lg border px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wider transition-colors"
            :class="
              selectedSector === 'ALL'
                ? 'border-[#009FE3] bg-[#009FE3] font-bold text-black'
                : 'border-white/15 bg-white/5 text-white/70 hover:text-white'
            "
            @click="selectedSector = 'ALL'"
          >
            TODOS ({{ tags.length }})
          </button>
          <button
            v-for="row in sectorLeaderboard"
            :key="row.sector"
            type="button"
            class="relative overflow-hidden rounded-lg border px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wider transition-colors"
            :class="
              selectedSector === row.sector
                ? 'border-[#009FE3] bg-[#009FE3] font-bold text-black'
                : 'border-white/15 bg-white/5 text-white/75 hover:border-white/30 hover:text-white'
            "
            @click="selectedSector = row.sector"
          >
            <span
              v-if="selectedSector !== row.sector && row.count > 0"
              class="pointer-events-none absolute inset-y-0 left-0 bg-[#009FE3]/15"
              :style="{ width: `${row.pct}%` }"
            />
            <span class="relative">{{ row.sector.replace(/^SETOR\s+/i, '') }} ({{ row.count }})</span>
          </button>
        </div>
      </div>

      <!-- Results list -->
      <div class="flex-1 overflow-y-auto px-3 py-2.5 sm:px-4">
        <div v-if="filteredTags.length === 0" class="py-8 text-center">
          <p class="font-mono text-xs uppercase tracking-wider text-white/55">
            Nenhum torcedor encontrado.
          </p>
          <button
            type="button"
            class="mt-3 rounded-lg bg-[#009FE3] px-4 py-2 font-condensed text-sm font-bold uppercase tracking-wide text-black transition-colors hover:bg-white"
            @click="startTaggingFromSearch"
          >
            MARCAR MINHA PRESENÇA
          </button>
        </div>

        <ul v-else class="space-y-1.5">
          <li v-for="tag in filteredTags" :key="tag.id">
            <button
              type="button"
              class="flex w-full items-start justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-left transition-colors hover:border-[#009FE3]/60 hover:bg-[#009FE3]/10"
              @click="selectFan(tag)"
            >
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-2">
                  <span
                    class="inline-block h-2 w-2 shrink-0 rounded-full"
                    :class="tag.is_owner ? 'bg-[#F5C542]' : 'bg-[#009FE3]'"
                  />
                  <span class="truncate font-condensed text-base font-bold uppercase tracking-normal text-white">
                    {{ tag.name }}
                  </span>
                </div>
                <p class="mt-0.5 line-clamp-1 text-xs italic text-white/65">
                  “{{ tag.comment }}”
                </p>
              </div>
              <span class="shrink-0 rounded border border-white/10 bg-black/40 px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider text-[#009FE3]">
                {{ tag.sector.replace(/^SETOR\s+/i, '') }}
              </span>
            </button>
          </li>
        </ul>
      </div>
    </section>
  </div>
</template>
