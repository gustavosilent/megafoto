<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { useAnalytics } from '~/composables/useAnalytics'
import { getGigapixelBridge, useMegafotoState } from '~/composables/useMegafotoState'
import { buildTagShareUrl } from '~/shared/growth'
import type { DeleteTagApiResponse, FanTag, UpdateTagApiResponse } from '~/types/megafoto'

const props = withDefaults(
  defineProps<{
    tag: FanTag
    xPx: number
    yPx: number
    isOpen: boolean
    showMarker?: boolean
    viewportWidth?: number
    viewportHeight?: number
  }>(),
  {
    showMarker: true
  }
)

const emit = defineEmits<{
  (e: 'select', tag: FanTag): void
  (e: 'close'): void
  (e: 'generate-poster', tag: FanTag): void
}>()

const {
  activeMatch,
  tags,
  matchSectorLabels,
  resolvedTexts,
  justCreatedTagId,
  updateTag,
  removeTag,
  setJustCreatedTagId
} = useMegafotoState()
const { $gsap } = useNuxtApp()
const { trackEvent } = useAnalytics()
const runtimeConfig = useRuntimeConfig()
const cardEl = ref<HTMLElement | null>(null)
const copiedLink = ref(false)
let copiedTimer: ReturnType<typeof setTimeout> | null = null

const isJustCreated = computed(() => justCreatedTagId.value === props.tag.id)
const currentTagIdx = computed(() => tags.value.findIndex((t) => t.id === props.tag.id))
const hasMultipleTags = computed(() => tags.value.length > 1)

function getTagDeepLink(): string {
  const configured = String(runtimeConfig.public.siteUrl || '').replace(/\/+$/, '')
  const base = configured || (import.meta.client ? window.location.origin : '')
  return buildTagShareUrl(base, activeMatch.value?.slug, activeMatch.value?.isFeatured, props.tag.id)
}

function browseNeighborTag(delta: number): void {
  if (!hasMultipleTags.value || currentTagIdx.value < 0) return
  const nextIdx = (currentTagIdx.value + delta + tags.value.length) % tags.value.length
  const next = tags.value[nextIdx]
  if (next) {
    getGigapixelBridge()?.focusTag(next, 'browse')
  }
}

async function copyTagLink(): Promise<void> {
  if (!import.meta.client) return
  try {
    await navigator.clipboard.writeText(getTagDeepLink())
    copiedLink.value = true
    if (copiedTimer) clearTimeout(copiedTimer)
    copiedTimer = setTimeout(() => {
      copiedLink.value = false
    }, 2200)
    trackEvent('tag_link_copy', { tag_sector: props.tag.sector, is_owner: isOwner.value })
  } catch {
    // ignore clipboard errors
  }
}

function shareTagWhatsApp(): void {
  if (!import.meta.client) return
  const texts = resolvedTexts.value
  const msg = `Olha essa marcação (${props.tag.name}) na ${texts.posterBrand} — ${texts.homeTeam} ${texts.homeScore} × ${texts.awayScore} ${texts.awayTeam}: ${getTagDeepLink()}`
  trackEvent('tag_whatsapp_share', { tag_sector: props.tag.sector, is_owner: isOwner.value })
  window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer')
}

const isEditing = ref(false)
const confirmDelete = ref(false)
const isSaving = ref(false)
const isDeleting = ref(false)
const actionError = ref<string | null>(null)

const editForm = reactive({
  name: '',
  sector: '',
  comment: ''
})

const editableSectors = computed(() => {
  const base = [...matchSectorLabels.value]
  if (props.tag.sector && !base.includes(props.tag.sector)) {
    base.unshift(props.tag.sector)
  }
  return base
})

const isOwner = computed(() => Boolean(props.tag.is_owner))

const CARD_GAP = 40
const EDGE = 16
const TOP_SAFE = 72
const BOTTOM_SAFE = 56

