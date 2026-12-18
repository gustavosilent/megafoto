GRÊMIO 360° é um visualizador gigapixel interativo da arquibancada: o torcedor navega pela foto do jogo, se encontra, marca a presença e gera um pôster compartilhável. A foto é a protagonista; a interface é um HUD discreto, em caixa-alta, que emoldura a imagem pelas bordas e deixa o centro livre.

## Conteúdo e voz

- Escreva a interface em CAIXA-ALTA, com rótulos curtos e técnicos de painel de transmissão: “CÂMERA”, “COORD.”, “PINS”, “FOCO”, “AO VIVO”.
- Ações começam com verbo no infinitivo; quando o torcedor age sobre si, use a primeira pessoa: “MARCAR MINHA PRESENÇA”, “BUSCAR TORCEDOR”.
- Valores, estados e setores vão entre colchetes com espaço interno: “[ 78' ]”, “[ SETOR CENTRAL ]”. Leituras compactas ficam sem espaço: “CÂMERA [1.00X]”.
- Separe itens do mesmo nível com “ • ”: “MANÉ GARRINCHA • COPA DO BRASIL 2026”.
- Placar com siglas de três letras e o sinal de multiplicação, nunca “x”: “GRE 1×2 PAL”. O nome do produto leva o grau: “360°”.
- Contadores no formato brasileiro (“1.708”, “208”); coordenadas mantêm ponto decimal e três casas, como leitura de instrumento (“0.500, 0.250”).
- Texto corrido (ajuda, compartilhamento, descrições) em frases normais e tom direto: “Encontre-se na foto, marque sua presença e gere seu pôster compartilhável.” Sem emoji, sem exclamação.

## Fundamentos visuais

**Cor.** Tudo acontece sobre `bg`. Painéis do HUD sobre a foto usam `scrim`, e sobre ele só entra texto `ink` ou `ink-muted`, nunca `ink-dim`. Folhas sólidas (busca, presença, pôster) usam `surface`; controles em repouso, `surface-raised`. `celeste` é o azul do Grêmio e marca apenas o que é principal ou ativo: o botão primário e a borda do item atual. Texto de destaque, hover e foco usam `celeste-light`. Rótulo sobre preenchimento celeste é sempre `on-celeste`, nunca branco. `live` aparece só no indicador AO VIVO, sempre junto da palavra.

**Tipografia.** Três famílias com papéis fixos. `display` (condensada, pesada): a marca em `wordmark`, o placar em `score`, botões em `cta`. `mono`: tudo que é leitura de instrumento — `hud` (câmera, coordenadas, chips, setores), `label` (linha do evento, rótulos de contador, AO VIVO), `stat` (valores de contador) e `clock` (minuto). `sans`: só texto corrido, em `body`. Leituras numéricas usam `font-variant-numeric: tabular-nums` para que contadores e coordenadas não “dancem”.

**Espaço e layout.** Grade de 4px, de `space-1` a `space-8`. O HUD se ancora nas bordas: `Header` no topo, `Scoreboard` e `LiveBadge` num canto, `ZoomControl` na lateral, ações (`Button`, `Toggle`) e leituras (`HudReadout`, `StatCounter`) embaixo, `SectorNav` na base. A página é tela cheia com `viewport-fit=cover`: some `env(safe-area-inset-*)` ao padding de tudo que encosta na borda.

**Forma.** Quinas vivas: `radius-0` em painéis, `radius-xs` em controles, `radius-full` só no ponto do AO VIVO. Bordas finas no lugar de sombras: `line` para divisórias, `line-strong` em bordas de controle. `shadow-hud` só no que flutua sobre a foto sem painel.

**Estados.** Ativo = borda `celeste` e texto `celeste-light` (preenchimento `celeste` no primário). Hover clareia a borda para `ink-muted`. Foco de teclado é `focus-ring`: 2px na cor de `bg` e 2px sólidos de `celeste-light`, legível em todas as superfícies. Desabilitado = 40% de opacidade.

**Alvos de toque.** Botões, zoom, setas e setores têm no mínimo `tap-target`; os chips PINS e FOCO têm `control-sm` de altura.

**Movimento.** Só o ponto do AO VIVO pulsa (opacidade, 1,6s). Transições de cor ficam em 150ms. Com `prefers-reduced-motion: reduce`, nada pulsa e nada desliza: ao trocar de setor, o visualizador vai direto ao destino.

## Iconografia

Não há biblioteca de ícones: os sinais são tipográficos, na `mono` — “‹ ›” para navegar entre setores, “+ −” para zoom (o menos é U+2212), “•” como separador, “×” no placar. Se um ícone for indispensável, use traço de 1,5px em `currentColor`, quinas retas, 20px, e registre o conjunto nesta seção.

## Marca e patrocinadores

A marca GRÊMIO 360° é tipográfica: escreva-a em `wordmark`, cor `ink`. O sistema não tem arquivo de logo. Os logos dos patrocinadores (Ducker, Lafenetre) entram no `Header` depois da marca, com 20px de altura, separados por “•”, sempre nos arquivos originais do patrocinador, sem redesenhar nem recolorir.

## Usando o sistema

Carregue `tokens.css` e `components/bundle.css` (que importa as fontes do Google Fonts). Os componentes são classes CSS com prefixo `g3-`, sem JavaScript: cada `components/<Comp>/README.md` diz o HTML esperado e o que você fornece.
