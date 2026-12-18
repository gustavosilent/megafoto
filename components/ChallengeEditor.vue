<script setup lang="ts">
import type { Challenge } from '~/types/megafoto'
import type { TileConfig } from '~/shared/tileSource'
import { panoramaRevision } from '~/shared/navigation'
import { isSafeMediaUrl } from '~/shared/defaults'

const props = defineProps<{ match: TileConfig }>()
const items = defineModel<Challenge[]>({ required: true })
const current = ref('')
const revision = computed(() => panoramaRevision({
  ...props.match, tilesBaseUrl: props.match.tilesBaseUrl.trim().replace(/\/+$/, '')
}))
const ready = computed(() => isSafeMediaUrl(props.match.tilesBaseUrl) && props.match.imageWidth > 0 &&
  props.match.imageHeight > 0 && props.match.tileSize > 0)
function add() {
  const id = crypto.randomUUID()
  items.value.push({ id, title: '', published: false, clue: '', hint: '', revision: 'pending',
    left: 0, right: 1, top: 0, bottom: 1 })
  current.value = id
}
function move(from: number, to: number) {
  const [item] = items.value.splice(from, 1)
  if (item) items.value.splice(to, 0, item)
}
function remove(index: number) {
  if (window.confirm('Remover este desafio ao salvar o jogo?')) items.value.splice(index, 1)
}
</script>

<template>
  <section class="broadcast-panel space-y-3" aria-label="Desafio Tricolor">
    <h3 class="font-condensed text-xl font-extrabold uppercase text-accent">Desafio Tricolor · {{ items.length }}/20</h3>
    <p class="text-sm text-white/75">Define uma pista e uma dica para cada alvo. Só aparecem os desafios publicados nesta versão da foto. Salva o jogo para aplicar.</p>
    <article v-for="(item, i) in items" :key="item.id" class="space-y-3 border-t border-white/20 pt-3">
      <div class="flex flex-wrap items-center gap-2">
        <strong class="mr-auto font-condensed text-lg uppercase">{{ i + 1 }} · {{ item.revision !== revision ? 'Marcar alvo' : item.published ? 'Publicado' : 'Rascunho' }}</strong>
        <G3Button type="button" :disabled="!i" @click="move(i, i-1)">Subir</G3Button>
        <G3Button type="button" :disabled="i === items.length-1" @click="move(i, i+1)">Descer</G3Button>
        <G3Button type="button" @click="remove(i)">Remover desafio</G3Button>
      </div>
      <div class="grid gap-3 text-sm sm:grid-cols-3">
        <label>Título<input v-model="item.title" maxlength="80" placeholder="A bandeira de 83" class="field" /></label>
        <label>Pista inicial<input v-model="item.clue" maxlength="160" required class="field" /></label>
        <label>Dica após erro<input v-model="item.hint" maxlength="160" required class="field" /></label>
      </div>
      <div class="flex flex-wrap items-center gap-3">
        <G3Button type="button" :disabled="!ready" @click="current = current === item.id ? '' : item.id">
          {{ current === item.id ? 'Fechar prévia' : 'Marcar e testar na foto' }}
        </G3Button>
        <label class="flex items-center gap-2 text-sm"><input v-model="item.published" type="checkbox" :disabled="item.revision !== revision && !item.published" /> Publicar desafio</label>
      </div>
      <p v-if="!ready" class="text-sm">Preenche o endereço e as dimensões da foto.</p>
      <p v-else-if="item.revision !== revision" class="text-sm text-[#F5C542]">Define os dois cantos do alvo nesta foto para publicar.</p>
      <ChallengePhoto v-if="ready && current === item.id" :key="revision + ':' + match.tileSize"
        :match="match" :revision="revision" :target="item" @draw="Object.assign(item, $event)" />
    </article>
    <G3Button variant="primary" type="button" :disabled="items.length >= 20" @click="add">Adicionar desafio</G3Button>
  </section>
</template>

<style scoped>
.field { @apply mt-1 block w-full rounded-sm border border-white/20 bg-black/50 p-3; }
</style>
