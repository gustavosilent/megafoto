# Header

Faixa superior do HUD com a marca GRÊMIO 360°, os logos dos patrocinadores e a linha do evento.

**Você fornece:** os logos dos patrocinadores como `<img>` com `alt` (arquivo original, 20px de altura) dentro de `.g3-sponsor`, e a linha do evento no formato “ESTÁDIO • COMPETIÇÃO ANO”. No preview, `.g3-sponsor--slot` só marca o lugar do logo.

**Use** uma vez por tela, colado no topo; o padding superior já soma `env(safe-area-inset-top)`.

- Faça: manter a ordem marca • patrocinador • patrocinador.
- Faça: escrever a marca em `.g3-wordmark`, nunca como imagem.
- Não faça: colocar placar, ações ou AO VIVO dentro do cabeçalho.
- Não faça: recolorir, recortar ou redesenhar logos de patrocinador.

```html
<header class="g3-header">
  <div class="g3-header__row">
    <span class="g3-wordmark">GRÊMIO 360°</span>
    <span class="g3-sep" aria-hidden="true">•</span>
    <a class="g3-sponsor" href="…"><img src="ducker-logo.png" alt="Ducker"></a>
  </div>
  <p class="g3-event">MANÉ GARRINCHA • COPA DO BRASIL 2026</p>
</header>
```
