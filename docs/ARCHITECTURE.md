# Arquitetura Técnica — Megafoto (Panorama Cilíndrico POC)

## 1. Visão Geral, Design System Brutalista e Stack

O **Megafoto (GRÊMIO Arena Edition)** é uma aplicação web **mobile-first** com estética **brutalista esportiva** de transmissão ao vivo para navegação em **panoramas cilíndricos gigapixel** de estádios. Diferente de esferas 360° completas, a foto fonte é um **panorama cilíndrico horizontal contínuo** sem teto extremo nem chão. O visualizador cria a ilusão de um cilindro infinito no eixo X (`wrapHorizontal: true`) enquanto trava estritamente os limites verticais na altura real da fotografia.

- **Design System Esportivo**: Dark Mode nativo (`#050505` fundo, `#F8F9FA` texto primário, `#009FE3` azul saturado Grêmio), tipografia geométrica `Archivo Black` + `Inter` em `uppercase` com `tracking-tighter`, cantos retos (`rounded-none`) e abertura cinética onde `"GRÊMIO"` ocupa ~80% da altura da tela sobre a foto desfocada antes de deslizar para o topo esquerdo após 2 segundos.

| Camada | Tecnologia | Papel na Arquitetura |
| --- | --- | --- |
| **Frontend / SSR** | Nuxt 3, Vue 3 (`<script setup>`), TypeScript estrito | SSR seguro, hidratação e camada declarativa de UI |
| **Estilização** | Tailwind CSS + tokens fluidos com `clamp()` | Design responsivo mobile-first e cartões *Glassmorphism* |
| **Engine Cilíndrica** | **OpenSeadragon (OSD)** carregado dinamicamente | Streaming de tiles XYZ, `wrapHorizontal: true` e trava vertical |
| **Backend API** | Nuxt Nitro (`server/api/**`) + Zod | Endpoints REST validados com fallback automático em memória |
| **Banco de Dados** | Neon (Postgres serverless) + Drizzle ORM | Persistência relacional com consultas espaciais |
| **Pipeline de Tiles** | Python 3 + Pillow (`scripts/generate_tiles.py`) | Fatiamento plano XYZ (`256×256`) em `/tiles/{z}/{x}/{y}.jpg` |

---

## 2. Fluxo de Geração de XYZ Tiles (Python + Pillow)

Como o OpenSeadragon realiza o *wrapping* horizontal diretamente na camada de renderização (`wrapHorizontal: true`), o pipeline offline não precisa de projeções esféricas ou cubemaps. O script [`scripts/generate_tiles.py`](../scripts/generate_tiles.py) fatia `public/sala.jpg` (como a imagem de `16384×6256` px, detectada automaticamente em `nuxt.config.ts`) em uma pirâmide XYZ plana padrão de **256 × 256 px**:

1. Calcula `max_zoom = ceil(log2(max(W, H) / 256))` (para `16384×6256`, `max_zoom = 6`, gerando `2171` tiles).
2. Para cada `z ∈ [0, max_zoom]`, redimensiona com `Image.Resampling.LANCZOS` em escala `1 / 2^(max_zoom - z)`.
3. Recorta cada tile `(x, y)` preservando o tamanho exato nas bordas (sem preenchimento preto artificial), evitando faixas pretas na emenda quando o OSD repete o panorama horizontalmente.
4. No frontend ([`composables/useGigapixelViewer.ts`](../composables/useGigapixelViewer.ts)), o `TileSource` customizado do OSD mapeia `level ∈ [osdMinLevel, osdMaxLevel]` → `z = level - osdMinLevel` e aplica módulo positivo em `x` (`((x % cols) + cols) % cols`).

---

## 3. Modelo de Banco de Dados (Drizzle ORM + Neon Postgres)

O schema em [`server/database/schema.ts`](../server/database/schema.ts) define `users`, `tags` e `sponsors` utilizando chaves primárias `BIGINT IDENTITY`, coordenadas normalizadas `[0..1]`, índice de chave estrangeira `tags_user_id_idx` e índice parcial espacial `tags_approved_coords_idx` (`WHERE status = 'approved'`).

```mermaid
erDiagram
    USERS ||--o{ TAGS : "cria"
    USERS {
        bigint id PK "GENERATED ALWAYS AS IDENTITY"
        text email UK "UNIQUE"
        text name
        text avatar_url
        auth_provider provider "google | instagram | apple | guest"
        timestamptz created_at
    }
    TAGS {
        bigint id PK "GENERATED ALWAYS AS IDENTITY"
        bigint user_id FK "REFERENCES users(id) ON DELETE CASCADE"
        double_precision x_coord "Normalizado [0..1)"
        double_precision y_coord "Normalizado [0..1]"
        integer zoom_level
        text location
        text comment
        tag_status status "pending | approved | rejected"
        timestamptz created_at
    }
    SPONSORS {
        bigint id PK "GENERATED ALWAYS AS IDENTITY"
        text name
        text logo_url
        double_precision coordinate_x "Normalizado [0..1)"
        double_precision coordinate_y "Normalizado [0..1]"
        sponsor_placement placement_type "pin | banner | card_watermark | stage_spotlight"
    }
```

