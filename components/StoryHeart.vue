<script setup lang="ts">
const props = defineProps<{ id: string }>()
const { data, refresh } = useEngagement()
const { showNotice } = useMegafotoState()
const passport = usePassport()
const metrics = useViewAnalytics()
const heart = computed(() => data.value.hearts[props.id])
const busy = ref(false)
async function toggleLike() {
  if (busy.value || !heart.value) return
  const action = heart.value.liked ? 'unreact' : 'react'
  busy.value = true
  try {
    const result = await $fetch<{ saved: boolean }>('/api/stories', {
      method: 'POST', body: { action, id: props.id }
    })
    if (result.saved && action === 'react') {
      metrics.reaction()
      if (!passport.summary.value.signedIn) {
        showNotice('Curtida salva nesta sessão. Entra no Passaporte para acumular teus likes.')
      }
    }
    await Promise.all([refresh(), passport.refreshPassport()])
  } catch { showNotice('Não conseguimos registrar a curtida. Tenta de novo.') }
  finally { busy.value = false }
}
</script>

<template>
  <G3Button v-if="heart" class="story-heart" type="button" :disabled="busy" :aria-pressed="heart.liked"
    :aria-label="(heart.liked ? 'Remover curtida' : 'Curtir história') + ' · ' + heart.count"
    @click.stop="toggleLike">
    <G3Icon name="heart" :class="{ 'fill-current': heart.liked }" />
    <span aria-live="polite">{{ heart.count }}</span>
  </G3Button>
</template>

<style scoped>
.story-heart > svg { color: #ff738f; }
.story-heart:disabled { opacity: 1; }
</style>
