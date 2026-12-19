<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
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
const { trackEvent } = useAnalytics()
const runtimeConfig = useRuntimeConfig()
const invitation = useInvitation()
const passport = usePassport()
const { data: engagement, refresh: refreshEngagement } = useEngagement()
const { targets } = useHunt()
const hearts = computed(() => engagement.value.hearts[props.tag.id]?.count || 0)
const badges = computed(() => {
  const ids = engagement.value.badges[props.tag.id]
  return ids ? targets.value.filter(t => ids.includes(t.id)) : []
})
const metrics = useViewAnalytics()
const storyBusy = ref(false)
const storyError = ref('')
async function changeStoryPermission() {
  const tag = props.tag
  if (!tag.is_owner || !tag.comment.trim() || storyBusy.value) return
  const action = tag.story ? 'withdraw' : 'offer'
  storyBusy.value = true
  storyError.value = ''
  try {
    await $fetch('/api/stories', { method: 'POST', body: { action, id: tag.id } })
    updateTag({ ...tag, story: action === 'offer' ? 'pending' : null })
    await refreshEngagement()
  } catch {
    storyError.value = 'Não conseguimos registrar tua escolha. Tenta novamente.'
  } finally {
    storyBusy.value = false
  }
}

const copiedLink = ref(false)
const manualCopy = ref(false)
const reportState = ref('')
async function reportTag() {
  reportState.value = 'Enviando…'
  try {
    await $fetch('/api/tags/' + props.tag.id + '/report', { method: 'POST' })
    reportState.value = 'Denúncia registrada'
    await refreshEngagement()
  } catch {
    reportState.value = 'Tentar denunciar novamente'
  }
}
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
  metrics.share('copy')
  if (!import.meta.client) return
  try {
    await navigator.clipboard.writeText(getTagDeepLink())
    manualCopy.value = false
    copiedLink.value = true
    if (copiedTimer) clearTimeout(copiedTimer)
    copiedTimer = setTimeout(() => {
      copiedLink.value = false
    }, 2200)
    trackEvent('tag_link_copy', { tag_sector: props.tag.sector, is_owner: isOwner.value })
  } catch {
    manualCopy.value = true
  }
}

