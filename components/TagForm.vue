<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { panoramaRevision, sectorAt } from '~/shared/navigation'
import { useAnalytics } from '~/composables/useAnalytics'
import { useMegafotoState } from '~/composables/useMegafotoState'
import type { CreateTagApiResponse } from '~/types/megafoto'

const props = defineProps<{
  xPx: number
  yPx: number
  viewportWidth: number
  viewportHeight: number
}>()

const {
  activeMatch,
  matchSectorLabels,
  resolvedTexts,
  pendingPoint,
  prependTag,
  setActiveTag,
  setPendingPoint,
  setJustCreatedTagId
} = useMegafotoState()
const { trackEvent } = useAnalytics()
const metrics = useViewAnalytics()
const passport = usePassport()
const invitation = useInvitation()
const { finding, claim, busy, link } = invitation

const isSubmitting = ref(false)
const errorMsg = ref<string | null>(null)
const autoFilledFromPassport = ref(false)

const form = reactive({
  name: '',
  sector: '',
  comment: ''
})

const adjusting = ref(false)
const manualSector = ref(false)
const copiedInvite = ref(false)
let inviteCopiedTimer: ReturnType<typeof setTimeout> | null = null

const COMMENT_SUGGESTIONS = ['Dá-lhe, Grêmio!', 'Minha primeira vez!', 'Vim de longe!']

async function copyInviteLink(): Promise<void> {
  if (!import.meta.client || !link.value) return
  try {
    await navigator.clipboard.writeText(link.value)
    copiedInvite.value = true
    if (inviteCopiedTimer) clearTimeout(inviteCopiedTimer)
    inviteCopiedTimer = setTimeout(() => {
      copiedInvite.value = false
    }, 2200)
  } catch {
    copiedInvite.value = false
  }
}

const cardStyle = computed(() => {
  const vw = props.viewportWidth || (import.meta.client ? window.innerWidth : 1280)
  const cardW = Math.min(340, vw - 24)

  if (vw < 640) {
    return { width: `${cardW}px`, left: `${(vw - cardW) / 2}px`, bottom: 'calc(12px + env(safe-area-inset-bottom))' }
  }

  let left = props.xPx + 40
  if (left + cardW > vw - 16) left = props.xPx - 40 - cardW
  left = Math.min(vw - cardW - 16, Math.max(16, left))
  return { width: `${cardW}px`, left: `${left}px`, '--anchor-y': `${props.yPx}px` }
})

watch(
  pendingPoint,
  (val) => {
    if (!val || !import.meta.client) return
    errorMsg.value = null
    if (!manualSector.value && activeMatch.value) {
      form.sector = sectorAt(activeMatch.value.sectors, val.x, val.y, panoramaRevision(activeMatch.value))
    }
    if (
      !form.name.trim() &&
      passport.summary.value.signedIn &&
      passport.summary.value.autoFillName &&
      passport.summary.value.displayName.trim()
    ) {
      form.name = passport.summary.value.displayName.trim()
      autoFilledFromPassport.value = true
    } else {
      autoFilledFromPassport.value = false
    }
    adjusting.value = false
  },
  { immediate: true }
)

