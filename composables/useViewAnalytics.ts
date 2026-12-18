import { inject, provide, ref, watch, type InjectionKey, type Ref } from 'vue'
import { createViewAnalytics } from '~/shared/viewAnalytics'

const key: InjectionKey<ReturnType<typeof createViewAnalytics> & { tileReady: Ref<boolean> }> = Symbol()

export function provideViewAnalytics(matchId: string, splashDone: Ref<boolean>) {
  const route = useRoute()
  const tileReady = ref(false)
  const metrics = createViewAnalytics(
    matchId, route.query.invite ? 'invitation' : route.query.tag ? 'tag' : 'direct',
    import.meta.client && window.innerWidth < 768 ? 'mobile' : 'desktop',
    detail => window.dispatchEvent(new CustomEvent('megafoto:metric', { detail }))
  )
  watch([tileReady, splashDone], ([tile, controls]) => {
    if (tile && controls) metrics.ready()
  })
  provide(key, { ...metrics, tileReady })
  return { ...metrics, tileReady }
}

export function useViewAnalytics() {
  return inject(key)!
}
