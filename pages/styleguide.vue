<script setup lang="ts">
const open = ref(false)
const drawerOpen = ref(false)
const pins = ref(true)
const variants = ['primary', 'secondary', 'quiet', 'danger'] as const
</script>

<template>
  <main class="h-dvh overflow-auto flex flex-col items-start gap-4 p-4 [&>*]:shrink-0">
    <G3Header class="w-full flex items-center justify-between px-3"><strong class="wordmark">GREMIO360</strong>Arena do Grêmio</G3Header>
    <h1 class="font-display text-4xl font-extrabold">Guia de componentes</h1>
    <G3Scoreboard class="flex"><div class="font-condensed text-4xl font-extrabold p-2">GRE 3 × 0 VIS</div><div class="p-3">90′</div></G3Scoreboard>
    <div v-for="variant in variants" :key="variant" class="flex flex-wrap gap-2">
      <G3Button :variant="variant" @click="open = true">Abrir painel</G3Button>
      <G3Button :variant="variant" loading>Salvando</G3Button>
      <G3Button :variant="variant" disabled>Indisponível</G3Button>
    </div>
    <G3Button @click="drawerOpen = true">Abrir drawer lateral</G3Button>
    <G3Toggle :aria-pressed="pins" @click="pins = !pins">Pins</G3Toggle>
    <G3ZoomControl class="flex gap-1">
      <G3Button aria-label="Ampliar">+</G3Button><G3Button aria-label="Reduzir">−</G3Button>
      <G3Button><G3Icon name="map" />Mapa</G3Button>
    </G3ZoomControl>
    <G3Field>Setor <select><option>Central</option></select></G3Field>
    <G3Field>Nome <input required placeholder="Teu nome"></G3Field>
    <G3LiveBadge>Ao vivo</G3LiveBadge>
    <dl><G3StatCounter><dt>Visitas</dt><dd>1.234</dd></G3StatCounter></dl>
    <G3HudReadout>Câmera [2.00X]</G3HudReadout>
    <G3Badge>Desafio Tricolor</G3Badge>
    <G3Notice role="alert" class="text-red-300">Sem conexão. Tenta novamente.</G3Notice>
    <G3Notice>Presença confirmada</G3Notice>
    <G3SectorNav class="flex items-center gap-3"><G3Button>Anterior</G3Button>Central<G3Button>Próximo</G3Button></G3SectorNav>
    <G3Dialog v-if="open" class="grid place-items-center" aria-label="Exemplo" @cancel.prevent="open = false">
      <section class="p-4"><G3Button @click="open = false">Fechar</G3Button></section>
    </G3Dialog>
    <G3Dialog v-if="drawerOpen" layout="drawer-left" aria-label="Exemplo de drawer" @cancel.prevent="drawerOpen = false" @click.self="drawerOpen = false">
      <section class="g3-drawer-panel flex w-full flex-col sm:w-[380px]" @click.stop>
        <div class="g3-drawer-handle mx-auto mt-2.5 mb-1 shrink-0" aria-hidden="true" />
        <header class="g3-drawer-header flex items-center justify-between gap-2 p-4">
          <h2 class="font-condensed text-2xl font-extrabold uppercase">Drawer lateral</h2>
          <G3Button variant="quiet" class="g3-close" aria-label="Fechar drawer" @click="drawerOpen = false">×</G3Button>
        </header>
        <div class="p-4 text-sm text-[var(--ink-muted)]">Exemplo de gaveta lateral no desktop e bottom sheet no celular.</div>
      </section>
    </G3Dialog>
  </main>
</template>