const cardStyle = computed(() => {
  const vw = props.viewportWidth || (import.meta.client ? window.innerWidth : 1280)
  const vh = props.viewportHeight || (import.meta.client ? window.innerHeight : 720)
  const cardW = Math.min(340, vw - 24)

  if (vw < 640) {
    return {
      width: `${cardW}px`,
      left: `${(vw - cardW) / 2}px`,
      bottom: '48px'
    }
  }

  let left = props.xPx + CARD_GAP
  if (left + cardW > vw - EDGE) left = props.xPx - CARD_GAP - cardW
  left = Math.min(vw - cardW - EDGE, Math.max(EDGE, left))

  const halfH = isEditing.value ? 205 : 165
  const top = Math.min(vh - BOTTOM_SAFE - halfH, Math.max(TOP_SAFE + halfH, props.yPx))

  return {
    width: `${cardW}px`,
    left: `${left}px`,
    top: `${top}px`,
    transform: 'translateY(-50%)'
  }
})

watch(
  () => [props.isOpen, props.tag.id] as const,
  async ([open]) => {
    isEditing.value = false
    confirmDelete.value = false
    actionError.value = null
    if (!open || !import.meta.client) return
    await nextTick()
    if (cardEl.value && $gsap) {
      const isMobile = window.innerWidth < 640
      $gsap.fromTo(
        cardEl.value,
        isMobile ? { opacity: 0, y: 18 } : { opacity: 0, x: -14 },
        isMobile
          ? { opacity: 1, y: 0, duration: 0.3, ease: 'expo.out' }
          : { opacity: 1, x: 0, duration: 0.35, ease: 'expo.out' }
      )
    }
  },
  { immediate: true }
)

function startEditing(): void {
  if (!isOwner.value) return
  editForm.name = props.tag.name
  editForm.sector = props.tag.sector || editableSectors.value[0] || ''
  editForm.comment = props.tag.comment
  actionError.value = null
  confirmDelete.value = false
  isEditing.value = true
  trackEvent('tag_edit_start', {
    tag_sector: props.tag.sector
  })
}

function cancelEditing(): void {
  isEditing.value = false
  actionError.value = null
}

async function saveEdit(): Promise<void> {
  if (!isOwner.value || isSaving.value) return
  actionError.value = null

  const cleanName = editForm.name.trim()
  const cleanSector = editForm.sector.trim()
  const cleanComment = editForm.comment.trim()
  if (!cleanName || !cleanSector || !cleanComment) {
    actionError.value = 'Preencha nome, setor e recado.'
    return
  }

  isSaving.value = true
  try {
    const res = await $fetch<UpdateTagApiResponse>(`/api/tags/${props.tag.id}`, {
      method: 'PATCH',
      body: { name: cleanName, sector: cleanSector, comment: cleanComment }
    })
    updateTag(res.tag)
    isEditing.value = false
    trackEvent('tag_edit_success', {
      tag_sector: cleanSector
    })
  } catch (err: unknown) {
    const apiErr = err as {
      data?: { message?: string; statusMessage?: string }
      statusMessage?: string
      message?: string
    }
    actionError.value =
      apiErr?.data?.message ||
      apiErr?.data?.statusMessage ||
      apiErr?.message ||
      'Erro ao atualizar marcação.'
  } finally {
    isSaving.value = false
  }
}

async function confirmRemove(): Promise<void> {
  if (!isOwner.value || isDeleting.value) return
  actionError.value = null
  isDeleting.value = true
  try {
    await $fetch<DeleteTagApiResponse>(`/api/tags/${props.tag.id}`, {
      method: 'DELETE'
    })
    removeTag(props.tag.id)
    trackEvent('tag_delete_success', {
      tag_sector: props.tag.sector
    })
    emit('close')
  } catch (err: unknown) {
    const apiErr = err as {
      data?: { message?: string; statusMessage?: string }
      statusMessage?: string
      message?: string
    }
    actionError.value =
      apiErr?.data?.message ||
      apiErr?.data?.statusMessage ||
      apiErr?.message ||
      'Erro ao excluir marcação.'
  } finally {
    isDeleting.value = false
  }
}
function requestPoster(): void {
  if (isJustCreated.value) {
    setJustCreatedTagId(null)
  }
  trackEvent('poster_open', {
    tag_sector: props.tag.sector,
    is_owner: isOwner.value
  })
  emit('generate-poster', props.tag)
}
</script>

