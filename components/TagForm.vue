<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { useAnalytics } from '~/composables/useAnalytics'
import { useMegafotoState } from '~/composables/useMegafotoState'
import { inferSectorForPoint } from '~/shared/growth'
import type { CreateTagApiResponse } from '~/types/megafoto'

const props = defineProps<{
  xPx: number
  yPx: number
  viewportWidth: number
  viewportHeight: number
}>()

const {
  activeMatch,
  matchSectors,
  matchSectorLabels,
  resolvedTexts,
  pendingPoint,
  prependTag,
  setActiveTag,
  setPendingPoint,
  setJustCreatedTagId
} = useMegafotoState()
const { $gsap } = useNuxtApp()
const { trackEvent } = useAnalytics()

const cardEl = ref<HTMLElement | null>(null)
const isSubmitting = ref(false)
const errorMsg = ref<string | null>(null)

const form = reactive({
  name: '',
  sector: matchSectorLabels.value[0] ?? 'SETOR CENTRAL',
  comment: ''
})

watch(
  matchSectorLabels,
  (labels) => {
    if (labels.length && !labels.includes(form.sector)) {
      form.sector = labels[0]!
    }
  },
  { immediate: true }
)

const cardStyle = computed(() => {
  const vw = props.viewportWidth || (import.meta.client ? window.innerWidth : 1280)
  const vh = props.viewportHeight || (import.meta.client ? window.innerHeight : 720)
  const cardW = Math.min(340, vw - 24)

  if (vw < 640) {
    return { width: `${cardW}px`, left: `${(vw - cardW) / 2}px`, bottom: '48px' }
  }

  let left = props.xPx + 40
  if (left + cardW > vw - 16) left = props.xPx - 40 - cardW
  left = Math.min(vw - cardW - 16, Math.max(16, left))
  const halfH = 200
  const top = Math.min(vh - 56 - halfH, Math.max(72 + halfH, props.yPx))

  return { width: `${cardW}px`, left: `${left}px`, top: `${top}px`, transform: 'translateY(-50%)' }
})

