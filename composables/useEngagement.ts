interface Engagement {
  hearts: Record<string, { count: number, liked: boolean }>
  badges: Record<string, string[]>
  earned: string[]
}

export function provideEngagement() {
  const { activeMatch, tags, activeTag } = useMegafotoState()
  const data = shallowRef<Engagement>({ hearts: {}, badges: {}, earned: [] })
  let request = 0
  async function refresh() {
    const matchId = activeMatch.value?.id
    const seq = ++request
    if (!matchId) return
    try {
      const result = await $fetch<Engagement>('/api/engagement', { query: { matchId } })
      if (request === seq && activeMatch.value?.id === matchId) data.value = result
    } catch { /* The photo stays usable if the optional metadata is unavailable. */ }
  }
  onMounted(() => watch([
    () => activeMatch.value?.id, () => tags.value.find(t => t.is_owner)?.id,
    () => activeTag.value?.id
  ], refresh, { immediate: true }))
  const api = { data, refresh }
  provide('engagement', api)
  return api
}

export function useEngagement() {
  return inject<ReturnType<typeof provideEngagement>>('engagement')!
}
