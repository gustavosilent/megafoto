import { inject, provide, ref, watch, type InjectionKey } from 'vue'
import { getGigapixelBridge, useMegafotoState } from './useMegafotoState'

const key: InjectionKey<ReturnType<typeof provideInvitation>> = Symbol()

export function provideInvitation() {
  const { activeMatch, pendingPoint, isPlacementMode, setPendingPoint, setPlacementMode, showNotice } = useMegafotoState()
  const finding = ref(false)
  const claim = ref('')
  const link = ref('')
  const incoming = ref<{ x: number, y: number } | null>(null)
  const blocked = ref<'sender' | 'existing' | 'closed' | 'offline' | null>(null)
  const busy = ref(false)
  let secret = ''

  function start() {
    blocked.value = null
    finding.value = true
    claim.value = ''
    link.value = ''
    incoming.value = null
    setPlacementMode(true)
  }

  watch([pendingPoint, isPlacementMode], ([point, placing]) => {
    if (!point && !placing) {
      finding.value = false
      claim.value = ''
      link.value = ''
    }
  })

  async function create() {
    const match = activeMatch.value
    const point = pendingPoint.value
    if (!match || !point || busy.value) return
    busy.value = true
    try {
      const { token } = await $fetch<{ token: string }>('/api/invitations', {
        method: 'POST', body: { action: 'create', matchId: match.id, x: point.x, y: point.y }
      })
      if (point !== pendingPoint.value) return
      secret = token
      link.value = location.origin + '/' + encodeURIComponent(match.slug) + '?invite=1#' + token
    } catch { showNotice('Não conseguimos criar o convite. Tenta de novo.') }
    finally { busy.value = false }
  }

  async function resolve() {
    blocked.value = null
    secret = location.hash.slice(1)
    if (!/^[a-f0-9]{64}$/.test(secret)) return
    try {
      const result = await $fetch<{ reason: 'sender' | 'existing' } | { matchId: string, x: number, y: number }>('/api/invitations', {
        method: 'POST', body: { action: 'resolve', token: secret }
      })
      if ('reason' in result) {
        blocked.value = result.reason
        return
      }
      if (result.matchId !== activeMatch.value?.id) {
        blocked.value = 'closed'
        return
      }
      incoming.value = result
      getGigapixelBridge()?.flyTo(result.x, result.y, 5)
    } catch (error) {
      blocked.value = (error as { statusCode?: number }).statusCode === 410 ? 'closed' : 'offline'
    }
  }

  function accept() {
    if (!incoming.value) return
    claim.value = secret
    setPendingPoint({ x: incoming.value.x, y: incoming.value.y, xPx: 0, yPx: 0 })
    incoming.value = null
  }

  async function close(action: 'decline' | 'revoke' | 'report') {
    try {
      await $fetch('/api/invitations', { method: 'POST', body: { action, token: secret } })
      incoming.value = null
      if (action === 'revoke') setPendingPoint(null)
      showNotice(action === 'report' ? 'Denúncia registrada.' : 'Convite encerrado.')
    } catch { showNotice('Não conseguimos encerrar o convite.') }
  }
  const api = { blocked, finding, claim, incoming, link, busy, start, create, resolve, accept, close }
  provide(key, api)
  return api
}

export function useInvitation() {
  return inject(key)!
}