async function handleSubmit(): Promise<void> {
  if (finding.value || isSubmitting.value || !pendingPoint.value || !activeMatch.value) return
  errorMsg.value = null

  const cleanName = form.name.trim()
  const cleanSector = form.sector.trim()
  const cleanComment = form.comment.trim()
  if (!cleanName || !cleanSector) {
    errorMsg.value = 'Preencha nome e setor.'
    return
  }

  isSubmitting.value = true
  try {
    const res = await $fetch<CreateTagApiResponse>('/api/tags/create', {
      method: 'POST',
      body: {
        matchId: activeMatch.value.id,
        invitation: claim.value || undefined,
        x: pendingPoint.value.x,
        y: pendingPoint.value.y,
        name: cleanName,
        sector: cleanSector,
        comment: cleanComment
      }
    })
    prependTag(res.tag)
    metrics.submit(res.tag.id)
    if (claim.value) metrics.referral()
    void passport.refreshPassport()
    form.name = ''
    form.comment = ''
    autoFilledFromPassport.value = false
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
    trackEvent('tag_create_error')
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
    <G3Button
      v-if="adjusting"
      type="button"
      class="pointer-events-auto absolute left-1/2 top-24 -translate-x-1/2 !border-[var(--celeste)] !bg-[var(--scrim)] px-4 py-2.5 font-mono text-xs uppercase tracking-wider text-[var(--ink)] shadow-2xl"
      @click="adjusting = false"
    >
      Toque em você na foto · Voltar
    </G3Button>
    <!-- Ponto escolhido -->
    <div
      class="absolute h-7 w-7"
      :style="{ left: `${xPx}px`, top: `${yPx}px`, transform: 'translate(-50%, -50%)' }"
    >
      <span class="absolute inset-0 animate-ping rounded-full border border-[var(--celeste-light)]/70" />
      <span class="absolute inset-0 rounded-full border border-white/85" />
      <span
        class="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--celeste-light)] shadow-[0_0_8px_2px_rgba(0,159,227,0.9)]"
      />
    </div>

    <Teleport to="body">
      <form
        v-show="!adjusting"
        data-megafoto-overlay
        class="pointer-events-auto fixed z-50 g3-photo-card g3-sheet overflow-y-auto p-4 sm:p-5"
        :style="[cardStyle, { borderTop: '2px solid var(--celeste-light)' }]"
        @submit.prevent="handleSubmit"
        @click.stop
      >
        <header class="mb-3 flex items-start justify-between gap-2 border-b border-[var(--line)] pb-3">
          <div v-if="finding" class="min-w-0">
            <p class="font-mono text-[10px] uppercase tracking-widest text-accent">
              CONVITE PRIVADO
            </p>
            <h3 class="mt-0.5 font-condensed text-2xl font-extrabold uppercase leading-tight text-[var(--ink)]">
              Encontrar um amigo
            </h3>
          </div>
          <div v-else class="min-w-0">
            <p class="font-mono text-[10px] uppercase tracking-widest text-[var(--ink-muted)]">
              {{ resolvedTexts.newTagEyebrow }}
            </p>
            <h3 class="mt-0.5 font-condensed text-[26px] font-extrabold uppercase leading-[0.98] tracking-normal text-[var(--ink)] sm:mt-1 sm:text-[32px]">
              {{ resolvedTexts.newTagTitle }}
            </h3>
          </div>
          <G3Button
            variant="quiet"
            type="button"
            :disabled="isSubmitting || busy"
            aria-label="Cancelar marcação"
            class="g3-close"
            @click="cancelForm"
          >
            ×
          </G3Button>
        </header>

        <div v-if="finding" class="space-y-3 text-sm">
          <p class="text-[var(--ink-muted)]">
            É aqui? Só quem tiver o link pode ver o convite. Ele vale por sete dias.
          </p>
          <template v-if="link">
            <div class="g3-card-section space-y-2.5 p-3">
              <input
                aria-label="Link do convite"
                class="w-full select-text px-2.5 py-2 font-mono text-xs text-[var(--ink)]"
                readonly
                :value="link"
                @focus="($event.target as HTMLInputElement).select()"
              />
              <div class="grid grid-cols-2 gap-2">
                <G3Button
                  type="button"
                  class="g3-small-action w-full"
                  :class="copiedInvite ? '!border-[var(--celeste)] !text-accent' : ''"
                  @click="copyInviteLink"
                >
                  {{ copiedInvite ? 'COPIADO ✓' : 'COPIAR LINK' }}
                </G3Button>
                <a
                  class="g3-action g3-small-action flex min-h-11 items-center justify-center rounded-sm border border-emerald-400/35 bg-[var(--surface-raised)] font-mono text-xs uppercase tracking-wider text-emerald-300 hover:border-emerald-300"
                  target="_blank"
                  rel="noopener noreferrer"
                  :href="'https://wa.me/?text=' + encodeURIComponent('Bah, acho que te achei na arquibancada! É tu? ' + link)"
                >
                  WhatsApp
                </a>
              </div>
            </div>
            <G3Button
              variant="danger"
              type="button"
              class="w-full"
              @click="invitation.close('revoke')"
            >
              Revogar convite
            </G3Button>
          </template>
          <div v-else class="space-y-2">
            <G3Button
              variant="primary"
              type="button"
              class="w-full"
              :loading="busy"
              @click="invitation.create"
            >
              Criar convite
            </G3Button>
            <G3Button
              variant="quiet"
              type="button"
              class="flex min-h-11 w-full items-center justify-center rounded-sm border border-[var(--line)] bg-[var(--bg)] px-3 font-mono text-xs uppercase tracking-wider text-[var(--ink-muted)] hover:border-[var(--line-strong)] hover:text-[var(--ink)]"
              @click="adjusting = true"
            >
              Ajustar posição
            </G3Button>
          </div>
        </div>
        <template v-else>
          <div class="space-y-2.5 sm:space-y-3">
            <G3Field class="block">
              <span class="mb-1 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
                <span>Nome ou apelido *</span>
                <span class="tabular-nums text-[var(--ink-dim)]">{{ form.name.length }}/80</span>
              </span>
              <input
                v-model="form.name"
                type="text"
                maxlength="80"
                required
                placeholder="SEU NOME"
                class="w-full px-3 py-1.5 font-condensed text-base font-bold uppercase tracking-wide text-[var(--ink)] placeholder-white/30 sm:py-2 sm:text-lg"
                @input="autoFilledFromPassport = false"
              />
              <span v-if="autoFilledFromPassport" class="mt-1 block font-mono text-[10px] text-accent">
                Preenchido automaticamente pelo teu Passaporte.
              </span>
            </G3Field>

            <G3Field class="block">
              <span class="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">Setor *</span>
              <select
                v-model="form.sector"
                required
                class="w-full px-3 py-1.5 font-condensed text-sm font-bold uppercase tracking-wide text-accent sm:py-2 sm:text-base"
                @change="manualSector = true"
              >
                <option disabled value="">Escolhe teu setor</option>
                <option v-for="sec in matchSectorLabels" :key="sec" :value="sec">{{ sec }}</option>
              </select>
            </G3Field>

            <G3Field class="block">
              <span class="mb-1 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
                <span>Recado (opcional)</span>
                <span class="tabular-nums text-[var(--ink-dim)]">{{ form.comment.length }}/240</span>
              </span>
              <textarea
                v-model="form.comment"
                rows="2"
                maxlength="240"
                placeholder="Deixe seu recado..."
                class="w-full resize-none px-3 py-1.5 text-sm italic text-[var(--ink)] placeholder-white/30 sm:py-2 sm:text-base"
              />
            </G3Field>

            <div class="flex flex-wrap gap-1.5" aria-label="Sugestões de recado">
              <G3Button
                v-for="suggestion in COMMENT_SUGGESTIONS"
                :key="suggestion"
                variant="quiet"
                type="button"
                class="min-h-9 rounded-sm border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1 font-sans text-xs text-[var(--ink-muted)] transition-colors hover:border-[var(--celeste-light)] hover:text-[var(--ink)]"
                @click="form.comment = suggestion"
              >
                {{ suggestion }}
              </G3Button>
            </div>
          </div>

          <p class="g3-card-section mt-3 px-3 py-2 text-xs leading-relaxed text-[var(--ink-muted)]">
            Teu nome, setor e recado vão aparecer na foto pública.
          </p>

          <p v-if="errorMsg" role="alert" class="mt-2.5 font-mono text-[11px] uppercase text-[#ffabae] sm:mt-3">
            {{ errorMsg }}
          </p>

          <div class="mt-3 space-y-2">
            <G3Button
              variant="primary"
              type="submit"
              :loading="isSubmitting"
              class="w-full"
            >
              {{ isSubmitting ? 'SALVANDO...' : resolvedTexts.newTagSubmit }}
              <svg v-if="!isSubmitting" class="h-4 w-4" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path d="M3 8.5L6.5 12L13 4.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </G3Button>
            <G3Button
              variant="quiet"
              type="button"
              :disabled="isSubmitting"
              class="flex min-h-11 w-full items-center justify-center rounded-sm border border-[var(--line)] bg-[var(--bg)] px-3 font-mono text-xs uppercase tracking-wider text-[var(--ink-muted)] transition-colors hover:border-[var(--line-strong)] hover:text-[var(--ink)]"
              @click="adjusting = true"
            >
              Ajustar posição
            </G3Button>
          </div>
        </template>
      </form>
    </Teleport>
  </div>
</template>