watch(
  pendingPoint,
  async (val) => {
    if (!val || !import.meta.client) return
    errorMsg.value = null
    const inferred = inferSectorForPoint(
      val.x,
      matchSectors.value,
      activeMatch.value?.wrapHorizontal ?? true
    )
    if (inferred && matchSectorLabels.value.includes(inferred.label)) {
      form.sector = inferred.label
    }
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

async function handleSubmit(): Promise<void> {
  if (isSubmitting.value || !pendingPoint.value || !activeMatch.value) return
  errorMsg.value = null

  const cleanName = form.name.trim()
  const cleanSector = form.sector.trim()
  const cleanComment = form.comment.trim()
  if (!cleanName || !cleanSector || !cleanComment) {
    errorMsg.value = 'Preencha nome, setor e recado.'
    return
  }

  isSubmitting.value = true
  try {
    const res = await $fetch<CreateTagApiResponse>('/api/tags/create', {
      method: 'POST',
      body: {
        matchId: activeMatch.value.id,
        x: pendingPoint.value.x,
        y: pendingPoint.value.y,
        name: cleanName,
        sector: cleanSector,
        comment: cleanComment
      }
    })
    prependTag(res.tag)
    trackEvent('tag_create_success', {
      tag_sector: cleanSector,
      coord_x: Number(pendingPoint.value.x.toFixed(3)),
      coord_y: Number(pendingPoint.value.y.toFixed(3))
    })
    form.name = ''
    form.comment = ''
    setPendingPoint(null)
    setJustCreatedTagId(res.tag.id)
    setActiveTag(res.tag)
  } catch (err: unknown) {
    const apiErr = err as {
      data?: { message?: string; statusMessage?: string }
      statusMessage?: string
      message?: string
    }
    errorMsg.value =
      apiErr?.data?.message ||
      apiErr?.data?.statusMessage ||
      apiErr?.message ||
      'Não foi possível salvar a marcação.'
    trackEvent('tag_create_error', {
      error_reason: errorMsg.value
    })
  } finally {
    isSubmitting.value = false
  }
}
function cancelForm(): void {
  trackEvent('tag_form_cancel')
  setPendingPoint(null)
}
</script>

<template>
  <div v-if="pendingPoint" class="pointer-events-none absolute inset-0 z-40">
    <!-- Ponto escolhido -->
    <div
      class="absolute h-7 w-7"
      :style="{ left: `${xPx}px`, top: `${yPx}px`, transform: 'translate(-50%, -50%)' }"
    >
      <span class="absolute inset-0 animate-ping rounded-full border border-[#33C6FF]/70" />
      <span class="absolute inset-0 rounded-full border border-white/85" />
      <span
        class="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#33C6FF] shadow-[0_0_8px_2px_rgba(0,159,227,0.9)]"
      />
    </div>

    <Teleport to="body">
      <form
        ref="cardEl"
        data-megafoto-overlay
        class="pointer-events-auto fixed z-50 max-h-[calc(100dvh-148px)] overflow-y-auto rounded-2xl border border-white/15 bg-black/55 bg-gradient-to-br from-white/[0.13] to-white/[0.03] p-4 shadow-2xl backdrop-blur-2xl sm:p-5"
        :style="cardStyle"
        @submit.prevent="handleSubmit"
        @click.stop
      >
        <button
          type="button"
          aria-label="Cancelar marcação"
          class="absolute right-2.5 top-2.5 flex h-9 w-9 items-center justify-center rounded-full text-lg text-white/60 transition-colors hover:bg-white/10 hover:text-white"
          @click="cancelForm"
        >
          ×
        </button>

        <p class="font-mono text-[10px] uppercase tracking-widest text-white/55">
          {{ resolvedTexts.newTagEyebrow }}
        </p>
        <h3 class="mt-0.5 pr-8 font-condensed text-[28px] font-extrabold uppercase leading-[0.98] tracking-normal text-[#F8F9FA] sm:mt-1 sm:text-[34px]">
          {{ resolvedTexts.newTagTitle }}
        </h3>

        <div class="mt-3 space-y-2.5 sm:mt-4 sm:space-y-3">
          <label class="block">
            <span class="mb-1 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-white/55">
              <span>Nome *</span>
              <span class="tabular-nums text-white/35">{{ form.name.length }}/80</span>
            </span>
            <input
              v-model="form.name"
              type="text"
              maxlength="80"
              required
              placeholder="SEU NOME"
              class="w-full rounded-lg border border-white/15 bg-black/45 px-3 py-1.5 font-condensed text-base font-bold uppercase tracking-wide text-white placeholder-white/25 focus:border-[#009FE3] focus:outline-none sm:py-2 sm:text-lg"
            />
          </label>

          <label class="block">
            <span class="mb-1 block font-mono text-[10px] uppercase tracking-wider text-white/55">Setor *</span>
            <select
              v-model="form.sector"
              class="w-full rounded-lg border border-white/15 bg-[#141518] px-3 py-1.5 font-condensed text-sm font-bold uppercase tracking-wide text-[#009FE3] focus:border-[#009FE3] focus:outline-none sm:py-2 sm:text-base"
            >
              <option v-for="sec in matchSectorLabels" :key="sec" :value="sec">{{ sec }}</option>
            </select>
          </label>

          <label class="block">
            <span class="mb-1 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-white/55">
              <span>Recado *</span>
              <span class="tabular-nums text-white/35">{{ form.comment.length }}/240</span>
            </span>
            <textarea
              v-model="form.comment"
              rows="2"
              maxlength="240"
              required
              placeholder="Deixe seu recado..."
              class="w-full resize-none rounded-lg border border-white/15 bg-black/45 px-3 py-1.5 text-sm italic text-white placeholder-white/25 focus:border-[#009FE3] focus:outline-none sm:py-2 sm:text-base"
            />
          </label>
        </div>

        <p v-if="errorMsg" class="mt-2.5 font-mono text-[11px] uppercase text-red-300 sm:mt-3">{{ errorMsg }}</p>

        <button
          type="submit"
          :disabled="isSubmitting"
          class="mt-3.5 flex w-full items-center justify-center gap-2 rounded-lg bg-[#009FE3] py-2.5 font-condensed text-base font-bold uppercase tracking-wide text-black transition-colors hover:bg-white disabled:opacity-50 sm:mt-4 sm:py-3 sm:text-lg"
        >
          {{ isSubmitting ? 'SALVANDO...' : resolvedTexts.newTagSubmit }}
          <svg v-if="!isSubmitting" class="h-4 w-4" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M3 8.5L6.5 12L13 4.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>
      </form>
    </Teleport>
  </div>
</template>