function shareTagWhatsApp(): void {
  metrics.share('whatsapp')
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

const cardStyle = computed(() => {
  const vw = props.viewportWidth || (import.meta.client ? window.innerWidth : 1280)
  const cardW = Math.min(340, vw - 24)

  if (vw < 640) {
    return {
      width: `${cardW}px`,
      left: `${(vw - cardW) / 2}px`,
      bottom: 'calc(12px + env(safe-area-inset-bottom))'
    }
  }

  let left = props.xPx + CARD_GAP
  if (left + cardW > vw - EDGE) left = props.xPx - CARD_GAP - cardW
  left = Math.min(vw - cardW - EDGE, Math.max(EDGE, left))

  return { width: `${cardW}px`, left: `${left}px`, '--anchor-y': `${props.yPx}px` }
})

watch(
  () => [props.isOpen, props.tag.id] as const,
  () => {
    isEditing.value = false
    confirmDelete.value = false
    actionError.value = null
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
  if (!cleanName || !cleanSector) {
    actionError.value = 'Preencha nome e setor.'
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
    class="group pointer-events-auto absolute p-3 focus:outline-none"
    :style="{ left: `${xPx}px`, top: `${yPx}px`, transform: 'translate(-50%, -50%)' }"
    @click.stop="emit('select', tag)"
  >
    <span v-if="hearts || badges.length" aria-hidden="true"
      class="pointer-events-none absolute bottom-[80%] left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-black/90 px-2 py-0.5 font-mono text-[11px] text-white shadow-lg">
      <template v-if="hearts"><G3Icon name="heart" class="h-3 w-3 fill-current text-rose-400" />{{ hearts }}</template>
      <template v-if="badges.length"><G3Icon name="trophy" class="h-3 w-3 text-[#F5C542]" />{{ badges.length }}</template>
    </span>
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
            : 'h-3.5 w-3.5 bg-gremio shadow-[0_0_0_2px_rgba(0,0,0,0.7),0_0_12px_3px_rgba(0,159,227,0.95)]'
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
            : 'bg-[var(--celeste-light)] shadow-[0_0_8px_2px_rgba(0,159,227,0.9)]'
        "
      />
    </div>

    <Teleport to="body">
      <article
        data-megafoto-overlay
        class="pointer-events-auto fixed z-50 g3-photo-card g3-sheet overflow-y-auto p-4 sm:p-5"
        :style="[cardStyle, { borderTop: isOwner ? '2px solid #F5C542' : '2px solid var(--celeste)' }]"
        @click.stop
      >
        <header class="mb-3 flex items-center gap-2 border-b border-[var(--line)] pb-2.5">
          <p v-if="isEditing" class="mr-auto font-mono text-[11px] uppercase tracking-wider text-accent">
            Editar sua marcação
          </p>
          <template v-else>
            <p
              v-if="isOwner"
              class="mr-auto min-w-0 font-mono text-[11px] font-medium uppercase tracking-widest text-[#F5C542]"
            >
              ● {{ resolvedTexts.ownerBadgeLabel }}
            </p>
            <div v-else class="mr-auto min-w-0 font-mono text-[11px] uppercase tracking-widest text-[var(--ink-muted)]">
              TORCEDOR {{ currentTagIdx >= 0 ? `#${currentTagIdx + 1}` : '' }}
            </div>

            <div v-if="hasMultipleTags" class="flex items-center">
              <G3Button
                variant="quiet"
                type="button"
                aria-label="Torcedor anterior"
                title="Torcedor anterior"
                class="flex h-11 w-11 items-center justify-center rounded-l-sm border border-[var(--line-strong)] bg-[var(--surface-raised)] font-mono text-sm text-[var(--ink)] transition-colors hover:z-10 hover:border-[var(--celeste-light)] hover:text-[var(--celeste-light)]"
                @click.stop="browseNeighborTag(-1)"
              >
                ‹
              </G3Button>
              <G3Button
                variant="quiet"
                type="button"
                aria-label="Próximo torcedor"
                title="Próximo torcedor"
                class="-ml-px flex h-11 w-11 items-center justify-center rounded-r-sm border border-[var(--line-strong)] bg-[var(--surface-raised)] font-mono text-sm text-[var(--ink)] transition-colors hover:z-10 hover:border-[var(--celeste-light)] hover:text-[var(--celeste-light)]"
                @click.stop="browseNeighborTag(1)"
              >
                ›
              </G3Button>
            </div>
          </template>
          <G3Button
            variant="quiet"
            type="button"
            aria-label="Fechar marcação"
            class="g3-close"
            @click.stop="emit('close')"
          >
            ×
          </G3Button>
        </header>

        <!-- Modo Edição (visível apenas para o autor) -->
        <form v-if="isOwner && isEditing" class="space-y-3" @submit.prevent="saveEdit">
          <G3Field class="block">
            <span class="mb-1 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
              <span>Nome</span>
              <span class="tabular-nums text-[var(--ink-dim)]">{{ editForm.name.length }}/80</span>
            </span>
            <input
              v-model="editForm.name"
              type="text"
              maxlength="80"
              required
              class="w-full px-3 py-1.5 font-condensed text-base font-bold uppercase tracking-wide text-[var(--ink)] sm:py-2 sm:text-lg"
            />
          </G3Field>

          <G3Field class="block">
            <span class="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">Setor</span>
            <select
              v-model="editForm.sector"
              class="w-full px-3 py-1.5 font-condensed text-sm font-bold uppercase tracking-wide text-accent sm:py-2 sm:text-base"
            >
              <option v-for="sec in editableSectors" :key="sec" :value="sec">{{ sec }}</option>
            </select>
          </G3Field>

          <G3Field class="block">
            <span class="mb-1 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
              <span>Recado</span>
              <span class="tabular-nums text-[var(--ink-dim)]">{{ editForm.comment.length }}/240</span>
            </span>
            <textarea
              v-model="editForm.comment"
              rows="2"
              maxlength="240"
              class="w-full resize-none px-3 py-1.5 text-sm italic text-[var(--ink)] sm:py-2 sm:text-base"
            />
          </G3Field>

          <p v-if="tag.story" class="g3-card-section px-3 py-2 text-xs text-[var(--ink-muted)]">
            Editar o recado remove a autorização atual em Histórias.
          </p>

          <p v-if="actionError" role="alert" class="font-mono text-[11px] uppercase text-[#ffabae]">
            {{ actionError }}
          </p>

          <div class="flex gap-2 pt-1">
            <G3Button
              variant="primary"
              type="submit"
              :loading="isSaving"
              class="flex-1"
            >
              {{ isSaving ? 'SALVANDO...' : 'SALVAR' }}
            </G3Button>
            <G3Button
              type="button"
              :disabled="isSaving"
              @click="cancelEditing"
            >
              CANCELAR
            </G3Button>
          </div>
        </form>

        <!-- Modo Visualização -->
        <template v-else>
          <!-- Zona 1: Identidade e Prova Social -->
          <div
            v-if="isJustCreated"
            role="status"
            class="mb-3 border-l-2 border-emerald-400 bg-emerald-950/45 px-2.5 py-1.5 font-mono text-[10px] leading-snug uppercase tracking-wider text-emerald-200"
          >
            ✓ Presença marcada! Gere seu pôster para os Stories.
          </div>

          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0 flex-1">
              <h3
                class="break-words font-condensed text-[28px] font-extrabold uppercase leading-[0.95] tracking-normal text-[var(--ink)] sm:text-[32px]"
              >
                {{ tag.name }}
              </h3>
              <p class="mt-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
                {{ tag.sector }}
              </p>
            </div>
            <StoryHeart v-if="engagement.hearts[tag.id]" :id="tag.id" class="shrink-0" />
          </div>

          <p
            v-if="tag.comment"
            class="mt-2.5 border-l-2 border-[var(--celeste)]/55 pl-2.5 text-sm italic leading-snug text-[var(--ink)]/90 sm:text-base"
          >
            “{{ tag.comment }}”
          </p>

          <div v-if="badges.length" class="mt-2.5 flex flex-wrap gap-1.5">
            <G3Badge
              v-for="badge in badges"
              :key="badge.id"
              class="g3-badge--compact inline-flex max-w-full items-center gap-1.5 rounded-sm uppercase"
            >
              <G3Icon name="trophy" class="h-3.5 w-3.5 shrink-0" />
              <span class="break-words">{{ badge.title || badge.clue }}</span>
            </G3Badge>
          </div>

          <!-- Zona 2: Compartilhar & Convidar -->
          <div class="mt-3.5 space-y-2 border-t border-[var(--line)] pt-3.5">
            <G3Button
              variant="primary"
              type="button"
              class="w-full"
              @click.stop="requestPoster"
            >
              {{ isJustCreated ? 'GERAR MEU PÔSTER AGORA' : resolvedTexts.shareButtonLabel }}
              <svg class="h-4 w-4" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path d="M4 12L12 4M12 4H5.5M12 4V10.5" stroke="currentColor" stroke-width="2" stroke-linecap="square" />
              </svg>
            </G3Button>

            <div class="grid grid-cols-2 gap-2">
              <G3Button
                type="button"
                class="g3-small-action w-full !border-emerald-400/35 !text-emerald-300"
                @click.stop="shareTagWhatsApp"
              >
                WHATSAPP
              </G3Button>
              <G3Button
                type="button"
                class="g3-small-action w-full"
                :class="copiedLink ? '!border-[var(--celeste)] !text-accent' : ''"
                @click.stop="copyTagLink"
              >
                {{ copiedLink ? 'LINK COPIADO ✓' : 'COPIAR LINK' }}
              </G3Button>
            </div>

            <input
              v-if="manualCopy"
              readonly
              aria-label="Link da marcação"
              class="w-full select-text px-2.5 py-2 font-mono text-xs text-[var(--ink)]"
              :value="getTagDeepLink()"
              @focus="($event.target as HTMLInputElement).select()"
            />

            <!-- <G3Button
              variant="quiet"
              type="button"
              class="flex min-h-11 w-full items-center justify-between gap-2 rounded-sm px-2.5 font-mono text-[11px] uppercase tracking-wider text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-raised)] hover:text-[var(--ink)]"
              @click="invitation.start"
            >
              <span class="inline-flex items-center gap-2">
                <G3Icon name="friend" class="h-4 w-4 text-accent" />
                <span>Encontrar um amigo</span>
              </span>
              <span aria-hidden="true" class="text-[var(--ink-dim)]">›</span>
            </G3Button>-->
          </div>

          <!-- Passaporte Tricolor: incentivo não-bloqueante ou confirmação automática -->
          <section
            v-if="isOwner && !passport.summary.value.signedIn"
            class="g3-card-section mt-3 space-y-2 border-[var(--celeste)]/45 bg-[var(--celeste)]/10 p-3"
          >
            <p class="font-mono text-[10px] uppercase tracking-wider text-accent">
              Passaporte não ativo
            </p>
            <p class="text-xs leading-relaxed text-[var(--ink-muted)]">
              Esta marcação está salva só neste navegador. Ativa ou entra no teu Passaporte para guardar este jogo, acumular badges e likes e editar de qualquer aparelho.
            </p>
            <G3Button
              type="button"
              variant="secondary"
              class="g3-small-action w-full"
              @click.stop="passport.requestOpenPassport()"
            >
              Entrar ou criar Passaporte
            </G3Button>
          </section>
          <p
            v-else-if="isOwner && passport.summary.value.signedIn && isJustCreated"
            role="status"
            class="mt-3 font-mono text-[10px] uppercase tracking-wider text-accent"
          >
            Carimbo salvo automaticamente no teu Passaporte ✓
          </p>

          <!-- Zona 3: Autorização Editorial (Histórias da Arquibancada) -->
          <section v-if="isOwner && tag.comment.trim()" class="g3-card-section mt-3 space-y-2 p-3">
            <div class="flex items-center justify-between gap-2">
              <h4 class="min-w-0 font-condensed text-sm font-extrabold uppercase tracking-wide text-[var(--ink)]">
                Histórias da arquibancada
              </h4>
              <span
                v-if="!tag.story"
                role="status"
                class="g3-status-pill shrink-0 text-[var(--ink-muted)]"
              >
                Privado
              </span>
              <span
                v-else-if="tag.story === 'pending'"
                role="status"
                class="g3-status-pill shrink-0 text-[#F5C542]"
              >
                Em revisão
              </span>
              <span
                v-else
                role="status"
                class="g3-status-pill shrink-0 text-emerald-300"
              >
                Publicação autorizada
              </span>
            </div>
            <p v-if="!tag.story" class="text-xs leading-relaxed text-[var(--ink-muted)]">
              Teu nome e recado podem aparecer em Histórias após a revisão.
            </p>
            <G3Button
              type="button"
              :variant="tag.story ? 'quiet' : 'secondary'"
              class="g3-small-action w-full uppercase"
              :class="
                tag.story
                  ? 'flex min-h-11 items-center justify-center rounded-sm border border-[var(--line)] bg-transparent text-[var(--ink-muted)] transition-colors hover:border-[#ffabae]/50 hover:text-[#ffabae]'
                  : '!border-[var(--celeste)]/70 !bg-[var(--celeste)]/10 !text-accent'
              "
              :loading="storyBusy"
              @click="changeStoryPermission"
            >
              {{ tag.story ? 'Retirar autorização' : 'Publicar meu recado' }}
            </G3Button>
            <p v-if="storyError" role="alert" class="text-xs text-[#ffabae]">{{ storyError }}</p>
          </section>

          <!-- Zona 4: Gerenciamento (Autor) ou Denúncia (Visitante) -->
          <div v-if="isOwner" class="mt-3 border-t border-[var(--line)] pt-2.5">
            <p v-if="actionError" role="alert" class="mb-2 font-mono text-[11px] uppercase text-[#ffabae]">
              {{ actionError }}
            </p>

            <div v-if="!confirmDelete" class="flex items-center justify-between gap-2">
              <span class="font-mono text-[10px] uppercase tracking-wider text-[var(--ink-dim)]">
                Gerenciar
              </span>
              <div class="flex items-center gap-2">
                <G3Button
                  variant="quiet"
                  type="button"
                  class="g3-small-action inline-flex items-center justify-center rounded-sm border border-[var(--line)] bg-transparent uppercase text-[var(--ink-muted)] transition-colors hover:border-[var(--line-strong)] hover:text-[var(--ink)]"
                  :disabled="storyBusy"
                  @click="startEditing"
                >
                  EDITAR
                </G3Button>
                <G3Button
                  variant="quiet"
                  type="button"
                  class="g3-small-action inline-flex items-center justify-center rounded-sm border border-transparent uppercase text-[#ffabae] transition-colors hover:border-[#ffabae]/40"
                  :disabled="storyBusy"
                  @click="confirmDelete = true"
                >
                  EXCLUIR
                </G3Button>
              </div>
            </div>

            <div v-else class="space-y-2 rounded-sm border border-[#ffabae]/45 bg-[#ffabae]/10 p-2.5">
              <p class="font-mono text-[11px] text-[var(--ink)]">
                Remover tua marcação desta foto?
              </p>
              <div class="flex items-center justify-end gap-2">
                <G3Button
                  type="button"
                  class="g3-small-action"
                  :disabled="isDeleting"
                  @click="confirmDelete = false"
                >
                  CANCELAR
                </G3Button>
                <G3Button
                  variant="danger"
                  type="button"
                  class="g3-small-action"
                  :loading="isDeleting"
                  @click="confirmRemove"
                >
                  {{ isDeleting ? 'EXCLUINDO...' : 'CONFIRMAR' }}
                </G3Button>
              </div>
            </div>
          </div>

          <div v-else class="mt-3 flex justify-end border-t border-[var(--line)] pt-2">
            <G3Button
              variant="quiet"
              type="button"
              class="min-h-11 px-2 font-mono text-[11px] uppercase tracking-wider text-[var(--ink-muted)] hover:text-[#ffabae]"
              :disabled="reportState === 'Enviando…' || reportState === 'Denúncia registrada'"
              @click="reportTag"
            >
              {{ reportState || 'Denunciar marcação' }}
            </G3Button>
          </div>
        </template>
      </article>
    </Teleport>
  </template>
</template>
