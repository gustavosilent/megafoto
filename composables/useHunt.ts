import { panoramaRevision, playableChallenges } from '~/shared/navigation'
import { getGigapixelBridge } from './useMegafotoState'

export function provideHunt(metrics: ReturnType<typeof useViewAnalytics>, engagement: ReturnType<typeof provideEngagement>) {
  const { activeMatch, currentZoom, viewCenter, showNotice } = useMegafotoState()
  const passport = usePassport()
  const playing = ref(false)
  const revision = computed(() => activeMatch.value ? panoramaRevision(activeMatch.value) : '')
  const targets = computed(() => playableChallenges(activeMatch.value?.sectors ?? [], revision.value))
  const key = (id: string) => ['mf_hunt', activeMatch.value?.id, revision.value, id].join(':')
  const done = ref(new Set<string>())
  const unfinished = computed(() => targets.value.filter(t => !done.value.has(t.id)))
  // Legacy progress is private. A fresh correct guess is needed for a public badge.
  const unverified = computed(() => targets.value.filter(t =>
    done.value.has(t.id) && !engagement.data.value.earned.includes(t.id)))
  const remaining = computed(() => unfinished.value.length ? unfinished.value : unverified.value)
  const total = computed(() => targets.value.length)
  const count = computed(() => total.value - unfinished.value.length)
  const completed = computed(() => total.value > 0 && !unfinished.value.length)
  const selected = ref('')
  const target = computed(() => remaining.value.find(t => t.id === selected.value) ?? remaining.value[0] ?? targets.value[0])
  const pin = ref<{ x: number, y: number } | null>(null)
  const busy = ref(false)
  const feedback = ref('')
  watch(selected, () => {
    pin.value = null
    feedback.value = ''
  }, { flush: 'sync' })
  watch(() => engagement.data.value.earned, ids => {
    for (const id of ids) done.value.add(id)
  })
  let previous = { x: 0, y: 0, zoom: 1 }

  function restore() {
    playing.value = false
    selected.value = ''
    done.value = new Set()
    try {
      for (const t of targets.value) {
        if (localStorage.getItem(key(t.id)) === '1') done.value.add(t.id)
      }
    } catch { /* Optional storage. */ }
  }
  onMounted(() => watch(() => targets.value.map(t => key(t.id)).join('|'), restore, { immediate: true }))

  function start() {
    if (!target.value || !remaining.value.length || busy.value || playing.value) return
    selected.value = target.value.id
    previous = { ...viewCenter.value, zoom: currentZoom.value }
    playing.value = true
    metrics.huntStart()
  }
  function skip() {
    if (busy.value) return
    pin.value = null
    feedback.value = ''
    playing.value = false
    getGigapixelBridge()?.flyTo(previous.x, previous.y, previous.zoom)
  }
  function place(x: number, y: number) {
    if (!playing.value || busy.value) return
    pin.value = { x, y }
    feedback.value = ''
  }
  async function confirm() {
    const t = target.value
    const matchId = activeMatch.value?.id
    if (!playing.value || busy.value || !t || !pin.value || !matchId || engagement.data.value.earned.includes(t.id)) return
    busy.value = true
    try {
      const result = await $fetch<{ hit: boolean; passportLinked?: boolean }>('/api/challenge', {
        method: 'POST', body: { matchId, revision: revision.value, challengeId: t.id, ...pin.value }
      })
      if (matchId !== activeMatch.value?.id || t.id !== target.value?.id) return
      if (!result.hit) {
        feedback.value = t.hint
        return
      }
      playing.value = false
      pin.value = null
      done.value.add(t.id)
      selected.value = ''
      metrics.huntComplete()
      const baseMsg = completed.value ? 'Tu encontrou! Desafio Tricolor concluído.' : `Tu encontrou! ${count.value} de ${total.value} desafios.`
      const suffix = !passport.summary.value.signedIn ? ' Entra no Passaporte para salvar este badge na tua conta.' : ''
      showNotice(baseMsg + suffix)
      try { localStorage.setItem(key(t.id), '1') } catch { /* Keep in memory. */ }
      await Promise.all([engagement.refresh(), passport.refreshPassport()])
    } catch {
      feedback.value = 'Não conseguimos conferir. Tenta confirmar de novo.'
    } finally { busy.value = false }
  }
  const api = { playing, completed, target, targets, total, count, remaining, selected, start, skip, place,
    confirm, pin, feedback, busy, keyboardPin: () => place(viewCenter.value.x, viewCenter.value.y) }
  provide('megafoto-hunt', api)
  return api
}

export function useHunt() {
  return inject<ReturnType<typeof provideHunt>>('megafoto-hunt')!
}