<template>
  <!-- Estado fechado: marcador visível sobre a arquibancada -->
  <button
    v-if="showMarker !== false"
    type="button"
    data-megafoto-overlay
    :aria-label="`Abrir marcação de ${tag.name}`"
    class="group pointer-events-auto absolute -m-3 p-3 focus:outline-none"
    :style="{ left: `${xPx}px`, top: `${yPx}px`, transform: 'translate(-50%, -50%)' }"
    @click.stop="emit('select', tag)"
  >
    <span class="relative flex items-center justify-center">
      <span
        v-if="isOwner"
        class="pointer-events-none absolute h-7 w-7 animate-ping rounded-full bg-[#F5C542]/55"
      />
      <span
        class="block rounded-full border-2 border-white transition-transform duration-200 group-hover:scale-125"
        :class="
          isOwner
            ? 'h-4 w-4 bg-[#F5C542] shadow-[0_0_0_2px_rgba(0,0,0,0.85),0_0_18px_5px_rgba(245,197,66,0.95)]'
            : 'h-3.5 w-3.5 bg-[#009FE3] shadow-[0_0_0_2px_rgba(0,0,0,0.7),0_0_12px_3px_rgba(0,159,227,0.95)]'
        "
      />
    </span>
  </button>

  <!-- Estado aberto: anel de foco no marcador + card lateral/bottom-sheet -->
  <template v-if="isOpen">
    <div
      class="pointer-events-none absolute h-7 w-7"
      :style="{ left: `${xPx}px`, top: `${yPx}px`, transform: 'translate(-50%, -50%)' }"
    >
      <span
        class="absolute inset-0 rounded-full border"
        :class="isOwner ? 'border-[#F5C542]' : 'border-white/85'"
      />
      <span
        class="absolute left-1/2 top-[-4px] h-[7px] w-px -translate-x-1/2"
        :class="isOwner ? 'bg-[#F5C542]' : 'bg-white/85'"
      />
      <span
        class="absolute bottom-[-4px] left-1/2 h-[7px] w-px -translate-x-1/2"
        :class="isOwner ? 'bg-[#F5C542]' : 'bg-white/85'"
      />
      <span
        class="absolute left-[-4px] top-1/2 h-px w-[7px] -translate-y-1/2"
        :class="isOwner ? 'bg-[#F5C542]' : 'bg-white/85'"
      />
      <span
        class="absolute right-[-4px] top-1/2 h-px w-[7px] -translate-y-1/2"
        :class="isOwner ? 'bg-[#F5C542]' : 'bg-white/85'"
      />
      <span
        class="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
        :class="
          isOwner
            ? 'bg-[#F5C542] shadow-[0_0_10px_3px_rgba(245,197,66,0.95)]'
            : 'bg-[#33C6FF] shadow-[0_0_8px_2px_rgba(0,159,227,0.9)]'
        "
      />
    </div>

    <Teleport to="body">
      <article
        ref="cardEl"
        data-megafoto-overlay
        class="pointer-events-auto fixed z-50 max-h-[calc(100dvh-148px)] overflow-y-auto rounded-2xl border border-white/15 bg-black/55 bg-gradient-to-br from-white/[0.13] to-white/[0.03] p-4 shadow-2xl backdrop-blur-2xl sm:bg-black/40 sm:p-5"
        :style="cardStyle"
        @click.stop
      >
        <button
          type="button"
          aria-label="Fechar marcação"
          class="absolute right-2.5 top-2.5 flex h-9 w-9 items-center justify-center rounded-full text-lg text-white/60 transition-colors hover:bg-white/10 hover:text-white"
          @click.stop="emit('close')"
        >
          ×
        </button>

        <!-- Modo Edição (visível apenas para o autor) -->
        <form v-if="isOwner && isEditing" class="space-y-3" @submit.prevent="saveEdit">
          <p class="font-mono text-[10px] uppercase tracking-widest text-[#009FE3]">
            EDITAR SUA MARCAÇÃO
          </p>

          <label class="block">
            <span class="mb-1 block font-mono text-[10px] uppercase tracking-wider text-white/55">Nome</span>
            <input
              v-model="editForm.name"
              type="text"
              maxlength="80"
              required
              class="w-full rounded-lg border border-white/15 bg-black/45 px-3 py-1.5 font-condensed text-base font-bold uppercase tracking-wide text-white focus:border-[#009FE3] focus:outline-none sm:py-2 sm:text-lg"
            />
          </label>

          <label class="block">
            <span class="mb-1 block font-mono text-[10px] uppercase tracking-wider text-white/55">Setor</span>
            <select
              v-model="editForm.sector"
              class="w-full rounded-lg border border-white/15 bg-[#141518] px-3 py-1.5 font-condensed text-sm font-bold uppercase tracking-wide text-[#009FE3] focus:border-[#009FE3] focus:outline-none sm:py-2 sm:text-base"
            >
              <option v-for="sec in editableSectors" :key="sec" :value="sec">{{ sec }}</option>
            </select>
          </label>

          <label class="block">
            <span class="mb-1 block font-mono text-[10px] uppercase tracking-wider text-white/55">Recado</span>
            <textarea
              v-model="editForm.comment"
              rows="2"
              maxlength="240"
              required
              class="w-full resize-none rounded-lg border border-white/15 bg-black/45 px-3 py-1.5 text-sm italic text-white focus:border-[#009FE3] focus:outline-none sm:py-2 sm:text-base"
            />
          </label>

          <p v-if="actionError" class="font-mono text-[11px] uppercase text-red-300">
            {{ actionError }}
          </p>

          <div class="flex gap-2 pt-1">
            <button
              type="submit"
              :disabled="isSaving"
              class="flex-1 rounded-lg bg-[#009FE3] py-2.5 font-condensed text-base font-bold uppercase tracking-wide text-black transition-colors hover:bg-white disabled:opacity-50"
            >
              {{ isSaving ? 'SALVANDO...' : 'SALVAR' }}
            </button>
            <button
              type="button"
              class="rounded-lg border border-white/15 bg-white/5 px-3.5 py-2.5 font-mono text-[11px] uppercase text-white/80 transition-colors hover:bg-white/15 hover:text-white"
              @click="cancelEditing"
            >
              CANCELAR
            </button>
          </div>
        </form>

        <!-- Modo Visualização -->
        <template v-else>
          <div
            v-if="isJustCreated"
            class="mb-2.5 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3 py-2 font-mono text-[10px] uppercase tracking-wider text-emerald-200"
          >
            ✓ Presença marcada! Gere seu pôster para os Stories.
          </div>

          <div class="mb-1 flex items-center justify-between gap-2 pr-8">
            <p
              v-if="isOwner"
              class="font-mono text-[10px] uppercase tracking-widest text-[#F5C542]"
            >
              ● {{ resolvedTexts.ownerBadgeLabel }}
            </p>
            <div v-else class="font-mono text-[10px] uppercase tracking-widest text-white/45">
              TORCEDOR {{ currentTagIdx >= 0 ? `#${currentTagIdx + 1}` : '' }}
            </div>

            <div v-if="hasMultipleTags" class="flex items-center gap-1">
              <button
                type="button"
                aria-label="Torcedor anterior"
                title="Torcedor anterior"
                class="flex h-7 w-7 items-center justify-center rounded-md border border-white/15 bg-white/5 font-mono text-xs text-white/75 transition-colors hover:border-[#009FE3] hover:text-white"
                @click.stop="browseNeighborTag(-1)"
              >
                ‹
              </button>
              <button
                type="button"
                aria-label="Próximo torcedor"
                title="Próximo torcedor"
                class="flex h-7 w-7 items-center justify-center rounded-md border border-white/15 bg-white/5 font-mono text-xs text-white/75 transition-colors hover:border-[#009FE3] hover:text-white"
                @click.stop="browseNeighborTag(1)"
              >
                ›
              </button>
            </div>
          </div>

          <h3
            class="break-words pr-6 font-condensed text-[30px] font-extrabold uppercase leading-[0.98] tracking-normal text-[#F8F9FA] sm:text-[40px]"
          >
            {{ tag.name }}
          </h3>

          <p class="mt-2 font-condensed text-base font-bold uppercase tracking-wide text-[#009FE3] sm:mt-2.5 sm:text-xl">
            {{ tag.sector }}
          </p>

          <p class="mt-2 text-sm italic leading-snug text-white/80 sm:mt-2.5 sm:text-base">
            “{{ tag.comment }}”
          </p>

          <button
            type="button"
            class="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-[#009FE3] py-2.5 font-condensed text-base font-bold uppercase tracking-wide text-black transition-colors hover:bg-white sm:mt-4 sm:py-3 sm:text-lg"
            @click.stop="requestPoster"
          >
            {{ isJustCreated ? 'GERAR MEU PÔSTER AGORA' : resolvedTexts.shareButtonLabel }}
            <svg class="h-4 w-4" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M4 12L12 4M12 4H5.5M12 4V10.5" stroke="currentColor" stroke-width="2" stroke-linecap="square" />
            </svg>
          </button>

          <!-- Quick deep-link & WhatsApp share row -->
          <div class="mt-2 grid grid-cols-2 gap-2 font-mono text-[10px] uppercase tracking-wider">
            <button
              type="button"
              class="rounded-lg border border-emerald-400/30 bg-emerald-500/10 py-2 text-emerald-300 transition-colors hover:bg-emerald-500/20 hover:text-white"
              @click.stop="shareTagWhatsApp"
            >
              WHATSAPP
            </button>
            <button
              type="button"
              class="rounded-lg border border-white/15 bg-white/5 py-2 transition-colors"
              :class="
                copiedLink
                  ? 'border-[#009FE3] bg-[#009FE3]/20 text-[#33C6FF]'
                  : 'text-white/80 hover:bg-white/15 hover:text-white'
              "
              @click.stop="copyTagLink"
            >
              {{ copiedLink ? 'LINK COPIADO ✓' : 'COPIAR LINK' }}
            </button>
          </div>

          <!-- Ações exclusivas do autor da marcação -->
          <div v-if="isOwner" class="mt-3 border-t border-white/10 pt-3">
            <p v-if="actionError" class="mb-2 font-mono text-[11px] uppercase text-red-300">
              {{ actionError }}
            </p>

            <div v-if="!confirmDelete" class="grid grid-cols-2 gap-2">
              <button
                type="button"
                class="rounded-lg border border-white/15 bg-white/5 py-2 font-mono text-[11px] uppercase tracking-wider text-white/85 transition-colors hover:border-[#009FE3] hover:text-white"
                @click="startEditing"
              >
                EDITAR
              </button>
              <button
                type="button"
                class="rounded-lg border border-red-400/25 bg-red-500/10 py-2 font-mono text-[11px] uppercase tracking-wider text-red-300 transition-colors hover:bg-red-500/25 hover:text-white"
                @click="confirmDelete = true"
              >
                EXCLUIR
              </button>
            </div>

            <div v-else class="grid grid-cols-2 gap-2">
              <button
                type="button"
                :disabled="isDeleting"
                class="rounded-lg bg-red-500 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-white transition-colors hover:bg-red-400 disabled:opacity-50"
                @click="confirmRemove"
              >
                {{ isDeleting ? 'EXCLUINDO...' : 'CONFIRMAR' }}
              </button>
              <button
                type="button"
                class="rounded-lg border border-white/15 bg-white/5 py-2 font-mono text-[11px] uppercase tracking-wider text-white/80 transition-colors hover:bg-white/15"
                @click="confirmDelete = false"
              >
                CANCELAR
              </button>
            </div>
          </div>
        </template>
      </article>
    </Teleport>
  </template>
</template>