---

## 4. Navegação Cilíndrica, DOM Culling e Posições Fantasma

### 4.1 Loop Horizontal + Trava Vertical no OpenSeadragon

- **Loop Cilíndrico Contínuo**: `wrapHorizontal: true` e `wrapVertical: false` permitem arrastar infinitamente para esquerda ou direita sem emendas nem paradas.
- **Trava Vertical Estrita**: `visibilityRatio: 1.0`, `constrainDuringPan: true` e `homeFillsViewer: true` combinados ao cálculo dinâmico `minZoomLevel = containerAspect / imageAspect` nos eventos `open` e `resize` impedem que o usuário arraste o panorama para além do topo (`y = 0`) ou da base (`y = imageAspect`), mesmo em telas mobile verticais.

### 4.2 DOM Culling + Cálculo de Posições Fantasma

```mermaid
flowchart TB
    A["OpenSeadragon (z-0)\nwrapHorizontal: true • XYZ 256px"] --> B["Evento OSD: update-viewport"]
    B --> C["useGigapixelViewer\npointFromPixel no clique + getBoundsNoRotate(true)"]
    C --> D["projectVisibleItems()\n1) Descarta fora de Y (DOM Culling vertical)\n2) Calcula revoluções k ∈ [ceil(minX - x), floor(maxX - x)]"]
    D --> E["Overlay Vue (z-10)\nMonta apenas pins visíveis (primário k=0 e fantasmas k≠0)"]
    E --> F["UserTag.vue & SponsorPin.vue\npixelFromPoint + position: absolute + translate(-50%, -50%)"]
```

Quando o usuário gira o cilindro cruzando a emenda `x = 0` / `x = 1`, o espaço da viewport do OSD passa a assumir valores como `[-0.2, 0.4]` ou `[0.8, 1.4]` (e múltiplos `±1, ±2, ...` após várias voltas). Para cada tag em `(x, y)` armazenada diretamente no sistema de coordenadas do OpenSeadragon (`pointFromPixel`), `projectVisibleItems()` resolve todos os inteiros `k` dentro dos limites verticais visíveis:

$$k \in \left[\left\lceil \text{paddedMinX} - x \right\rceil, \left\lfloor \text{paddedMaxX} - x \right\rfloor\right]$$

- Se `kStart > kEnd`, a tag está fora da viewport e **não entra no DOM** (economizando memória para dezenas de milhares de marcações).
- Para cada `k` no intervalo, a posição exata na tela é obtida via `viewer.viewport.pixelFromPoint(new OpenSeadragon.Point(x + k, y))` no evento `update-viewport`, e o root do componente aplica `position: absolute` com `transform: translate(-50%, -50%)` para ancorar o centro visual do círculo exatamente no pixel clicado.

---

## 5. Segurança, Moderação Silenciosa (Shadow Moderation) e Monetização

1. **Validação de E-mail & `sanitizeComment(text)` em `POST /api/tags/create`**:
   - O payload exige `user_email` válido e executa `sanitizeComment(text)` com expressões regulares compiladas cobrindo **l33t speak** (`a -> [aA@4]`, `e -> [eE3&]`, `i -> [iI1!|]`, `o -> [oO0]`, `s -> [sS5$]`, etc.) e evasão por espaços em branco/separadores no meio das palavras (`m a z e m b e`) nos campos `comment` e `user_name`.
   - **Shadow Moderation (`status = 'hidden_comment'`)**: quando `sanitizeComment` detecta conteúdo proibido, a tag é gravada no banco com `status = 'hidden_comment'` e retorna HTTP `201` (dando ao autor a falsa sensação de sucesso), enquanto o comentário retorna vazio (`""`) para o frontend e permanece suprimido no `UserTag.vue`.
2. **Sponsor Pins Cilíndricos (`SponsorPin.vue`)**: Pins (`pin`, `banner`, `stage_spotlight`) também passam por `projectVisibleItems`, acompanhando o loop horizontal com cópias fantasma contínuas.
3. **Shareable Cards 9:16 com Wrap Horizontal (`Viewer.vue`)**: O gerador `<canvas>` `1080×1920` recorta a região da marcação com *wrap* horizontal na emenda (`x=0 ↔ x=W`), injeta o selo do patrocinador `card_watermark` e gera um deep-link `/?tag=<id>` que voa até o ponto pelo menor arco cilíndrico (`nearestWrap = Math.round(centerX - x)`).

---

## 6. Guia Rápido de Execução Local

```bash
# 1. Gerar os tiles XYZ 256x256 a partir de public/sala.jpg
.venv/bin/pip install -r scripts/requirements.txt
cd scripts && ../.venv/bin/python generate_tiles.py && cd ..

# 2. Instalar dependências Node e configurar ambiente
npm install
cp .env.example .env

# 3. (Opcional) Aplicar schema no Neon Postgres
npm run db:push

# 4. Iniciar servidor de desenvolvimento
npm run dev
```
